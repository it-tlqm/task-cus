import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/server/auth";
import { jsonError } from "@/server/guard";
import { getBusinessConfig } from "@/server/business-config";
import { getStorageProvider, StorageConfigError } from "@/server/storage";
import type { ReportTemplatesConfig } from "@/config/business-config";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);

    const { id } = await params;
    const config = await getBusinessConfig<ReportTemplatesConfig>("reportTemplates");
    const template = config.templates.find((item) => item.id === id);
    if (!template || !template.fileKey) return jsonError("Không tìm thấy file mẫu", 404);

    const buffer = await getStorageProvider().download(template.fileKey);
    if (!buffer) return jsonError("File mẫu không còn trong kho lưu trữ", 404);

    const mime =
      template.fileType === "XLSX"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    return new NextResponse(buffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(template.fileName || "mau-bao-cao")}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: any) {
    console.error("GET report template file error:", error);
    if (error instanceof StorageConfigError) return jsonError(error.message, 503);
    return jsonError("Lỗi hệ thống khi tải file mẫu", 500);
  }
}
