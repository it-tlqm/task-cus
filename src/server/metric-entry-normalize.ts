import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db";
import { metricInputMode } from "@/lib/metric-input-mode";

export type MetricEntryInputMode = "INCREMENTAL" | "CUMULATIVE";

function dayBefore(date: Date): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() - 1);
  return next;
}

/**
 * Quy đổi giá trị người dùng nhập về dạng lưu chuẩn của chỉ tiêu:
 * - Chỉ tiêu lưu phát sinh: nhập lũy kế thì trừ lũy kế đầu kỳ để ra phát sinh.
 * - Chỉ tiêu lưu lũy kế: nhập phát sinh thì cộng vào lũy kế đầu kỳ.
 */
export function normalizeEntryValue(input: {
  storageMode: MetricEntryInputMode;
  inputMode: MetricEntryInputMode;
  base: Prisma.Decimal;
  value: Prisma.Decimal;
}): Prisma.Decimal {
  if (input.storageMode === "CUMULATIVE") {
    return input.inputMode === "INCREMENTAL" ? input.base.add(input.value) : input.value;
  }
  return input.inputMode === "CUMULATIVE" ? input.value.sub(input.base) : input.value;
}

/**
 * Lũy kế gần nhất trước một ngày — dùng cho chỉ tiêu lưu dạng lũy kế.
 * Ưu tiên bản ghi gần nhất, sau đó mốc mở đầu kỳ đã xác nhận/khóa.
 */
export async function cumulativeBaseBefore(
  metricId: string,
  classificationId: string,
  before: Date,
  opts?: { realOnly?: boolean }
): Promise<Prisma.Decimal> {
  const realOnly = opts?.realOnly === true;
  const [previous, opening] = await Promise.all([
    prisma.metricDailyEntry.findFirst({
      where: {
        metricId,
        classificationId,
        entryDate: { lt: before },
        ...(realOnly ? { dataSource: "REAL" } : {}),
      },
      orderBy: { entryDate: "desc" },
      select: { valueNumeric: true },
    }),
    prisma.metricBaseline.findFirst({
      where: {
        metricId,
        classificationId,
        cumKind: "OPENING",
        asOfDate: { lt: before },
        status: { in: ["CONFIRMED", "LOCKED"] },
        ...(realOnly ? { dataSource: "REAL" } : {}),
      },
      orderBy: { asOfDate: "desc" },
      select: { valueNumeric: true },
    }),
  ]);

  return previous?.valueNumeric ?? opening?.valueNumeric ?? new Prisma.Decimal(0);
}

/**
 * Lũy kế năm đến một ngày — dùng cho chỉ tiêu lưu dạng phát sinh.
 * Công thức giống màn hình "Tính từ lũy kế":
 * mốc YEAR gần nhất + tổng phát sinh sau mốc đến ngày đó.
 */
export async function incrementalYtdAt(
  metricId: string,
  classificationId: string,
  asOf: Date,
  opts?: { realOnly?: boolean }
): Promise<Prisma.Decimal> {
  const realOnly = opts?.realOnly === true;
  const yearStart = new Date(Date.UTC(asOf.getUTCFullYear(), 0, 1));

  const baseline = await prisma.metricBaseline.findFirst({
    where: {
      metricId,
      classificationId,
      cumKind: "YEAR",
      status: { in: ["CONFIRMED", "LOCKED"] },
      asOfDate: { gte: yearStart, lte: asOf },
      ...(realOnly ? { dataSource: "REAL" } : {}),
    },
    orderBy: { asOfDate: "desc" },
    select: { valueNumeric: true, asOfDate: true },
  });

  const sumStart = baseline ? new Date(baseline.asOfDate.getTime() + 86400000) : yearStart;
  const aggregate = await prisma.metricDailyEntry.aggregate({
    where: {
      metricId,
      classificationId,
      entryDate: { gte: sumStart, lte: asOf },
      ...(realOnly ? { dataSource: "REAL" } : {}),
    },
    _sum: { valueNumeric: true },
  });

  const base = baseline?.valueNumeric ?? new Prisma.Decimal(0);
  return base.add(aggregate._sum.valueNumeric ?? new Prisma.Decimal(0));
}

