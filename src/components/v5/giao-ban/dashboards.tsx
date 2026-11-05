"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  FileSearch,
  Layers,
  Minus,
  PackageSearch,
  Scale,
  ShieldAlert,
  Ship,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/v5/ui/card";
import { fmtMetricCompact, fmtPercent } from "@/lib/metric-format";

// ------------------------------------------------------------
// Kiểu dữ liệu dùng chung (khớp /api/metrics/summary)
// ------------------------------------------------------------

export interface SummaryTarget {
  id: string;
  label: string;
  comparisonKind: string;
  periodType: string;
  targetValue: number;
  percent: number | null;
  percentText?: string | null;
  direction?: string;
}

export interface SummaryMetric {
  id: string;
  code: string;
  name: string;
  unitLabel?: string;
  displayScale?: number;
  decimals?: number;
  valueKind?: string;
  showOnDashboard?: boolean;
  cols: Record<string, number | null>;
  targets?: SummaryTarget[];
  status?: { monthState?: string };
}

export interface SummaryGroup {
  id: string;
  code: string;
  name: string;
  metrics: SummaryMetric[];
}

export interface ComparisonBlock {
  value?: number | null;
  targetValue?: number | null;
  percent?: number | null;
  label?: string | null;
}

export interface ComparisonRow {
  code: string;
  yearCum?: number | null;
  monthCum?: number | null;
  btc?: ComparisonBlock;
  ubnd?: ComparisonBlock;
  monthPlan?: ComparisonBlock;
  prevMonth?: ComparisonBlock;
  samePeriodLastYear?: ComparisonBlock;
}

export interface SummaryData {
  range?: {
    week?: { label?: string; startDate?: string; endDate?: string };
  };
  groups?: SummaryGroup[];
  comparison?: { rows?: ComparisonRow[] };
  dataQuality?: {
    demoPresent?: boolean;
    demoEntries?: number;
    demoBaselines?: number;
    demoTargets?: number;
  };
}

export type PeriodKey = "week" | "month" | "quarter" | "year";

export function buildMetricMap(groups: SummaryGroup[] | undefined) {
  const map = new Map<string, SummaryMetric>();
  for (const group of groups || []) {
    for (const metric of group.metrics || []) map.set(metric.code, metric);
  }
  return map;
}

export function fmtValue(metric: SummaryMetric | undefined, value: number | null | undefined) {
  if (!metric || value === null || value === undefined) return "—";
  const unit = String(metric.unitLabel || "").toLowerCase();
  const scale = metric.displayScale || 1;
  if (unit.includes("usd") && scale < 1_000_000) {
    const abs = Math.abs(value);
    if (abs >= 1_000_000_000) {
      return `${(value / 1_000_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} tỷ USD`;
    }
    if (abs >= 1_000_000) {
      return `${(value / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} triệu USD`;
    }
  }
  return fmtMetricCompact(value, {
    displayScale: scale,
    decimals: metric.decimals ?? 0,
    unitLabel: metric.unitLabel,
  });
}

export function fmtCount(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
}

function percentTone(value: number) {
  if (value >= 100) return "bg-v5-success-soft text-v5-success";
  if (value >= 80) return "bg-v5-gold-soft text-v5-gold-ink";
  return "bg-v5-danger-soft text-v5-danger";
}

