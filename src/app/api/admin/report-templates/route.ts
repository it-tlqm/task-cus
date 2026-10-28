import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/server/auth";
import { jsonError } from "@/server/guard";
import { canManageUiConfig } from "@/server/ui-config";
import {
  getPublishedConfig,
  publishConfig,
  saveDraftConfig,
  type ConfigScope,
} from "@/server/business-config";
import { getStorageProvider, StorageConfigError } from "@/server/storage";
import type { ReportTemplateEntry, ReportTemplatesConfig } from "@/config/business-config";

export const runtime = "nodejs";

const GLOBAL_SCOPE: ConfigScope = { type: "GLOBAL" };

async function loadTemplates(): Promise<ReportTemplatesConfig> {
  const current = (await getPublishedConfig("reportTemplates", GLOBAL_SCOPE)) as
    | ReportTemplatesConfig
    | null;
  return current && Array.isArray(current.templates) ? current : { templates: [] };
}

async function persistTemplates(
  templates: ReportTemplateEntry[],
  user: Awaited<ReturnType<typeof authenticateRequest>>
): Promise<void> {
  if (!user) throw new Error("Yêu cầu đăng nhập");
  const next = { templates };
  await saveDraftConfig("reportTemplates", GLOBAL_SCOPE, next, user);
  await publishConfig("reportTemplates", GLOBAL_SCOPE, user);
}

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (!canManageUiConfig(user)) return jsonError("Bạn không có quyền quản lý mẫu báo cáo", 403);

    const config = await loadTemplates();
    return NextResponse.json({ success: true, templates: config.templates });
  } catch (error: any) {
    console.error("GET /api/admin/report-templates error:", error);
    return jsonError("Lỗi hệ thống khi tải kho mẫu báo cáo", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (!canManageUiConfig(user)) return jsonError("Bạn không có quyền quản lý mẫu báo cáo", 403);

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return jsonError("Vui lòng chọn file mẫu .docx hoặc .xlsx", 400);
      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".docx") && !lower.endsWith(".xlsx")) {
        return jsonError("Chỉ nhận file .docx hoặc .xlsx", 400);
      }
      if (file.size > 20 * 1024 * 1024) return jsonError("File mẫu tối đa 20MB", 400);

      const name = String(form.get("name") || file.name.replace(/\.[^.]+$/, "")).slice(0, 160);
      const reportTypeRaw = String(form.get("reportType") || "BRIEFING");
      const reportType =
        reportTypeRaw === "MONTHLY" || reportTypeRaw === "EVALUATION" || reportTypeRaw === "OTHER"
          ? reportTypeRaw
          : "BRIEFING";
      const fileType = lower.endsWith(".xlsx") ? "XLSX" : "DOCX";
      const version = Math.max(1, Math.min(999, Number(form.get("version")) || 1));

      const storage = getStorageProvider();
      await storage.assertReady?.();
      const buffer = Buffer.from(await file.arrayBuffer());
      const uploaded = await storage.upload(
        buffer,
        file.name,
        file.type || "application/octet-stream",
        "report-templates"
      );

      const current = await loadTemplates();
      const templates = current.templates.filter((item) => item.id);
      const entry: ReportTemplateEntry = {
        id: crypto.randomUUID(),
        name,
        fileType,
        reportType,
        version,
        active: !templates.some((item) => item.reportType === reportType && item.active),
        fileKey: uploaded.key,
        fileName: file.name,
        uploadedAt: new Date().toISOString(),
        uploadedBy: user.fullName,
      };
      templates.push(entry);
      if (entry.active) {
        for (const item of templates) {
          if (item.id !== entry.id && item.reportType === reportType) item.active = false;
        }
      }
      await persistTemplates(templates, user);
      return NextResponse.json({ success: true, template: entry });
    }

    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    const current = await loadTemplates();
    let templates = [...current.templates];

    if (action === "activate") {
      const id = String(body?.id || "");
      const target = templates.find((item) => item.id === id);
      if (!target) return jsonError("Không tìm thấy mẫu báo cáo", 404);
      templates = templates.map((item) =>
        item.reportType === target.reportType ? { ...item, active: item.id === id } : item
      );
      await persistTemplates(templates, user);
      return NextResponse.json({ success: true });
    }

    if (action === "delete") {
      const id = String(body?.id || "");
      const target = templates.find((item) => item.id === id);
      if (!target) return jsonError("Không tìm thấy mẫu báo cáo", 404);
      templates = templates.filter((item) => item.id !== id);
      if (target.fileKey) {
        try {
          await getStorageProvider().delete(target.fileKey);
        } catch {
          // Không chặn xóa metadata nếu file đã mất.
        }
      }
      await persistTemplates(templates, user);
      return NextResponse.json({ success: true });
    }

    return jsonError("Hành động không hợp lệ", 400);
  } catch (error: any) {
    console.error("POST /api/admin/report-templates error:", error);
    if (error instanceof StorageConfigError) return jsonError(error.message, 503);
    return jsonError(error.message || "Lỗi hệ thống khi cập nhật mẫu báo cáo", 500);
  }
}
