"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCheck, GitBranch, Loader2, RefreshCw, Sparkles, Trash2, UserPlus } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { Badge } from "@/components/v5/ui/badge";
import { Button } from "@/components/v5/ui/button";
import { Card } from "@/components/v5/ui/card";
import { PageHeader } from "@/components/v5/ui/page-header";

interface SupervisionItem {
  id: string;
  manager: { id: string; fullName: string; unitName?: string };
  subordinate: { id: string; fullName: string; unitName?: string };
  scopeType: string;
  scopeNote: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  activeNow: boolean;
}

interface SupervisionSuggestion {
  managerPersonId: string;
  managerName: string;
  subordinatePersonId: string;
  subordinateName: string;
  unitName: string;
  reason: string;
}

export default function SupervisionsAdminPage() {
  const [people, setPeople] = useState<Array<{ id: string; fullName: string; code: string }>>([]);
  const [managerId, setManagerId] = useState("");
  const [subordinateId, setSubordinateId] = useState("");
  const [scopeType, setScopeType] = useState("UNIT");
  const [scopeNote, setScopeNote] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [rows, setRows] = useState<SupervisionItem[]>([]);
  const [suggestions, setSuggestions] = useState<SupervisionSuggestion[]>([]);
  const [selectedSuggestKeys, setSelectedSuggestKeys] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  const pairKey = (s: SupervisionSuggestion) => `${s.managerPersonId}|${s.subordinatePersonId}`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/supervisions?mode=all&suggest=1", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data) {
        const items: SupervisionItem[] = json.data.items || [];
        const suggs: SupervisionSuggestion[] = json.data.suggestions || [];
        setRows(items);
        setSuggestions(suggs);
        setSelectedSuggestKeys(new Set(suggs.map(pairKey)));
      } else if (json?.error) {
        toast.error(json.error);
      }
    } catch (e: any) {
      toast.error(e.message || "Lỗi khi tải quan hệ phụ trách");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    fetch("/api/people?pageSize=200")
      .then((r) => r.json())
      .then((j) => {
        const list = Array.isArray(j) ? j : j.data || [];
        setPeople(
          list
            .map((p: any) => ({ id: p.id, fullName: p.fullName, code: p.code }))
            .filter((p: any) => p.id && p.fullName)
        );
      })
      .catch(() => undefined);
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerId || !subordinateId) {
      toast.error("Chọn người phụ trách và cán bộ được phụ trách");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/supervisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          managerPersonId: managerId,
          subordinatePersonId: subordinateId,
          scopeType,
          scopeNote: scopeNote || null,
          effectiveFrom: effectiveFrom || undefined,
          effectiveTo: effectiveTo || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.error || "Không lưu được quan hệ phụ trách");
        return;
      }
      toast.success(json.message || "Đã lưu quan hệ phụ trách");
      setSubordinateId("");
      setScopeNote("");
      await load();
    } catch (err: any) {
      toast.error(err.message || "Lỗi khi lưu quan hệ phụ trách");
    } finally {
      setSaving(false);
    }
  };

  const confirmBulkSuggestions = async () => {
    const picked = suggestions.filter((s) => selectedSuggestKeys.has(pairKey(s)));
    if (!picked.length || bulkSaving) return;
    setBulkSaving(true);
    try {
      const res = await fetch("/api/supervisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: picked.map((s) => ({
            managerPersonId: s.managerPersonId,
            subordinatePersonId: s.subordinatePersonId,
            scopeType: "UNIT",
            scopeNote: s.unitName,
          })),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.error || "Không xác nhận được hàng loạt");
        return;
      }
      toast.success(json.message || `Đã xác nhận ${picked.length} quan hệ phụ trách`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Lỗi xác nhận hàng loạt");
    } finally {
      setBulkSaving(false);
    }
  };

  const revoke = async (id: string) => {
    try {
      const res = await fetch(`/api/supervisions?id=${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.error || "Không gỡ được quan hệ");
        return;
      }
      toast.success("Đã gỡ quan hệ phụ trách");
      await load();
    } catch (err: any) {
      toast.error(err.message || "Lỗi khi gỡ quan hệ phụ trách");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-8">
      <PageHeader
        eyebrow="Quản trị tuyến phụ trách"
        title="Quan hệ phụ trách theo kỳ"
        description="Xác nhận ai phụ trách trực tiếp ai để tính điểm bình quân lãnh đạo (01B/02B) và phân tuyến xác nhận đầu việc."
        badges={
          <Badge variant={rows.length > 0 ? "success" : "warning"}>
            {rows.length} quan hệ đang hiệu lực
          </Badge>
        }
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Làm mới
          </Button>
        }
      />

      {suggestions.length > 0 && (
        <Card className="border-v5-accent/30 bg-v5-accent-soft/40 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-v5-accent" />
              <div>
                <h2 className="text-sm font-semibold text-v5-ink">
                  Đề xuất nhanh từ cơ cấu tổ chức ({suggestions.length} cặp chưa thiết lập)
                </h2>
                <p className="text-xs text-v5-muted">
                  Hệ thống chỉ gợi ý theo bộ phận hiện tại — rà soát danh sách bên dưới rồi bấm xác nhận để ghi chính thức.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setSelectedSuggestKeys(
                    selectedSuggestKeys.size === suggestions.length
                      ? new Set()
                      : new Set(suggestions.map(pairKey))
                  )
                }
              >
                {selectedSuggestKeys.size === suggestions.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
              </Button>
              <Button
                size="sm"
                onClick={confirmBulkSuggestions}
                disabled={bulkSaving || selectedSuggestKeys.size === 0}
              >
                {bulkSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
                Xác nhận {selectedSuggestKeys.size} quan hệ
              </Button>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto rounded-lg border border-v5-line bg-v5-surface">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-v5-bg text-[11px] text-v5-muted">
                <tr>
                  <th className="w-9 px-3 py-2 text-center">Chọn</th>
                  <th className="px-3 py-2 text-left">Người phụ trách</th>
                  <th className="px-3 py-2 text-left">Cán bộ được phụ trách</th>
                  <th className="px-3 py-2 text-left">Căn cứ đề xuất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-v5-line/60">
                {suggestions.map((s) => {
                  const key = pairKey(s);
                  const checked = selectedSuggestKeys.has(key);
                  return (
                    <tr key={key} className="hover:bg-v5-bg/60">
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedSuggestKeys((prev) => {
                              const next = new Set(prev);
                              if (next.has(key)) next.delete(key);
                              else next.add(key);
                              return next;
                            })
                          }
                          className="h-4 w-4 accent-v5-accent"
                        />
                      </td>
                      <td className="px-3 py-2 font-semibold text-v5-ink">{s.managerName}</td>
                      <td className="px-3 py-2 text-v5-ink">{s.subordinateName}</td>
                      <td className="px-3 py-2 text-v5-muted">{s.reason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card className="p-4">
        <div className="mb-3 flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-v5-accent" />
          <h2 className="text-sm font-semibold text-v5-ink">Thêm lẻ quan hệ phụ trách</h2>
        </div>
        <form
          onSubmit={submit}
          data-testid="supervision-form"
          className="grid grid-cols-1 gap-3 md:grid-cols-2"
        >
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-v5-muted">Người phụ trách</label>
            <select
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
              className="h-9 rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink"
            >
              <option value="">— Chọn —</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.code})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-v5-muted">Cán bộ được phụ trách</label>
            <select
              value={subordinateId}
              onChange={(e) => setSubordinateId(e.target.value)}
              className="h-9 rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink"
            >
              <option value="">— Chọn —</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.code})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-v5-muted">Phạm vi phụ trách</label>
            <select
              value={scopeType}
              onChange={(e) => setScopeType(e.target.value)}
              className="h-9 rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink"
            >
              <option value="UNIT">Đơn vị công tác</option>
              <option value="WORK_AREA">Mảng công việc</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-v5-muted">Ghi chú mảng công việc</label>
            <input
              value={scopeNote}
              onChange={(e) => setScopeNote(e.target.value)}
              placeholder="VD: Kiểm tra giám sát hải quan"
              className="h-9 rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-v5-muted">Hiệu lực từ</label>
            <input
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className="h-9 rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-v5-muted">Hiệu lực đến (để trống = còn)</label>
            <input
              type="date"
              value={effectiveTo}
              onChange={(e) => setEffectiveTo(e.target.value)}
              className="h-9 rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink"
            />
          </div>
          <div className="flex justify-end md:col-span-2">
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <GitBranch className="h-3.5 w-3.5" />}
              {saving ? "Đang lưu..." : "Xác nhận quan hệ phụ trách"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-v5-line px-4 py-3">
          <h2 className="text-sm font-semibold text-v5-ink">
            Danh sách quan hệ đang áp dụng ({rows.length})
          </h2>
        </div>
        {loading ? (
          <div className="p-6 text-center text-xs text-v5-muted">Đang tải...</div>
        ) : rows.length === 0 ? (
          <div className="p-6 text-center text-xs text-v5-muted">
            Chưa có quan hệ phụ trách nào. Hãy bấm xác nhận đề xuất ở trên hoặc thêm lẻ.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-v5-bg text-[11px] text-v5-muted">
                <tr>
                  <th className="px-3 py-2 text-left">Người phụ trách</th>
                  <th className="px-3 py-2 text-left">Cán bộ được phụ trách</th>
                  <th className="px-3 py-2 text-left">Phạm vi</th>
                  <th className="px-3 py-2 text-left">Hiệu lực</th>
                  <th className="px-3 py-2 text-left">Trạng thái</th>
                  <th className="px-3 py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-v5-line/60">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-v5-bg/50">
                    <td className="px-3 py-2 font-semibold text-v5-ink">{r.manager.fullName}</td>
                    <td className="px-3 py-2 text-v5-ink">
                      {r.subordinate.fullName}
                      {r.subordinate.unitName && (
                        <span className="ml-1.5 text-[10px] text-v5-muted">({r.subordinate.unitName})</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-v5-muted">
                      {r.scopeType === "WORK_AREA" ? "Mảng công việc" : "Đơn vị"}
                      {r.scopeNote ? ` — ${r.scopeNote}` : ""}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-v5-muted">
                      {new Date(r.effectiveFrom).toLocaleDateString("vi-VN")}
                      {r.effectiveTo ? ` → ${new Date(r.effectiveTo).toLocaleDateString("vi-VN")}` : " → Nay"}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={r.activeNow ? "success" : "outline"}>
                        {r.activeNow ? "Đang hiệu lực" : "Chưa hiệu lực"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => revoke(r.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-v5-danger hover:underline"
                        type="button"
                      >
                        <Trash2 className="h-3 w-3" /> Gỡ
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
