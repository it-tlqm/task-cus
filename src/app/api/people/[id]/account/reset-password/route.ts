import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { authenticateRequest, hashPassword, pickPrimaryGrant, ROLE_PRIORITY } from "@/server/auth";
import { checkPermission, getAuthorizedUnitIds, jsonError } from "@/server/guard";

export async function POST(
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
      return jsonError("Bạn không có quyền đặt lại mật khẩu tài khoản", 403);
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { newPassword } = body;

    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 8 || !/^(?=.*[A-Za-z])(?=.*\d)/.test(newPassword)) {
      return jsonError("Mật khẩu mới phải có ít nhất 8 ký tự, bao gồm cả chữ cái và chữ số để bảo đảm an toàn", 400);
    }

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
      return jsonError("Không tìm thấy tài khoản liên kết với cán bộ này để đặt lại mật khẩu", 404);
    }

    // Chống leo thang đặc quyền: kiểm tra bậc vai trò mục tiêu + phạm vi đơn vị
    const targetRole = pickPrimaryGrant(person.account.roleGrants)?.role.code || "STAFF";
    if (targetRole === "SYSTEM_ADMIN" && user.role !== "SYSTEM_ADMIN") {
      return jsonError("Chỉ Quản trị hệ thống mới được đặt lại mật khẩu của Quản trị hệ thống", 403);
    }
    const callerPriority = ROLE_PRIORITY[user.role] || 0;
    const targetPriority = ROLE_PRIORITY[targetRole] || 0;
    if (user.role !== "SYSTEM_ADMIN" && targetPriority >= callerPriority && person.account.id !== user.id) {
      return jsonError("Không thể đặt lại mật khẩu cho tài khoản có vai trò ngang hoặc cao hơn bạn", 403);
    }
    if (user.role !== "SYSTEM_ADMIN" && user.role !== "UNIT_LEADER") {
      const authorizedUnits = await getAuthorizedUnitIds(user);
      const inScope =
        authorizedUnits === "ALL" || person.assignments.some((a) => authorizedUnits.includes(a.unitId));
      if (!inScope) {
        return jsonError("Bạn không có quyền quản trị tài khoản ngoài phạm vi đơn vị", 403);
      }
    }

    // Băm mật khẩu bằng bcrypt & bắt buộc đổi mật khẩu ở lần đăng nhập kế tiếp (thu hồi mọi JWT cũ)
    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.account.update({
        where: { id: person.account!.id },
        data: { passwordHash, mustChangePassword: true },
      });

      // Ghi nhật ký kiểm toán (KHÔNG ghi mật khẩu hoặc hash)
      await tx.auditEvent.create({
        data: {
          actorId: user.id,
          action: "ACCOUNT_PASSWORD_RESET",
          resourceType: "Account",
          resourceId: person.account!.id,
          newData: {
            username: person.account!.username,
            targetRole,
            mustChangePassword: true,
            reason: "Đặt lại mật khẩu quản trị",
          },
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: `Đã đặt lại mật khẩu cho tài khoản "${person.account.username}" thành công`,
    });
  } catch (error: any) {
    console.error("POST /api/people/[id]/account/reset-password error:", error);
    return jsonError("Lỗi hệ thống khi đặt lại mật khẩu. Vui lòng thử lại sau.", 500);
  }
}