function PercentBadge({ value }: { value: number }) {
  const Icon = value >= 100 ? ArrowUpRight : value >= 80 ? Minus : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${percentTone(value)}`}>
      <Icon className="h-3 w-3" />
      {fmtPercent(value)}
    </span>
  );
}

// ------------------------------------------------------------
// Khối hiển thị dùng chung
// ------------------------------------------------------------

export function KpiCard({
  label,
  value,
  hint,
  percent,
  icon: Icon = TrendingUp,
}: {
  label: string;
  value: string;
  hint?: string;
  percent?: number | null;
  icon?: React.ElementType;
}) {
  return (
    <Card className="p-3.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-v5-muted">{label}</p>
        <Icon className="h-4 w-4 shrink-0 text-v5-accent" />
      </div>
      <p className="mt-1 text-[22px] font-bold leading-tight tabular-nums text-v5-ink">{value}</p>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-v5-muted">
        {percent !== null && percent !== undefined && <PercentBadge value={percent} />}
        {hint ? <span>{hint}</span> : null}
      </div>
    </Card>
  );
}

export function ProgressRow({
  label,
  percent,
  value,
  target,
  metric,
}: {
  label: string;
  percent: number | null | undefined;
  value: number | null | undefined;
  target: number | null | undefined;
  metric?: SummaryMetric;
}) {
  const width = Math.max(0, Math.min(100, percent || 0));
  const barTone = width >= 100 ? "bg-v5-success" : width >= 80 ? "bg-v5-gold" : "bg-v5-accent";
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-v5-ink">{label}</span>
        <span className="font-semibold tabular-nums text-v5-ink">
          {percent === null || percent === undefined ? "—" : fmtPercent(percent)}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-v5-bg">
        <div className={`h-full rounded-full ${barTone}`} style={{ width: `${width}%` }} />
      </div>
      <div className="mt-0.5 flex flex-wrap justify-between gap-1 text-[10px] text-v5-muted">
        <span>Thực hiện: {fmtValue(metric, value)}</span>
        <span>Chỉ tiêu: {fmtValue(metric, target)}</span>
      </div>
    </div>
  );
}

export function SimpleBarChart({
  title,
  description,
  data,
  height = 230,
  valueSuffix = "",
  formatter,
}: {
  title: string;
  description?: string;
  data: Array<{ name: string; value: number | null; tone?: "accent" | "gold" | "muted" | "success" | "danger" }>;
  height?: number;
  valueSuffix?: string;
  formatter?: (value: number) => string;
}) {
  const hasData = data.some((item) => item.value !== null && item.value !== 0);
  return (
    <Card className="p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[12px] font-semibold text-v5-ink">{title}</h3>
          {description ? <p className="text-[10px] text-v5-muted">{description}</p> : null}
        </div>
      </div>
      <div className="mt-2" style={{ height }}>
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--v5-line)" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 9, fill: "var(--v5-muted)" }}
                axisLine={false}
                tickLine={false}
                interval={0}
                angle={-22}
                textAnchor="end"
                height={56}
              />
              <YAxis
                tick={{ fontSize: 9, fill: "var(--v5-muted)" }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <Tooltip
                cursor={{ fill: "var(--v5-bg)" }}
                formatter={(value: any) =>
                  `${formatter ? formatter(Number(value)) : Number(value).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}${valueSuffix}`
                }
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {data.map((item, index) => (
                  <Cell
                    key={`${item.name}-${index}`}
                    fill={
                      item.tone === "gold"
                        ? "var(--v5-gold)"
                        : item.tone === "muted"
                          ? "var(--v5-muted)"
                          : item.tone === "success"
                            ? "var(--v5-success)"
                            : item.tone === "danger"
                              ? "var(--v5-danger)"
                              : "var(--v5-accent)"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-v5-line text-[11px] text-v5-muted">
            Chưa có số liệu cho kỳ này
          </div>
        )}
      </div>
    </Card>
  );
}

export interface TableColumn {
  key: string;
  label: string;
  align?: "left" | "right";
}

export interface TableRow {
  key: string;
  label: string;
  values: string[];
  tones?: Array<"up" | "down" | "muted" | undefined>;
  note?: string;
}

export function MetricTable({
  title,
  description,
  columns,
  rows,
  emptyText,
  firstColumnLabel = "Nội dung",
}: {
  title: string;
  description?: string;
  columns: TableColumn[];
  rows: TableRow[];
  emptyText?: string;
  firstColumnLabel?: string;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-v5-line px-3 py-2">
        <h3 className="text-[12px] font-semibold text-v5-ink">{title}</h3>
        {description ? <p className="text-[10px] text-v5-muted">{description}</p> : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left">
          <thead>
            <tr className="border-b border-v5-line bg-v5-bg/60 text-[10px] uppercase tracking-wide text-v5-muted">
              <th className="px-3 py-1.5 font-semibold">{firstColumnLabel}</th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={`whitespace-nowrap px-3 py-1.5 font-semibold ${column.align === "right" ? "text-right" : "text-left"}`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-v5-line">
            {rows.map((row) => (
              <tr key={row.key} className="hover:bg-v5-bg/40">
                <td className="px-3 py-1.5 text-[11px] text-v5-ink">
                  {row.label}
                  {row.note ? <span className="ml-1 text-[10px] text-v5-muted">{row.note}</span> : null}
                </td>
                {row.values.map((value, index) => {
                  const tone = row.tones?.[index];
                  return (
                    <td
                      key={columns[index]?.key || index}
                      className={`whitespace-nowrap px-3 py-1.5 text-[11px] tabular-nums ${
                        columns[index]?.align === "right" ? "text-right" : ""
                      } ${
                        tone === "up"
                          ? "font-semibold text-v5-success"
                          : tone === "down"
                            ? "font-semibold text-v5-danger"
                            : tone === "muted"
                              ? "text-v5-muted"
                              : "text-v5-ink"
                      }`}
                    >
                      {value}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={columns.length + 1} className="px-3 py-6 text-center text-[11px] text-v5-muted">
                  {emptyText || "Chưa có chỉ tiêu nào được cấu hình"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------
// Tiện ích tính toán
// ------------------------------------------------------------

function rowOf(comparison: SummaryData["comparison"], code: string) {
  return comparison?.rows?.find((row) => row.code === code);
}

function targetOf(metric: SummaryMetric | undefined, comparisonKind: string) {
  return metric?.targets?.find((target) => target.comparisonKind === comparisonKind);
}

/** Tỷ lệ hoàn thành: ưu tiên % do hệ thống tính, nếu chưa có thì tính trực tiếp từ chỉ tiêu. */
export function effectivePercent(
  target: SummaryTarget | undefined,
  value: number | null | undefined,
) {
  if (target?.percent !== null && target?.percent !== undefined) return target.percent;
  if (!target?.targetValue || value === null || value === undefined) return null;
  if (target.direction === "DOWN") {
    return value > 0 ? Math.round((target.targetValue / value) * 10000) / 100 : null;
  }
  return Math.round((value / target.targetValue) * 10000) / 100;
}

function changeTone(percent: number | null | undefined): "up" | "down" | "muted" | undefined {
  if (percent === null || percent === undefined) return "muted";
  if (percent > 0) return "up";
  if (percent < 0) return "down";
  return "muted";
}

function changeText(percent: number | null | undefined) {
  if (percent === null || percent === undefined) return "—";
  return `${percent > 0 ? "+" : ""}${percent.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
}

function metricRow(
  metric: SummaryMetric | undefined,
  options: { target?: boolean; lastYear?: ComparisonRow } = {},
): TableRow {
  const lastYear = options.lastYear?.samePeriodLastYear;
  const values = [
    fmtValue(metric, metric?.cols.week),
    fmtValue(metric, metric?.cols.month),
    fmtValue(metric, metric?.cols.year),
  ];
  if (options.target) {
    const target = metric?.targets?.[0];
    values.push(fmtValue(metric, target?.targetValue));
    values.push(target?.percent != null ? fmtPercent(target.percent) : "—");
  }
  if (options.lastYear) {
    values.push(fmtValue(metric, lastYear?.value));
    values.push(changeText(lastYear?.percent));
  }
  return {
    key: metric?.code || "unknown",
    label: metric?.name || "—",
    values,
  };
}

// ------------------------------------------------------------
// Dashboard: Họp giao ban (tổng quan)
// ------------------------------------------------------------

export function OverviewDashboard({
  groups,
  comparison,
}: {
  groups: SummaryGroup[];
  comparison?: SummaryData["comparison"];
}) {
  const map = buildMetricMap(groups);
  const totalMetrics = Array.from(map.values()).length;
  const entered = Array.from(map.values()).filter((metric) => metric.cols.week !== null && metric.cols.week !== undefined).length;

  const cards = [
    { code: "THU_NSNN", label: "Thu NSNN tuần", icon: Banknote },
    { code: "XNK_USD", label: "Kim ngạch XNK tuần", icon: Ship },
    { code: "KS_BG", label: "Bắt giữ, xử lý", icon: ShieldAlert },
    { code: "KT_CUOC", label: "Cuộc KTSTQ", icon: FileSearch },
  ].map((item) => {
    const metric = map.get(item.code);
    return {
      ...item,
      value: fmtValue(metric, metric?.cols.week),
      hint: `Lũy kế năm: ${fmtValue(metric, metric?.cols.year)}`,
    };
  });

  const groupRows: TableRow[] = groups.map((group) => {
    const metrics = group.metrics || [];
    const filled = metrics.filter((metric) => metric.cols.week !== null && metric.cols.week !== undefined).length;
    const keyMetric = metrics.find((metric) => metric.showOnDashboard) || metrics[0];
    return {
      key: group.code || group.id,
      label: group.name,
      values: [
        `${filled}/${metrics.length}`,
        fmtValue(keyMetric, keyMetric?.cols.week),
        fmtValue(keyMetric, keyMetric?.cols.year),
      ],
    };
  });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <KpiCard key={card.code} label={card.label} value={card.value} hint={card.hint} icon={card.icon} />
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.4fr_1fr]">
        <MetricTable
          title="Tình hình nhập liệu theo nhóm"
          description={`${entered}/${totalMetrics} chỉ tiêu đã có số liệu tuần này`}
          columns={[
            { key: "filled", label: "Đã nhập", align: "right" },
            { key: "week", label: "Chỉ tiêu chính (tuần)", align: "right" },
            { key: "year", label: "Lũy kế năm", align: "right" },
          ]}
          rows={groupRows}
        />
        <Card className="p-3">
          <h3 className="text-[12px] font-semibold text-v5-ink">Gợi ý cho cuộc họp</h3>
          <ul className="mt-2 space-y-1.5 text-[11px] text-v5-muted">
            <li>• Kiểm tra các nhóm còn thiếu số liệu tuần trước khi họp.</li>
            <li>• Đối chiếu Thu NSNN với chỉ tiêu Bộ Tài chính và UBND tỉnh.</li>
            <li>• Xem chi tiết từng lĩnh vực ở các tab bên cạnh.</li>
            <li>• Ghi biên bản họp ở tab Tổng hợp báo cáo.</li>
          </ul>
          {comparison?.rows?.length ? (
            <div className="mt-3 rounded-lg border border-v5-line bg-v5-bg/60 p-2.5 text-[10px] text-v5-muted">
              Đã có bảng so sánh tháng trước / cùng kỳ cho {comparison.rows.length} chỉ tiêu.
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Dashboard: Thu NSNN
// ------------------------------------------------------------

export function ThueDashboard({
  groups,
  comparison,
}: {
  groups: SummaryGroup[];
  comparison?: SummaryData["comparison"];
}) {
  const map = buildMetricMap(groups);
  const tax = map.get("THU_NSNN");
  const row = rowOf(comparison, "THU_NSNN");
  const btc = targetOf(tax, "BTC_YEAR");
  const ubnd = targetOf(tax, "UBND_YEAR");
  const monthPlan = targetOf(tax, "MONTH_PLAN");

  const btcPercent = effectivePercent(btc, tax?.cols.year) ?? row?.btc?.percent ?? null;
  const ubndPercent = effectivePercent(ubnd, tax?.cols.year) ?? row?.ubnd?.percent ?? null;
  const monthPercent = effectivePercent(monthPlan, tax?.cols.month) ?? row?.monthPlan?.percent ?? null;

  const cards: Array<{ label: string; value: string; hint: string; percent?: number | null }> = [
    { label: "Số thu trong tuần", value: fmtValue(tax, tax?.cols.week), hint: "Tuần đang chọn" },
    { label: "Lũy kế tháng", value: fmtValue(tax, tax?.cols.month), hint: "Cộng dồn trong tháng" },
    { label: "Lũy kế năm", value: fmtValue(tax, tax?.cols.year), hint: "Cộng dồn từ đầu năm" },
    {
      label: "Đạt KH Bộ Tài chính",
      value: btcPercent != null ? fmtPercent(btcPercent) : "—",
      hint: btc?.percentText || "Chưa có chỉ tiêu",
      percent: btcPercent,
    },
    {
      label: "Đạt KH UBND tỉnh",
      value: ubndPercent != null ? fmtPercent(ubndPercent) : "—",
      hint: ubnd?.percentText || "Chưa có chỉ tiêu",
      percent: ubndPercent,
    },
    {
      label: "Đạt KH tháng",
      value: monthPercent != null ? fmtPercent(monthPercent) : "—",
      hint: monthPlan?.percentText || "Chưa có chỉ tiêu",
      percent: monthPercent,
    },
  ];

  const toTy = (value: number | null | undefined) =>
    value === null || value === undefined ? null : Math.round((value / 1_000_000_000) * 10) / 10;

  const compareData = [
    { name: "Kỳ này", value: toTy(row?.monthCum), tone: "accent" as const },
    { name: "Tháng trước", value: toTy(row?.prevMonth?.value), tone: "muted" as const },
    { name: "Cùng kỳ 2025", value: toTy(row?.samePeriodLastYear?.value), tone: "muted" as const },
    { name: "Chỉ tiêu tháng", value: toTy(row?.monthPlan?.targetValue), tone: "gold" as const },
  ];

  const otherCodes = [
    "PHI_PS",
    "PHI_THU",
    "PHI_CON",
    "MGH_HOAN_BO",
    "MGH_HOAN_TIEN",
    "MGH_KT_BO",
    "MGH_KT_TIEN",
    "NO_THUE",
    "XOA_NO",
  ];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {cards.map((card) => (
          <KpiCard
            key={card.label}
            label={card.label}
            value={card.value}
            hint={card.hint}
            percent={card.percent}
            icon={Banknote}
          />
        ))}
      </div>

      {monthPercent == null && (
        <div className="flex justify-end">
          <Link
            href="/giao-ban/cau-hinh?tab=TARGET&metric=THU_NSNN"
            className="text-[11px] font-semibold text-v5-accent hover:underline"
          >
            Nhập chỉ tiêu giao tháng để tính % hoàn thành →
          </Link>
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-[1fr_1.3fr]">
        <Card className="p-3">
          <h3 className="text-[12px] font-semibold text-v5-ink">Tiến độ chỉ tiêu năm</h3>
          <p className="text-[10px] text-v5-muted">So sánh thực hiện lũy kế với chỉ tiêu được giao</p>
          <div className="mt-3 space-y-3">
            <ProgressRow
              label="Bộ Tài chính giao"
              percent={btcPercent}
              value={tax?.cols.year}
              target={btc?.targetValue ?? row?.btc?.targetValue}
              metric={tax}
            />
            <ProgressRow
              label="UBND tỉnh giao"
              percent={ubndPercent}
              value={tax?.cols.year}
              target={ubnd?.targetValue ?? row?.ubnd?.targetValue}
              metric={tax}
            />
            <ProgressRow
              label="Kế hoạch tháng"
              percent={monthPercent}
              value={tax?.cols.month}
              target={monthPlan?.targetValue ?? row?.monthPlan?.targetValue}
              metric={tax}
            />
          </div>
        </Card>

        <SimpleBarChart
          title="So sánh số thu"
          description="Đơn vị: tỷ đồng"
          data={compareData}
          formatter={(value) => value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}
          valueSuffix=" tỷ"
          height={240}
        />
      </div>

      <MetricTable
        title="Các chỉ tiêu thu khác"
        description="Số liệu theo tuần, tháng và lũy kế năm"
        columns={[
          { key: "week", label: "Tuần", align: "right" },
          { key: "month", label: "Tháng", align: "right" },
          { key: "year", label: "Lũy kế năm", align: "right" },
        ]}
        rows={otherCodes
          .map((code) => map.get(code))
          .filter((metric): metric is SummaryMetric => Boolean(metric))
          .map((metric) => metricRow(metric))}
      />
    </div>
  );
}

// ------------------------------------------------------------
// Dashboard: Kim ngạch XNK
// ------------------------------------------------------------

export function KimNgachDashboard({
  groups,
  comparison,
}: {
  groups: SummaryGroup[];
  comparison?: SummaryData["comparison"];
}) {
  const map = buildMetricMap(groups);
  const xnkTk = map.get("XNK_TK");
  const xnkUsd = map.get("XNK_USD");
  const gsTk = map.get("GS_TK");
  const gsUsd = map.get("GS_USD");
  const dn = map.get("DN_PS");
  const cdbTk = map.get("CDB_TK");
  const cdbUsd = map.get("CDB_USD");

  const totalUsd =
    xnkUsd?.cols.week !== null && xnkUsd?.cols.week !== undefined
      ? (xnkUsd?.cols.week || 0) + (gsUsd?.cols.week || 0)
      : null;

  const cards = [
    { label: "TK XNK tuần", value: fmtValue(xnkTk, xnkTk?.cols.week), hint: `Lũy kế năm: ${fmtValue(xnkTk, xnkTk?.cols.year)}` },
    { label: "KN XNK tuần", value: fmtValue(xnkUsd, xnkUsd?.cols.week), hint: `Lũy kế năm: ${fmtValue(xnkUsd, xnkUsd?.cols.year)}` },
    { label: "TK giám sát tuần", value: fmtValue(gsTk, gsTk?.cols.week), hint: `Lũy kế năm: ${fmtValue(gsTk, gsTk?.cols.year)}` },
    { label: "KN giám sát tuần", value: fmtValue(gsUsd, gsUsd?.cols.week), hint: `Lũy kế năm: ${fmtValue(gsUsd, gsUsd?.cols.year)}` },
    { label: "Tổng kim ngạch tuần", value: fmtValue(xnkUsd, totalUsd), hint: "XNK + giám sát" },
    { label: "Doanh nghiệp phát sinh", value: fmtValue(dn, dn?.cols.week), hint: `Lũy kế năm: ${fmtValue(dn, dn?.cols.year)}` },
  ];

  const toMillionUsd = (value: number | null | undefined) =>
    value === null || value === undefined ? null : Math.round((value / 1_000_000) * 10) / 10;

  const tkChart = [
    { name: "Tuần", value: xnkTk?.cols.week ?? null, tone: "accent" as const },
    { name: "Tháng", value: xnkTk?.cols.month ?? null, tone: "accent" as const },
    { name: "Lũy kế năm", value: xnkTk?.cols.year ?? null, tone: "gold" as const },
  ];
  const usdChart = [
    { name: "Tuần", value: toMillionUsd(xnkUsd?.cols.week), tone: "accent" as const },
    { name: "Tháng", value: toMillionUsd(xnkUsd?.cols.month), tone: "accent" as const },
    { name: "Lũy kế năm", value: toMillionUsd(xnkUsd?.cols.year), tone: "gold" as const },
  ];

  const detailCodes = ["XNK_TK", "XNK_USD", "GS_TK", "GS_USD", "CDB_TK", "CDB_USD", "DN_PS"];

  const detailRows: TableRow[] = detailCodes
    .map((code) => map.get(code))
    .filter((metric): metric is SummaryMetric => Boolean(metric))
    .map((metric) => {
      const row = rowOf(comparison, metric.code);
      const percent = row?.samePeriodLastYear?.percent;
      return {
        key: metric.code,
        label: metric.name,
        values: [
          fmtValue(metric, metric.cols.week),
          fmtValue(metric, metric.cols.month),
          fmtValue(metric, metric.cols.year),
          fmtValue(metric, row?.samePeriodLastYear?.value),
          changeText(percent),
        ],
        tones: [undefined, undefined, undefined, "muted" as const, changeTone(percent)],
      };
    });

  const sumNullable = (a: number | null | undefined, b: number | null | undefined) =>
    a === null || a === undefined ? (b ?? null) : b === null || b === undefined ? a : a + b;
  const totalMonth = sumNullable(xnkUsd?.cols.month, gsUsd?.cols.month);
  const totalYear = sumNullable(xnkUsd?.cols.year, gsUsd?.cols.year);
  const totalLastYear = sumNullable(
    rowOf(comparison, "XNK_USD")?.samePeriodLastYear?.value,
    rowOf(comparison, "GS_USD")?.samePeriodLastYear?.value,
  );
  const totalPercent =
    totalLastYear && totalYear !== null ? ((totalYear - totalLastYear) / totalLastYear) * 100 : null;
  detailRows.push({
    key: "TOTAL_USD",
    label: "Tổng kim ngạch (XNK + giám sát)",
    values: [
      fmtValue(xnkUsd, totalUsd),
      fmtValue(xnkUsd, totalMonth),
      fmtValue(xnkUsd, totalYear),
      fmtValue(xnkUsd, totalLastYear),
      changeText(totalPercent),
    ],
    tones: [undefined, undefined, undefined, "muted", changeTone(totalPercent)],
  });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {cards.map((card) => (
          <KpiCard key={card.label} label={card.label} value={card.value} hint={card.hint} icon={Ship} />
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <SimpleBarChart title="Số tờ khai XNK theo kỳ" description="Tờ khai" data={tkChart} height={230} />
        <SimpleBarChart
          title="Kim ngạch XNK theo kỳ"
          description="Đơn vị: triệu USD"
          data={usdChart}
          formatter={(value) => value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}
          valueSuffix=" triệu USD"
          height={230}
        />
      </div>

      <MetricTable
        title="Bảng chi tiết lũy kế"
        description="So sánh cùng kỳ năm trước"
        columns={[
          { key: "week", label: "Tuần", align: "right" },
          { key: "month", label: "Tháng", align: "right" },
          { key: "year", label: "Lũy kế năm", align: "right" },
          { key: "lastYear", label: "Cùng kỳ 2025", align: "right" },
          { key: "change", label: "Tăng/giảm", align: "right" },
        ]}
        rows={detailRows}
      />
    </div>
  );
}

// ------------------------------------------------------------
// Dashboard: Kiểm soát chống buôn lậu
// ------------------------------------------------------------

const KSBL_COUNT_CODES = [
  "KS_BG",
  "KS_VPHC",
  "KS_VPHC_KS",
  "KS_VPHC_TT",
  "KS_PH",
  "KS_TUYEN",
  "KS_TUAN",
  "KS_DTNCNTH",
  "KS_CA",
  "KS_MM",
];

const KSBL_ALL_CODES = [
  "KS_BG",
  "KS_VPHC",
  "KS_VPHC_KS",
  "KS_VPHC_TT",
  "KS_PHAT",
  "KS_PH",
  "KS_HS",
  "KS_TUYEN",
  "KS_TUAN",
  "KS_DTNCNTH",
  "KS_CA",
  "KS_MM",
  "KS_CHO_GIO",
  "KS_CHO_LAN",
];

export function KsblDashboard({ groups }: { groups: SummaryGroup[] }) {
  const map = buildMetricMap(groups);
  const bg = map.get("KS_BG");
  const ph = map.get("KS_PH");
  const phat = map.get("KS_PHAT");

  const cards = [
    { code: "KS_BG", label: "Tổng bắt giữ", metric: bg },
    { code: "KS_HS", label: "Chủ trì xử lý hình sự", metric: map.get("KS_HS") },
    { code: "KS_PH", label: "Phối hợp bắt giữ", metric: ph },
    { code: "KS_PHAT", label: "Tiền phạt VPHC", metric: phat },
  ].map((item) => {
    const target = item.metric?.targets?.[0];
    return {
      ...item,
      value: fmtValue(item.metric, item.metric?.cols.year),
      percent: effectivePercent(target, item.metric?.cols.year),
      hint: `Tuần: ${fmtValue(item.metric, item.metric?.cols.week)} · Tháng: ${fmtValue(item.metric, item.metric?.cols.month)}`,
    };
  });

  const chartData = KSBL_ALL_CODES.map((code) => map.get(code))
    .filter((metric): metric is SummaryMetric => Boolean(metric))
    .filter((metric) => (metric.targets || []).length > 0)
    .map((metric) => {
      const target = metric.targets?.[0];
      const percent = effectivePercent(target, metric.cols.year);
      return {
        name: metric.name.length > 16 ? `${metric.name.slice(0, 15)}…` : metric.name,
        value: percent,
        tone: percent !== null && percent >= 100 ? ("success" as const) : ("accent" as const),
      };
    });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <KpiCard key={card.label} label={card.label} value={card.value} hint={card.hint} percent={card.percent} icon={ShieldAlert} />
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.5fr_1fr]">
        <SimpleBarChart
          title="Tỷ lệ hoàn thành chỉ tiêu KSBL (%)"
          description="So với chỉ tiêu năm được giao"
          data={chartData}
          formatter={(value) => value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}
          valueSuffix="%"
          height={250}
        />
        <Card className="p-3">
          <h3 className="text-[12px] font-semibold text-v5-ink">Chỉ tiêu năm</h3>
          <p className="text-[10px] text-v5-muted">Tỷ lệ hoàn thành các chỉ tiêu KSBL đã giao</p>
          <div className="mt-3 space-y-3">
            {KSBL_COUNT_CODES.map((code) => map.get(code))
              .filter((metric): metric is SummaryMetric => Boolean(metric))
              .filter((metric) => (metric.targets || []).length > 0)
              .slice(0, 5)
              .map((metric) => {
                const target = metric.targets?.[0];
                return (
                  <ProgressRow
                    key={metric.code}
                    label={metric.name}
                    percent={effectivePercent(target, metric.cols.year)}
                    value={metric.cols.year}
                    target={target?.targetValue}
                    metric={metric}
                  />
                );
              })}
            {!KSBL_COUNT_CODES.map((code) => map.get(code)).some((metric) => (metric?.targets || []).length > 0) && (
              <div className="rounded-lg border border-dashed border-v5-line px-3 py-6 text-center text-[11px] text-v5-muted">
                Chưa giao chỉ tiêu năm cho nhóm KSBL
              </div>
            )}
          </div>
        </Card>
      </div>

      <MetricTable
        title="Chi tiết kết quả nghiệp vụ"
        description="Theo tuần, tháng, lũy kế năm và tỷ lệ hoàn thành chỉ tiêu"
        columns={[
          { key: "target", label: "KH năm", align: "right" },
          { key: "week", label: "Tuần", align: "right" },
          { key: "month", label: "Tháng", align: "right" },
          { key: "year", label: "Lũy kế năm", align: "right" },
          { key: "percent", label: "% hoàn thành", align: "right" },
        ]}
        rows={KSBL_ALL_CODES.map((code) => map.get(code))
          .filter((metric): metric is SummaryMetric => Boolean(metric))
          .map((metric) => {
            const target = metric.targets?.[0];
            const percent = effectivePercent(target, metric.cols.year);
            return {
              key: metric.code,
              label: metric.name,
              values: [
                target ? fmtValue(metric, target.targetValue) : "—",
                fmtValue(metric, metric.cols.week),
                fmtValue(metric, metric.cols.month),
                fmtValue(metric, metric.cols.year),
                percent != null ? fmtPercent(percent) : "—",
              ],
              tones: ["muted" as const, undefined, undefined, undefined, percent != null && percent >= 100 ? ("up" as const) : undefined],
            };
          })}
      />
    </div>
  );
}

// ------------------------------------------------------------
// Dashboard: Nghiệp vụ khác (QLRR + Tham vấn)
// ------------------------------------------------------------

export function OtherDashboard({ groups }: { groups: SummaryGroup[] }) {
  const map = buildMetricMap(groups);
  const qlrr = ["RR_KH", "RR_NGOAI", "RR_TONG", "RR_TIN"];
  const thamVan = ["TV_TK", "TV_CHO"];

  const rows = (codes: string[]): TableRow[] =>
    codes
      .map((code) => map.get(code))
      .filter((metric): metric is SummaryMetric => Boolean(metric))
      .map((metric) => metricRow(metric));

  const qlrrRows: TableRow[] = qlrr
    .map((code) => map.get(code))
    .filter((metric): metric is SummaryMetric => Boolean(metric))
    .map((metric) => {
      const target = metric.targets?.[0];
      const percent = effectivePercent(target, metric.cols.year);
      return {
        key: metric.code,
        label: metric.name,
        values: [
          fmtValue(metric, metric.cols.week),
          fmtValue(metric, metric.cols.month),
          fmtValue(metric, metric.cols.year),
          percent != null ? fmtPercent(percent) : "—",
        ],
        tones: [undefined, undefined, undefined, percent != null && percent >= 100 ? ("up" as const) : undefined],
      };
    });

  return (
    <div className="grid gap-3 xl:grid-cols-2">
      <MetricTable
        title="Quản lý rủi ro — lũy kế năm"
        description="Hồ sơ xử lý thông tin và tin thiết lập tiêu chí"
        columns={[
          { key: "week", label: "Tuần", align: "right" },
          { key: "month", label: "Tháng", align: "right" },
          { key: "year", label: "Lũy kế năm", align: "right" },
          { key: "percent", label: "% KH", align: "right" },
        ]}
        rows={qlrrRows}
      />
      <MetricTable
        title="Tham vấn trước Hải quan"
        description="Tờ khai tham vấn và tờ khai chờ tham vấn"
        columns={[
          { key: "week", label: "Tuần", align: "right" },
          { key: "month", label: "Tháng", align: "right" },
          { key: "year", label: "Lũy kế năm", align: "right" },
        ]}
        rows={rows(thamVan)}
      />
      <Card className="p-3 xl:col-span-2">
        <h3 className="text-[12px] font-semibold text-v5-ink">Ghi chú nghiệp vụ khác</h3>
        <p className="mt-1 text-[11px] text-v5-muted">
          Số liệu quản lý rủi ro và tham vấn trị giá được nhập tại mục Nhập số liệu. Các chỉ tiêu chưa có số liệu hiển thị “—”.
        </p>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------
// Dashboard: Kiểm tra sau thông quan
// ------------------------------------------------------------

export function KtstqDashboard({ groups }: { groups: SummaryGroup[] }) {
  const map = buildMetricMap(groups);
  const cards = [
    { code: "KT_CUOC", label: "Tổng số cuộc KTSTQ", icon: FileSearch },
    { code: "KT_QD_AN", label: "QĐ ấn định thuế", icon: Scale },
    { code: "KT_TIEN_CN", label: "Tiền chậm nộp", icon: Wallet },
    { code: "KT_QD_XP", label: "QĐ xử phạt VPHC", icon: ShieldAlert },
  ].map((item) => {
    const metric = map.get(item.code);
    return {
      ...item,
      value: fmtValue(metric, metric?.cols.year),
      hint: `Tuần: ${fmtValue(metric, metric?.cols.week)} · Tháng: ${fmtValue(metric, metric?.cols.month)}`,
    };
  });

  const summaryRow: TableRow = {
    key: "2026",
    label: "2026",
    values: [
      "Tất cả",
      fmtCount(map.get("KT_CUOC")?.cols.year),
      fmtCount(map.get("KT_QD")?.cols.year),
      fmtCount(map.get("KT_QD_AN")?.cols.year),
      fmtCount(map.get("KT_TIEN_AN")?.cols.year),
      fmtCount(map.get("KT_TIEN_CN")?.cols.year),
      fmtCount(map.get("KT_QD_XP")?.cols.year),
      fmtCount(map.get("KT_TIEN_XP")?.cols.year),
    ],
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <KpiCard key={card.code} label={card.label} value={card.value} hint={card.hint} icon={card.icon} />
        ))}
      </div>

      <MetricTable
        title="Bảng số liệu KTSTQ năm 2026"
        description="Tổng hợp theo loại hình"
        firstColumnLabel="Năm"
        columns={[
          { key: "type", label: "Loại hình" },
          { key: "cuoc", label: "Số cuộc", align: "right" },
          { key: "qd", label: "QĐ KTSTQ", align: "right" },
          { key: "qdan", label: "QĐ ấn định thuế", align: "right" },
          { key: "tienan", label: "Số tiền ấn định", align: "right" },
          { key: "tiencn", label: "Tiền chậm nộp", align: "right" },
          { key: "qdxp", label: "QĐ xử phạt", align: "right" },
          { key: "tienxp", label: "Tiền phạt", align: "right" },
        ]}
        rows={[summaryRow]}
      />
    </div>
  );
}

// ------------------------------------------------------------
// Dashboard: Tổng hợp báo cáo (khung narrative)
// ------------------------------------------------------------

export function TongHopBaoCao({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <Card className="p-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-v5-accent" />
          <div>
            <h3 className="text-[12px] font-semibold text-v5-ink">Tổng hợp báo cáo tuần</h3>
            <p className="text-[10px] text-v5-muted">
              Công tác văn phòng, hợp tác quốc tế và các công tác phát sinh — nhập trực tiếp vào từng mục.
            </p>
          </div>
        </div>
      </Card>
      {children}
    </div>
  );
}

export const DomainIcons = {
  overview: PackageSearch,
  thue: Banknote,
  kimNgach: Ship,
  ksbl: ShieldAlert,
  other: Layers,
  ktstq: FileSearch,
  report: TrendingUp,
};
