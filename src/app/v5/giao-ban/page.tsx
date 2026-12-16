"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileBarChart2,
  FileDown,
  FileSearch,
  Info,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Ship,
} from "lucide-react";
import { getIsoWeekBounds, getIsoWeekFromDate, getVnDateParts } from "@/lib/period-helper";
import { usePermissions } from "@/hooks/usePermissions";
import { Badge } from "@/components/v5/ui/badge";
import { Button } from "@/components/v5/ui/button";
import { Card } from "@/components/v5/ui/card";
import { GiaoBanNarrativePanel } from "@/components/v5/GiaoBanNarrativePanel";
import { MetricDrilldownDrawer } from "@/components/v5/MetricDrilldownDrawer";
import {
  KimNgachDashboard,
  KsblDashboard,
  KtstqDashboard,
  OtherDashboard,
  OverviewDashboard,
  ThueDashboard,
  TongHopBaoCao,
  type SummaryData,
  type SummaryGroup,
} from "@/components/v5/giao-ban/dashboards";

type TabKey = "hop" | "thue" | "kim-ngach" | "ksbl" | "khac" | "ktstq" | "tong-hop";

const TABS: Array<{ key: TabKey; label: string; icon: React.ElementType }> = [
  { key: "hop", label: "Họp giao ban", icon: ClipboardList },
  { key: "thue", label: "Thu NSNN", icon: Banknote },
  { key: "kim-ngach", label: "Kim ngạch XNK", icon: Ship },
  { key: "ksbl", label: "Kiểm soát CBL", icon: ShieldAlert },
  { key: "khac", label: "Nghiệp vụ khác", icon: Layers },
  { key: "ktstq", label: "Kiểm tra STQ", icon: FileSearch },
  { key: "tong-hop", label: "Tổng hợp báo cáo", icon: FileBarChart2 },
];

