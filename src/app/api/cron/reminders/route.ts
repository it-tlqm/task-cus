/**
 * /api/cron/reminders — nhắc việc tự động hằng ngày (Vercel Cron).
 *
 * Chạy 16:30 giờ Việt Nam (09:30 UTC), gồm 3 nhóm nhắc:
 *   1. Người trực hôm nay bàn giao ca trực cho ngày mai.
 *   2. Người trực chấm công hôm nay nếu bảng chấm công còn trống.
 *   3. Người được phân công nhập số liệu nếu chỉ tiêu ngày chưa có số.
 *
 * Bảo vệ: header `Authorization: Bearer <CRON_SECRET>`.
 * Vercel tự gắn header này khi biến môi trường CRON_SECRET tồn tại.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { createNotification, type CreateNotificationInput } from "@/server/notifications";
import { todayInVietnam } from "@/server/work-dates";
import { entryPeriodBounds, metricEntryPeriod } from "@/lib/metric-entry-period";
import { isCronAuthorized } from "@/server/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DAY_MS = 86_400_000;

function isAuthorized(req: NextRequest) {
  return isCronAuthorized(req);
}

/** Gửi 1 lần/ngày/người: trả về true nếu tạo mới, false nếu đã có. */
async function sendOnce(input: CreateNotificationInput): Promise<boolean> {
  if (input.idempotencyKey) {
    const existing = await prisma.notification.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true },
    });
    if (existing) return false;
  }
  await createNotification(input);
  return true;
}

