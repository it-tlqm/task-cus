"use client";

import { useEffect, useState } from "react";

export interface ClientSessionUser {
  id: string;
  personId: string;
  username: string;
  fullName: string;
  personCode?: string;
  role: string;
  positionTitle?: string;
  unitId?: string;
  unitName?: string;
  scopeType?: string;
  permissions: string[];
}

// Quyền kỹ thuật của SYSTEM_ADMIN (soi gương guard.ts — chỉ để hiển thị, backend vẫn chặn thật)
const SYSTEM_ADMIN_TECH = [
  "org.manage",
  "catalog.manage",
  "audit.view",
  "system.config",
  "form.manage",
  "users.manage",
];

let cachedUser: ClientSessionUser | null | undefined;
let cachedAt = 0;
let inflight: Promise<ClientSessionUser | null> | null = null;
let revalidateInflight: Promise<ClientSessionUser | null> | null = null;
const REVALIDATE_COOLDOWN_MS = 15_000;

function sessionSignature(u: ClientSessionUser | null | undefined): string {
  if (!u) return "__null__";
  const perms = Array.isArray(u.permissions) ? [...u.permissions].sort().join(",") : "";
  return `${u.id}::${u.role}::${u.unitId || ""}::${perms}`;
}

/** Xóa cache quyền client — BẮT BUỘC gọi sau đăng nhập/đăng xuất/đổi tài khoản cùng tab. */
export function clearPermissionsCache() {
  cachedUser = undefined;
  cachedAt = 0;
  inflight = null;
  revalidateInflight = null;
}

/** Nạp lại quyền từ server, bỏ qua cache (dùng sau khi đổi vai trò mà không reload). */
export function refreshPermissions(): Promise<ClientSessionUser | null> {
  clearPermissionsCache();
  return loadMe();
}

/** Tái xác thực nền có gom request + cooldown 15s (chống bão /api/auth/me khi chuyển trang). */
function revalidateInBackground(onUpdate: (u: ClientSessionUser | null) => void) {
  if (Date.now() - cachedAt < REVALIDATE_COOLDOWN_MS) return;
  if (!revalidateInflight) {
    const prevSig = sessionSignature(cachedUser);
    revalidateInflight = fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const fresh: ClientSessionUser | null = json?.user || null;
        cachedUser = fresh;
        cachedAt = Date.now();
        if (prevSig !== sessionSignature(fresh)) {
          onUpdate(fresh);
        }
        return fresh;
      })
      .catch(() => cachedUser ?? null)
      .finally(() => {
        revalidateInflight = null;
      });
  } else {
    const prevSig = sessionSignature(cachedUser);
    revalidateInflight.then((fresh) => {
      if (prevSig !== sessionSignature(fresh)) onUpdate(fresh);
    });
  }
}

function loadMe(): Promise<ClientSessionUser | null> {
  if (cachedUser !== undefined) return Promise.resolve(cachedUser);
  if (!inflight) {
    const p: Promise<ClientSessionUser | null> = fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const u: ClientSessionUser | null = json?.user || null;
        cachedUser = u;
        cachedAt = Date.now();
        return u;
      })
      .catch(() => {
        cachedUser = null;
        cachedAt = Date.now();
        const n: ClientSessionUser | null = null;
        return n;
      });
    inflight = p;
    p.finally(() => {
      inflight = null;
    });
  }
  return inflight as Promise<ClientSessionUser | null>;
}

export function canDo(user: ClientSessionUser | null, permission: string): boolean {
  if (!user) return false;
  if (user.role === "UNIT_LEADER") {
    if (permission === "system.config") {
      return Array.isArray(user.permissions) && user.permissions.includes("system.config");
    }
    return true;
  }
  if (user.role === "SYSTEM_ADMIN") {
    return (
      SYSTEM_ADMIN_TECH.includes(permission) ||
      (Array.isArray(user.permissions) && user.permissions.includes(permission))
    );
  }
  return Array.isArray(user.permissions) && user.permissions.includes(permission);
}

/**
 * Hook quyền hiển thị (display-only): ẩn menu/nút mà tài khoản không được dùng,
 * thay vì hiện ra rồi chặn 403 khi bấm. Backend vẫn là chốt chặn cuối cùng.
 */
export function usePermissions() {
  const [user, setUser] = useState<ClientSessionUser | null | undefined>(cachedUser);
  const [loading, setLoading] = useState(cachedUser === undefined);

  useEffect(() => {
    let cancelled = false;
    // Paint nhanh từ cache rồi tái xác thực nền: tránh kẹt quyền của tài khoản cũ sau khi đổi login cùng tab
    loadMe().then((u) => {
      if (cancelled) return;
      setUser(u);
      setLoading(false);
    });
    revalidateInBackground((fresh) => {
      if (cancelled) return;
      setUser(fresh);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const role = user?.role || "";
  const can = (permission: string) => canDo(user || null, permission);
  const isUnitLeader = role === "UNIT_LEADER";
  const isDeptLeader = role === "DEPARTMENT_LEADER";
  const canApprove = isUnitLeader || isDeptLeader;
  const canAssign = isUnitLeader || isDeptLeader || can("tasks.assign");
  const canExport = isUnitLeader || isDeptLeader || can("reports.export");
  const canLock = isUnitLeader || can("plans.approve") || can("reports.export");
  const canManageOrg =
    can("org.manage") || can("users.manage") || isUnitLeader || role === "SYSTEM_ADMIN";
  const canManageCatalog = can("catalog.manage");
  const canAudit = can("audit.view");
  const showAdminMenu = isUnitLeader || role === "SYSTEM_ADMIN";

  return {
    user: user || null,
    loading,
    can,
    isUnitLeader,
    isDeptLeader,
    canApprove,
    canAssign,
    canExport,
    canLock,
    canManageOrg,
    canManageCatalog,
    canAudit,
    showAdminMenu,
  };
}
