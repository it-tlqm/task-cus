"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/v5/ui/card";
import { Badge } from "@/components/v5/ui/badge";

interface Metric {
  id: string;
  code: string;
  name: string;
  displayScale?: number;
  decimals?: number;
  unitLabel?: string;
  cols: Record<string, number | null>;
  classCols?: Array<{ classificationId: string; label: string; cols: Record<string, number | null> }>;
}

function toTy(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  return Math.round((value / 1_000_000_000) * 10) / 10;
}

function shortNumber(value: number) {
  return `${value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tỷ`;
}

function compactBarLabel(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

const PIE_COLORS = [
  "var(--v5-accent)",
  "var(--v5-gold)",
  "var(--v5-danger)",
  "var(--v5-success)",
  "var(--v5-muted)",
];

export function RevenueCharts({ metrics, comparison }: { metrics: Metric[]; comparison?: any }) {
  const tax = metrics.find((metric) => metric.code === "THU_NSNN");
  const row = comparison?.rows?.[0];

  const monthCumTy = toTy(row?.monthCum);
  const prevMonthTy = toTy(row?.prevMonth?.value);
  const lastYearTy = toTy(row?.samePeriodLastYear?.value);
  const monthPlanTy = toTy(row?.monthPlan?.targetValue);

  const yearCumTy = toTy(tax?.cols?.year);
  const btcTy = toTy(row?.btc?.targetValue);
  const ubndTy = toTy(row?.ubnd?.targetValue);

  const monthlyComparison = [
    { key: "current", name: "Kỳ này", value: monthCumTy, color: "var(--v5-accent)" },
    { key: "prev", name: "Tháng trước", value: prevMonthTy, color: "#64748B" },
    { key: "lastYear", name: "Cùng kỳ", value: lastYearTy, color: "#94A3B8" },
    { key: "plan", name: "KH tháng", value: monthPlanTy, color: "var(--v5-gold)" },
  ].filter((item): item is { key: string; name: string; value: number; color: string } => item.value !== null);

  const yearlyComparison = [
    { key: "year", name: "Lũy kế năm", value: yearCumTy, color: "var(--v5-accent)" },
    { key: "btc", name: "Chỉ tiêu BTC", value: btcTy, color: "var(--v5-gold)" },
    { key: "ubnd", name: "Chỉ tiêu UBND", value: ubndTy, color: "#64748B" },
  ].filter((item): item is { key: string; name: string; value: number; color: string } => item.value !== null);

  const useYearlyComparison = monthCumTy === null && yearlyComparison.length >= 2;
  const comparisonData = useYearlyComparison ? yearlyComparison : monthlyComparison;

  const classData = (tax?.classCols || []).map((item) => ({
    name: item.label,
    month: toTy(item.cols.month),
    year: toTy(item.cols.year),
  }));
  const hasMonthClass = classData.some((item) => item.month !== null && item.month > 0);

  const monthPieData = classData
    .filter((item): item is { name: string; month: number; year: number | null } => item.month !== null && item.month > 0)
    .map((item) => ({ name: item.name, value: item.month }));
  const yearPieData = classData
    .filter((item): item is { name: string; month: number | null; year: number } => item.year !== null && item.year > 0)
    .map((item) => ({ name: item.name, value: item.year }));

  const pieIsYearlyFallback = monthPieData.length === 0 && yearPieData.length > 0;
  const pieData = pieIsYearlyFallback ? yearPieData : monthPieData;
  const pieTotal = pieData.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-2 pb-2">
          <div>
            <CardTitle>{useYearlyComparison ? "Tiến độ thu năm vs Chỉ tiêu" : "So sánh số thu"}</CardTitle>
            <CardDescription>
              {useYearlyComparison
                ? "Lũy kế năm so với chỉ tiêu BTC và UBND tỉnh · tỷ đồng"
                : "Kỳ này, tháng trước, cùng kỳ và kế hoạch · tỷ đồng"}
            </CardDescription>
          </div>
          {useYearlyComparison && prevMonthTy !== null && (
            <Badge variant="outline" className="shrink-0 tabular-nums">
              Tháng trước: {shortNumber(prevMonthTy)}
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          <div className="h-[250px]">
            {comparisonData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--v5-line)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--v5-muted)" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(value) => `${value}`} tick={{ fontSize: 10, fill: "var(--v5-muted)" }} axisLine={false} tickLine={false} width={40} />
                  <Tooltip formatter={(value: any) => shortNumber(Number(value))} />
                  <Bar dataKey="value" maxBarSize={48} radius={[5, 5, 0, 0]}>
                    {comparisonData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                    <LabelList
                      dataKey="value"
                      position="top"
                      formatter={compactBarLabel}
                      style={{ fontSize: 10, fontWeight: 600, fill: "var(--v5-ink)" }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-v5-muted">Chưa có dữ liệu so sánh</div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-2 pb-2">
          <div>
            <CardTitle>Thu theo phân loại</CardTitle>
            <CardDescription>
              {hasMonthClass
                ? "Lũy kế tháng và lũy kế năm · tỷ đồng"
                : "Lũy kế năm theo nhóm hàng · tỷ đồng"}
            </CardDescription>
          </div>
          {!hasMonthClass && (
            <Badge variant="outline" className="shrink-0">
              Lũy kế năm
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          <div className="h-[250px]">
            {classData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classData} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--v5-line)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--v5-muted)" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--v5-muted)" }} axisLine={false} tickLine={false} width={40} />
                  <Tooltip formatter={(value: any) => shortNumber(Number(value))} />
                  {hasMonthClass && <Legend wrapperStyle={{ fontSize: 10 }} />}
                  {hasMonthClass && (
                    <Bar dataKey="month" name="Lũy kế tháng" maxBarSize={36} fill="var(--v5-accent)" radius={[4, 4, 0, 0]} />
                  )}
                  <Bar
                    dataKey="year"
                    name="Lũy kế năm"
                    maxBarSize={hasMonthClass ? 36 : 48}
                    fill={hasMonthClass ? "var(--v5-gold)" : "var(--v5-accent)"}
                    radius={[4, 4, 0, 0]}
                  >
                    {!hasMonthClass && (
                      <LabelList
                        dataKey="year"
                        position="top"
                        formatter={compactBarLabel}
                        style={{ fontSize: 10, fontWeight: 600, fill: "var(--v5-ink)" }}
                      />
                    )}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-v5-muted">Chưa có phân loại</div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-2 pb-2">
          <div>
            <CardTitle>{pieIsYearlyFallback ? "Cơ cấu thuế lũy kế năm" : "Cơ cấu thuế tháng"}</CardTitle>
            <CardDescription>
              {pieIsYearlyFallback
                ? "Tháng hiện tại chưa có phát sinh · hiển thị tỷ trọng năm"
                : "Tỷ trọng các loại hàng trong lũy kế tháng"}
            </CardDescription>
          </div>
          {pieIsYearlyFallback && (
            <Badge variant="outline" className="shrink-0">
              Lũy kế năm
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          {pieData.length > 0 ? (
            <div className="flex flex-col gap-2">
              <div className="h-[168px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={44}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {pieData.map((_, index) => (
                        <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: any) => shortNumber(Number(value))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1 border-t border-v5-line/70 pt-2">
                {pieData.map((item, index) => {
                  const pct = pieTotal > 0 ? (item.value / pieTotal) * 100 : 0;
                  return (
                    <div key={item.name} className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }}
                        />
                        <span className="truncate text-v5-ink">{item.name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 tabular-nums">
                        <span className="font-semibold text-v5-ink">{shortNumber(item.value)}</span>
                        <span className="w-11 text-right text-[10px] text-v5-muted">
                          {pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid h-[250px] place-items-center text-xs text-v5-muted">Chưa có dữ liệu phân loại</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
