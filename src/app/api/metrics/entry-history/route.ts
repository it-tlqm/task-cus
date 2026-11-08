import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { authenticateRequest } from "@/server/auth";
import { checkPermission, jsonError } from "@/server/guard";

export const runtime = "nodejs";

const ACTIONS = ["CREATE", "UPDATE", "DELETE", "SUBMIT", "CONFIRM", "NEEDS_FIX", "RECORDED"];

function parseDay(value: string | null, endOfDay = false): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
}

/**
 * GET /api/metrics/entry-history
 * Lịch sử nhập/sửa số liệu giao ban.
 * Quyền: metrics.config hoặc metrics.entry_all (lãnh đạo/quản trị).
 *
 * Query: from, to (YYYY-MM-DD), metricId, action, limit
 */
export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    const canView =
      checkPermission(user, "metrics.config") || checkPermission(user, "metrics.entry_all");
    if (!canView) return jsonError("Bạn không có quyền xem lịch sử nhập số liệu.", 403);

    const { searchParams } = new URL(req.url);
    const from = parseDay(searchParams.get("from"));
    const to = parseDay(searchParams.get("to"), true);
    const metricId = searchParams.get("metricId") || "";
    const action = (searchParams.get("action") || "").toUpperCase();
    const limit = Math.min(500, Math.max(1, Number(searchParams.get("limit") || 200)));

    const entryWhere: {
      metricId?: string;
      entryDate?: { gte?: Date; lte?: Date };
    } = {};
    if (metricId) entryWhere.metricId = metricId;

    const revisionWhere: {
      editedAt?: { gte?: Date; lte?: Date };
      entryId?: { in: string[] };
      action?: string;
    } = {};
    if (from || to) {
      revisionWhere.editedAt = {};
      if (from) revisionWhere.editedAt.gte = from;
      if (to) revisionWhere.editedAt.lte = to;
    }
    if (action && ACTIONS.includes(action)) revisionWhere.action = action;

    // Lọc theo chỉ tiêu: lấy các entry của chỉ tiêu rồi lọc revision theo entryId.
    if (Object.keys(entryWhere).length > 0) {
      const entries = await prisma.metricDailyEntry.findMany({
        where: entryWhere,
        select: { id: true },
        take: 5000,
      });
      const ids = entries.map((entry) => entry.id);
      if (ids.length === 0) {
        return NextResponse.json({ success: true, data: [] });
      }
      revisionWhere.entryId = { in: ids };
    }

    const revisions = await prisma.metricEntryRevision.findMany({
      where: revisionWhere,
      orderBy: { editedAt: "desc" },
      take: limit,
    });

    const revisionEntryIds = Array.from(new Set(revisions.map((row) => row.entryId)));
    const entries = revisionEntryIds.length
      ? await prisma.metricDailyEntry.findMany({
          where: { id: { in: revisionEntryIds } },
          select: {
            id: true,
            metricId: true,
            classificationId: true,
            entryDate: true,
            metric: { select: { code: true, name: true } },
          },
        })
      : [];
    const entryById = new Map(entries.map((entry) => [entry.id, entry]));

    const classificationIds = Array.from(
      new Set(entries.map((entry) => entry.classificationId).filter(Boolean))
    );
    const classifications = classificationIds.length
      ? await prisma.metricClassification.findMany({
          where: { id: { in: classificationIds } },
          select: { id: true, label: true },
        })
      : [];
    const classLabelById = new Map(classifications.map((row) => [row.id, row.label]));

    const editorIds = Array.from(new Set(revisions.map((row) => row.editedById)));
    const editors = editorIds.length
      ? await prisma.person.findMany({
          where: { id: { in: editorIds } },
          select: { id: true, fullName: true, code: true },
        })
      : [];
    const editorById = new Map(editors.map((person) => [person.id, person]));

    const data = revisions.map((row) => {
      const entry = entryById.get(row.entryId);
      const editor = editorById.get(row.editedById);
      return {
        id: row.id,
        entryId: row.entryId,
        action: row.action,
        metricCode: entry?.metric.code || null,
        metricName: entry?.metric.name || null,
        classificationLabel: entry?.classificationId
          ? classLabelById.get(entry.classificationId) || null
          : null,
        entryDate: entry ? entry.entryDate.toISOString().slice(0, 10) : null,
        oldValue: row.oldValue === null || row.oldValue === undefined ? null : Number(row.oldValue),
        newValue: row.newValue === null || row.newValue === undefined ? null : Number(row.newValue),
        oldStatus: row.oldStatus,
        newStatus: row.newStatus,
        reason: row.reason,
        editorId: row.editedById,
        editorName: editor?.fullName || null,
        editorCode: editor?.code || null,
        editedAt: row.editedAt.toISOString(),
      };
    });

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    console.error("GET /api/metrics/entry-history error:", error);
    return jsonError("Lỗi khi tải lịch sử nhập số liệu: " + error.message, 500);
  }
}
