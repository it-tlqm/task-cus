"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Eye, Loader2, RotateCcw, Save, Upload } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { Badge } from "@/components/v5/ui/badge";
import { Button } from "@/components/v5/ui/button";
import { Card } from "@/components/v5/ui/card";
import { FilterChip } from "@/components/v5/ui/filter-bar";
import { PageHeader } from "@/components/v5/ui/page-header";
import {
  BUSINESS_CONFIG_DOMAINS,
  type BusinessConfigDomainId,
} from "@/config/business-config";
import { refreshBusinessConfig } from "@/hooks/useBusinessConfig";
import { getCurrentPeriodLabels } from "@/lib/period-helper";

interface ConfigDomainInfo {
  id: BusinessConfigDomainId;
  name: string;
  group: string;
  description: string;
}

interface OrgUnitOption {
  id: string;
  name: string;
  code: string;
  level?: number;
}

interface RoleOption {
  id: string;
  code: string;
  name: string;
}

const SCOPE_TYPES = [
  { value: "GLOBAL", label: "Toàn hệ thống" },
  { value: "UNIT", label: "Theo đơn vị" },
  { value: "ROLE", label: "Theo vai trò" },
  { value: "UNIT_ROLE", label: "Đơn vị + vai trò" },
];

export default function AdminConfigPage() {
  const [domains, setDomains] = useState<ConfigDomainInfo[]>(BUSINESS_CONFIG_DOMAINS);
  const [domain, setDomain] = useState<BusinessConfigDomainId>("uiLabels");
  const [scopeType, setScopeType] = useState("GLOBAL");
  const [unitId, setUnitId] = useState("");
  const [role, setRole] = useState("");
  const [units, setUnits] = useState<OrgUnitOption[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [defaultConfig, setDefaultConfig] = useState<unknown>({});
  const [draft, setDraft] = useState<unknown>(null);
  const [published, setPublished] = useState<unknown>(null);
  const [editor, setEditor] = useState("{}");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const scope = useMemo(() => {
    if (scopeType === "UNIT") return `UNIT:${unitId}`;
    if (scopeType === "ROLE") return `ROLE:${role}`;
    if (scopeType === "UNIT_ROLE") return `UNIT:${unitId}:ROLE:${role}`;
    return "GLOBAL";
  }, [scopeType, unitId, role]);

  const currentDomain = domains.find((item) => item.id === domain);

  useEffect(() => {
    Promise.all([
      fetch("/api/org-units/tree", { cache: "no-store" }).then((res) => (res.ok ? res.json() : null)),
      fetch("/api/roles", { cache: "no-store" }).then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([unitJson, roleJson]) => {
        if (Array.isArray(unitJson?.flatList)) setUnits(unitJson.flatList);
        if (Array.isArray(roleJson?.data)) setRoles(roleJson.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const allowed =
      scopeType === "GLOBAL" ||
      (scopeType === "UNIT" && unitId) ||
      (scopeType === "ROLE" && role) ||
      (scopeType === "UNIT_ROLE" && unitId && role);
    if (allowed) void load(domain, scope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domain, scope]);

  const load = async (nextDomain: BusinessConfigDomainId, nextScope: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/config?domain=${encodeURIComponent(nextDomain)}&scope=${encodeURIComponent(nextScope)}`,
        { cache: "no-store" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không tải được cấu hình");
      setDomains(json.domains || BUSINESS_CONFIG_DOMAINS);
      setDefaultConfig(json.defaultConfig || {});
      setDraft(json.draft);
      setPublished(json.published);
      const base = json.draft ?? json.published ?? json.defaultConfig ?? {};
      setEditor(JSON.stringify(base, null, 2));
      setDirty(false);
    } catch (err: any) {
      setError(err.message || "Không tải được cấu hình");
    } finally {
      setLoading(false);
    }
  };

  const parseEditor = (): unknown => {
    try {
      return JSON.parse(editor);
    } catch {
      throw new Error("JSON không hợp lệ — kiểm tra dấu phẩy, ngoặc và dấu nháy");
    }
  };

  const saveDraft = async () => {
    setSaving(true);
    try {
      const data = parseEditor();
      const res = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ domain, scope, data }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không lưu được bản nháp");
      setDraft(json.draft);
      setDirty(false);
      await refreshBusinessConfig(domain);
      toast.success("Đã lưu bản nháp");
    } catch (err: any) {
      toast.error(err.message || "Không lưu được bản nháp");
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    if (!window.confirm("Phát hành cấu hình này cho phạm vi đang chọn?")) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/config", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "publish", domain, scope }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không phát hành được");
      setPublished(json.published);
      await refreshBusinessConfig(domain);
      toast.success("Đã phát hành cấu hình");
    } catch (err: any) {
      toast.error(err.message || "Không phát hành được cấu hình");
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    if (!window.confirm("Khôi phục phạm vi này về mặc định trong code?")) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/config", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "reset", domain, scope }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không khôi phục được");
      await load(domain, scope);
      await refreshBusinessConfig(domain);
      toast.success("Đã khôi phục mặc định");
    } catch (err: any) {
      toast.error(err.message || "Không khôi phục được cấu hình");
    } finally {
      setSaving(false);
    }
  };

  const exportConfig = async () => {
    try {
      const res = await fetch(`/api/admin/config?export=1&domain=${domain}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không xuất được cấu hình");
      const blob = new Blob([JSON.stringify(json.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `cau-hinh-${domain}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err.message || "Không xuất được cấu hình");
    }
  };

  const importConfig = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const publishNow = window.confirm("Phát hành ngay sau khi nhập? (Hủy = chỉ lưu nháp)");
      const res = await fetch("/api/admin/config", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "import", data, publish: publishNow }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không nhập được cấu hình");
      await load(domain, scope);
      await refreshBusinessConfig(domain);
      toast.success(`Đã nhập ${json.imported} mục cấu hình`);
    } catch (err: any) {
      toast.error(err.message || "File cấu hình không hợp lệ");
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 pb-24">
      <PageHeader
        eyebrow="Quản trị cấu hình"
        title="Cấu hình nghiệp vụ"
        badges={
          draft ? <Badge variant="warning">Có bản nháp</Badge> : <Badge variant="outline">Đang dùng mặc định</Badge>
        }
        description="Chỉnh nhãn, thông báo, đánh giá, báo cáo và quy trình — lưu nháp, xem trước rồi phát hành, không cần deploy."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/ui">
                <Eye className="h-3.5 w-3.5" /> Giao diện
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={exportConfig}>
              <Download className="h-3.5 w-3.5" /> Xuất
            </Button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-v5-line bg-v5-surface px-3 py-1.5 text-[11px] font-semibold text-v5-ink hover:bg-v5-bg">
              <Upload className="h-3.5 w-3.5" /> Nhập
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void importConfig(file);
                  event.currentTarget.value = "";
                }}
              />
            </label>
          </>
        }
      />

      {error && (
        <div className="rounded-lg border border-status-danger/30 bg-status-danger-bg p-3 text-[12px] text-status-danger">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card data-tour="config-domains" className="h-fit p-2">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-v5-muted">
            Nhóm cấu hình
          </div>
          <div className="mt-1 space-y-1">
            {BUSINESS_CONFIG_DOMAINS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDomain(item.id)}
                className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                  domain === item.id ? "bg-v5-accent-soft text-v5-accent" : "text-v5-ink hover:bg-v5-bg"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold">{item.name}</span>
                  <span className="text-[9px] text-v5-muted">{item.group.replace("Đợt ", "Đ")}</span>
                </div>
                <div className="mt-0.5 line-clamp-2 text-[10px] text-v5-muted">{item.description}</div>
              </button>
            ))}
          </div>
        </Card>

        <div className="space-y-3">
          <Card data-tour="config-scope" className="space-y-3 p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-v5-ink">{currentDomain?.name}</div>
                <div className="text-[11px] text-v5-muted">{currentDomain?.description}</div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {SCOPE_TYPES.map((item) => (
                  <FilterChip
                    key={item.value}
                    active={scopeType === item.value}
                    onClick={() => setScopeType(item.value)}
                  >
                    {item.label}
                  </FilterChip>
                ))}
              </div>
            </div>

            {(scopeType === "UNIT" || scopeType === "UNIT_ROLE") && (
              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-v5-muted">
                  Đơn vị
                </label>
                <select
                  value={unitId}
                  onChange={(event) => setUnitId(event.target.value)}
                  className="h-9 w-full rounded-md border border-v5-line bg-v5-surface px-2.5 text-[12px] text-v5-ink outline-none focus:border-v5-accent"
                >
                  <option value="">-- Chọn đơn vị --</option>
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name} ({unit.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(scopeType === "ROLE" || scopeType === "UNIT_ROLE") && (
              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-v5-muted">
                  Vai trò
                </label>
                <select
                  value={role}
                  onChange={(event) => setRole(event.target.value)}
                  className="h-9 w-full rounded-md border border-v5-line bg-v5-surface px-2.5 text-[12px] text-v5-ink outline-none focus:border-v5-accent"
                >
                  <option value="">-- Chọn vai trò --</option>
                  {roles.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name} ({item.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-v5-line pt-3">
              <Button size="sm" onClick={saveDraft} disabled={loading || saving}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Lưu nháp
              </Button>
              <Button size="sm" onClick={publish} disabled={loading || saving || !draft}>
                <Upload className="h-3.5 w-3.5" /> Phát hành
              </Button>
              <Button variant="outline" size="sm" onClick={reset} disabled={loading || saving}>
                <RotateCcw className="h-3.5 w-3.5" /> Khôi phục
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void load(domain, scope)} disabled={loading}>
                Làm mới
              </Button>
              <span className="ml-auto text-[10px] text-v5-muted">
                {published ? "Đã có bản phát hành" : "Chưa có bản phát hành"} · {getCurrentPeriodLabels().monthShort}
              </span>
            </div>
          </Card>

          <Card data-tour="config-editor" className="space-y-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-semibold text-v5-ink">Bản nháp / đang sửa</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditor(JSON.stringify(defaultConfig, null, 2))}
                  className="text-[10px] font-semibold text-v5-muted hover:text-v5-ink"
                >
                  Nạp mặc định
                </button>
                <button
                  type="button"
                  onClick={() => setEditor(JSON.stringify(published ?? defaultConfig, null, 2))}
                  className="text-[10px] font-semibold text-v5-muted hover:text-v5-ink"
                >
                  Nạp bản phát hành
                </button>
              </div>
            </div>
            <textarea
              value={editor}
              onChange={(event) => {
                setEditor(event.target.value);
                setDirty(true);
              }}
              spellCheck={false}
              className="h-[420px] w-full rounded-lg border border-v5-line bg-[#0F172A] p-3 font-mono text-[11px] leading-5 text-[#E2E8F0] outline-none focus:border-v5-accent"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-v5-muted">
              <span>JSON hợp lệ sẽ được kiểm tra kiểu dữ liệu và khóa trước khi lưu.</span>
              <span>{dirty ? "Có thay đổi chưa lưu" : "Đã đồng bộ"}</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
