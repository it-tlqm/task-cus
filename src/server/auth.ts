import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { createHash, timingSafeEqual } from "node:crypto";
import { prisma } from "./db";
import { NextRequest } from "next/server";

/** Tạo dấu vân tay ngắn từ passwordHash để vô hiệu ngay JWT cũ khi đổi/reset mật khẩu (không cần cột DB mới). */
export function passwordFingerprint(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

function safeEqualText(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

const JWT_FALLBACK_SECRET = "talung_cus_work_demo_jwt_secret_2026";

function requireJwtSecret(): string {
  const configured = process.env.JWT_SECRET;
  if (!configured && process.env.NODE_ENV === "production") {
    throw new Error("SECURITY: JWT_SECRET chưa được cấu hình trong môi trường production");
  }
  if (!configured) {
    console.warn("[auth] JWT_SECRET chưa cấu hình — dùng secret demo, CHỈ cho môi trường phát triển");
  }
  return configured || JWT_FALLBACK_SECRET;
}

export interface SessionUser {
  id: string; // accountId
  personId: string;
  username: string;
  fullName: string;
  personCode?: string;
  positionTitle?: string;
  unitId?: string;
  unitName?: string;
  role: string;
  scopeType: "OWN" | "ASSIGNED" | "DEPARTMENT" | "SUBTREE" | "ORGANIZATION";
  scopeUnitId?: string | null;
  permissions: string[];
  /** Tài khoản còn phải đổi mật khẩu (tài khoản quản trị khởi tạo / sau reset) — buộc đổi ở lần đăng nhập kế tiếp. */
  mustChangePassword?: boolean;
  /** Dấu vân tay ngắn của passwordHash lúc phát hành token (chống tái sử dụng JWT sau đổi/reset mật khẩu). */
  pwdSig?: string;
}

export async function hashPassword(plain: string): Promise<string> {
  return await bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return await bcrypt.compare(plain, hash);
}

export function signToken(user: SessionUser, remember: boolean = true): string {
  return jwt.sign(user, requireJwtSecret(), { expiresIn: remember ? "7d" : "8h" });
}

export function verifyToken(token: string): (SessionUser & { iat?: number }) | null {
  try {
    return jwt.verify(token, requireJwtSecret()) as SessionUser & { iat?: number };
  } catch {
    return null;
  }
}

/** Thứ tự ưu tiên vai trò (cao = quyền rộng hơn). */
export const ROLE_PRIORITY: Record<string, number> = {
  SYSTEM_ADMIN: 4,
  UNIT_LEADER: 3,
  DEPARTMENT_LEADER: 2,
  STAFF: 1,
};

/** Thứ tự ưu tiên phạm vi (rộng hơn = quyền nhiều hơn). */
const SCOPE_WIDTH: Record<string, number> = {
  ORGANIZATION: 4,
  SUBTREE: 3,
  DEPARTMENT: 2,
  ASSIGNED: 1,
  OWN: 0,
};

/**
 * Chọn grant chính (vai trò + phạm vi) theo phạm vi RỘNG NHẤT — tất định,
 * không phụ thuộc thứ tự hàng trả về của CSDL.
 * Dùng chung cho cả lúc đăng nhập và mỗi lần gọi API, để vai trò mà người dùng
 * thấy trên giao diện LUÔN khớp với vai trò dùng để kiểm tra quyền.
 */
export function pickPrimaryGrant<T extends { role: { code: string }; scopeType: string }>(
  grants: T[]
): T | undefined {
  return [...grants].sort((a, b) => {
    const byRole = (ROLE_PRIORITY[b.role.code] || 0) - (ROLE_PRIORITY[a.role.code] || 0);
    if (byRole !== 0) return byRole;
    return (SCOPE_WIDTH[b.scopeType] ?? 0) - (SCOPE_WIDTH[a.scopeType] ?? 0);
  })[0];
}

export async function authenticateRequest(req: NextRequest): Promise<SessionUser | null> {
  let token: string | undefined;

  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    token = authHeader.substring(7);
  } else {
    token = req.cookies.get("token")?.value;
  }

  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded) return null;

  // Đọc thẳng PostgreSQL MỖI request — không cache kết quả xác thực.
  // Trước đây kết quả được giữ 60 giây trong bộ nhớ nên tài khoản bị vô hiệu hóa,
  // grant bị thu hồi hoặc cán bộ bị điều chuyển vẫn giữ quyền cũ tới hết TTL.
  // Hiệu năng: ~37 tài khoản, truy vấn account theo khóa chính (đã có index);
  // theo dõi p95 sau deploy. Nếu p95 tăng bất thường mới cân nhắc cache ngắn
  // CÓ invalidation, tuyệt đối không quay lại TTL 60 giây mặc định.
  // Kiểm tra thời gian thực trong PostgreSQL:
  // 1. Tài khoản và Cán bộ phải ở trạng thái ACTIVE (thu hồi token ngay nếu bị vô hiệu hóa)
  // 2. Đồng bộ phân công đơn vị và phạm vi quyền hiện hành để triệt tiêu lỗ hổng dùng token cũ truy cập đơn vị cũ sau khi điều chuyển
  const now = new Date();
  const account = await prisma.account.findUnique({
    where: { id: decoded.id },
    include: {
      person: {
        include: {
          assignments: {
            where: {
              isPrimary: true,
              effectiveFrom: { lte: now },
              OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
            },
            include: { unit: true, position: true },
            take: 1,
          },
        },
      },
      roleGrants: {
        where: {
          validFrom: { lte: now },
          OR: [{ validTo: null }, { validTo: { gte: now } }],
        },
        include: {
          role: {
            include: {
              rolePermissions: { include: { permission: true } },
            },
          },
          scopeUnit: true,
        },
      },
    },
  });

  if (!account || account.status !== "ACTIVE" || account.person?.status !== "ACTIVE") {
    return null;
  }

  // Thu hồi phiên tức thì sau đổi/reset mật khẩu (không cần thêm cột DB):
  // - Token mới mang `pwdSig`: bắt buộc khớp hash mật khẩu hiện tại.
  // - Token cũ (chưa có `pwdSig`): từ chối nếu tài khoản đã cập nhật sau thời điểm cấp token.
  const currentPwdSig = passwordFingerprint(account.passwordHash);
  if (decoded.pwdSig) {
    if (!safeEqualText(decoded.pwdSig, currentPwdSig)) {
      return null;
    }
  } else if (typeof decoded.iat === "number" && account.updatedAt.getTime() > decoded.iat * 1000 + 2000) {
    return null;
  }

  // Bắt buộc đổi mật khẩu theo trạng thái THỰC trong DB (chặn lách bằng JWT cũ không có claim).
  const mustChangeNow = !!account.mustChangePassword;
  const reqPath = req.nextUrl?.pathname || "";
  if (
    mustChangeNow &&
    reqPath.startsWith("/api/") &&
    !reqPath.startsWith("/api/auth/change-password") &&
    !reqPath.startsWith("/api/auth/logout") &&
    !reqPath.startsWith("/api/auth/me")
  ) {
    return null;
  }

  const primaryAssignment = account.person.assignments[0];
  // Vai trò chính = grant đang hiệu lực có phạm vi rộng nhất (tất định) —
  // DÙNG CHUNG với lúc đăng nhập để giao diện và kiểm tra quyền không lệch nhau.
  const primaryGrant = pickPrimaryGrant(account.roleGrants);

  const permissions = new Set<string>();
  for (const grant of account.roleGrants) {
    for (const rp of grant.role.rolePermissions) {
      permissions.add(rp.permission.code);
    }
  }

  // Luôn trả về SessionUser được cập nhật theo cơ sở dữ liệu thực tế tại thời điểm gọi API:
  // Ngay sau khi điều chuyển, unitId và scopeUnitId lập tức trỏ về đơn vị mới!
  // TUYỆT ĐỐI không fallback các trường phân quyền từ JWT: grant/tài khoản bị thu hồi
  // phải mất hiệu lực ngay, kể cả khi đó là grant cuối cùng. Chỉ giữ các trường
  // định danh bất biến (id, personId, username, fullName, personCode, mustChangePassword)
  // từ token/session đã xác thực.
  const sessionUser: SessionUser = {
    id: decoded.id,
    personId: decoded.personId,
    username: decoded.username,
    fullName: decoded.fullName,
    personCode: decoded.personCode,
    mustChangePassword: mustChangeNow,
    unitId: primaryAssignment?.unitId,
    unitName: primaryAssignment?.unit?.name,
    positionTitle: primaryAssignment?.position?.title || "Cán bộ công chức",
    role: primaryGrant?.role.code || "STAFF",
    scopeType: (primaryGrant?.scopeType as SessionUser["scopeType"]) || "DEPARTMENT",
    scopeUnitId: primaryGrant?.scopeUnitId,
    permissions: Array.from(permissions),
  };

  return sessionUser;
}

