import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { authenticateRequest } from "@/server/auth";
import { jsonError } from "@/server/guard";
import { syncOperationalAlerts } from "@/server/notifications";
import { formatVnDate } from "@/lib/datetime";
import { resolveNotificationDisplay } from "@/lib/notification-display";

function formatRelativeOrDateTime(d: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffMin < 1) return "Vừa xong";
  if (diffMin < 60) return `${diffMin} phút trước`;
  if (diffHour < 24) return `${diffHour} giờ trước`;
  if (diffDay < 7) return `${diffDay} ngày trước`;
  return formatVnDate(d);
}

const SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const lastAlertSyncByPerson = new Map<string, number>();

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return jsonError("Yêu cầu đăng nhập để truy cập hộp thư thông báo", 401);
    }

    if (!user.personId) {
      return jsonError("Tài khoản chưa được liên kết hồ sơ cán bộ", 400);
    }

    // 1. Đồng bộ cảnh báo vận hành theo cooldown 5 phút/người (tránh chạy 5+ query ghi DB mỗi lần đổi trang)
    const nowMs = Date.now();
    const lastSync = lastAlertSyncByPerson.get(user.personId) || 0;
    const forceSync = req.nextUrl.searchParams.get("sync") === "1";
    if (forceSync || nowMs - lastSync >= SYNC_COOLDOWN_MS) {
      lastAlertSyncByPerson.set(user.personId, nowMs);
      if (lastAlertSyncByPerson.size > 500) {
        const cutoff = nowMs - SYNC_COOLDOWN_MS;
        for (const [key, ts] of lastAlertSyncByPerson) {
          if (ts < cutoff) lastAlertSyncByPerson.delete(key);
        }
      }
      await syncOperationalAlerts(user);
    }

    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category"); // all, task, approval, deadline, system
    const isReadParam = searchParams.get("isRead");
    const limit = Math.min(Number(searchParams.get("limit")) || 50, 100);
    const page = Math.max(Number(searchParams.get("page")) || 1, 1);
    const skip = (page - 1) * limit;

    const where: any = {
      recipientId: user.personId,
      isDismissed: false,
    };

    if (category && category !== "all") {
      where.category = category;
    }

    if (isReadParam !== null && isReadParam !== undefined) {
      if (isReadParam === "false" || isReadParam === "0") {
        where.isRead = false;
      } else if (isReadParam === "true" || isReadParam === "1") {
        where.isRead = true;
      }
    }

    const [notifications, totalCount, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: {
          recipientId: user.personId,
          isDismissed: false,
          isRead: false,
        },
      }),
    ]);

    // Thông báo "chờ nghiệm thu" có thể đã cũ sau khi lãnh đạo duyệt/trả lại.
    // Đọc trạng thái nhiệm vụ hiện tại để nhãn/tiêu đề không còn sai.
    const reviewTaskIds = Array.from(
      new Set(
        notifications
          .filter(
            (n) => n.type === "TASK_WAITING_REVIEW" && n.entityType === "TASK" && n.entityId
          )
          .map((n) => n.entityId as string)
      )
    );
    const reviewTasks = reviewTaskIds.length
      ? await prisma.task.findMany({
          where: { id: { in: reviewTaskIds } },
          select: { id: true, code: true, title: true, status: true },
        })
      : [];
    const reviewTaskById = new Map(reviewTasks.map((t) => [t.id, t]));

    // Format theo contract chuẩn của NotificationItem
    const formattedData = notifications.map((n) => {
      const display = resolveNotificationDisplay({
        type: n.type,
        tag: n.tag,
        tagType: n.tagType as "danger" | "primary" | "success" | "warning",
        title: n.title,
        content: n.content,
        actionUrl: n.actionUrl,
        actionLabel: n.actionLabel,
        task: n.entityId ? reviewTaskById.get(n.entityId) : null,
      });
      return {
        id: n.id,
        category: n.category as "task" | "approval" | "deadline" | "system",
        type: n.type,
        title: display.title,
        description: display.content,
        time: formatRelativeOrDateTime(n.createdAt),
        createdAt: n.createdAt.toISOString(),
        isUnread: !n.isRead,
        tag: display.tag,
        tagType: display.tagType,
        taskCode: n.taskCode || undefined,
        actionUrl: display.actionUrl,
        actionLabel: display.actionLabel,
        entityType: n.entityType || undefined,
        entityId: n.entityId || undefined,
      };
    });

    return NextResponse.json({
      success: true,
      data: formattedData,
      unreadCount,
      totalCount,
      page,
      limit,
    });
  } catch (error: any) {
    console.error("Notifications API error:", error);
    return jsonError("Lỗi hệ thống khi tải thông báo: " + error.message, 500);
  }
}