/**
 * Lũy kế đầu kỳ của một chỉ tiêu/phân loại, đúng theo cách lưu:
 * - lưu lũy kế: lấy bản ghi lũy kế gần nhất trước kỳ;
 * - lưu phát sinh: lấy lũy kế năm đến hết ngày trước kỳ.
 *
 * `realOnly`: bỏ qua mốc/bản ghi DEMO — dùng khi người thật nhập số thật
 * để không bị trừ nhầm mốc DEMO (nguyên nhân số phát sinh bị âm).
 */
export async function periodOpeningBalance(
  metric: { id: string; derivation?: unknown },
  classificationId: string,
  periodStart: Date,
  opts?: { realOnly?: boolean }
): Promise<Prisma.Decimal> {
  if (metricInputMode(metric) === "CUMULATIVE") {
    return cumulativeBaseBefore(metric.id, classificationId, periodStart, opts);
  }
  return incrementalYtdAt(metric.id, classificationId, dayBefore(periodStart), opts);
}

/** Số phát sinh của kỳ đối với một bản ghi lũy kế đã lưu. */
export async function cumulativePeriodValue(
  metricId: string,
  classificationId: string,
  entryDate: Date,
  currentValue: Prisma.Decimal
): Promise<Prisma.Decimal> {
  const base = await cumulativeBaseBefore(metricId, classificationId, entryDate);
  return currentValue.sub(base);
}

/**
 * Tính hàng loạt lũy kế đầu kỳ cho toàn bộ chỉ tiêu FLOW trong 2–4 truy vấn tổng,
 * thay thế vòng lặp N+1 ~140+ truy vấn tuần tự trên trang Nhập số liệu.
 */
