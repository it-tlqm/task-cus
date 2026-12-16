import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { authenticateRequest } from "@/server/auth";
import { getAuthorizedUnitIds, jsonError, checkPermission } from "@/server/guard";
import { recordAuditEvent } from "@/server/audit";
import { wouldCreateCycle } from "@/server/scoring/leader-average";

export const runtime = "nodejs";

/**
 * YC-35 — Quan hệ phụ trách theo kỳ.
 *
 * GET    /api/supervisions?personId=&at=YYYY-MM-DD  → danh sách quan hệ
 * POST   /api/supervisions                            → thêm quan hệ (đã xác nhận)
 * DELETE /api/supervisions?id=...                     → gỡ quan hệ (REVOKED)
 *
 * Quyền: org.manage (quản trị) hoặc lãnh đạo đơn vị.
 * KHÔNG tự suy diễn quan hệ từ role kỹ thuật.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (user.role === "SYSTEM_ADMIN") {
      return jsonError("Quản trị kỹ thuật không có quyền xem quan hệ phụ trách", 403);
    }

    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") || "";
    const wantSuggest = searchParams.get("suggest") === "1";
    const personId = searchParams.get("personId") || user.personId || "";
    const at = searchParams.get("at");
    const atDate = at ? new Date(at) : new Date();

    const isActive = (s: { effectiveFrom: Date; effectiveTo: Date | null; status: string }) =>
      s.status === "CONFIRMED" &&
      s.effectiveFrom <= atDate &&
      (!s.effectiveTo || s.effectiveTo >= atDate);

    // Gói 1B: Chế độ xem toàn bộ quan hệ phụ trách + đề xuất 1-chạm theo sơ đồ tổ chức
    if (mode === "all") {
      const canManage =
        checkPermission(user, "org.manage") ||
        user.role === "UNIT_LEADER" ||
        user.role === "DEPARTMENT_LEADER";
      if (!canManage) {
        return jsonError("Bạn không có quyền quản lý danh sách quan hệ phụ trách", 403);
      }

      const [allRows, activeAccounts] = await Promise.all([
        prisma.personSupervision.findMany({
          where: { status: "CONFIRMED" },
          orderBy: [{ effectiveFrom: "desc" }],
          take: 500,
        }),
        prisma.account.findMany({
          where: { status: "ACTIVE" },
          select: {
            personId: true,
            roleGrants: { where: { validTo: null }, select: { role: { select: { code: true } } } },
            person: {
              select: {
                id: true,
                code: true,
                fullName: true,
                assignments: {
                  where: { isPrimary: true },
                  select: {
                    unitId: true,
                    unit: { select: { id: true, name: true } },
                    position: { select: { title: true } },
                  },
                },
              },
            },
          },
        }),
      ]);

      const personInfo = new Map<
        string,
        { id: string; code: string; fullName: string; role: string; unitId: string | null; unitName: string; positionTitle: string }
      >();
      for (const acc of activeAccounts) {
        if (!acc.person) continue;
        const codes = acc.roleGrants.map((g) => g.role.code);
        if (codes.includes("SYSTEM_ADMIN")) continue;
        const role = codes.includes("UNIT_LEADER")
          ? "UNIT_LEADER"
          : codes.includes("DEPARTMENT_LEADER")
            ? "DEPARTMENT_LEADER"
            : "STAFF";
        const primary = acc.person.assignments[0];
        personInfo.set(acc.person.id, {
          id: acc.person.id,
          code: acc.person.code,
          fullName: acc.person.fullName,
          role,
          unitId: primary?.unitId ?? null,
          unitName: primary?.unit?.name ?? "—",
          positionTitle: primary?.position?.title ?? "",
        });
      }

      const existingPairKeys = new Set(
        allRows.filter(isActive).map((r) => `${r.managerPersonId}|${r.subordinatePersonId}`)
      );

      const suggestions: Array<{
        managerPersonId: string;
        managerName: string;
        subordinatePersonId: string;
        subordinateName: string;
        unitName: string;
        reason: string;
      }> = [];

      if (wantSuggest) {
        const peopleList = Array.from(personInfo.values());
        const unitLeaders = peopleList.filter((p) => p.role === "UNIT_LEADER");
        const deptLeaders = peopleList.filter((p) => p.role === "DEPARTMENT_LEADER");
        const staffList = peopleList.filter((p) => p.role === "STAFF");

        // 1. Trưởng bộ phận -> Công chức cùng bộ phận chính
        const deptLeadersByUnit = new Map<string, typeof deptLeaders>();
        for (const dl of deptLeaders) {
          if (!dl.unitId) continue;
          const arr = deptLeadersByUnit.get(dl.unitId) || [];
          arr.push(dl);
          deptLeadersByUnit.set(dl.unitId, arr);
        }

        for (const st of staffList) {
          const managers = (st.unitId ? deptLeadersByUnit.get(st.unitId) : null) || unitLeaders.slice(0, 1);
          for (const mgr of managers) {
            if (mgr.id === st.id) continue;
            const key = `${mgr.id}|${st.id}`;
            if (existingPairKeys.has(key)) continue;
            suggestions.push({
              managerPersonId: mgr.id,
              managerName: mgr.fullName,
              subordinatePersonId: st.id,
              subordinateName: st.fullName,
              unitName: st.unitName,
              reason:
                mgr.role === "DEPARTMENT_LEADER"
                  ? `Cùng bộ phận ${st.unitName}`
                  : "Lãnh đạo đơn vị phụ trách trực tiếp",
            });
          }
        }

        // 2. Lãnh đạo đơn vị -> Trưởng bộ phận
        const chief = unitLeaders.find((u) => /trưởng/i.test(u.positionTitle) && !/phó/i.test(u.positionTitle)) || unitLeaders[0];
        if (chief) {
          for (const dl of deptLeaders) {
            if (chief.id === dl.id) continue;
            const key = `${chief.id}|${dl.id}`;
            if (existingPairKeys.has(key)) continue;
            suggestions.push({
              managerPersonId: chief.id,
              managerName: chief.fullName,
              subordinatePersonId: dl.id,
              subordinateName: dl.fullName,
              unitName: dl.unitName,
              reason: "Lãnh đạo đơn vị phụ trách trưởng bộ phận",
            });
          }
        }
      }

      return NextResponse.json({
        success: true,
        data: {
          items: allRows.map((s) => ({
            id: s.id,
            manager: personInfo.get(s.managerPersonId) || { id: s.managerPersonId, fullName: s.managerPersonId, unitName: "—" },
            subordinate: personInfo.get(s.subordinatePersonId) || { id: s.subordinatePersonId, fullName: s.subordinatePersonId, unitName: "—" },
            scopeType: s.scopeType,
            scopeNote: s.scopeNote,
            effectiveFrom: s.effectiveFrom,
            effectiveTo: s.effectiveTo,
            status: s.status,
            activeNow: isActive(s),
          })),
          suggestions,
        },
      });
    }

    if (!personId) return jsonError("Thiếu mã cán bộ", 400);

    const canViewAll =
      user.role === "UNIT_LEADER" || checkPermission(user, "org.manage");
    if (personId !== user.personId && !canViewAll) {
      const units = await getAuthorizedUnitIds(user);
      const target = await prisma.person.findUnique({
        where: { id: personId },
        select: { assignments: { select: { unitId: true } } },
      });
      const inScope =
        units === "ALL" ||
        (target?.assignments || []).some((a) => units.includes(a.unitId));
      if (!inScope) {
        return jsonError("Bạn không có quyền xem quan hệ phụ trách của cán bộ này", 403);
      }
    }

    const [asManager, asSubordinate] = await Promise.all([
      prisma.personSupervision.findMany({
        where: { managerPersonId: personId },
        orderBy: [{ effectiveFrom: "desc" }],
      }),
      prisma.personSupervision.findMany({
        where: { subordinatePersonId: personId },
        orderBy: [{ effectiveFrom: "desc" }],
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        asManager: asManager.map((s) => ({
          id: s.id,
          subordinate: { id: s.subordinatePersonId },
          scopeType: s.scopeType,
          scopeNote: s.scopeNote,
          effectiveFrom: s.effectiveFrom,
          effectiveTo: s.effectiveTo,
          status: s.status,
          activeNow: isActive(s),
        })),
        asSubordinate: asSubordinate.map((s) => ({
          id: s.id,
          manager: { id: s.managerPersonId },
          scopeType: s.scopeType,
          scopeNote: s.scopeNote,
          effectiveFrom: s.effectiveFrom,
          effectiveTo: s.effectiveTo,
          status: s.status,
          activeNow: isActive(s),
        })),
      },
    });
  } catch (error: any) {
    console.error("[Supervisions GET Error]", error);
    return jsonError("Lỗi khi tải quan hệ phụ trách: " + error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (user.role === "SYSTEM_ADMIN") {
      return jsonError("Quản trị kỹ thuật không có quyền thiết lập quan hệ phụ trách", 403);
    }
    const canManage =
      checkPermission(user, "org.manage") ||
      user.role === "UNIT_LEADER" ||
      user.role === "DEPARTMENT_LEADER";
    if (!canManage) {
      return jsonError("Bạn không có quyền thiết lập quan hệ phụ trách", 403);
    }

    const body = await req.json().catch(() => ({}));

    // Gói 1B: Xác nhận hàng loạt quan hệ phụ trách (1-chạm sau khi lãnh đạo rà soát đề xuất)
    if (Array.isArray(body.items) && body.items.length > 0) {
      const effectiveFrom = body.effectiveFrom ? new Date(body.effectiveFrom) : new Date();
      let createdCount = 0;
      let skippedCount = 0;
      const errors: string[] = [];

      for (const raw of body.items.slice(0, 150)) {
        const mId = String(raw?.managerPersonId || "").trim();
        const sId = String(raw?.subordinatePersonId || "").trim();
        if (!mId || !sId || mId === sId) {
          skippedCount += 1;
          continue;
        }
        const exists = await prisma.personSupervision.findFirst({
          where: {
            managerPersonId: mId,
            subordinatePersonId: sId,
            status: "CONFIRMED",
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }],
          },
          select: { id: true },
        });
        if (exists) {
          skippedCount += 1;
          continue;
        }
        if (await wouldCreateCycle(mId, sId)) {
          errors.push(`Bỏ qua cặp tạo vòng quản lý (${mId} -> ${sId})`);
          continue;
        }
        await prisma.personSupervision.create({
          data: {
            managerPersonId: mId,
            subordinatePersonId: sId,
            scopeType: raw?.scopeType || "UNIT",
            scopeNote: raw?.scopeNote || null,
            effectiveFrom,
            effectiveTo: null,
            status: "CONFIRMED",
            confirmedById: user.personId ?? null,
            confirmedAt: new Date(),
            note: "Xác nhận hàng loạt theo sơ đồ tổ chức",
          },
        });
        createdCount += 1;
      }

      await recordAuditEvent({
        actorId: user.id,
        action: "SUPERVISION_BULK_CREATE",
        resourceType: "PersonSupervision",
        newData: { createdCount, skippedCount, errorCount: errors.length },
      });

      return NextResponse.json({
        success: true,
        createdCount,
        skippedCount,
        errors,
        message: `Đã xác nhận ${createdCount} quan hệ phụ trách${skippedCount ? ` (bỏ qua ${skippedCount} quan hệ đã có)` : ""}.`,
      });
    }

    const managerPersonId = String(body.managerPersonId || "").trim();
    const subordinatePersonId = String(body.subordinatePersonId || "").trim();
    if (!managerPersonId || !subordinatePersonId) {
      return jsonError("Thiếu người phụ trách hoặc cán bộ được phụ trách", 400);
    }
    if (managerPersonId === subordinatePersonId) {
      return jsonError("Một người không thể phụ trách chính mình", 400);
    }

    const [manager, subordinate] = await Promise.all([
      prisma.person.findUnique({
        where: { id: managerPersonId },
        select: { id: true, fullName: true },
      }),
      prisma.person.findUnique({
        where: { id: subordinatePersonId },
        select: { id: true, fullName: true },
      }),
    ]);
    if (!manager || !subordinate) {
      return jsonError("Không tìm thấy người phụ trách hoặc cán bộ được phụ trách", 404);
    }

    if (await wouldCreateCycle(managerPersonId, subordinatePersonId)) {
      return jsonError(
        "Quan hệ này tạo vòng quản lý — không được thiết lập.",
        400
      );
    }

    const effectiveFrom = body.effectiveFrom ? new Date(body.effectiveFrom) : new Date();
    const effectiveTo = body.effectiveTo ? new Date(body.effectiveTo) : null;
    if (effectiveTo && effectiveTo <= effectiveFrom) {
      return jsonError("Ngày kết thúc phải sau ngày bắt đầu", 400);
    }

    const created = await prisma.personSupervision.create({
      data: {
        managerPersonId,
        subordinatePersonId,
        scopeType: body.scopeType || "UNIT",
        scopeNote: body.scopeNote || null,
        effectiveFrom,
        effectiveTo,
        status: "CONFIRMED",
        confirmedById: user.personId ?? null,
        confirmedAt: new Date(),
        note: body.note || null,
      },
    });

    await recordAuditEvent({
      actorId: user.id,
      action: "SUPERVISION_CREATE",
      resourceType: "PersonSupervision",
      resourceId: created.id,
      newData: {
        managerPersonId,
        managerName: manager.fullName,
        subordinatePersonId,
        subordinateName: subordinate.fullName,
        effectiveFrom,
        effectiveTo,
        scopeType: created.scopeType,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Đã xác nhận: ${manager.fullName} phụ trách ${subordinate.fullName}`,
      data: created,
    });
  } catch (error: any) {
    console.error("[Supervisions POST Error]", error);
    return jsonError("Lỗi khi thiết lập quan hệ phụ trách: " + error.message, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    const canManage =
      checkPermission(user, "org.manage") ||
      user.role === "UNIT_LEADER" ||
      user.role === "DEPARTMENT_LEADER";
    if (!canManage) {
      return jsonError("Bạn không có quyền gỡ quan hệ phụ trách", 403);
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return jsonError("Thiếu mã quan hệ", 400);

    const rec = await prisma.personSupervision.findUnique({ where: { id } });
    if (!rec) return jsonError("Không tìm thấy quan hệ phụ trách", 404);

    // Gỡ bằng cách kết thúc hiệu lực (giữ lịch sử, không xoá dữ liệu).
    const updated = await prisma.personSupervision.update({
      where: { id },
      data: { status: "REVOKED", effectiveTo: new Date() },
    });

    await recordAuditEvent({
      actorId: user.id,
      action: "SUPERVISION_REVOKE",
      resourceType: "PersonSupervision",
      resourceId: id,
      oldData: { status: rec.status, effectiveTo: rec.effectiveTo },
      newData: { status: "REVOKED", effectiveTo: updated.effectiveTo },
    });

    return NextResponse.json({ success: true, message: "Đã gỡ quan hệ phụ trách" });
  } catch (error: any) {
    console.error("[Supervisions DELETE Error]", error);
    return jsonError("Lỗi khi gỡ quan hệ phụ trách: " + error.message, 500);
  }
}
