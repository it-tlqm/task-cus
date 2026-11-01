"use client";

import { V5Icon } from "@/components/v5/ui/lucide-icon";

/**
 * /admin/permissions — Trung tâm cấu hình phân quyền (V3, Giai đoạn 1)
 * A. Tài khoản · B. Vai trò & quyền · C. Phạm vi quản lý · D. Cấp & thu hồi · E. Nhật ký
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/Toast";

type Tab = "accounts" | "roles" | "scope" | "grant" | "audit";

interface Grant {
  id: string;
  roleCode: string;
  roleName: string;
  scopeType: string;
  scopeUnit: { id: string; code: string; name: string } | null;
  validFrom: string;
  validTo: string | null;
  active: boolean;
}
interface AccountRow {
  id: string;
  username: string;
  status: string;
  personId: string;
  personCode: string;
  fullName: string;
  personStatus: string;
  unit: { id: string; code: string; name: string } | null;
  grants: Grant[];
}
interface RoleRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  accountCount: number;
}
interface PermRow {
  id: string;
  code: string;
  name: string;
  module: string;
  description: string | null;
}
interface Payload {
  roles: RoleRow[];
  permissions: PermRow[];
  accounts: AccountRow[];
  units: { id: string; code: string; name: string; parentId: string | null; staffCount: number }[];
  supervision: {
    id: string;
    manager: string;
    managerName: string;
    subordinate: string;
    subordinateName: string;
    status: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    active: boolean;
  }[];
  audit: {
    id: string;
    action: string;
    actorId: string | null;
    timestamp: string;
    resourceId: string | null;
    newData: any;
    oldData: any;
  }[];
  sensitiveRolesLocked: string[];
  canGrantSystemAdmin: boolean;
  myRole: string;
}

/** Ma trận thao tác — dựng từ đúng mã quyền đang có trong hệ thống. */
const OP_MATRIX: { op: string; codes: string[] }[] = [
  { op: "Xem", codes: ["plans.view", "reports.view"] },
  { op: "Tạo", codes: ["plans.create", "catalog.manage"] },
  { op: "Sửa", codes: ["tasks.update_own"] },
  { op: "Xoá", codes: [] },
  { op: "Gửi", codes: ["tasks.assign"] },
  { op: "Xác nhận", codes: ["plans.approve"] },
  { op: "Xuất báo cáo", codes: ["reports.export"] },
  { op: "Quản trị", codes: ["org.manage", "audit.view", "system.config"] },
];

const SCOPE_LABEL: Record<string, string> = {
  OWN: "Cá nhân",
  ASSIGNED: "Được phân công",
  DEPARTMENT: "Bộ phận",
  SUBTREE: "Toàn bộ đơn vị con",
  ORGANIZATION: "Toàn tổ chức",
};

function fmtDate(v?: string | null) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);
}

