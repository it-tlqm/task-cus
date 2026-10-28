import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/server/auth";
import { jsonError } from "@/server/guard";
import { loadResolvedUiConfig } from "@/server/ui-config";

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    const config = await loadResolvedUiConfig();
    return NextResponse.json(
      { success: true, config },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/ui/config error:", error);
    return jsonError("Lỗi hệ thống khi tải cấu hình giao diện", 500);
  }
}
