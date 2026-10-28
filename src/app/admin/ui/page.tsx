"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Eye, Loader2, RotateCcw, Save, SlidersHorizontal } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { Badge } from "@/components/v5/ui/badge";
import { Button } from "@/components/v5/ui/button";
import { Card } from "@/components/v5/ui/card";
import { FilterChip } from "@/components/v5/ui/filter-bar";
import { PageHeader } from "@/components/v5/ui/page-header";
import {
  DEFAULT_PAGE_TITLES,
  DEFAULT_UI_CONFIG,
  MINIAPP_ACCENT_OPTIONS,
  MINIAPP_ICON_OPTIONS,
  mergeUiConfig,
  type ResolvedUiConfig,
  type UiConfigOverrides,
} from "@/config/ui-default";
import { refreshUiConfig } from "@/hooks/useUiConfig";
import { cn } from "@/lib/utils";

type TabKey = "brand" | "apps" | "categories" | "pages";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "brand", label: "Thương hiệu" },
  { key: "apps", label: "Ứng dụng & menu" },
  { key: "categories", label: "Nhóm ứng dụng" },
  { key: "pages", label: "Tên trang" },
];

const INPUT =
  "h-9 w-full rounded-md border border-v5-line bg-v5-surface px-2.5 text-[12px] text-v5-ink outline-none transition-colors focus:border-v5-accent";
const LABEL = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-v5-muted";

function appCurrent(appId: string, overrides: UiConfigOverrides) {
  const base = DEFAULT_UI_CONFIG.apps.find((app) => app.id === appId)!;
  const override = overrides.apps?.[appId] || {};
  return { base, override };
}

