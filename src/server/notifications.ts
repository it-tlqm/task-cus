import { prisma } from "@/server/db";
import { getAuthorizedUnitIds } from "@/server/guard";
import { SessionUser } from "@/server/auth";
import { formatVnDate, formatVnDateTime, vnDateOnly } from "@/lib/datetime";
import { todayInVietnam, vietnamDayRange } from "@/server/work-dates";
import { getBusinessConfig } from "@/server/business-config";
import type { NotificationsConfig } from "@/config/business-config";

function renderTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) =>
    vars[key] === undefined ? "" : String(vars[key])
  );
}

export interface CreateNotificationInput {
  recipientId: string;
  category?: "task" | "approval" | "deadline" | "system";
  type: string;
  title: string;
  content: string;
  tag?: string;
  tagType?: "danger" | "primary" | "success" | "warning";
  entityType?: "TASK" | "PLAN" | "DEADLINE_REQUEST" | "ROUTINE" | "FEEDBACK";
  entityId?: string;
  actionUrl: string;
  actionLabel?: string;
  taskCode?: string;
  idempotencyKey?: string;
}

/**
 * Tạo thông báo an toàn vào PostgreSQL, chống trùng lặp tuyệt đối bằng idempotencyKey.
 * Kèm bắn web-push ra điện thoại nếu người nhận đã bật (best-effort).
 */
export async function createNotification(input: CreateNotificationInput) {
  try {
    if (input.idempotencyKey) {
      const existing = await prisma.notification.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        return existing;
      }
    }

    const created = await prisma.notification.create({
      data: {
        recipientId: input.recipientId,
        category: input.category || "task",
        type: input.type,
        title: input.title,
        content: input.content,
        tag: input.tag || "THÔNG BÁO",
        tagType: input.tagType || "primary",
        entityType: input.entityType || null,
        entityId: input.entityId || null,
        actionUrl: input.actionUrl,
        actionLabel: input.actionLabel || "Xem chi tiết",
        taskCode: input.taskCode || null,
        idempotencyKey: input.idempotencyKey || null,
      },
    });

    // Đẩy ra điện thoại (không chặn luồng chính nếu lỗi)
    try {
      const { sendPushForNotification } = await import("@/server/push");
      await sendPushForNotification({
        recipientId: input.recipientId,
        type: input.type,
        title: input.title,
        content: input.content,
        actionUrl: input.actionUrl,
        taskCode: input.taskCode,
      });
    } catch {}

    return created;
  } catch (error: any) {
    if (error.code === "P2002" && input.idempotencyKey) {
      return await prisma.notification.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
    }
    console.error("Failed to create notification:", error);
    return null;
  }
}

/**
 * Đồng bộ cảnh báo vận hành (quá hạn, sắp đến hạn, chờ phê duyệt, nhắc ca trực) vào PostgreSQL
 * với khóa idempotency ổn định. Bảo đảm không tạo trùng và không ghi đè trạng thái đã đọc/ẩn.
 */