export default function AdminPermissionsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("accounts");
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  // Ma trận quyền vai trò: bản nháp theo mã vai trò, chỉ SYSTEM_ADMIN sửa được
  const [draftPerms, setDraftPerms] = useState<Record<string, string[]>>({});
  const [savingRole, setSavingRole] = useState<string | null>(null);
  const canEditMatrix = data?.myRole === "SYSTEM_ADMIN";

  // form cấp quyền
  const [gAccount, setGAccount] = useState("");
  const [gRole, setGRole] = useState("STAFF");
  const [gScope, setGScope] = useState("DEPARTMENT");
  const [gUnit, setGUnit] = useState("");
  const [gFrom, setGFrom] = useState("");
  const [gTo, setGTo] = useState("");
  const [gReason, setGReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/permissions");
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Không tải được cấu hình phân quyền.");
        return;
      }
      setData(json.data);
    } catch {
      toast.error("Không tải được cấu hình phân quyền.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    if (!s) return data.accounts;
    return data.accounts.filter((a) =>
      [a.username, a.fullName, a.personCode, a.unit?.name, a.unit?.code]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(s))
    );
  }, [data, q]);

  const rolePerms = (role: RoleRow) => draftPerms[role.code] ?? role.permissions;

  const togglePermission = (role: RoleRow, code: string) => {
    if (!canEditMatrix || role.code === "SYSTEM_ADMIN") return;
    setDraftPerms((prev) => {
      const current = prev[role.code] ?? role.permissions;
      const next = current.includes(code)
        ? current.filter((c) => c !== code)
        : [...current, code];
      return { ...prev, [role.code]: next };
    });
  };

  const resetRole = (role: RoleRow) => {
    setDraftPerms((prev) => {
      const next = { ...prev };
      delete next[role.code];
      return next;
    });
  };

  const saveRolePermissions = async (role: RoleRow) => {
    if (!canEditMatrix || savingRole) return;
    const codes = rolePerms(role);
    setSavingRole(role.code);
    try {
      const res = await fetch("/api/admin/permissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleCode: role.code, permissionCodes: codes }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không lưu được ma trận quyền.");
      const saved: string[] = json.data?.permissions || codes;
      setData((prev) =>
        prev
          ? {
              ...prev,
              roles: prev.roles.map((r) =>
                r.code === role.code ? { ...r, permissions: saved } : r
              ),
            }
          : prev
      );
      resetRole(role);
      toast.success(`Đã lưu quyền cho vai trò ${role.name}.`);
    } catch (err: any) {
      toast.error(err.message || "Không lưu được ma trận quyền.");
    } finally {
      setSavingRole(null);
    }
  };

  const grant = async () => {
    if (!gAccount) {
      toast.error("Vui lòng chọn tài khoản cần cấp vai trò.");
      return;
    }
    const sensitive = gRole === "SYSTEM_ADMIN";
    if (sensitive && !data?.canGrantSystemAdmin) {
      toast.error("Chỉ Quản trị hệ thống hiện hữu mới được cấp vai trò này.");
      return;
    }
    if (sensitive && gReason.trim().length < 10) {
      toast.error("Cấp Quản trị hệ thống phải có lý do tối thiểu 10 ký tự.");
      return;
    }
    if (
      sensitive &&
      !window.confirm(
        "Cấp vai trò Quản trị hệ thống? Thao tác này được ghi nhật ký và không thể tự thu hồi."
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: gAccount,
          roleCode: gRole,
          scopeType: gScope,
          scopeUnitId: gUnit || null,
          validFrom: gFrom || undefined,
          validTo: gTo || undefined,
          reason: gReason,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Không cấp được vai trò.");
        return;
      }
      toast.success("Đã cấp vai trò và ghi nhật ký.");
      setGReason("");
      await load();
    } catch {
      toast.error("Không cấp được vai trò.");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (grant: Grant) => {
    let reason = "";
    if (grant.roleCode === "SYSTEM_ADMIN") {
      if (!data?.canGrantSystemAdmin) {
        toast.error("Chỉ Quản trị hệ thống hiện hữu mới được thu hồi vai trò này.");
        return;
      }
      const input = window.prompt("Lý do thu hồi Quản trị hệ thống (bắt buộc):");
      if (!input?.trim()) {
        toast.error("Thu hồi Quản trị hệ thống phải có lý do.");
        return;
      }
      reason = input.trim();
    }
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/permissions?grantId=${grant.id}&reason=${encodeURIComponent(reason)}`,
        { method: "DELETE" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Không thu hồi được vai trò.");
        return;
      }
      toast.success("Đã thu hồi vai trò.");
      await load();
    } catch {
      toast.error("Không thu hồi được vai trò.");
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "accounts", label: "Tài khoản" },
    { id: "roles", label: "Vai trò & quyền" },
    { id: "scope", label: "Phạm vi quản lý" },
    { id: "grant", label: "Cấp & thu hồi" },
    { id: "audit", label: "Nhật ký phân quyền" },
  ];

  return (
    <main className="space-y-3 pb-4">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-v5-ink">Phân quyền</h1>
          <span className="rounded border border-v5-line bg-v5-surface px-2 py-0.5 text-[11px] font-semibold text-v5-muted">Quản trị</span>
        </div>
        <p className="mt-1 text-sm text-v5-muted">
          Vai trò, quyền theo chức năng, phạm vi quản lý và nhật ký thay đổi.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-v5-line bg-v5-surface p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`perm-tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              tab === t.id
                ? "bg-v5-accent text-white shadow-sm"
                : "text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-v5-line bg-v5-surface p-6 text-sm text-v5-muted">
          Đang tải cấu hình phân quyền…
        </div>
      ) : !data ? (
        <div className="rounded-xl border border-v5-danger/30 bg-v5-danger-soft p-6 text-sm text-v5-danger">
          Không tải được dữ liệu phân quyền. Bạn có thể không có quyền xem mục này.
        </div>
      ) : (
        <>
          {/* ---------------- A. Tài khoản ---------------- */}
          {tab === "accounts" && (
            <section className="space-y-3">
              <input
                data-testid="perm-search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tìm theo tên đăng nhập, họ tên, mã cán bộ hoặc bộ phận…"
                className="w-full max-w-md rounded-lg border border-v5-line bg-v5-surface px-3 py-2 text-sm"
              />
              <div className="overflow-x-auto rounded-xl border border-v5-line bg-v5-surface">
                <table className="w-full text-xs">
                  <thead className="bg-v5-bg text-v5-muted">
                    <tr>
                      {["Tài khoản", "Cán bộ", "Bộ phận", "Vai trò & phạm vi", "Hiệu lực", "Trạng thái"].map((h) => (
                        <th key={h} className="text-left px-3 py-2 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((a) => (
                      <tr key={a.id} data-testid={`perm-account-${a.username}`} className="border-t border-v5-line">
                        <td className="px-3 py-2 font-semibold text-v5-ink">{a.username}</td>
                        <td className="px-3 py-2 text-v5-ink">
                          {a.fullName} <span className="text-v5-muted">({a.personCode})</span>
                        </td>
                        <td className="px-3 py-2 text-v5-muted">{a.unit?.name || "—"}</td>
                        <td className="px-3 py-2">
                          {a.grants.length === 0 && <span className="text-v5-muted">Chưa có vai trò</span>}
                          {a.grants.map((g) => (
                            <div key={g.id} className="flex flex-wrap items-center gap-1 mb-0.5">
                              <span
                                className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                                  g.active
                                    ? "bg-v5-success-soft text-v5-success border-v5-success/30"
                                    : "bg-v5-bg text-v5-muted border-v5-line"
                                }`}
                              >
                                {g.roleName}
                              </span>
                              <span className="text-v5-muted">
                                {SCOPE_LABEL[g.scopeType] || g.scopeType}
                                {g.scopeUnit ? ` · ${g.scopeUnit.name}` : ""}
                              </span>
                            </div>
                          ))}
                        </td>
                        <td className="px-3 py-2 text-v5-muted">
                          {a.grants.map((g) => (
                            <div key={g.id}>
                              {fmtDate(g.validFrom)} → {g.validTo ? fmtDate(g.validTo) : "không hạn"}
                            </div>
                          ))}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                              a.status === "ACTIVE"
                                ? "bg-v5-success-soft text-v5-success border-v5-success/30"
                                : "bg-v5-danger-soft text-v5-danger border-v5-danger/30"
                            }`}
                          >
                            {a.status === "ACTIVE" ? "Đang hoạt động" : "Đã khoá"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ---------------- B. Vai trò & quyền ---------------- */}
          {tab === "roles" && (
            <section className="space-y-4">
              <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
                {data.roles.map((r) => (
                  <div key={r.id} className="rounded-xl border border-v5-line bg-v5-surface p-3">
                    <p className="text-sm font-bold text-v5-ink">{r.name}</p>
                    <p className="text-[11px] text-v5-muted mt-0.5">
                      {r.code} · {r.accountCount} tài khoản
                    </p>
                    <p className="text-[11px] text-v5-muted mt-1">{r.description}</p>
                  </div>
                ))}
              </div>

              <h2 className="text-sm font-bold text-v5-ink">Quyền theo chức năng</h2>
              <p className="text-[11px] text-v5-muted">
                {canEditMatrix
                  ? "Tick để bật/tắt quyền của từng vai trò, sau đó bấm Lưu ở cột tương ứng. Thay đổi được ghi nhật ký."
                  : "Chỉ Quản trị hệ thống được sửa ma trận quyền; các ô đang ở chế độ xem."}
              </p>
              <div className="overflow-x-auto rounded-xl border border-v5-line bg-v5-surface">
                <table className="w-full text-xs">
                  <thead className="bg-v5-bg text-v5-muted">
                    <tr>
                      <th className="text-left px-3 py-2 font-semibold">Chức năng / quyền</th>
                      {data.roles.map((r) => (
                        <th key={r.id} className="px-3 py-2 text-center font-semibold">
                          {r.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.permissions.map((p) => (
                      <tr key={p.id} className="border-t border-v5-line">
                        <td className="px-3 py-2">
                          <span className="text-v5-ink font-medium">{p.name}</span>
                          <span className="text-v5-muted"> · {p.module}</span>
                          <div className="text-[10px] text-v5-muted">{p.code}</div>
                        </td>
                        {data.roles.map((r) => {
                          const checked = rolePerms(r).includes(p.code);
                          const editable = canEditMatrix && r.code !== "SYSTEM_ADMIN";
                          return (
                            <td key={r.id} className="px-3 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => togglePermission(r, p.code)}
                                disabled={!editable}
                                aria-pressed={checked}
                                aria-label={`${r.name} — ${p.name}`}
                                title={editable ? "Bật/tắt quyền" : "Không sửa được"}
                                className={`inline-flex h-5 w-5 items-center justify-center rounded border ${
                                  checked
                                    ? "border-v5-success bg-v5-success-soft text-v5-success"
                                    : "border-v5-line bg-v5-surface text-v5-muted"
                                } ${editable ? "hover:border-v5-accent" : "cursor-default opacity-70"}`}
                              >
                                {checked ? <V5Icon name="check" className="text-[14px]" /> : null}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-v5-bg">
                    <tr>
                      <td className="px-3 py-2 text-[11px] text-v5-muted">
                        {canEditMatrix
                          ? "Vai trò Quản trị hệ thống luôn có toàn quyền và bị khóa."
                          : ""}
                      </td>
                      {data.roles.map((r) => {
                        const editable = canEditMatrix && r.code !== "SYSTEM_ADMIN";
                        const changed = draftPerms[r.code] !== undefined;
                        return (
                          <td key={r.id} className="px-2 py-2 text-center align-top">
                            {editable ? (
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => saveRolePermissions(r)}
                                  disabled={!changed || savingRole === r.code}
                                  className="rounded border border-v5-accent bg-v5-accent px-2 py-1 text-[10px] font-semibold text-white disabled:opacity-40"
                                >
                                  {savingRole === r.code ? "Đang lưu..." : changed ? "Lưu" : "Đã lưu"}
                                </button>
                                {changed && (
                                  <button
                                    type="button"
                                    onClick={() => resetRole(r)}
                                    className="text-[10px] text-v5-muted underline"
                                  >
                                    Hoàn tác
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-v5-muted">
                                {r.code === "SYSTEM_ADMIN" ? "Khóa" : "—"}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                </table>
              </div>

              <h2 className="text-sm font-bold text-v5-ink">Ma trận thao tác</h2>
              <div className="overflow-x-auto rounded-xl border border-v5-line bg-v5-surface">
                <table className="w-full text-xs">
                  <thead className="bg-v5-bg text-v5-muted">
                    <tr>
                      <th className="text-left px-3 py-2 font-semibold">Thao tác</th>
                      {data.roles.map((r) => (
                        <th key={r.id} className="px-3 py-2 text-center font-semibold">
                          {r.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {OP_MATRIX.map((row) => (
                      <tr key={row.op} className="border-t border-v5-line">
                        <td className="px-3 py-2 font-medium text-v5-ink">{row.op}</td>
                        {data.roles.map((r) => {
                          const ok = row.codes.some((c) => r.permissions.includes(c));
                          return (
                            <td key={r.id} className="px-3 py-2 text-center">
                              {ok ? (
                                <V5Icon name="check" className="text-[16px] text-v5-success" />
                              ) : (
                                <span className="text-v5-muted">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-v5-muted">
                Ô trống nghĩa là vai trò đó không có quyền tương ứng. Hệ thống không có quyền “xoá”
                riêng — thao tác xoá luôn đi kèm quyền quản lý của chức năng đó.
              </p>
            </section>
          )}

          {/* ---------------- C. Phạm vi quản lý ---------------- */}
          {tab === "scope" && (
            <section className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-v5-ink mb-2">Đơn vị & bộ phận</h2>
                <div className="overflow-x-auto rounded-xl border border-v5-line bg-v5-surface">
                  <table className="w-full text-xs">
                    <thead className="bg-v5-bg text-v5-muted">
                      <tr>
                        {["Mã", "Tên đơn vị", "Cấp trên", "Số cán bộ"].map((h) => (
                          <th key={h} className="text-left px-3 py-2 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.units.map((u) => (
                        <tr key={u.id} className="border-t border-v5-line">
                          <td className="px-3 py-2 font-semibold">{u.code}</td>
                          <td className="px-3 py-2 text-v5-ink">{u.name}</td>
                          <td className="px-3 py-2 text-v5-muted">
                            {data.units.find((x) => x.id === u.parentId)?.name || "—"}
                          </td>
                          <td className="px-3 py-2">{u.staffCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h2 className="text-sm font-bold text-v5-ink mb-2">
                  Quan hệ quản lý trực tiếp (cơ sở xác nhận công việc)
                </h2>
                <div className="overflow-x-auto rounded-xl border border-v5-line bg-v5-surface">
                  <table className="w-full text-xs">
                    <thead className="bg-v5-bg text-v5-muted">
                      <tr>
                        {["Lãnh đạo trực tiếp", "Cán bộ", "Trạng thái", "Hiệu lực"].map((h) => (
                          <th key={h} className="text-left px-3 py-2 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.supervision.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-3 py-3 text-v5-muted">
                            Chưa khai báo quan hệ quản lý trực tiếp.
                          </td>
                        </tr>
                      )}
                      {data.supervision.map((s) => (
                        <tr key={s.id} className="border-t border-v5-line">
                          <td className="px-3 py-2 font-semibold">
                            {s.managerName} <span className="text-v5-muted">({s.manager})</span>
                          </td>
                          <td className="px-3 py-2">
                            {s.subordinateName} <span className="text-v5-muted">({s.subordinate})</span>
                          </td>
                          <td className="px-3 py-2">{s.status === "CONFIRMED" ? "Đang hiệu lực" : s.status}</td>
                          <td className="px-3 py-2 text-v5-muted">
                            {fmtDate(s.effectiveFrom)} → {s.effectiveTo ? fmtDate(s.effectiveTo) : "không hạn"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] text-v5-muted mt-1">
                  Quyền xác nhận công việc chỉ dành cho lãnh đạo trực tiếp có quan hệ còn hiệu lực tại
                  đây — khác với quyền theo đơn vị.
                </p>
              </div>
            </section>
          )}

          {/* ---------------- D. Cấp & thu hồi ---------------- */}
          {tab === "grant" && (
            <section className="grid lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-v5-line bg-v5-surface p-4 space-y-3">
                <h2 className="text-sm font-bold text-v5-ink">Cấp vai trò</h2>
                <label className="block text-xs font-semibold text-v5-ink">Tài khoản</label>
                <select
                  data-testid="grant-account"
                  value={gAccount}
                  onChange={(e) => setGAccount(e.target.value)}
                  className="w-full rounded-lg border border-v5-line bg-v5-surface px-3 py-2 text-sm"
                >
                  <option value="">— Chọn tài khoản —</option>
                  {data.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.username} — {a.fullName}
                    </option>
                  ))}
                </select>

                <label className="block text-xs font-semibold text-v5-ink">Vai trò</label>
                <select
                  data-testid="grant-role"
                  value={gRole}
                  onChange={(e) => {
                    const next = e.target.value;
                    setGRole(next);
                    if (next === "SYSTEM_ADMIN") {
                      setGScope("ORGANIZATION");
                      setGUnit("");
                    }
                  }}
                  className="w-full rounded-lg border border-v5-line bg-v5-surface px-3 py-2 text-sm"
                >
                  {data.roles.map((r) => (
                    <option key={r.id} value={r.code}>
                      {r.name}
                      {r.code === "SYSTEM_ADMIN"
                        ? data.canGrantSystemAdmin
                          ? " (quản trị cao nhất)"
                          : " (đang khóa)"
                        : ""}
                    </option>
                  ))}
                </select>
                {gRole === "SYSTEM_ADMIN" && (
                  <div className="rounded-lg border border-v5-gold/40 bg-v5-gold-soft/50 p-3 text-[11px] text-v5-gold-ink">
                    Chỉ Quản trị hệ thống hiện hữu được cấp; phạm vi bắt buộc toàn tổ chức; không thể tự cấp hoặc thu hồi admin cuối cùng.
                  </div>
                )}

                <label className="block text-xs font-semibold text-v5-ink">Phạm vi</label>
                <select
                  data-testid="grant-scope"
                  value={gScope}
                  onChange={(e) => setGScope(e.target.value)}
                  disabled={gRole === "SYSTEM_ADMIN"}
                  className="w-full rounded-lg border border-v5-line bg-v5-surface px-3 py-2 text-sm disabled:opacity-60"
                >
                  {Object.entries(SCOPE_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>

                {gRole !== "SYSTEM_ADMIN" && (gScope === "DEPARTMENT" || gScope === "SUBTREE") && (
                  <>
                    <label className="block text-xs font-semibold text-v5-ink">Đơn vị</label>
                    <select
                      data-testid="grant-unit"
                      value={gUnit}
                      onChange={(e) => setGUnit(e.target.value)}
                      className="w-full rounded-lg border border-v5-line bg-v5-surface px-3 py-2 text-sm"
                    >
                      <option value="">— Chọn đơn vị —</option>
                      {data.units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-v5-ink">Hiệu lực từ</label>
                    <input
                      data-testid="grant-from"
                      type="date"
                      value={gFrom}
                      onChange={(e) => setGFrom(e.target.value)}
                      className="w-full rounded-lg border border-v5-line bg-v5-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-v5-ink">Đến (không hạn nếu để trống)</label>
                    <input
                      data-testid="grant-to"
                      type="date"
                      value={gTo}
                      onChange={(e) => setGTo(e.target.value)}
                      className="w-full rounded-lg border border-v5-line bg-v5-surface px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <label className="block text-xs font-semibold text-v5-ink">Lý do (ghi vào nhật ký)</label>
                <input
                  data-testid="grant-reason"
                  value={gReason}
                  onChange={(e) => setGReason(e.target.value)}
                  placeholder="Ví dụ: bàn giao công tác khi đi công tác"
                  className="w-full rounded-lg border border-v5-line bg-v5-surface px-3 py-2 text-sm"
                />

                <button
                  type="button"
                  data-testid="grant-submit"
                  disabled={busy}
                  onClick={grant}
                  className="w-full px-4 py-2 rounded-lg text-xs font-semibold border border-v5-accent bg-v5-accent text-white hover:bg-v5-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-v5-muted/40 focus-visible:ring-offset-1 active-press disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cấp vai trò
                </button>
                <p className="text-[11px] text-v5-muted">
                  Không thể cấp vai trò cao hơn vai trò của bạn, không thể tự cấp quyền cho mình, và
                  không thể cấp quyền ngoài đơn vị bạn phụ trách. Quản trị hệ thống chỉ do Quản trị
                  hệ thống hiện hữu cấp, có lý do và ghi nhật ký; không thể thu hồi admin cuối cùng.
                </p>
              </div>

              <div className="rounded-xl border border-v5-line bg-v5-surface p-4">
                <h2 className="text-sm font-bold text-v5-ink mb-2">Lượt cấp quyền đang có</h2>
                <div className="space-y-2 max-h-[520px] overflow-y-auto">
                  {data.accounts.flatMap((a) =>
                    a.grants.map((g) => (
                      <div
                        key={g.id}
                        data-testid={`grant-row-${g.id}`}
                        className="flex items-start justify-between gap-2 border border-v5-line rounded-lg p-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-v5-ink">
                            {a.username} — {g.roleName}
                          </p>
                          <p className="text-[11px] text-v5-muted">
                            {SCOPE_LABEL[g.scopeType] || g.scopeType}
                            {g.scopeUnit ? ` · ${g.scopeUnit.name}` : ""} · {fmtDate(g.validFrom)} →{" "}
                            {g.validTo ? fmtDate(g.validTo) : "không hạn"}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                              g.active
                                ? "bg-v5-success-soft text-v5-success border-v5-success/30"
                                : "bg-v5-bg text-v5-muted border-v5-line"
                            }`}
                          >
                            {g.active ? "Còn hiệu lực" : "Đã hết hạn"}
                          </span>
                          {g.active && (g.roleCode !== "SYSTEM_ADMIN" || data.canGrantSystemAdmin) && (
                            <button
                              type="button"
                              data-testid={`grant-revoke-${g.id}`}
                              disabled={busy}
                              onClick={() => revoke(g)}
                              className="px-2 py-1 rounded text-[11px] font-semibold border border-v5-danger/40 text-v5-danger hover:bg-v5-danger-soft disabled:opacity-50"
                            >
                              Thu hồi
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          )}

          {/* ---------------- E. Nhật ký ---------------- */}
          {tab === "audit" && (
            <section className="space-y-2">
              <h2 className="text-sm font-bold text-v5-ink">Nhật ký phân quyền</h2>
              {data.audit.length === 0 && (
                <div className="rounded-xl border border-v5-line bg-v5-surface p-4 text-xs text-v5-muted">
                  Chưa có thay đổi phân quyền nào được ghi nhận.
                </div>
              )}
              {data.audit.map((a) => (
                <div key={a.id} className="rounded-xl border border-v5-line bg-v5-surface p-3 text-xs">
                  <p className="font-semibold text-v5-ink">
                    {a.action === "ROLE_GRANT_CREATE"
                      ? "Cấp vai trò"
                      : a.action === "ROLE_PERMISSION_UPDATE"
                        ? "Sửa ma trận quyền"
                        : "Thu hồi vai trò"}{" "}
                    · {fmtDate(a.timestamp)}
                  </p>
                  {a.action === "ROLE_PERMISSION_UPDATE" ? (
                    <p className="text-v5-muted mt-1">
                      Vai trò: {(a.newData as any)?.roleCode || "—"} · Thêm:{" "}
                      {((a.newData as any)?.added || []).join(", ") || "—"} · Bỏ:{" "}
                      {((a.newData as any)?.removed || []).join(", ") || "—"}
                    </p>
                  ) : (
                    <p className="text-v5-muted mt-1">
                      Tài khoản: {(a.newData as any)?.account || "—"} · Vai trò:{" "}
                      {(a.newData as any)?.roleCode || "—"} · Phạm vi:{" "}
                      {(a.newData as any)?.scopeType || "—"}
                      {(a.newData as any)?.reason ? ` · Lý do: ${(a.newData as any).reason}` : ""}
                    </p>
                  )}
                  <p className="text-v5-muted">Người thực hiện: {a.actorId || "—"}</p>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