export default function AdminUiPage() {
  const [tab, setTab] = useState<TabKey>("brand");
  const [overrides, setOverrides] = useState<UiConfigOverrides>({ version: 1 });
  const [initial, setInitial] = useState(JSON.stringify({ version: 1 }));
  const [resolved, setResolved] = useState<ResolvedUiConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedApp, setExpandedApp] = useState<string | null>("tong-quan");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/ui-config", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không tải được cấu hình giao diện");
      const next = (json.overrides || { version: 1 }) as UiConfigOverrides;
      setOverrides(next);
      setInitial(JSON.stringify(next));
      setResolved(json.resolved || null);
    } catch (err: any) {
      setError(err.message || "Không tải được cấu hình giao diện");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const preview = useMemo(() => mergeUiConfig(overrides), [overrides]);
  const dirty = JSON.stringify(overrides) !== initial;

  const updateApp = (appId: string, patch: Partial<NonNullable<UiConfigOverrides["apps"]>[string]>) => {
    setOverrides((prev) => ({
      ...prev,
      apps: {
        ...prev.apps,
        [appId]: { ...(prev.apps?.[appId] || {}), ...patch },
      },
    }));
  };

  const updateNav = (
    appId: string,
    href: string,
    patch: Partial<NonNullable<NonNullable<UiConfigOverrides["apps"]>[string]["nav"]>[string]>
  ) => {
    setOverrides((prev) => ({
      ...prev,
      apps: {
        ...prev.apps,
        [appId]: {
          ...(prev.apps?.[appId] || {}),
          nav: {
            ...(prev.apps?.[appId]?.nav || {}),
            [href]: { ...(prev.apps?.[appId]?.nav?.[href] || {}), ...patch },
          },
        },
      },
    }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/ui-config", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ overrides }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không lưu được cấu hình");
      setOverrides(json.overrides || overrides);
      setInitial(JSON.stringify(json.overrides || overrides));
      setResolved(json.resolved || null);
      await refreshUiConfig();
      toast.success("Đã lưu cấu hình giao diện");
    } catch (err: any) {
      toast.error(err.message || "Không lưu được cấu hình");
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    if (!window.confirm("Khôi phục toàn bộ tên ứng dụng/menu về mặc định?")) return;
    setResetting(true);
    try {
      const res = await fetch("/api/admin/ui-config", { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không khôi phục được");
      await load();
      await refreshUiConfig();
      toast.success("Đã khôi phục cấu hình mặc định");
    } catch (err: any) {
      toast.error(err.message || "Không khôi phục được cấu hình");
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-24">
      <PageHeader
        eyebrow="Quản trị giao diện"
        title="Cấu hình tên & menu"
        badges={dirty ? <Badge variant="warning">Có thay đổi chưa lưu</Badge> : <Badge variant="outline">Đã đồng bộ</Badge>}
        description="Đổi tên ứng dụng, menu, nhóm và tên trang ngay trên giao diện — không cần sửa code hay deploy."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/store">
                <Eye className="h-3.5 w-3.5" /> Xem Store
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={reset} disabled={resetting || saving}>
              {resetting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
              Khôi phục mặc định
            </Button>
            <Button size="sm" onClick={save} disabled={saving || loading || !dirty}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Lưu thay đổi
            </Button>
          </>
        }
      />

      {error && (
        <div className="rounded-lg border border-status-danger/30 bg-status-danger-bg p-3 text-[12px] text-status-danger">
          {error}
        </div>
      )}

      <div className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-v5-line bg-v5-surface p-1">
        {TABS.map((item) => (
          <FilterChip key={item.key} active={tab === item.key} onClick={() => setTab(item.key)}>
            {item.label}
          </FilterChip>
        ))}
      </div>

      {loading ? (
        <Card className="flex items-center justify-center gap-2 p-8 text-sm text-v5-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Đang tải cấu hình…
        </Card>
      ) : (
        <>
          {tab === "brand" && (
            <div className="grid gap-3 lg:grid-cols-2">
              <Card className="space-y-3 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-v5-ink">
                  <SlidersHorizontal className="h-4 w-4 text-v5-accent" /> Thương hiệu
                </div>
                <div>
                  <label className={LABEL}>Tên đơn vị</label>
                  <input
                    className={INPUT}
                    value={overrides.branding?.unitName ?? preview.branding.unitName}
                    onChange={(event) =>
                      setOverrides((prev) => ({
                        ...prev,
                        branding: { ...(prev.branding || {}), unitName: event.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className={LABEL}>Dòng giới thiệu dưới tên đơn vị</label>
                  <input
                    className={INPUT}
                    value={overrides.branding?.tagline ?? preview.branding.tagline}
                    onChange={(event) =>
                      setOverrides((prev) => ({
                        ...prev,
                        branding: { ...(prev.branding || {}), tagline: event.target.value },
                      }))
                    }
                  />
                </div>
              </Card>

              <Card className="space-y-3 p-4">
                <div className="text-sm font-semibold text-v5-ink">Kho ứng dụng</div>
                <div>
                  <label className={LABEL}>Tên Store</label>
                  <input
                    className={INPUT}
                    value={overrides.store?.title ?? preview.store.title}
                    onChange={(event) =>
                      setOverrides((prev) => ({
                        ...prev,
                        store: { ...(prev.store || {}), title: event.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className={LABEL}>Mô tả ngắn</label>
                  <textarea
                    rows={3}
                    className={cn(INPUT, "h-auto py-2")}
                    value={overrides.store?.description ?? preview.store.description}
                    onChange={(event) =>
                      setOverrides((prev) => ({
                        ...prev,
                        store: { ...(prev.store || {}), description: event.target.value },
                      }))
                    }
                  />
                </div>
              </Card>
            </div>
          )}

          {tab === "apps" && (
            <div className="space-y-2">
              <p className="text-[11px] text-v5-muted">
                Đổi tên, mô tả, màu, icon và thứ tự. Có thể ẩn app hoặc ẩn từng mục menu. Đường dẫn và quyền giữ nguyên.
              </p>
              {DEFAULT_UI_CONFIG.apps.map((app) => {
                const { override } = appCurrent(app.id, overrides);
                const currentName = override.name ?? app.name;
                const currentDescription = override.description ?? app.description;
                const hidden = override.hidden === true;
                const expanded = expandedApp === app.id;
                return (
                  <Card key={app.id} className="overflow-hidden p-0">
                    <button
                      type="button"
                      onClick={() => setExpandedApp(expanded ? null : app.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-v5-bg"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="text-[12px] font-semibold text-v5-ink">{currentName}</span>
                        <span className="font-mono text-[9px] text-v5-muted">{app.id}</span>
                        {hidden && <Badge variant="warning">Đang ẩn</Badge>}
                      </div>
                      <span className="text-[10px] text-v5-muted">{expanded ? "Thu gọn" : "Chỉnh sửa"}</span>
                    </button>

                    {expanded && (
                      <div className="space-y-3 border-t border-v5-line px-4 py-3">
                        <div className="grid gap-3 lg:grid-cols-2">
                          <div>
                            <label className={LABEL}>Tên ứng dụng</label>
                            <input
                              className={INPUT}
                              value={overrides.apps?.[app.id]?.name ?? app.name}
                              onChange={(event) => updateApp(app.id, { name: event.target.value })}
                            />
                          </div>
                          <div>
                            <label className={LABEL}>Mô tả</label>
                            <input
                              className={INPUT}
                              value={overrides.apps?.[app.id]?.description ?? app.description}
                              onChange={(event) => updateApp(app.id, { description: event.target.value })}
                            />
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <label className={LABEL}>Nhóm</label>
                            <select
                              className={INPUT}
                              value={overrides.apps?.[app.id]?.category ?? app.category}
                              onChange={(event) => updateApp(app.id, { category: event.target.value as any })}
                            >
                              {preview.categories.map((category) => (
                                <option key={category.id} value={category.id}>
                                  {category.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className={LABEL}>Màu</label>
                            <select
                              className={INPUT}
                              value={overrides.apps?.[app.id]?.accent ?? app.accent}
                              onChange={(event) => updateApp(app.id, { accent: event.target.value as any })}
                            >
                              {MINIAPP_ACCENT_OPTIONS.map((item) => (
                                <option key={item.value} value={item.value}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className={LABEL}>Icon</label>
                            <select
                              className={INPUT}
                              value={overrides.apps?.[app.id]?.icon ?? app.icon}
                              onChange={(event) => updateApp(app.id, { icon: event.target.value as any })}
                            >
                              {MINIAPP_ICON_OPTIONS.map((item) => (
                                <option key={item.value} value={item.value}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className={LABEL}>Thứ tự</label>
                            <input
                              type="number"
                              min={0}
                              max={9999}
                              className={INPUT}
                              value={overrides.apps?.[app.id]?.order ?? ""}
                              placeholder={String(DEFAULT_UI_CONFIG.apps.findIndex((item) => item.id === app.id))}
                              onChange={(event) =>
                                updateApp(app.id, {
                                  order: event.target.value === "" ? undefined : Number(event.target.value),
                                })
                              }
                            />
                          </div>
                        </div>

                        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-v5-ink">
                          <input
                            type="checkbox"
                            checked={hidden}
                            onChange={(event) => updateApp(app.id, { hidden: event.target.checked })}
                          />
                          Ẩn ứng dụng khỏi Store và menu
                        </label>

                        {app.nav.length > 0 && (
                          <div className="space-y-2 rounded-lg border border-v5-line bg-v5-bg p-2.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-v5-muted">
                              Menu trong app
                            </div>
                            {app.nav.map((item) => {
                              const navOverride = overrides.apps?.[app.id]?.nav?.[item.href] || {};
                              return (
                                <div key={item.href} className="grid gap-2 sm:grid-cols-[1.4fr_1fr_110px_80px_auto] sm:items-center">
                                  <input
                                    className={INPUT}
                                    value={navOverride.label ?? item.label}
                                    onChange={(event) => updateNav(app.id, item.href, { label: event.target.value })}
                                    placeholder="Tên menu"
                                  />
                                  <input
                                    className={INPUT}
                                    value={navOverride.shortLabel ?? item.shortLabel ?? ""}
                                    onChange={(event) => updateNav(app.id, item.href, { shortLabel: event.target.value })}
                                    placeholder="Tên ngắn (mobile)"
                                  />
                                  <select
                                    className={INPUT}
                                    value={navOverride.icon ?? item.icon}
                                    onChange={(event) => updateNav(app.id, item.href, { icon: event.target.value as any })}
                                  >
                                    {MINIAPP_ICON_OPTIONS.map((option) => (
                                      <option key={option.value} value={option.value}>
                                        {option.label}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    min={0}
                                    max={9999}
                                    className={INPUT}
                                    value={navOverride.order ?? ""}
                                    placeholder={String(app.nav.findIndex((nav) => nav.href === item.href))}
                                    onChange={(event) =>
                                      updateNav(app.id, item.href, {
                                        order: event.target.value === "" ? undefined : Number(event.target.value),
                                      })
                                    }
                                  />
                                  <label className="inline-flex items-center gap-1 text-[10px] text-v5-muted">
                                    <input
                                      type="checkbox"
                                      checked={navOverride.hidden === true}
                                      onChange={(event) => updateNav(app.id, item.href, { hidden: event.target.checked })}
                                    />
                                    Ẩn
                                  </label>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}

          {tab === "categories" && (
            <div className="grid gap-3 lg:grid-cols-2">
              {DEFAULT_UI_CONFIG.categories.map((category) => (
                <Card key={category.id} className="space-y-2 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-v5-muted">{category.id}</span>
                  </div>
                  <div>
                    <label className={LABEL}>Tên nhóm</label>
                    <input
                      className={INPUT}
                      value={overrides.categories?.[category.id]?.label ?? category.label}
                      onChange={(event) =>
                        setOverrides((prev) => ({
                          ...prev,
                          categories: {
                            ...(prev.categories || {}),
                            [category.id]: {
                              ...(prev.categories?.[category.id] || {}),
                              label: event.target.value,
                            },
                          },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className={LABEL}>Mô tả nhóm</label>
                    <input
                      className={INPUT}
                      value={overrides.categories?.[category.id]?.description ?? category.description}
                      onChange={(event) =>
                        setOverrides((prev) => ({
                          ...prev,
                          categories: {
                            ...(prev.categories || {}),
                            [category.id]: {
                              ...(prev.categories?.[category.id] || {}),
                              description: event.target.value,
                            },
                          },
                        }))
                      }
                    />
                  </div>
                </Card>
              ))}
            </div>
          )}

          {tab === "pages" && (
            <Card className="space-y-2 p-4">
              <p className="text-[11px] text-v5-muted">
                Tên hiển thị trên thanh trên cùng. Đường dẫn giữ nguyên.
              </p>
              <div className="grid gap-3 lg:grid-cols-2">
                {Object.entries(DEFAULT_PAGE_TITLES).map(([path, title]) => (
                  <div key={path}>
                    <label className={LABEL}>{path}</label>
                    <input
                      className={INPUT}
                      value={overrides.pageTitles?.[path] ?? title}
                      onChange={(event) =>
                        setOverrides((prev) => ({
                          ...prev,
                          pageTitles: { ...(prev.pageTitles || {}), [path]: event.target.value },
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      {resolved && (
        <div className="rounded-lg border border-v5-line bg-v5-bg px-3 py-2 text-[10px] text-v5-muted">
          Đang áp dụng: {resolved.apps.length} ứng dụng · {resolved.categories.length} nhóm. Thay đổi có hiệu lực ngay
          sau khi lưu, không cần deploy.
        </div>
      )}
    </div>
  );
}