function dayOnly(dateStr: string) {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

async function remindDutyHandover(today: string) {
  const todayDate = dayOnly(today);
  const yesterdayDate = new Date(todayDate.getTime() - DAY_MS);

  const handovers = await prisma.attendanceHandover.findMany({
    where: { date: { in: [todayDate, yesterdayDate] } },
    orderBy: { updatedAt: "desc" },
  });

  const units = new Set(handovers.map((h) => h.unitId));
  let sent = 0;

  for (const unitId of units) {
    const todayRow = handovers.find((h) => h.unitId === unitId && h.date.getTime() === todayDate.getTime());
    const yesterdayRow = handovers.find(
      (h) => h.unitId === unitId && h.date.getTime() === yesterdayDate.getTime()
    );
    // Đã bàn giao cho ngày mai rồi thì thôi nhắc.
    if (todayRow?.toPersonId) continue;
    const dutyPersonId = todayRow?.fromPersonId || yesterdayRow?.toPersonId;
    if (!dutyPersonId) continue;

    const created = await sendOnce({
      recipientId: dutyPersonId,
      category: "deadline",
      type: "DUTY_HANDOVER_REMINDER",
      title: "Nhắc bàn giao ca trực",
      content: "Hôm nay anh/chị là người trực. Cuối ngày bàn giao người trực cho ngày mai và ghi chú việc cần theo dõi.",
      tag: "CA TRỰC",
      tagType: "warning",
      entityType: "ATTENDANCE",
      entityId: unitId,
      actionUrl: "/attendance",
      actionLabel: "Bàn giao ngay",
      idempotencyKey: `CRON_DUTY_HANDOVER_${today}_${dutyPersonId}`,
    });
    if (created) sent += 1;
  }

  return sent;
}

async function remindAttendance(today: string) {
  const todayDate = dayOnly(today);
  const month = Number(today.slice(5, 7));
  const year = Number(today.slice(0, 4));
  const yesterdayDate = new Date(todayDate.getTime() - DAY_MS);

  const units = await prisma.orgUnit.findMany({ select: { id: true, parentId: true } });
  const rootOf = (unitId: string) => {
    let current = units.find((u) => u.id === unitId);
    if (!current) return unitId;
    while (current.parentId) {
      const parent = units.find((u) => u.id === current!.parentId);
      if (!parent) break;
      current = parent;
    }
    return current.id;
  };

  const handovers = await prisma.attendanceHandover.findMany({
    where: { date: { in: [todayDate, yesterdayDate] } },
    orderBy: { updatedAt: "desc" },
  });

  // Fallback chống đứt chuỗi nhắc chấm công: nếu không có bàn giao ca hôm nay/hôm qua,
  // vẫn kiểm tra bảng chấm công đơn vị gốc và nhắc người trực gần nhất (≤ 7 ngày) hoặc Lãnh đạo phụ trách.
  if (!handovers.length) {
    const rootUnit = units.find((u) => !u.parentId) || units[0];
    if (!rootUnit) return 0;

    const sheet = await prisma.attendanceSheet.findUnique({
      where: { unitId_month_year: { unitId: rootUnit.id, month, year } },
      select: { id: true },
    });
    if (sheet) {
      const marked = await prisma.attendanceEntry.count({
        where: { sheetId: sheet.id, date: todayDate },
      });
      if (marked > 0) return 0;
    }

    const sevenDaysAgo = new Date(todayDate.getTime() - 7 * DAY_MS);
    const recentHandover = await prisma.attendanceHandover.findFirst({
      where: { date: { gte: sevenDaysAgo } },
      orderBy: [{ date: "desc" }, { updatedAt: "desc" }],
      select: { toPersonId: true, fromPersonId: true },
    });

    const recipientIds = new Set<string>();
    if (recentHandover?.toPersonId) recipientIds.add(recentHandover.toPersonId);
    else if (recentHandover?.fromPersonId) recipientIds.add(recentHandover.fromPersonId);

    if (recipientIds.size === 0) {
      const leaders = await prisma.account.findMany({
        where: {
          status: "ACTIVE",
          roleGrants: {
            some: { validTo: null, role: { code: { in: ["UNIT_LEADER", "DEPARTMENT_LEADER"] } } },
          },
        },
        select: { personId: true },
        take: 10,
      });
      for (const l of leaders) if (l.personId) recipientIds.add(l.personId);
    }

    let fallbackSent = 0;
    for (const recipientId of recipientIds) {
      const created = await sendOnce({
        recipientId,
        category: "deadline",
        type: "ATTENDANCE_REMINDER",
        title: "Nhắc chấm công & bàn giao ca hôm nay",
        content: `Hôm nay (${today.split("-").reverse().join("/")}) chưa có bàn giao ca trực và chưa có dòng chấm công nào. Vui lòng chấm công và xác nhận người trực kế tiếp.`,
        tag: "CHẤM CÔNG",
        tagType: "warning",
        entityType: "ATTENDANCE",
        entityId: rootUnit.id,
        actionUrl: "/attendance",
        actionLabel: "Mở chấm công",
        idempotencyKey: `CRON_ATTENDANCE_${today}_${recipientId}`,
      });
      if (created) fallbackSent += 1;
    }
    return fallbackSent;
  }

  let sent = 0;
  const handledUnits = new Set<string>();

  for (const handover of handovers) {
    const rootId = rootOf(handover.unitId);
    if (handledUnits.has(rootId)) continue;
    handledUnits.add(rootId);

    const todayRow = handovers.find((h) => h.unitId === handover.unitId && h.date.getTime() === todayDate.getTime());
    const yesterdayRow = handovers.find(
      (h) => h.unitId === handover.unitId && h.date.getTime() === yesterdayDate.getTime()
    );
    const dutyPersonId = todayRow?.fromPersonId || yesterdayRow?.toPersonId;
    if (!dutyPersonId) continue;

    const sheet = await prisma.attendanceSheet.findUnique({
      where: { unitId_month_year: { unitId: rootId, month, year } },
      select: { id: true },
    });
    if (!sheet) {
      const created = await sendOnce({
        recipientId: dutyPersonId,
        category: "deadline",
        type: "ATTENDANCE_REMINDER",
        title: "Nhắc chấm công hôm nay",
        content: `Bảng chấm công tháng ${month}/${year} chưa được tạo. Anh/chị là người trực nên cần chấm công cho cán bộ.`,
        tag: "CHẤM CÔNG",
        tagType: "warning",
        entityType: "ATTENDANCE",
        entityId: rootId,
        actionUrl: "/attendance",
        actionLabel: "Mở chấm công",
        idempotencyKey: `CRON_ATTENDANCE_${today}_${dutyPersonId}`,
      });
      if (created) sent += 1;
      continue;
    }

    const marked = await prisma.attendanceEntry.count({
      where: { sheetId: sheet.id, date: todayDate },
    });
    if (marked > 0) continue;

    const created = await sendOnce({
      recipientId: dutyPersonId,
      category: "deadline",
      type: "ATTENDANCE_REMINDER",
      title: "Nhắc chấm công hôm nay",
      content: "Hôm nay chưa có dòng chấm công nào. Anh/chị là người trực nên cần chấm công cho cán bộ trước khi bàn giao ca.",
      tag: "CHẤM CÔNG",
      tagType: "warning",
      entityType: "ATTENDANCE",
      entityId: rootId,
      actionUrl: "/attendance",
      actionLabel: "Mở chấm công",
      idempotencyKey: `CRON_ATTENDANCE_${today}_${dutyPersonId}`,
    });
    if (created) sent += 1;
  }

  return sent;
}

async function remindMetricEntry(today: string) {
  const todayDate = dayOnly(today);
  const dow = todayDate.getUTCDay(); // 0=CN, 5=Thứ 6, 6=Thứ 7
  // Không spam nhắc nhập số liệu vào cuối tuần (Thứ 7, Chủ Nhật)
  if (dow === 0 || dow === 6) return 0;

  const assignments = await prisma.metricEntryAssignment.findMany({
    where: { active: true, canEnter: true },
    select: { personId: true, groupId: true, metricId: true, validFrom: true, validTo: true },
  });
  if (!assignments.length) return 0;

  const metrics = await prisma.metricDefinition.findMany({
    where: { active: true },
    select: { id: true, groupId: true, code: true, name: true, valueKind: true, derivation: true, expectDaily: true },
  });
  const dailyMetrics = metrics.filter(
    (m) => m.expectDaily && metricEntryPeriod(m) === "DAY"
  );
  const weeklyMetrics = dow === 5 ? metrics.filter((m) => metricEntryPeriod(m) === "WEEK") : [];
  if (!dailyMetrics.length && !weeklyMetrics.length) return 0;

  const weekBounds = entryPeriodBounds("WEEK", today);
  const [dailyEntries, weeklyEntries] = await Promise.all([
    dailyMetrics.length
      ? prisma.metricDailyEntry.findMany({
          where: { entryDate: todayDate, metricId: { in: dailyMetrics.map((m) => m.id) }, dataSource: { not: "DEMO" } },
          select: { metricId: true },
        })
      : Promise.resolve([]),
    weeklyMetrics.length
      ? prisma.metricDailyEntry.findMany({
          where: {
            metricId: { in: weeklyMetrics.map((m) => m.id) },
            entryDate: { gte: dayOnly(weekBounds.start), lte: dayOnly(weekBounds.end) },
            dataSource: { not: "DEMO" },
          },
          select: { metricId: true },
        })
      : Promise.resolve([]),
  ]);
  const enteredDaily = new Set(dailyEntries.map((e) => e.metricId));
  const enteredWeekly = new Set(weeklyEntries.map((e) => e.metricId));
  const missing = [
    ...dailyMetrics.filter((m) => !enteredDaily.has(m.id)),
    ...weeklyMetrics.filter((m) => !enteredWeekly.has(m.id)),
  ];
  if (!missing.length) return 0;

  const todayMs = todayDate.getTime();
  const byPerson = new Map<string, string[]>();

  for (const a of assignments) {
    if (a.validFrom && a.validFrom.getTime() > todayMs) continue;
    if (a.validTo && a.validTo.getTime() < todayMs) continue;
    const owned = missing.filter((m) => (a.metricId ? a.metricId === m.id : a.groupId === m.groupId));
    if (!owned.length) continue;
    const list = byPerson.get(a.personId) || [];
    for (const m of owned) if (!list.includes(m.name)) list.push(m.name);
    byPerson.set(a.personId, list);
  }

  let sent = 0;
  const isFriday = dow === 5;
  for (const [personId, names] of byPerson) {
    const preview = names.slice(0, 3).join(", ");
    const more = names.length > 3 ? ` và ${names.length - 3} chỉ tiêu khác` : "";
    const created = await sendOnce({
      recipientId: personId,
      category: "deadline",
      type: "METRIC_ENTRY_REMINDER",
      title: isFriday ? "Nhắc nhập số liệu giao ban tuần (Thứ Sáu)" : "Nhắc nhập số liệu hằng ngày",
      content: `Chưa nhập số liệu ngày ${today.split("-").reverse().join("/")}: ${preview}${more}.`,
      tag: "NHẬP SỐ LIỆU",
      tagType: "warning",
      entityType: "METRIC",
      actionUrl: "/v5/giao-ban/nhap",
      actionLabel: "Nhập số liệu",
      idempotencyKey: `CRON_METRIC_ENTRY_${today}_${personId}`,
    });
    if (created) sent += 1;
  }

  return sent;
}

/**
 * Nhắc lãnh đạo xử lý hồ sơ chờ nghiệm thu / phê duyệt quá 24 giờ (tối đa 3 lần nhắc mỗi hồ sơ/lãnh đạo).
 */
async function remindPendingApprovals(today: string) {
  const cutoff = new Date(Date.now() - DAY_MS);
  const [staleTasks, stalePlans, leaderAccounts] = await Promise.all([
    prisma.task.findMany({
      where: { status: "WAITING_REVIEW", updatedAt: { lte: cutoff } },
      select: {
        id: true,
        code: true,
        title: true,
        unitId: true,
        ownerId: true,
        updatedAt: true,
        owner: { select: { fullName: true } },
      },
      take: 50,
    }),
    prisma.plan.findMany({
      where: { status: "SUBMITTED", updatedAt: { lte: cutoff } },
      select: {
        id: true,
        title: true,
        unitId: true,
        creatorId: true,
        updatedAt: true,
        unit: { select: { name: true } },
      },
      take: 20,
    }),
    prisma.account.findMany({
      where: {
        status: "ACTIVE",
        roleGrants: {
          some: { validTo: null, role: { code: { in: ["UNIT_LEADER", "DEPARTMENT_LEADER"] } } },
        },
      },
      select: {
        personId: true,
        roleGrants: { where: { validTo: null }, select: { role: { select: { code: true } } } },
        person: { select: { assignments: { select: { unitId: true } } } },
      },
    }),
  ]);

  const approversForUnit = (unitId: string | null, excludePersonId: string | null) => {
    const ids = new Set<string>();
    for (const acc of leaderAccounts) {
      if (!acc.personId || acc.personId === excludePersonId) continue;
      const codes = acc.roleGrants.map((g) => g.role.code);
      if (codes.includes("SYSTEM_ADMIN")) continue;
      if (codes.includes("UNIT_LEADER")) {
        ids.add(acc.personId);
        continue;
      }
      if (
        codes.includes("DEPARTMENT_LEADER") &&
        unitId &&
        acc.person?.assignments.some((a) => a.unitId === unitId)
      ) {
        ids.add(acc.personId);
      }
    }
    return Array.from(ids);
  };

  let sent = 0;

  for (const t of staleTasks) {
    const waitingDays = Math.max(1, Math.floor((Date.now() - t.updatedAt.getTime()) / DAY_MS));
    const recipients = approversForUnit(t.unitId, t.ownerId);
    for (const leaderId of recipients) {
      const priorCount = await prisma.notification.count({
        where: {
          recipientId: leaderId,
          type: "CRON_APPROVAL_REMINDER",
          entityType: "TASK",
          entityId: t.id,
        },
      });
      if (priorCount >= 3) continue;
      const created = await sendOnce({
        recipientId: leaderId,
        category: "approval",
        type: "CRON_APPROVAL_REMINDER",
        title: `Nhắc nghiệm thu nhiệm vụ [${t.code}] (chờ ${waitingDays} ngày)`,
        content: `Cán bộ ${t.owner?.fullName || "thực hiện"} đã báo hoàn thành "${t.title}" từ ${waitingDays} ngày trước và đang chờ lãnh đạo xem xét nghiệm thu.`,
        tag: "QUÁ HẠN DUYỆT",
        tagType: "danger",
        entityType: "TASK",
        entityId: t.id,
        taskCode: t.code,
        actionUrl: "/approvals",
        actionLabel: "Mở hàng đợi duyệt",
        idempotencyKey: `CRON_APPROVAL_${today}_TASK_${t.id}_${leaderId}`,
      });
      if (created) sent += 1;
    }
  }

  for (const p of stalePlans) {
    const waitingDays = Math.max(1, Math.floor((Date.now() - p.updatedAt.getTime()) / DAY_MS));
    const recipients = approversForUnit(p.unitId, p.creatorId);
    for (const leaderId of recipients) {
      const priorCount = await prisma.notification.count({
        where: {
          recipientId: leaderId,
          type: "CRON_APPROVAL_REMINDER",
          entityType: "PLAN",
          entityId: p.id,
        },
      });
      if (priorCount >= 3) continue;
      const created = await sendOnce({
        recipientId: leaderId,
        category: "approval",
        type: "CRON_APPROVAL_REMINDER",
        title: `Nhắc phê duyệt kế hoạch (chờ ${waitingDays} ngày)`,
        content: `Kế hoạch "${p.title}" (${p.unit?.name || "đơn vị"}) đang chờ lãnh đạo xem xét ký duyệt từ ${waitingDays} ngày trước.`,
        tag: "CHỜ KÝ DUYỆT",
        tagType: "warning",
        entityType: "PLAN",
        entityId: p.id,
        actionUrl: "/approvals",
        actionLabel: "Xem xét & Ký duyệt",
        idempotencyKey: `CRON_APPROVAL_${today}_PLAN_${p.id}_${leaderId}`,
      });
      if (created) sent += 1;
    }
  }

  return sent;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const today = todayInVietnam();
  const job = (req.nextUrl.searchParams.get("job") || "all").toLowerCase();

  try {
    const result: Record<string, number> = {};
    if (job === "all" || job === "duty") result.dutyHandover = await remindDutyHandover(today);
    if (job === "all" || job === "attendance") result.attendance = await remindAttendance(today);
    if (job === "all" || job === "metrics") result.metricEntry = await remindMetricEntry(today);
    if (job === "all" || job === "approvals") result.pendingApprovals = await remindPendingApprovals(today);

    return NextResponse.json({ success: true, date: today, job, sent: result });
  } catch (error: any) {
    console.error("[CRON_REMINDERS]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Cron reminders failed" },
      { status: 500 }
    );
  }
}
