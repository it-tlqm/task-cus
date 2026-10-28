import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/server/auth";
import { jsonError } from "@/server/guard";
import { isBusinessConfigDomain } from "@/config/business-config";
import { getBusinessConfig } from "@/server/business-config";

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);

    const { searchParams } = new URL(req.url);
    const domain = searchParams.get("domain") || "";
    if (!isBusinessConfigDomain(domain)) return jsonError("Loại cấu hình không hợp lệ", 400);

    const config = await getBusinessConfig(domain, {
      unitId: user.unitId || null,
      role: user.role || null,
    });

    return NextResponse.json(
      { success: true, domain, config },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/business-config error:", error);
    return jsonError("Lỗi hệ thống khi tải cấu hình nghiệp vụ", 500);
  }
}