export async function getAccountWithPermissions(username: string) {
  const now = new Date();
  const account = await prisma.account.findUnique({
    where: { username },
    include: {
      person: {
        include: {
          assignments: {
            where: {
              isPrimary: true,
              effectiveFrom: { lte: now },
              OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
            },
            include: { unit: true, position: true },
            take: 1,
          },
        },
      },
      roleGrants: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
          scopeUnit: true,
        },
      },
    },
  });

  if (!account) return null;

  const primaryAssignment = account.person.assignments[0];

  // V3 — Role hết hạn phải MẤT hiệu lực: chỉ tính các grant đang có hiệu lực
  // (validFrom <= now <= validTo hoặc validTo = null). Trước đây mọi grant
  // đều được cộng quyền kể cả grant đã quá hạn.
  const activeGrants = account.roleGrants.filter(
    (g) => g.validFrom <= now && (!g.validTo || g.validTo >= now)
  );

  // Vai trò chính = vai trò đang hiệu lực có phạm vi rộng nhất (xác định tất định,
  // không phụ thuộc thứ tự trả về của CSDL).
  const primaryGrant = pickPrimaryGrant(activeGrants);

  const permissions = new Set<string>();
  for (const grant of activeGrants) {
    for (const rp of grant.role.rolePermissions) {
      permissions.add(rp.permission.code);
    }
  }

  return {
    id: account.id,
    personId: account.person.id,
    username: account.username,
    fullName: account.person.fullName,
    personCode: account.person.code,
    positionTitle: primaryAssignment?.position?.title || "Cán bộ công chức",
    unitId: primaryAssignment?.unitId,
    unitName: primaryAssignment?.unit?.name,
    role: primaryGrant?.role.code || "STAFF",
    scopeType: (primaryGrant?.scopeType as SessionUser["scopeType"]) || "DEPARTMENT",
    scopeUnitId: primaryGrant?.scopeUnitId,
    permissions: Array.from(permissions),
    passwordHash: account.passwordHash,
    status: account.status,
    personStatus: account.person.status,
    mustChangePassword: account.mustChangePassword,
  };
}

export const getCurrentSession = authenticateRequest;