export async function syncOperationalAlerts(user: SessionUser) {
  try {
    const personId = user.personId;
    if (!personId) return;

    const now = new Date();
    const todayStr = todayInVietnam(now);
    const config = await getBusinessConfig<NotificationsConfig>("notifications", {
      unitId: user.unitId || null,
      role: user.role || null,
    });
    const events = config.events;
    const dueSoonHours = config.dueSoonHours;
    const maxWarningItems = config.maxWarningItems;
    const inDueSoonWindow = new Date(now.getTime() + dueSoonHours * 60 * 60 * 1000);

    // 1. CẢNH BÁO NHIỆM VỤ QUÁ HẠN (Của chính cán bộ phụ trách hoặc phối hợp)
    const overdueTasks = await prisma.task.findMany({
      where: {
        OR: [
          { ownerId: personId },
          { assignees: { some: { personId } } },
        ],
        status: { notIn: ["COMPLETED", "DONE", "CANCELED"] },
        currentDeadline: { lt: now },
      },
      select: {
        id: true,
        code: true,
        title: true,
        currentDeadline: true,
      },
      take: maxWarningItems,
    });

    for (const t of overdueTasks) {
      const deadlineDateStr = vnDateOnly(t.currentDeadline);
      const event = events.taskOverdue;
      if (event?.enabled === false) continue;
      await createNotification({
        recipientId: personId,
        category: "deadline",
        type: "TASK_OVERDUE",
        title: renderTemplate(event?.title || "Cảnh báo quá hạn thực hiện: [{{code}}]", {
          code: t.code,
          title: t.title,
          deadline: formatVnDate(t.currentDeadline),
        }),
        content: renderTemplate(
          event?.content || "{{title}} — Hạn xử lý: {{deadline}} đã quá hạn. Cần khẩn trương giải quyết.",
          {
            code: t.code,
            title: t.title,
            deadline: formatVnDate(t.currentDeadline),
          }
        ),
        tag: "QUÁ HẠN",
        tagType: event?.tagType || "danger",
        entityType: "TASK",
        entityId: t.id,
        actionUrl: `/tasks/${t.id}`,
        actionLabel: event?.actionLabel || "Cập nhật tiến độ ngay",
        taskCode: t.code,
        idempotencyKey: `ALERT_OVERDUE_${t.id}_${deadlineDateStr}_${personId}`,
      });
    }

    // 2. CẢNH BÁO SẮP ĐẾN HẠN (Theo khoảng thời gian cấu hình động: ${dueSoonHours} giờ)
    const dueSoonTasks = await prisma.task.findMany({
      where: {
        OR: [
          { ownerId: personId },
          { assignees: { some: { personId } } },
        ],
        status: { notIn: ["COMPLETED", "DONE", "CANCELED"] },
        currentDeadline: { gte: now, lte: inDueSoonWindow },
      },
      select: {
        id: true,
        code: true,
        title: true,
        currentDeadline: true,
      },
      take: maxWarningItems,
    });

    for (const t of dueSoonTasks) {
      const deadlineDateStr = vnDateOnly(t.currentDeadline);
      const event = events.taskDueSoon;
      if (event?.enabled === false) continue;
      await createNotification({
        recipientId: personId,
        category: "deadline",
        type: "TASK_DUE_SOON",
        title: renderTemplate(event?.title || "Nhắc nhở sắp đến hạn: [{{code}}]", {
          code: t.code,
          title: t.title,
          deadline: formatVnDateTime(t.currentDeadline),
        }),
        content: renderTemplate(event?.content || "{{title}} — Hạn chót: {{deadline}}.", {
          code: t.code,
          title: t.title,
          deadline: formatVnDateTime(t.currentDeadline),
        }),
        tag: "SẮP ĐẾN HẠN",
        tagType: event?.tagType || "warning",
        entityType: "TASK",
        entityId: t.id,
        actionUrl: `/tasks/${t.id}`,
        actionLabel: event?.actionLabel || "Xem nhiệm vụ",
        taskCode: t.code,
        idempotencyKey: `ALERT_DUESOON_${t.id}_${deadlineDateStr}_${personId}`,
      });
    }

    // 3. CẢNH BÁO PHÊ DUYỆT (Nếu là Lãnh đạo đơn vị hoặc Trưởng bộ phận)
    const isLeader = user.role === "UNIT_LEADER" || user.role === "DEPARTMENT_LEADER";
    if (isLeader) {
      const authorizedUnits = await getAuthorizedUnitIds(user);
      const unitFilter = authorizedUnits === "ALL" ? {} : { in: authorizedUnits };

      // a. Kế hoạch công tác chờ phê duyệt
      const pendingPlans = await prisma.plan.findMany({
        where: {
          status: "SUBMITTED",
          ...(authorizedUnits !== "ALL" ? { unitId: unitFilter } : {}),
        },
        include: { unit: true },
        take: 5,
      });

      for (const p of pendingPlans) {
        const event = events.planPending;
        if (event?.enabled === false) continue;
        await createNotification({
          recipientId: personId,
          category: "approval",
          type: "PLAN_SUBMITTED",
          title: renderTemplate(event?.title || "Kế hoạch tuần đang trình duyệt: {{title}}", {
            title: p.title,
            unit: p.unit.name,
          }),
          content: renderTemplate(
            event?.content || "Đơn vị: {{unit}} — Đang chờ lãnh đạo xem xét ký duyệt.",
            { title: p.title, unit: p.unit.name }
          ),
          tag: "TRÌNH DUYỆT",
          tagType: event?.tagType || "primary",
          entityType: "PLAN",
          entityId: p.id,
          actionUrl: "/approvals",
          actionLabel: event?.actionLabel || "Xem xét & Ký duyệt",
          idempotencyKey: `ALERT_PLAN_SUB_${p.id}_${personId}`,
        });
      }

      // b. Nhiệm vụ chờ nghiệm thu (WAITING_REVIEW)
      const reviewTasks = await prisma.task.findMany({
        where: {
          status: "WAITING_REVIEW",
          ...(authorizedUnits !== "ALL" ? { unitId: unitFilter } : {}),
        },
        include: { owner: true, unit: true },
        take: 5,
      });

      for (const t of reviewTasks) {
        const event = events.taskWaitingReview;
        if (event?.enabled === false) continue;
        await createNotification({
          recipientId: personId,
          category: "approval",
          type: "TASK_WAITING_REVIEW",
          title: renderTemplate(event?.title || "Nhiệm vụ chờ nghiệm thu: [{{code}}] {{title}}", {
            code: t.code,
            title: t.title,
            owner: t.owner.fullName,
            unit: t.unit.name,
          }),
          content: renderTemplate(
            event?.content || "Cán bộ: {{owner}} ({{unit}}) — Đã báo cáo hoàn thành, chờ nghiệm thu kết quả.",
            { code: t.code, title: t.title, owner: t.owner.fullName, unit: t.unit.name }
          ),
          tag: "CHỜ NGHIỆM THU",
          tagType: event?.tagType || "warning",
          entityType: "TASK",
          entityId: t.id,
          actionUrl: `/approvals`,
          actionLabel: event?.actionLabel || "Nghiệm thu kết quả",
          taskCode: t.code,
          idempotencyKey: `ALERT_TASK_REV_${t.id}_${personId}`,
        });
      }

      // c. Đề nghị lùi hạn chờ duyệt (PENDING)
      const pendingDeadlineReqs = await prisma.deadlineRequest.findMany({
        where: {
          status: "PENDING",
          ...(authorizedUnits !== "ALL" ? { task: { unitId: unitFilter } } : {}),
        },
        include: { task: true, requestedBy: true },
        take: 5,
      });

      for (const dr of pendingDeadlineReqs) {
        const event = events.deadlineRequest;
        if (event?.enabled === false) continue;
        const vars = {
          code: dr.task.code,
          title: dr.task.title,
          owner: dr.requestedBy.fullName,
          requestedDeadline: formatVnDate(dr.requestedDeadline),
          reason: dr.reason,
        };
        await createNotification({
          recipientId: personId,
          category: "approval",
          type: "DEADLINE_REQUEST_PENDING",
          title: renderTemplate(event?.title || "Đề xuất gia hạn thời hạn: [{{code}}]", vars),
          content: renderTemplate(
            event?.content ||
              "Cán bộ {{owner}} đề xuất gia hạn đến {{requestedDeadline}}. Lý do: {{reason}}",
            vars
          ),
          tag: "XIN GIA HẠN",
          tagType: event?.tagType || "warning",
          entityType: "DEADLINE_REQUEST",
          entityId: dr.id,
          actionUrl: `/approvals`,
          actionLabel: event?.actionLabel || "Xét duyệt gia hạn",
          taskCode: dr.task.code,
          idempotencyKey: `ALERT_DEADLINE_REQ_${dr.id}_${personId}`,
        });
      }
    }

    // 4. NHẮC NHỞ NHẬT KÝ CA TRỰC HÔM NAY (Trước 17:00)
    const todayRange = vietnamDayRange(now);
    const todayRoutine = await prisma.routineEntry.findFirst({
      where: {
        personId,
        createdAt: { gte: todayRange.start, lte: todayRange.end },
      },
    });

    if (!todayRoutine) {
      const event = events.routineReminder;
      if (event?.enabled !== false) {
        await createNotification({
          recipientId: personId,
          category: "deadline",
          type: "ROUTINE_REMINDER",
          title: event?.title || "Nhắc ghi nhật ký ca trực",
          content: event?.content || "Bạn chưa ghi nhật ký ca trực hôm nay.",
          tag: "HẠN CA TRỰC",
          tagType: event?.tagType || "warning",
          entityType: "ROUTINE",
          actionUrl: "/routine",
          actionLabel: event?.actionLabel || "Vào ghi nhật ký",
          idempotencyKey: `ALERT_ROUTINE_${todayStr}_${personId}`,
        });
      }
    }
  } catch (error) {
    console.error("syncOperationalAlerts error:", error);
  }
}
