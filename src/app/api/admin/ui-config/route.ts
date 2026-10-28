import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/server/auth";
import { jsonError } from "@/server/guard";
import {
  canManageUiConfig,
  loadResolvedUiConfig,
  loadUiConfigOverrides,
  resetUiConfig,
  saveUiConfigOverrides,
} from "@/server/ui-config";

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (!canManageUiConfig(user)) return jsonError("Bạn không có quyền cấu hình giao diện", 403);

    const [overrides, resolved] = await Promise.all([
      loadUiConfigOverrides(),
      loadResolvedUiConfig(),
    ]);

    return NextResponse.json(
      { success: true, overrides, resolved },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/admin/ui-config error:", error);
    return jsonError("Lỗi hệ thống khi tải cấu hình giao diện", 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (!canManageUiConfig(user)) return jsonError("Bạn không có quyền cấu hình giao diện", 403);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return jsonError("Dữ liệu cấu hình không hợp lệ", 400);

    const result = await saveUiConfigOverrides(body.overrides, user);
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    console.error("PUT /api/admin/ui-config error:", error);
    return jsonError("Lỗi hệ thống khi lưu cấu hình giao diện", 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (!canManageUiConfig(user)) return jsonError("Bạn không có quyền cấu hình giao diện", 403);

    const resolved = await resetUiConfig(user);
    return NextResponse.json({ success: true, overrides: { version: 1 }, resolved });
  } catch (error: any) {
    console.error("DELETE /api/admin/ui-config error:", error);
    return jsonError("Lỗi hệ thống khi khôi phục cấu hình giao diện", 500);
  }
}
