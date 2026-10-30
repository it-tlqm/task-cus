"use client";

import React from "react";
import { BarChart3 } from "lucide-react";
import { Card } from "@/components/v5/ui/card";
import { Badge } from "@/components/v5/ui/badge";
import { fmtMetricCompact } from "@/lib/metric-format";

type PeriodKey = "week" | "month" | "quarter" | "year";

interface Metric {
  id: string;
  code: string;
  name: string;
  unitLabel?: string;
  displayScale?: number;
  decimals?: number;
  cols: Record<string, number | null>;
  classCols?: Array<{ classificationId: string; label: string; cols: Record<string, number | null> }>;
  latestDate?: string | null;
  status?: { monthState?: string };
}

interface Group {
  id: string;
  name: string;
  metrics: Metric[];
}

function fmtUsdCompact(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000)
    return `${(value / 1_000_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} tỷ USD`;
  if (abs >= 1_000_000)
    return `${(value / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} triệu USD`;
  if (abs >= 1_000)
    return `${(value / 1_000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} nghìn USD`;
  return `${value.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} USD`;
}

function formatMetricValue(value: number | null | undefined, metric: Metric, style: any) {
  if (value === null || value === undefined) return "—";
  if (String(metric.unitLabel || "").toUpperCase().includes("USD")) return fmtUsdCompact(value);
  return fmtMetricCompact(value, style, { withUnit: true });
}

function formatMetricShort(value: number | null | undefined, metric: Metric, style: any) {
  if (value === null || value === undefined) return "—";
  if (String(metric.unitLabel || "").toUpperCase().includes("USD")) return fmtUsdCompact(value);
  return fmtMetricCompact(value, style, { withUnit: false });
}

function statusBadge(metric: Metric) {
  const state = metric.status?.monthState;
  if (state === "LOCKED") return <Badge variant="success">Đã chốt</Badge>;
  if (state === "CONFIRMED") return <Badge variant="success">Đã xác nhận</Badge>;
  if (state === "RECORDED") return <Badge variant="warning">Đã nhập</Badge>;
  return <Badge variant="outline">Chưa nhập</Badge>;
}

export function GroupMetricCards({
  groups,
  period,
  periodLabel,
}: {
  groups: Group[];
  period: PeriodKey;
  periodLabel: string;
}) {
  if (!groups.length) {
    return (
      <Card className="p-6 text-center">
        <BarChart3 className="mx-auto h-6 w-6 text-v5-muted" />
        <p className="mt-2 text-[12px] text-v5-muted">
          Chưa có nhóm chỉ tiêu. Vào Cấu hình → Nhóm &amp; chỉ tiêu để tạo.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.id} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-v5-accent" />
              <h2 className="truncate text-[13px] font-semibold text-v5-ink">{group.name}</h2>
              <span className="shrink-0 text-[10px] text-v5-muted">{group.metrics.length} chỉ tiêu</span>
            </div>
            <span className="hidden text-[10px] text-v5-muted sm:inline">{periodLabel}</span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {group.metrics.map((metric) => {
              const current = metric.cols[period];
              const year = metric.cols.year;
              const style = {
                displayScale: metric.displayScale || 1,
                decimals: metric.decimals ?? 0,
                unitLabel: metric.unitLabel,
              };
              return (
                <Card key={metric.id} className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-semibold text-v5-ink" title={metric.name}>
                        {metric.name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-v5-muted">{metric.unitLabel || "—"}</p>
                    </div>
                    {statusBadge(metric)}
                  </div>
                  <p className="mt-2 text-xl font-bold tabular-nums text-v5-ink">
                    {formatMetricValue(current, metric, style)}
                  </p>
                  <p className="mt-1 text-[10px] text-v5-muted">
                    Lũy kế năm:{" "}
                    <span className="font-semibold text-v5-ink">
                      {formatMetricValue(year, metric, style)}
                    </span>
                  </p>
                  {metric.classCols && metric.classCols.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1 border-t border-v5-line/60 pt-1.5">
                      {metric.classCols.slice(0, 3).map((cls) => (
                        <span
                          key={cls.classificationId || cls.label}
                          className="rounded border border-v5-line bg-v5-bg px-1.5 py-0.5 text-[10px] text-v5-muted"
                          title={`${cls.label}: ${formatMetricValue(cls.cols[period], metric, style)}`}
                        >
                          {cls.label}:{" "}
                          <strong className="text-v5-ink">
                            {formatMetricShort(cls.cols[period], metric, style)}
                          </strong>
                        </span>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
