import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/server/auth";
import { checkPermission, jsonError } from "@/server/guard";
import type { SessionUser } from "@/server/auth";
import { prisma } from "@/server/db";
import {
  BUSINESS_CONFIG_DOMAINS,
  isBusinessConfigDomain,
  type BusinessConfigDomainId,
} from "@/config/business-config";
import {
  defaultConfig,
  exportBusinessConfig,
  getDraftConfig,
  getPublishedConfig,
  importBusinessConfig,
  listConfigRows,
  publishConfig,
  resetConfig,
  saveDraftConfig,
  type ConfigScope,
} from "@/server/business-config";

function canManage(user: SessionUser): boolean {
  return (
    user.role === "UNIT_LEADER" ||
    user.role === "SYSTEM_ADMIN" ||
    checkPermission(user, "system.config")
  );
}

function parseScope(raw: unknown): ConfigScope | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const value = raw.trim();
  if (value === "GLOBAL") return { type: "GLOBAL" };
  const unitRole = /^UNIT:(.+):ROLE:(.+)$/.exec(value);
  if (unitRole) return { type: "UNIT_ROLE", unitId: unitRole[1], role: unitRole[2] };
  const unit = /^UNIT:(.+)$/.exec(value);
  if (unit) return { type: "UNIT", unitId: unit[1] };
  const role = /^ROLE:(.+)$/.exec(value);
  if (role) return { type: "ROLE", role: role[1] };
  return null;
}

function parseDomain(raw: unknown): BusinessConfigDomainId | null {
  return typeof raw === "string" && isBusinessConfigDomain(raw) ? raw : null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (!canManage(user)) return jsonError("Bạn không có quyền cấu hình nghiệp vụ", 403);

    const { searchParams } = new URL(req.url);

    if (searchParams.get("export") === "1") {
      const domain = parseDomain(searchParams.get("domain"));
      const data = await exportBusinessConfig(domain || undefined);
      return NextResponse.json({ success: true, data });
    }

    const domain = parseDomain(searchParams.get("domain"));
    if (!domain) {
      return NextResponse.json({
        success: true,
        domains: BUSINESS_CONFIG_DOMAINS,
      });
    }

    const scope = parseScope(searchParams.get("scope") || "GLOBAL");
    if (!scope) return jsonError("Phạm vi cấu hình không hợp lệ", 400);

    const [draft, published, rows] = await Promise.all([
      getDraftConfig(domain, scope),
      getPublishedConfig(domain, scope),
      listConfigRows(domain),
    ]);

    return NextResponse.json({
      success: true,
      domain,
      scope: searchParams.get("scope") || "GLOBAL",
      defaultConfig: defaultConfig(domain),
      draft,
      published,
      rows,
      domains: BUSINESS_CONFIG_DOMAINS,
    });
  } catch (error: any) {
    console.error("GET /api/admin/config error:", error);
    return jsonError(error.message || "Lỗi hệ thống khi tải cấu hình nghiệp vụ", 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (!canManage(user)) return jsonError("Bạn không có quyền cấu hình nghiệp vụ", 403);

    const body = await req.json().catch(() => null);
    const domain = parseDomain(body?.domain);
    const scope = parseScope(body?.scope);
    if (!domain) return jsonError("Loại cấu hình không hợp lệ", 400);
    if (!scope) return jsonError("Phạm vi cấu hình không hợp lệ", 400);

    await validateScope(scope);

    const data = await saveDraftConfig(domain, scope, body?.data, user);
    return NextResponse.json({ success: true, draft: data });
  } catch (error: any) {
    console.error("PUT /api/admin/config error:", error);
    return jsonError(error.message || "Lỗi hệ thống khi lưu cấu hình nghiệp vụ", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    if (!canManage(user)) return jsonError("Bạn không có quyền cấu hình nghiệp vụ", 403);

    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === "publish") {
      const domain = parseDomain(body?.domain);
      const scope = parseScope(body?.scope);
      if (!domain || !scope) return jsonError("Thiếu loại cấu hình hoặc phạm vi", 400);
      await validateScope(scope);
      const data = await publishConfig(domain, scope, user);
      return NextResponse.json({ success: true, published: data });
    }

    if (action === "reset") {
      const domain = parseDomain(body?.domain);
      const scope = parseScope(body?.scope);
      if (!domain || !scope) return jsonError("Thiếu loại cấu hình hoặc phạm vi", 400);
      await resetConfig(domain, scope, user);
      return NextResponse.json({ success: true });
    }

    if (action === "import") {
      const result = await importBusinessConfig(body?.data, user, {
        publish: body?.publish === true,
      });
      return NextResponse.json({ success: true, ...result });
    }

    return jsonError("Hành động không hợp lệ", 400);
  } catch (error: any) {
    console.error("POST /api/admin/config error:", error);
    return jsonError(error.message || "Lỗi hệ thống khi xử lý cấu hình nghiệp vụ", 500);
  }
}

async function validateScope(scope: ConfigScope): Promise<void> {
  if (scope.type === "UNIT" || scope.type === "UNIT_ROLE") {
    const unit = await prisma.orgUnit.findUnique({
      where: { id: scope.unitId },
      select: { id: true },
    });
    if (!unit) throw new Error("Đơn vị không tồn tại");
  }
  if (scope.type === "ROLE" || scope.type === "UNIT_ROLE") {
    const role = await prisma.role.findUnique({
      where: { code: scope.role },
      select: { code: true },
    });
    if (!role) throw new Error("Vai trò không tồn tại");
  }
}
