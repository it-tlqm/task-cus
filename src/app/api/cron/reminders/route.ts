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

  const handovers = await prisma.attendanceHandover.findMany({
    where: { date: { in: [todayDate, yesterdayDate] } },
    orderBy: { updatedAt: "desc" },
  });
  if (!handovers.length) return 0;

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

    return NextResponse.json({ success: true, date: today, job, sent: result });
  } catch (error: any) {
    console.error("[CRON_REMINDERS]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Cron reminders failed" },
      { status: 500 }
    );
  }
}
