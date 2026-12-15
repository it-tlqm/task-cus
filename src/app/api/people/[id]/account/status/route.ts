import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { authenticateRequest, pickPrimaryGrant, ROLE_PRIORITY } from "@/server/auth";
import { checkPermission, getAuthorizedUnitIds, jsonError } from "@/server/guard";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return jsonError("Yêu cầu đăng nhập để thực hiện thao tác", 401);
    }

    const canManage =
      checkPermission(user, "users.manage") ||
      user.role === "UNIT_LEADER" ||
      user.role === "SYSTEM_ADMIN";

    if (!canManage) {
      return jsonError("Bạn không có quyền thay đổi trạng thái tài khoản", 403);
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { status, reason } = body;

    const validStatuses = ["ACTIVE", "DISABLED", "LOCKED"];
    if (!status || !validStatuses.includes(status)) {
      return jsonError("Trạng thái tài khoản không hợp lệ (Chỉ chấp nhận: ACTIVE, DISABLED, LOCKED)", 400);
    }

    // 1. Kiểm tra tài khoản tồn tại + vai trò mục tiêu (chống khóa/vô hiệu hóa chéo bậc)
    const now = new Date();
    const person = await prisma.person.findUnique({
      where: { id },
      include: {
        assignments: {
          where: { effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }] },
          select: { unitId: true },
        },
        account: {
          include: {
            roleGrants: {
              where: { validFrom: { lte: now }, OR: [{ validTo: null }, { validTo: { gte: now } }] },
              include: { role: true },
            },
          },
        },
      },
    });

    if (!person || !person.account) {
      return jsonError("Không tìm thấy tài khoản liên kết với cán bộ này", 404);
    }

    // 2. Chống tự khóa tài khoản của chính mình (Anti-self Lockout)
    if (person.account.id === user.id) {
      return jsonError("Không thể tự vô hiệu hóa hoặc khóa tài khoản của chính mình", 400);
    }

    const targetRole = pickPrimaryGrant(person.account.roleGrants)?.role.code || "STAFF";
    if (targetRole === "SYSTEM_ADMIN" && user.role !== "SYSTEM_ADMIN") {
      return jsonError("Chỉ Quản trị hệ thống mới được thay đổi trạng thái Quản trị hệ thống", 403);
    }
    const callerPriority = ROLE_PRIORITY[user.role] || 0;
    const targetPriority = ROLE_PRIORITY[targetRole] || 0;
    if (user.role !== "SYSTEM_ADMIN" && targetPriority >= callerPriority) {
      return jsonError("Không thể thay đổi trạng thái tài khoản có vai trò ngang hoặc cao hơn bạn", 403);
    }
    if (user.role !== "SYSTEM_ADMIN" && user.role !== "UNIT_LEADER") {
      const authorizedUnits = await getAuthorizedUnitIds(user);
      const inScope =
        authorizedUnits === "ALL" || person.assignments.some((a) => authorizedUnits.includes(a.unitId));
      if (!inScope) {
        return jsonError("Bạn không có quyền quản trị tài khoản ngoài phạm vi đơn vị", 403);
      }
    }

    // Bảo vệ Quản trị hệ thống cuối cùng đang hoạt động
    if (targetRole === "SYSTEM_ADMIN" && status !== "ACTIVE") {
      const otherActiveAdmins = await prisma.roleGrant.count({
        where: {
          accountId: { not: person.account.id },
          role: { code: "SYSTEM_ADMIN" },
          validFrom: { lte: now },
          OR: [{ validTo: null }, { validTo: { gte: now } }],
          account: { status: "ACTIVE" },
        },
      });
      if (otherActiveAdmins === 0) {
        return jsonError("Không thể vô hiệu hóa hoặc khóa Quản trị hệ thống đang hoạt động cuối cùng", 409);
      }
    }

    // 3. Thực thi cập nhật Transaction
    const updatedAccount = await prisma.$transaction(async (tx) => {
      const updated = await tx.account.update({
        where: { id: person.account!.id },
        data: { status },
      });

      await tx.auditEvent.create({
        data: {
          actorId: user.id,
          action: "ACCOUNT_STATUS_CHANGE",
          resourceType: "Account",
          resourceId: person.account!.id,
          oldData: {
            username: person.account!.username,
            status: person.account!.status,
          },
          newData: {
            username: person.account!.username,
            status,
            reason: reason || null,
          },
        },
      });

      return updated;
    });

    const statusText =
      status === "ACTIVE"
        ? "kích hoạt"
        : status === "DISABLED"
        ? "vô hiệu hóa"
        : "tạm khóa";

    return NextResponse.json({
      success: true,
      data: {
        id: updatedAccount.id,
        username: updatedAccount.username,
        status: updatedAccount.status,
      },
      message: `Đã ${statusText} tài khoản "${updatedAccount.username}" thành công. Các phiên làm việc hiện tại sẽ áp dụng trạng thái mới ngay lập tức.`,
    });
  } catch (error: any) {
    console.error("PATCH /api/people/[id]/account/status error:", error);
    return jsonError("Lỗi hệ thống khi cập nhật trạng thái tài khoản. Vui lòng thử lại sau.", 500);
  }
}