export async function batchPeriodOpeningBalances(
  metrics: Array<{ id: string; valueKind: string; derivation?: unknown; periodStart: Date }>,
  classesByMetric: Map<string, Array<{ id: string }>>,
  opts?: { realOnly?: boolean }
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  const flowMetrics = metrics.filter((m) => m.valueKind === "FLOW");
  if (flowMetrics.length === 0) return result;

  const realOnly = opts?.realOnly === true;
  const cumMetrics = flowMetrics.filter((m) => metricInputMode(m) === "CUMULATIVE");
  const incMetrics = flowMetrics.filter((m) => metricInputMode(m) !== "CUMULATIVE");

  if (cumMetrics.length > 0) {
    const cumIds = cumMetrics.map((m) => m.id);
    const maxStart = new Date(Math.max(...cumMetrics.map((m) => m.periodStart.getTime())));
    const [entries, openings] = await Promise.all([
      prisma.metricDailyEntry.findMany({
        where: {
          metricId: { in: cumIds },
          entryDate: { lt: maxStart },
          ...(realOnly ? { dataSource: "REAL" } : {}),
        },
        orderBy: { entryDate: "desc" },
        select: { metricId: true, classificationId: true, entryDate: true, valueNumeric: true },
      }),
      prisma.metricBaseline.findMany({
        where: {
          metricId: { in: cumIds },
          cumKind: "OPENING",
          asOfDate: { lt: maxStart },
          status: { in: ["CONFIRMED", "LOCKED"] },
          ...(realOnly ? { dataSource: "REAL" } : {}),
        },
        orderBy: { asOfDate: "desc" },
        select: { metricId: true, classificationId: true, asOfDate: true, valueNumeric: true },
      }),
    ]);

    const entryByPair = new Map<string, Array<{ entryDate: Date; valueNumeric: Prisma.Decimal }>>();
    for (const e of entries) {
      const k = `${e.metricId}|${e.classificationId}`;
      const arr = entryByPair.get(k) || [];
      arr.push({ entryDate: e.entryDate, valueNumeric: e.valueNumeric });
      entryByPair.set(k, arr);
    }
    const openingByPair = new Map<string, Array<{ asOfDate: Date; valueNumeric: Prisma.Decimal }>>();
    for (const o of openings) {
      const k = `${o.metricId}|${o.classificationId}`;
      const arr = openingByPair.get(k) || [];
      arr.push({ asOfDate: o.asOfDate, valueNumeric: o.valueNumeric });
      openingByPair.set(k, arr);
    }

    for (const m of cumMetrics) {
      const classes = classesByMetric.get(m.id) || [];
      const lines = classes.length > 0 ? classes : [{ id: "" }];
      const startMs = m.periodStart.getTime();
      for (const ln of lines) {
        const k = `${m.id}|${ln.id}`;
        const prev = (entryByPair.get(k) || []).find((e) => e.entryDate.getTime() < startMs);
        const open = (openingByPair.get(k) || []).find((o) => o.asOfDate.getTime() < startMs);
        const val = prev?.valueNumeric ?? open?.valueNumeric ?? new Prisma.Decimal(0);
        result.set(k, Number(val));
      }
    }
  }

  if (incMetrics.length > 0) {
    const incIds = incMetrics.map((m) => m.id);
    const beforeDates = incMetrics.map((m) => dayBefore(m.periodStart));
    const minYearStart = new Date(
      Date.UTC(Math.min(...beforeDates.map((d) => d.getUTCFullYear())), 0, 1)
    );
    const maxAsOf = new Date(Math.max(...beforeDates.map((d) => d.getTime())));

    const [baselines, entries] = await Promise.all([
      prisma.metricBaseline.findMany({
        where: {
          metricId: { in: incIds },
          cumKind: "YEAR",
          status: { in: ["CONFIRMED", "LOCKED"] },
          asOfDate: { gte: minYearStart, lte: maxAsOf },
          ...(realOnly ? { dataSource: "REAL" } : {}),
        },
        orderBy: { asOfDate: "desc" },
        select: { metricId: true, classificationId: true, asOfDate: true, valueNumeric: true },
      }),
      prisma.metricDailyEntry.findMany({
        where: {
          metricId: { in: incIds },
          entryDate: { gte: minYearStart, lte: maxAsOf },
          ...(realOnly ? { dataSource: "REAL" } : {}),
        },
        select: { metricId: true, classificationId: true, entryDate: true, valueNumeric: true },
      }),
    ]);

    const baselinesByPair = new Map<string, Array<{ asOfDate: Date; valueNumeric: Prisma.Decimal }>>();
    for (const b of baselines) {
      const k = `${b.metricId}|${b.classificationId}`;
      const arr = baselinesByPair.get(k) || [];
      arr.push({ asOfDate: b.asOfDate, valueNumeric: b.valueNumeric });
      baselinesByPair.set(k, arr);
    }
    const entriesByPair = new Map<string, Array<{ entryDate: Date; valueNumeric: Prisma.Decimal }>>();
    for (const e of entries) {
      const k = `${e.metricId}|${e.classificationId}`;
      const arr = entriesByPair.get(k) || [];
      arr.push({ entryDate: e.entryDate, valueNumeric: e.valueNumeric });
      entriesByPair.set(k, arr);
    }

    for (const m of incMetrics) {
      const asOf = dayBefore(m.periodStart);
      const asOfMs = asOf.getTime();
      const yearStartMs = Date.UTC(asOf.getUTCFullYear(), 0, 1);
      const classes = classesByMetric.get(m.id) || [];
      const lines = classes.length > 0 ? classes : [{ id: "" }];
      for (const ln of lines) {
        const k = `${m.id}|${ln.id}`;
        const baseline = (baselinesByPair.get(k) || []).find(
          (b) => b.asOfDate.getTime() >= yearStartMs && b.asOfDate.getTime() <= asOfMs
        );
        const sumStartMs = baseline ? baseline.asOfDate.getTime() + 86400000 : yearStartMs;
        let sum = baseline?.valueNumeric ?? new Prisma.Decimal(0);
        for (const e of entriesByPair.get(k) || []) {
          const t = e.entryDate.getTime();
          if (t >= sumStartMs && t <= asOfMs) {
            sum = sum.add(e.valueNumeric);
          }
        }
        result.set(k, Number(sum));
      }
    }
  }

  return result;
}
