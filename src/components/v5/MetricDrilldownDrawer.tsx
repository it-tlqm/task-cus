"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowUpRight, History, Loader2, X } from "lucide-react";
import { Badge } from "@/components/v5/ui/badge";
import { Button } from "@/components/v5/ui/button";
import { formatVnDateTime } from "@/lib/datetime";

interface MetricRef {
  id: string;
  code: string;
  name: string;
  unitLabel?: string;
}

interface HistoryRow {
  id: string;
  action: string;
  classificationLabel: string | null;
  entryDate: string | null;
  oldValue: number | null;
  newValue: number | null;
  editedByName: string | null;
  editedAt: string;
  reason?: string | null;
}

export function MetricDrilldownDrawer({
  metric,
  onClose,
}: {
  metric: MetricRef | null;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!metric) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/metrics/entry-history?metricId=${encodeURIComponent(metric.id)}&limit=40`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || "Không tải được lịch sử nhập chỉ tiêu");
        if (!cancelled) setRows(Array.isArray(json.data) ? json.data : []);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Không tải được lịch sử");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [metric, onClose]);

  if (!mounted || !metric) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex justify-end bg-slate-950/30 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Lịch sử chỉ tiêu ${metric.name}`}
        className="flex h-full w-full max-w-[580px] flex-col border-l border-v5-line bg-v5-surface shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-v5-line px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-v5-accent" />
              <span className="font-mono text-xs font-bold text-v5-accent">{metric.code}</span>
            </div>
            <h2 className="mt-0.5 truncate text-sm font-semibold text-v5-ink">{metric.name}</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <Button size="sm" asChild>
              <Link href="/v5/giao-ban/nhap" onClick={onClose}>
                Nhập số liệu <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="rounded-md p-1.5 text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex min-h-[200px] items-center justify-center gap-2 text-xs text-v5-muted">
              <Loader2 className="h-4 w-4 animate-spin text-v5-accent" /> Đang tải lịch sử nhập…
            </div>
          ) : error ? (
            <div className="rounded-lg border border-v5-line bg-v5-bg p-4 text-xs text-v5-muted">
              {error}
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-lg border border-v5-line bg-v5-bg/50 p-6 text-center text-xs text-v5-muted">
              Chưa có lượt nhập hoặc chỉnh sửa nào cho chỉ tiêu này.
            </div>
          ) : (
            <div className="space-y-2">
              {rows.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-v5-line bg-v5-surface p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline">{r.action}</Badge>
                      {r.classificationLabel && (
                        <span className="font-medium text-v5-ink">{r.classificationLabel}</span>
                      )}
                    </div>
                    <span className="tabular-nums text-[10px] text-v5-muted">
                      {formatVnDateTime(r.editedAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-v5-muted">
                      Ngày số liệu: <strong className="tabular-nums text-v5-ink">{r.entryDate?.slice(0, 10) || "—"}</strong>
                      {r.editedByName ? ` · Người nhập: ${r.editedByName}` : ""}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-v5-accent">
                      {r.oldValue !== null && r.oldValue !== undefined
                        ? `${Number(r.oldValue).toLocaleString("vi-VN")} → `
                        : ""}
                      {r.newValue !== null && r.newValue !== undefined
                        ? Number(r.newValue).toLocaleString("vi-VN")
                        : "—"}
                    </span>
                  </div>
                  {r.reason && <div className="text-[11px] text-v5-muted">Ghi chú: {r.reason}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
}
