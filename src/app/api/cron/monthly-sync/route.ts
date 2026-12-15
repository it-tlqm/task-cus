/**
 * /api/cron/monthly-sync — tự động đồng bộ KQ tháng cho toàn bộ cán bộ.
 *
 * Chạy 00:00 giờ Việt Nam ngày 02 hằng tháng (17:00 UTC ngày 01),
 * tổng hợp nhiệm vụ + đầu việc kế hoạch + phần việc phối hợp đã xác nhận của
 * THÁNG TRƯỚC vào KQ tháng. Bấm tay trên trang KQ tháng vẫn dùng được bất cứ lúc nào.
 *
 * Bảo vệ: `Authorization: Bearer <CRON_SECRET>`.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { recordAuditEvent } from "@/server/audit";
import { isCronAuthorized } from "@/server/cron-auth";
import { todayInVietnam } from "@/server/work-dates";
import {
  syncMonthlyResultsFromTasks,
  syncMonthlyResultsFromWorkItems,
  syncMonthlyResultsFromParticipants,
} from "@/server/monthly-results-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function previousMonth(today: string) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (month === 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}

export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const today = todayInVietnam();
  const { year, month } = previousMonth(today);
  // Ranh giới tháng chính xác theo giờ Việt Nam (UTC+7), không phụ thuộc TZ máy chủ Vercel (UTC).
  const start = new Date(Date.UTC(year, month - 1, 1, -7, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 0, 16, 59, 59, 999));
  const startedAt = Date.now();

  try {
    const monthFilter = {
      status: { not: "CANCELED" },
      OR: [
        { currentDeadline: { gte: start, lte: end } },
        { completedDate: { gte: start, lte: end } },
      ],
    };

    const [owners, participants, workItemOwners] = await Promise.all([
      prisma.task.findMany({
        where: monthFilter,
        select: { ownerId: true },
        distinct: ["ownerId"],
      }),
      prisma.taskParticipantResult.findMany({
        where: {
          role: "COLLABORATOR",
          partStatus: "ACCEPTED",
          task: monthFilter,
        },
        select: { personId: true },
        distinct: ["personId"],
      }),
      prisma.personalWorkItem.findMany({
        where: {
          taskId: null,
          status: { not: "DISCONTINUED" },
          OR: [
            { dueDate: { gte: start, lte: end } },
            { completedDate: { gte: start, lte: end } },
          ],
        },
        select: { personId: true },
        distinct: ["personId"],
      }),
    ]);

    const personIds = Array.from(
      new Set([
        ...owners.map((row) => row.ownerId),
        ...participants.map((row) => row.personId),
        ...workItemOwners.map((row) => row.personId),
      ])
    ).filter(Boolean);

    let taskCount = 0;
    let workItemCount = 0;
    let participantCount = 0;
    const failed: string[] = [];

    for (const personId of personIds) {
      try {
        const tasks = await syncMonthlyResultsFromTasks(personId, year, month);
        const items = await syncMonthlyResultsFromWorkItems(personId, year, month);
        const parts = await syncMonthlyResultsFromParticipants(personId, year, month);
        taskCount += tasks.processed;
        workItemCount += items.processed;
        participantCount += parts.processed;
      } catch (error: any) {
        failed.push(personId);
        console.error("[CRON_MONTHLY_SYNC] person failed:", personId, error?.message);
      }
    }

    const result = {
      year,
      month,
      persons: personIds.length,
      taskCount,
      workItemCount,
      participantCount,
      failed: failed.length,
      durationMs: Date.now() - startedAt,
    };

    await recordAuditEvent({
      action: "MONTHLY_RESULTS_SYNC_AUTO",
      resourceType: "MonthlyWorkResult",
      newData: { ...result, source: "CRON" },
    });

    return NextResponse.json({ success: true, date: today, ...result });
  } catch (error: any) {
    console.error("[CRON_MONTHLY_SYNC]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Monthly sync failed" },
      { status: 500 }
    );
  }
}