export default function V5GiaoBanPage() {
  const { user, can } = usePermissions();
  const now = useMemo(() => new Date(), []);
  const currentIso = useMemo(() => getIsoWeekFromDate(now), [now]);

  const [tab, setTab] = useState<TabKey>("hop");
  const [year, setYear] = useState(currentIso.year);
  const [week, setWeek] = useState(currentIso.weekNumber);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drillMetric, setDrillMetric] = useState<{ id: string; code: string; name: string; unitLabel?: string } | null>(null);

  const bounds = useMemo(() => getIsoWeekBounds(year, week), [year, week]);
  const weekVn = useMemo(() => getVnDateParts(bounds.startAt), [bounds]);
  const month = weekVn.month;
  const quarter = Math.ceil(month / 3);

  const load = useMemo(
    () =>
      async (showSpinner = true) => {
        if (showSpinner) setLoading(true);
        setRefreshing(true);
        setError(null);
        try {
          const params = new URLSearchParams({
            year: String(year),
            week: String(week),
            month: String(month),
            quarter: String(quarter),
            comparison: "1",
          });
          const res = await fetch(`/api/metrics/summary?${params.toString()}`, { cache: "no-store" });
          const json = await res.json().catch(() => ({}));
          if (!res.ok || !json.success) throw new Error(json.error || "Không tải được số liệu giao ban");
          setSummary(json);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Không tải được số liệu giao ban");
        } finally {
          setLoading(false);
          setRefreshing(false);
        }
      },
    [year, week, month, quarter],
  );

  useEffect(() => {
    load();
  }, [load]);

  const groups: SummaryGroup[] = summary?.groups || [];
  const allMetrics = useMemo(() => groups.flatMap((group) => group.metrics || []), [groups]);
  const entered = useMemo(
    () => allMetrics.filter((metric) => metric.cols.week !== null && metric.cols.week !== undefined).length,
    [allMetrics],
  );

  const shiftWeek = (delta: number) => {
    const target = new Date(bounds.startAt.getTime() + delta * 7 * 24 * 60 * 60 * 1000);
    const info = getIsoWeekFromDate(target);
    setYear(info.year);
    setWeek(info.weekNumber);
  };

  const periodKey = `${year}-W${String(week).padStart(2, "0")}`;
  const periodLabel = `Tuần ${week}/${year}`;

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-v5-muted">
        <Loader2 className="h-6 w-6 animate-spin text-v5-accent" />
        <div className="text-sm">Đang tải số liệu giao ban…</div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-v5-danger/30 bg-v5-danger-soft p-5">
        <div className="flex items-start gap-3">
          <FileBarChart2 className="mt-0.5 h-5 w-5 text-v5-danger" />
          <div>
            <h1 className="text-base font-semibold text-v5-danger">Không tải được số liệu giao ban</h1>
            <p className="mt-1 text-sm text-v5-danger/80">{error}</p>
            <Button variant="outline" className="mt-3" onClick={() => load()}>
              <RefreshCw className="h-3.5 w-3.5" /> Thử lại
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-v5-ink">Giao ban tuần</h1>
            {summary?.dataQuality?.demoPresent ? (
              <Badge variant="warning">Còn dữ liệu mẫu</Badge>
            ) : (
              <Badge variant="outline">Dữ liệu thật</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-v5-muted">
            {user?.unitName || "Hải quan cửa khẩu Quốc tế Tà Lùng"} · {bounds.displayRange}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {can("metrics.config") && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/giao-ban/cau-hinh">
                <Settings2 className="h-3.5 w-3.5" /> Cấu hình
              </Link>
            </Button>
          )}
          <Button variant="outline" size="sm" asChild>
            <Link href="/giao-ban/bao-cao">
              <FileDown className="h-3.5 w-3.5" /> Báo cáo
            </Link>
          </Button>
          <Button variant="outline" size="icon" onClick={() => load(false)} disabled={refreshing} aria-label="Làm mới">
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
          <Button size="sm" asChild>
            <Link href="/v5/giao-ban/nhap">
              <Plus className="h-3.5 w-3.5" /> Nhập số liệu
            </Link>
          </Button>
        </div>
      </header>

      <Card className="flex flex-wrap items-center gap-2 px-3 py-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-v5-muted">
          <CalendarDays className="h-3.5 w-3.5 text-v5-accent" /> Chọn tuần
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftWeek(-1)}
            className="flex h-7 w-7 items-center justify-center rounded border border-v5-line bg-v5-surface text-v5-muted hover:text-v5-ink"
            aria-label="Tuần trước"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <select
            value={week}
            onChange={(event) => setWeek(Number(event.target.value))}
            className="h-7 rounded border border-v5-line bg-v5-surface px-2 text-[11px] font-semibold text-v5-ink"
          >
            {Array.from({ length: 53 }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>
                Tuần {value} - {year}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => shiftWeek(1)}
            className="flex h-7 w-7 items-center justify-center rounded border border-v5-line bg-v5-surface text-v5-muted hover:text-v5-ink"
            aria-label="Tuần sau"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <select
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            className="h-7 rounded border border-v5-line bg-v5-surface px-2 text-[11px] font-semibold text-v5-ink"
          >
            {[currentIso.year - 1, currentIso.year, currentIso.year + 1].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setYear(currentIso.year);
              setWeek(currentIso.weekNumber);
            }}
            className="h-7 rounded border border-v5-line bg-v5-bg px-2 text-[10px] font-semibold text-v5-ink"
          >
            Tuần này
          </button>
        </div>
        <span className="text-[11px] text-v5-muted">{bounds.displayRange}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-v5-line bg-v5-bg px-2 py-0.5 text-[10px] font-semibold text-v5-ink">
            <span className="h-1.5 w-1.5 rounded-full bg-v5-success" />
            {entered}/{allMetrics.length} chỉ tiêu đã nhập
          </span>
          <Link
            href="/giao-ban/bao-cao"
            className="text-[11px] font-semibold text-v5-accent hover:underline"
          >
            Chi tiết kết quả tuần
          </Link>
        </div>
      </Card>

      {summary?.dataQuality?.demoPresent && (
        <div className="flex items-start gap-2 rounded-lg border border-v5-gold/40 bg-v5-gold-soft px-3 py-2 text-[11px] text-v5-gold-ink">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Đang hiển thị <b>dữ liệu mẫu (DEMO)</b> để đối chiếu bố cục và cách tính. Số liệu này không phải số chính thức;
            khi nhập số thật, dữ liệu mẫu sẽ được thay thế.
          </span>
        </div>
      )}

      {allMetrics.length > 0 && (
        <details className="rounded-xl border border-v5-line bg-v5-surface px-3.5 py-2.5 text-xs">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 font-semibold text-v5-ink">
            <span className="flex items-center gap-2">
              <FileSearch className="h-3.5 w-3.5 text-v5-accent" />
              Tra cứu lịch sử chỉ tiêu &amp; Theo dõi chưa nhập
              {allMetrics.length - entered > 0 ? (
                <Badge variant="warning">{allMetrics.length - entered} chỉ tiêu chưa nhập</Badge>
              ) : (
                <Badge variant="success">Đủ 100% chỉ tiêu</Badge>
              )}
            </span>
            <span className="text-[11px] font-normal text-v5-muted">Bấm vào từng chỉ tiêu để xem lịch sử nhập/sửa</span>
          </summary>
          <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-v5-line/70 pt-2.5">
            {allMetrics.map((m) => {
              const isEntered =
                m.status?.monthState === "RECORDED" ||
                m.status?.monthState === "CONFIRMED" ||
                m.status?.monthState === "LOCKED" ||
                (m.cols?.week !== null && m.cols?.week !== undefined);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDrillMetric({ id: m.id, code: m.code, name: m.name, unitLabel: m.unitLabel })}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                    isEntered
                      ? "border-v5-line bg-v5-bg text-v5-ink hover:border-v5-accent/40"
                      : "border-v5-warning/40 bg-v5-gold-soft/70 text-v5-gold-ink hover:bg-v5-gold-soft"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${isEntered ? "bg-v5-success" : "bg-v5-warning"}`} />
                  <span className="font-mono text-[10px] font-semibold">{m.code}</span>
                  <span className="max-w-[180px] truncate">{m.name}</span>
                </button>
              );
            })}
          </div>
        </details>
      )}

      <nav className="flex gap-1 overflow-x-auto border-b border-v5-line">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-[12px] font-medium transition-colors ${
                active
                  ? "border-v5-accent text-v5-ink"
                  : "border-transparent text-v5-muted hover:text-v5-ink"
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? "text-v5-accent" : "text-v5-muted"}`} />
              {item.label}
            </button>
          );
        })}
      </nav>

      {tab === "hop" && (
        <div className="space-y-3">
          <OverviewDashboard groups={groups} comparison={summary?.comparison} />
          <GiaoBanNarrativePanel periodType="WEEK" periodKey={periodKey} periodLabel={periodLabel} />
        </div>
      )}

      {tab === "thue" && <ThueDashboard groups={groups} comparison={summary?.comparison} />}
      {tab === "kim-ngach" && <KimNgachDashboard groups={groups} comparison={summary?.comparison} />}
      {tab === "ksbl" && <KsblDashboard groups={groups} />}
      {tab === "khac" && <OtherDashboard groups={groups} />}
      {tab === "ktstq" && <KtstqDashboard groups={groups} />}

      {tab === "tong-hop" && (
        <TongHopBaoCao>
          <GiaoBanNarrativePanel periodType="WEEK" periodKey={periodKey} periodLabel={periodLabel} />
        </TongHopBaoCao>
      )}

      <div className="flex justify-end">
        <Link href="/v5" className="text-[11px] font-semibold text-v5-accent hover:underline">
          Về Bảng điều hành
        </Link>
      </div>

      <MetricDrilldownDrawer metric={drillMetric} onClose={() => setDrillMetric(null)} />
    </div>
  );
}
