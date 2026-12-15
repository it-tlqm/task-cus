import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db";
import { authenticateRequest } from "@/server/auth";
import { jsonError } from "@/server/guard";
import { recordAuditEvent } from "@/server/audit";
import { entryPeriodBounds, metricEntryPeriod, parseEntryPeriod } from "@/lib/metric-entry-period";
import { metricInputMode } from "@/lib/metric-input-mode";
import {
  batchPeriodOpeningBalances,
  cumulativePeriodValue,
  normalizeEntryValue,
  periodOpeningBalance,
  type MetricEntryInputMode,
} from "@/server/metric-entry-normalize";
import {
  resolveEntryPerms,
  permForMetric,
  isEntryDateAllowed,
  isEntryPeriodAllowed,
  parseNumberInput,
  dateOnlyFromStr,
  dateOnlyToStr,
  todayVnDateOnly,
  defaultUnitLabel,
  parseDerivation,
  detectSuspiciousEntryValues,
} from "@/server/metrics";

const D = Prisma.Decimal;

// ============================================================
// GET /api/metrics/entries?date=YYYY-MM-DD
//   -> danh sách chỉ tiêu người dùng được nhập/kiểm tra + giá trị hiện có của ngày
// GET /api/metrics/entries?history=<entryId>
//   -> lịch sử sửa của một bản ghi
// ============================================================

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);

    const { searchParams } = new URL(req.url);
    const historyId = searchParams.get("history");
    const today = todayVnDateOnly();

    // ---- Lịch sử sửa ----
    if (historyId) {
      const entry = await prisma.metricDailyEntry.findUnique({ where: { id: historyId } });
      if (!entry) return jsonError("Bản ghi không tồn tại", 404);
      const perms = await resolveEntryPerms(user);
      const metric = await prisma.metricDefinition.findUnique({ where: { id: entry.metricId } });
      if (!metric) return jsonError("Chỉ tiêu không tồn tại", 404);
      const p = permForMetric(perms, metric);
      if (!perms.all && !p.canEnter && !p.canConfirm)
        return jsonError("Bạn không có quyền xem lịch sử chỉ tiêu này", 403);

      const revisions = await prisma.metricEntryRevision.findMany({
        where: { entryId: historyId },
        orderBy: { editedAt: "desc" },
        take: 100,
      });
      const ids = Array.from(new Set(revisions.map((r) => r.editedById)));
      const persons = ids.length
        ? await prisma.person.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } })
        : [];
      const nameById = new Map(persons.map((x) => [x.id, x.fullName]));
      return NextResponse.json({
        success: true,
        metricName: metric.name,
        revisions: revisions.map((r) => ({
          id: r.id,
          action: r.action,
          oldValue: r.oldValue === null ? null : Number(r.oldValue),
          newValue: r.newValue === null ? null : Number(r.newValue),
          oldStatus: r.oldStatus,
          newStatus: r.newStatus,
          reason: r.reason,
          editedByName: nameById.get(r.editedById) || null,
          editedAt: r.editedAt.toISOString(),
        })),
      });
    }

    // ---- Danh sách nhập liệu theo ngày hoặc theo kỳ (hoặc toàn bộ 5 kỳ trong 1 request qua allPeriods=1) ----
    const dateStr = searchParams.get("date") || dateOnlyToStr(today);
    const date = dateOnlyFromStr(dateStr);
    if (!date) return jsonError("Ngày không hợp lệ (định dạng YYYY-MM-DD)", 400);
    const allPeriods = searchParams.get("allPeriods") === "1";
    const entryPeriodParam = allPeriods ? null : searchParams.get("entryPeriod");
    const entryPeriod = entryPeriodParam ? parseEntryPeriod(entryPeriodParam) : null;
    if (entryPeriodParam && !entryPeriod) {
      return jsonError("Kỳ nhập không hợp lệ (DAY/WEEK/MONTH/QUARTER/YEAR)", 400);
    }
    const selectedDateStr = dateOnlyToStr(date);
    const period = entryPeriod ? entryPeriodBounds(entryPeriod, selectedDateStr) : null;
    const entryDate = period ? dateOnlyFromStr(period.end) : date;
    if (!entryDate) return jsonError("Ngày kết thúc kỳ không hợp lệ", 400);
    const periodStart = period ? dateOnlyFromStr(period.start) : null;
    const periodEnd = period ? dateOnlyFromStr(period.end) : null;

    const perms = await resolveEntryPerms(user);

    const [groups, metrics, classifications] = await Promise.all([
      prisma.metricGroup.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
      prisma.metricDefinition.findMany({
        where: { active: true, valueKind: { in: ["FLOW", "BALANCE"] } },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      prisma.metricClassification.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      }),
    ]);

    interface LineRow {
      metricId: string;
      classificationId: string;
      id: string;
      entryDate: Date;
      valueNumeric: Prisma.Decimal;
      status: string;
      dataSource: string;
      note: string | null;
      enteredById: string;
    }

    // Lọc quyền NGAY TRƯỚC khi truy vấn DB để không kéo dữ liệu cho chỉ tiêu người dùng không được phân công.
    const permByMetricId = new Map<string, ReturnType<typeof permForMetric>>();
    const loadedMetrics = metrics.filter((m) => {
      if (entryPeriod && metricEntryPeriod(m) !== entryPeriod) return false;
      const p = permForMetric(perms, m);
      if (!perms.all && !p.canEnter && !p.canConfirm) return false;
      permByMetricId.set(m.id, p);
      return true;
    });

    // Tính ranh giới kỳ riêng cho từng chỉ tiêu khi allPeriods=1, hoặc dùng chung kỳ đã chọn.
    const periodByMetricId = new Map<
      string,
      {
        period: ReturnType<typeof entryPeriodBounds> | null;
        startDate: Date;
        endDate: Date;
      }
    >();
    const periodBoundsCache = new Map<string, ReturnType<typeof entryPeriodBounds>>();
    const uniqueEntryDates = new Map<number, Date>();
    for (const m of loadedMetrics) {
      if (allPeriods) {
        const ep = metricEntryPeriod(m);
        let b = periodBoundsCache.get(ep);
        if (!b) {
          b = entryPeriodBounds(ep, selectedDateStr);
          periodBoundsCache.set(ep, b);
        }
        const s = dateOnlyFromStr(b.start) || date;
        const e = dateOnlyFromStr(b.end) || date;
        periodByMetricId.set(m.id, { period: b, startDate: s, endDate: e });
        uniqueEntryDates.set(e.getTime(), e);
      } else {
        const s = periodStart || entryDate;
        const e = periodEnd || entryDate;
        periodByMetricId.set(m.id, { period, startDate: s, endDate: e });
        uniqueEntryDates.set(e.getTime(), e);
      }
    }

    const rawEntries: LineRow[] = loadedMetrics.length
      ? await prisma.metricDailyEntry.findMany({
          where: {
            entryDate:
              uniqueEntryDates.size === 1
                ? Array.from(uniqueEntryDates.values())[0]
                : { in: Array.from(uniqueEntryDates.values()) },
            metricId: { in: loadedMetrics.map((m) => m.id) },
          },
          select: {
            id: true,
            metricId: true,
            classificationId: true,
            entryDate: true,
            valueNumeric: true,
            status: true,
            dataSource: true,
            note: true,
            enteredById: true,
          },
        })
      : [];
    // Chỉ giữ dòng khớp đúng ngày kết thúc kỳ của từng chỉ tiêu (tránh lẫn ngày khi allPeriods=1).
    const entries = rawEntries.filter((e) => {
      const expectedEnd = periodByMetricId.get(e.metricId)?.endDate;
      return expectedEnd ? e.entryDate.getTime() === expectedEnd.getTime() : true;
    });
    const entryKey = (m: string, c: string) => `${m}|${c}`;
    const entryMap = new Map<string, LineRow>();
    for (const e of entries) entryMap.set(entryKey(e.metricId, e.classificationId), e);

    // Tên người nhập cho dòng đã có
    const enteredByIds = Array.from(new Set(entries.map((e) => e.enteredById)));
    const persons = enteredByIds.length
      ? await prisma.person.findMany({ where: { id: { in: enteredByIds } }, select: { id: true, fullName: true } })
      : [];
    const nameById = new Map(persons.map((p) => [p.id, p.fullName]));

    const classesByMetric = new Map<string, { id: string; label: string }[]>();
    for (const c of classifications) {
      const arr = classesByMetric.get(c.metricId) || [];
      arr.push({ id: c.id, label: c.label });
      classesByMetric.set(c.metricId, arr);
    }

    // Lũy kế đầu kỳ cho toàn bộ chỉ tiêu FLOW bằng truy vấn batch (thay thế vòng lặp N+1).
    const isDemoUser = (user.personCode || "").toUpperCase().startsWith("DEMO");
    const openingBalanceByKey = await batchPeriodOpeningBalances(
      loadedMetrics.map((m) => ({
        id: m.id,
        valueKind: m.valueKind,
        derivation: m.derivation,
        periodStart: periodByMetricId.get(m.id)?.startDate || entryDate,
      })),
      classesByMetric,
      { realOnly: !isDemoUser }
    );

    // Chỉ tiêu lũy kế: quy đổi số đã lưu về số phát sinh của kỳ (dùng lại openingBalanceByKey khi đã có).
    const periodValueByEntry = new Map<string, number>();
    const loadedMetricById = new Map(loadedMetrics.map((m) => [m.id, m]));
    for (const entry of entries) {
      const metric = loadedMetricById.get(entry.metricId);
      if (!metric || metricInputMode(metric) !== "CUMULATIVE") continue;
      const openBase = openingBalanceByKey.get(entryKey(entry.metricId, entry.classificationId));
      if (openBase !== undefined) {
        periodValueByEntry.set(entry.id, Number(entry.valueNumeric) - openBase);
      } else {
        const periodValue = await cumulativePeriodValue(
          entry.metricId,
          entry.classificationId,
          entry.entryDate,
          entry.valueNumeric
        );
        periodValueByEntry.set(entry.id, Number(periodValue));
      }
    }

    const isoToday = dateOnlyToStr(today);
    const resultGroups = [];
    let anyEditable = false;

    for (const g of groups) {
      const gMetrics = loadedMetrics.filter((m) => m.groupId === g.id);
      const rows = [];
      for (const m of gMetrics) {
        const p = permByMetricId.get(m.id) || permForMetric(perms, m);
        if (!perms.all && !p.canEnter && !p.canConfirm) continue;

        const classes = classesByMetric.get(m.id) || [];
        const lines = classes.length > 0 ? classes.map((c) => ({ classificationId: c.id, label: c.label })) : [{ classificationId: "", label: "" }];
        const mp = periodByMetricId.get(m.id);
        const dateAllowed =
          mp?.period
            ? isEntryPeriodAllowed(mp.startDate, mp.endDate, today, p.backdateDays, perms, m)
            : isEntryDateAllowed(mp?.endDate || entryDate, today, p.backdateDays, perms, m);

        const values = lines.map((ln) => {
          const e = entryMap.get(entryKey(m.id, ln.classificationId)) || null;
          const status = e?.status || "";
          const canEdit =
            dateAllowed.ok &&
            (perms.all ||
              (p.canEnter && (status === "" || status === "DRAFT" || status === "RECORDED" || status === "NEEDS_FIX")));
          const canSubmit =
            (perms.all || p.canEnter) && m.requireConfirm && (status === "" || status === "DRAFT" || status === "NEEDS_FIX" || status === "RECORDED");
          const canConfirm = (perms.all || p.canConfirm) && status === "SUBMITTED";
          const canFix = (perms.all || p.canConfirm) && (status === "SUBMITTED" || status === "CONFIRMED");
          if (canEdit) anyEditable = true;
          const isCumulative = metricInputMode(m) === "CUMULATIVE";
          const enteredValueBase = e
            ? isCumulative
              ? periodValueByEntry.get(e.id) ?? Number(e.valueNumeric)
              : Number(e.valueNumeric)
            : null;
          return {
            classificationId: ln.classificationId,
            label: ln.label,
            entryId: e?.id || null,
            valueBase: e ? Number(e.valueNumeric) : null,
            enteredValueBase,
            openingBalanceBase: openingBalanceByKey.get(entryKey(m.id, ln.classificationId)) ?? null,
            inputMode: "INCREMENTAL" as MetricEntryInputMode,
            status,
            dataSource: e?.dataSource || null,
            isOfficial: e ? e.dataSource === "REAL" : false,
            note: e?.note || null,
            enteredByName: e ? nameById.get(e.enteredById) || null : null,
            canEdit,
            canSubmit,
            canConfirm,
            canFix,
          };
        });

        rows.push({
          id: m.id,
          code: m.code,
          name: m.name,
          unitType: m.unitType,
          unitLabel: defaultUnitLabel(m.unitType, m.displayScale, m.unitLabel),
          displayScale: m.displayScale || 1,
          decimals: m.decimals,
          valueKind: m.valueKind,
          requireConfirm: m.requireConfirm,
          note: m.note,
          canEnter: p.canEnter || perms.all,
          canConfirm: p.canConfirm || perms.all,
          backdateDays: perms.all ? -1 : p.backdateDays,
          entryPeriod: metricEntryPeriod(m),
          period: allPeriods ? periodByMetricId.get(m.id)?.period || null : undefined,
          inputMode: metricInputMode(m),
          editBlockedReason: dateAllowed.ok ? null : dateAllowed.reason || null,
          values,
        });
      }
      if (rows.length > 0) {
        resultGroups.push({ id: g.id, code: g.code, name: g.name, metrics: rows });
      }
    }

    return NextResponse.json({
      success: true,
      date: allPeriods ? selectedDateStr : dateOnlyToStr(entryDate),
      selectedDate: selectedDateStr,
      today: isoToday,
      isToday: allPeriods
        ? selectedDateStr === isoToday ||
          Array.from(periodBoundsCache.values()).some((b) => b.start <= isoToday && isoToday <= b.end)
        : period
          ? period.start <= isoToday && isoToday <= period.end
          : selectedDateStr === isoToday,
      entryPeriod: entryPeriod || null,
      period,
      anyEditable,
      groups: resultGroups,
    });
  } catch (error: any) {
    console.error("GET /api/metrics/entries error:", error);
    return jsonError("Lỗi hệ thống khi tải số liệu", 500);
  }
}

// ============================================================
// POST — lưu một ngày: { entries: [{ metricId, classificationId, entryDate, value, note? }] }
// value nhập theo ĐƠN VỊ HIỂN THỊ (displayScale), lưu CSDL theo đơn vị gốc.
// ============================================================

export async function POST(req: NextRequest) {
  let auditUserId: string | undefined;
  let auditItems: any[] = [];
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);
    auditUserId = user.id;

    const body = await req.json().catch(() => null);
    const items: any[] | null = Array.isArray(body?.entries) ? body.entries : null;
    if (!items || items.length === 0) return jsonError("Không có số liệu để lưu", 400);
    auditItems = items;
    if (items.length > 300) return jsonError("Một lần lưu tối đa 300 ô số liệu", 400);

    const entryPeriodRaw = body?.entryPeriod;
    const entryPeriod = entryPeriodRaw !== undefined && entryPeriodRaw !== null
      ? parseEntryPeriod(entryPeriodRaw)
      : null;
    if (entryPeriodRaw !== undefined && entryPeriodRaw !== null && !entryPeriod) {
      return jsonError("Kỳ nhập không hợp lệ (DAY/WEEK/MONTH/QUARTER/YEAR)", 400);
    }
    const periodAnchor = entryPeriod
      ? dateOnlyFromStr(String(body?.periodDate || ""))
      : null;
    if (entryPeriod && !periodAnchor) {
      return jsonError("Thiếu ngày neo của kỳ nhập (periodDate)", 400);
    }
    const period = entryPeriod && periodAnchor
      ? entryPeriodBounds(entryPeriod, dateOnlyToStr(periodAnchor))
      : null;
    const periodStart = period ? dateOnlyFromStr(period.start) : null;
    const periodEnd = period ? dateOnlyFromStr(period.end) : null;

    const perms = await resolveEntryPerms(user);
    const today = todayVnDateOnly();
    // B-C-2/Q9: tài khoản DEMO tạo dữ liệu DEMO; tài khoản thật mặc định REAL.
    // Khi người thật nhập đè lên bản ghi DEMO, bản ghi được nâng thành REAL (có ghi audit)
    // để dữ liệu DEMO sạch dần theo quá trình nhập thật.
    const entryDataSource = (user.personCode || "").toUpperCase().startsWith("DEMO") ? "DEMO" : "REAL";

    const metricIds: string[] = Array.from(new Set(items.map((it: any) => String(it.metricId || "")))).filter(Boolean);
    const metrics = await prisma.metricDefinition.findMany({ where: { id: { in: metricIds } } });
    const metricById = new Map(metrics.map((m) => [m.id, m]));
    const classificationRows = await prisma.metricClassification.findMany({
      where: { metricId: { in: metricIds }, active: true },
      select: { id: true, metricId: true },
    });
    const classificationKeys = new Set(
      classificationRows.map((row) => `${row.metricId}|${row.id}`)
    );

    // Ghi nhật ký các lần lưu bị từ chối để lãnh đạo/quản trị biết vì sao
    // người dùng không nhập được số liệu (trước đây chỉ có log thành công).
    const auditRejectedEntries = async (
      reason: string,
      details: { index: number; message: string }[]
    ) => {
      if (!auditUserId) return;
      await recordAuditEvent({
        actorId: auditUserId,
        action: "METRIC_ENTRIES_REJECTED",
        resourceType: "MetricEntry",
        newData: {
          reason,
          date: periodEnd ? dateOnlyToStr(periodEnd) : String(body?.periodDate || ""),
          entryPeriod: entryPeriod || null,
          count: items.length,
          entries: items.slice(0, 50).map((it: any) => ({
            metric: metricById.get(String(it.metricId || ""))?.code || String(it.metricId || ""),
            classificationId: it.classificationId || "",
            value: it.value,
            inputMode: it.inputMode || null,
          })),
          errors: details.slice(0, 50),
        },
      });
    };

    // ---- Kiểm tra từng dòng ----
    const prepared: {
      index: number;
      metric: (typeof metrics)[number];
      classificationId: string;
      entryDate: Date;
      valueBase: Prisma.Decimal;
      inputMode: MetricEntryInputMode;
      note: string | null;
    }[] = [];
    const errors: { index: number; message: string }[] = [];

    items.forEach((it: any, idx: number) => {
      const metric = metricById.get(String(it.metricId || ""));
      if (!metric || !metric.active) {
        errors.push({ index: idx, message: "Chỉ tiêu không tồn tại hoặc đã ẩn" });
        return;
      }
      if (metric.valueKind === "DERIVED") {
        errors.push({ index: idx, message: `"${metric.name}" là chỉ tiêu tự tính — không nhập trực tiếp` });
        return;
      }
      const p = permForMetric(perms, metric);
      if (!p.canEnter) {
        errors.push({ index: idx, message: `Bạn không được phân công nhập "${metric.name}"` });
        return;
      }
      if (entryPeriod && metricEntryPeriod(metric) !== entryPeriod) {
        errors.push({
          index: idx,
          message: `"${metric.name}" được cấu hình nhập theo ${metricEntryPeriod(metric)}, không phải ${entryPeriod}`,
        });
        return;
      }
      const entryDate = period && periodEnd
        ? periodEnd
        : dateOnlyFromStr(String(it.entryDate || dateOnlyToStr(today)));
      if (!entryDate) {
        errors.push({ index: idx, message: `"${metric.name}": ngày không hợp lệ` });
        return;
      }
      const allowed = period && periodStart && periodEnd
        ? isEntryPeriodAllowed(periodStart, periodEnd, today, p.backdateDays, perms, metric)
        : isEntryDateAllowed(entryDate, today, p.backdateDays, perms, metric);
      if (!allowed.ok) {
        errors.push({ index: idx, message: `"${metric.name}": ${allowed.reason}` });
        return;
      }

      const parsed = parseNumberInput(it.value);
      if (parsed === null) {
        errors.push({ index: idx, message: `"${metric.name}": giá trị không hợp lệ ("${String(it.value)}")` });
        return;
      }
      const valueBase = new D(parsed).mul(metric.displayScale || 1);
      const classificationId = typeof it.classificationId === "string" ? it.classificationId : "";
      if (classificationId && !classificationKeys.has(`${metric.id}|${classificationId}`)) {
        errors.push({
          index: idx,
          message: `"${metric.name}": phân loại không thuộc chỉ tiêu hoặc đã ngừng sử dụng`,
        });
        return;
      }
      const storageMode: MetricEntryInputMode =
        metricInputMode(metric) === "CUMULATIVE" ? "CUMULATIVE" : "INCREMENTAL";
      const requestedMode: MetricEntryInputMode =
        it.inputMode === "INCREMENTAL" || it.inputMode === "CUMULATIVE" ? it.inputMode : storageMode;
      // Mọi chỉ tiêu phát sinh đều cho chọn Phát sinh hoặc Lũy kế.
      const inputMode: MetricEntryInputMode =
        metric.valueKind === "FLOW" ? requestedMode : "INCREMENTAL";
      prepared.push({
        index: idx,
        metric,
        classificationId,
        entryDate,
        valueBase,
        inputMode,
        note: it.note ? String(it.note).slice(0, 500) : null,
      });
    });

    if (period && periodStart && periodEnd) {
      for (const row of prepared) {
        const overlapping = await prisma.metricDailyEntry.findFirst({
          where: {
            metricId: row.metric.id,
            classificationId: row.classificationId,
            entryDate: { gte: periodStart, lt: periodEnd },
          },
          select: { entryDate: true },
        });
        if (overlapping) {
          errors.push({
            index: row.index,
            message: `"${row.metric.name}": kỳ này đã có dữ liệu ngày ${dateOnlyToStr(overlapping.entryDate)} — không nhập chồng số kỳ`,
          });
        }
      }
    }

    if (errors.length > 0) {
      await auditRejectedEntries("VALIDATION", errors);
      return NextResponse.json({ success: false, error: "Có số liệu không hợp lệ — chưa lưu gì", errors }, { status: 400 });
    }

    // ---- Quy đổi về đúng dạng lưu của chỉ tiêu ----
    const conversionErrors: { index: number; message: string }[] = [];
    for (const row of prepared) {
      if (row.metric.valueKind !== "FLOW") continue;
      const storageMode: MetricEntryInputMode =
        metricInputMode(row.metric) === "CUMULATIVE" ? "CUMULATIVE" : "INCREMENTAL";
      if (row.inputMode === storageMode) continue;
      const start = periodStart || row.entryDate;
      const base = await periodOpeningBalance(row.metric, row.classificationId, start, {
        realOnly: entryDataSource === "REAL",
      });
      const normalized = normalizeEntryValue({
        storageMode,
        inputMode: row.inputMode,
        base,
        value: row.valueBase,
      });
      // Nhập lũy kế nhỏ hơn lũy kế đầu kỳ ⇒ số phát sinh âm. Chặn để tránh
      // dashboard/giao ban bị số âm do người dùng nhầm lũy kế với số phát sinh.
      if (storageMode === "INCREMENTAL" && row.inputMode === "CUMULATIVE" && normalized.isNegative()) {
        conversionErrors.push({
          index: row.index,
          message:
            `"${row.metric.name}": lũy kế nhập (${row.valueBase.toString()}) nhỏ hơn lũy kế đầu kỳ (${base.toString()}). ` +
            `Nếu muốn nhập số phát sinh trong kỳ, chuyển kiểu nhập sang "Phát sinh".`,
        });
        continue;
      }
      row.valueBase = normalized;
    }
    if (conversionErrors.length > 0) {
      await auditRejectedEntries("CUMULATIVE_LT_OPENING", conversionErrors);
      return NextResponse.json(
        {
          success: false,
          error: "Có số liệu lũy kế nhỏ hơn lũy kế đầu kỳ — chưa lưu gì",
          errors: conversionErrors,
        },
        { status: 400 }
      );
    }

    // ---- P0: cảnh báo mềm giá trị bất thường (khả năng nhập số lũy kế) — KHÔNG chặn lưu ----
    const warnings = await detectSuspiciousEntryValues(
      prepared.map((p) => ({
        metric: p.metric,
        classificationId: p.classificationId,
        entryDate: p.entryDate,
        valueBase: p.valueBase,
      }))
    );

    // ---- Lưu (một giao dịch: hoặc tất cả, hoặc không gì) ----
    // Các bản ghi DEMO bị người thật nhập đè sẽ được ghi audit sau khi giao dịch thành công.
    const promoted: {
      entryId: string;
      metricCode: string;
      entryDate: string;
      classificationId: string;
      oldValue: string;
      newValue: string;
    }[] = [];

    const savedIds = await prisma.$transaction(async (tx) => {
      const out: {
        metricId: string;
        classificationId: string;
        entryId: string;
        status: string;
        dataSource: string;
        isOfficial: boolean;
      }[] = [];
      for (const p of prepared) {
        const existing = await tx.metricDailyEntry.findUnique({
          where: {
            metricId_classificationId_entryDate: {
              metricId: p.metric.id,
              classificationId: p.classificationId,
              entryDate: p.entryDate,
            },
          },
        });

        if (existing && (existing.status === "SUBMITTED" || existing.status === "CONFIRMED") && !perms.all) {
          throw new Error(`ENTRY_LOCKED:${p.metric.name}`);
        }

        let nextStatus: string;
        if (p.metric.requireConfirm) {
          nextStatus = existing?.status === "CONFIRMED" && perms.all ? "CONFIRMED" : "DRAFT";
        } else {
          nextStatus = "RECORDED";
        }

        let entryId: string;
        let savedDataSource: string;
        if (existing) {
          // Người thật nhập đè số DEMO → chuyển bản ghi sang REAL.
          const promote = entryDataSource === "REAL" && existing.dataSource === "DEMO";
          savedDataSource = promote ? "REAL" : existing.dataSource;
          const updated = await tx.metricDailyEntry.update({
            where: { id: existing.id },
            data: {
              valueNumeric: p.valueBase,
              note: p.note,
              dataSource: savedDataSource,
              enteredById: user.personId,
              status: nextStatus,
              submittedAt: nextStatus === "CONFIRMED" ? existing.submittedAt : null,
              confirmedById: nextStatus === "CONFIRMED" ? existing.confirmedById : null,
              confirmedAt: nextStatus === "CONFIRMED" ? existing.confirmedAt : null,
            },
          });
          entryId = updated.id;
          await tx.metricEntryRevision.create({
            data: {
              entryId,
              action: "UPDATE",
              oldValue: existing.valueNumeric,
              newValue: p.valueBase,
              oldStatus: existing.status,
              newStatus: nextStatus,
              editedById: user.personId,
            },
          });
          if (promote) {
            promoted.push({
              entryId,
              metricCode: p.metric.code,
              entryDate: dateOnlyToStr(p.entryDate),
              classificationId: p.classificationId,
              oldValue: existing.valueNumeric.toString(),
              newValue: p.valueBase.toString(),
            });
          }
        } else {
          savedDataSource = entryDataSource;
          const created = await tx.metricDailyEntry.create({
            data: {
              metricId: p.metric.id,
              classificationId: p.classificationId,
              entryDate: p.entryDate,
              valueNumeric: p.valueBase,
              status: nextStatus,
              dataSource: entryDataSource,
              note: p.note,
              enteredById: user.personId,
            },
          });
          entryId = created.id;
          await tx.metricEntryRevision.create({
            data: {
              entryId,
              action: "CREATE",
              newValue: p.valueBase,
              newStatus: nextStatus,
              editedById: user.personId,
            },
          });
        }
        out.push({
          metricId: p.metric.id,
          classificationId: p.classificationId,
          entryId,
          status: nextStatus,
          dataSource: savedDataSource,
          isOfficial: savedDataSource === "REAL",
        });
      }

      // Người thật nhập số thật: thay thế dữ liệu DEMO của đúng chỉ tiêu/phân loại
      // để mốc DEMO không còn bị trừ vào số thật (nguyên nhân phát sinh âm).
      if (entryDataSource === "REAL" && prepared.length > 0) {
        const keys = prepared.map((p) => ({
          metricId: p.metric.id,
          classificationId: p.classificationId,
        }));
        await tx.metricDailyEntry.deleteMany({
          where: { dataSource: "DEMO", OR: keys },
        });
        await tx.metricBaseline.deleteMany({
          where: { dataSource: "DEMO", OR: keys },
        });
      }

      return out;
    });

    await recordAuditEvent({
      actorId: user.id,
      action: "METRIC_ENTRIES_SAVED",
      resourceType: "MetricEntry",
      newData: {
        date: dateOnlyToStr(prepared[0].entryDate),
        count: savedIds.length,
        metrics: prepared.map((p) => p.metric.code),
        inputModes: prepared.map((p) => ({ code: p.metric.code, mode: p.inputMode })),
        warnings: warnings.length,
        promotedToReal: promoted.length,
      },
    });

    // Ghi audit riêng cho từng bản ghi DEMO được nâng thành REAL.
    for (const item of promoted) {
      await recordAuditEvent({
        actorId: user.id,
        action: "METRIC_ENTRY_PROMOTE_REAL",
        resourceType: "MetricEntry",
        resourceId: item.entryId,
        oldData: {
          dataSource: "DEMO",
          value: item.oldValue,
          metric: item.metricCode,
          entryDate: item.entryDate,
        },
        newData: {
          dataSource: "REAL",
          value: item.newValue,
          metric: item.metricCode,
          entryDate: item.entryDate,
          classificationId: item.classificationId,
        },
      });
    }

    return NextResponse.json({
      success: true,
      saved: savedIds.length,
      items: savedIds,
      warnings,
      promotedToReal: promoted.length,
      entryPeriod: entryPeriod || null,
      period,
    });
  } catch (error: any) {
    const reason =
      typeof error?.message === "string" && error.message.startsWith("ENTRY_LOCKED:")
        ? "ENTRY_LOCKED"
        : "ERROR";
    if (auditUserId) {
      await recordAuditEvent({
        actorId: auditUserId,
        action: "METRIC_ENTRIES_REJECTED",
        resourceType: "MetricEntry",
        newData: {
          reason,
          message: String(error?.message || error),
          count: auditItems.length,
          entries: auditItems.slice(0, 50).map((it: any) => ({
            metricId: it.metricId || "",
            classificationId: it.classificationId || "",
            value: it.value,
            inputMode: it.inputMode || null,
          })),
        },
      });
    }
    if (reason === "ENTRY_LOCKED") {
      const name = error.message.slice("ENTRY_LOCKED:".length);
      return jsonError(`"${name}": số liệu đã gửi kiểm tra/xác nhận — chỉ lãnh đạo được sửa`, 403);
    }
    console.error("POST /api/metrics/entries error:", error);
    return jsonError("Lỗi hệ thống khi lưu số liệu", 500);
  }
}

// ============================================================
// PATCH — chuyển trạng thái: { id, action: submit | confirm | needs_fix | delete, reason? }
// ============================================================

export async function PATCH(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);

    const body = await req.json().catch(() => null);
    const id = body?.id ? String(body.id) : null;
    const action = body?.action ? String(body.action) : null;
    const reason = body?.reason ? String(body.reason).slice(0, 500) : null;
    if (!id || !action) return jsonError("Thiếu thông tin thao tác", 400);

    const entry = await prisma.metricDailyEntry.findUnique({ where: { id } });
    if (!entry) return jsonError("Bản ghi không tồn tại", 404);
    const metric = await prisma.metricDefinition.findUnique({ where: { id: entry.metricId } });
    if (!metric) return jsonError("Chỉ tiêu không tồn tại", 404);

    const perms = await resolveEntryPerms(user);
    const p = permForMetric(perms, metric);
    const canAdmin = perms.all;

    const audit = (act: string) =>
      recordAuditEvent({
        actorId: user.id,
        action: act,
        resourceType: "MetricEntry",
        resourceId: id,
        newData: { metricCode: metric.code, status: action },
      });

    if (action === "submit") {
      if (!metric.requireConfirm) return jsonError("Chỉ tiêu này không bật quy trình kiểm tra", 400);
      if (!canAdmin && !p.canEnter) return jsonError("Bạn không có quyền gửi kiểm tra chỉ tiêu này", 403);
      if (!["DRAFT", "NEEDS_FIX", "RECORDED"].includes(entry.status))
        return jsonError("Bản ghi không ở trạng thái có thể gửi kiểm tra", 400);
      await prisma.metricDailyEntry.update({
        where: { id },
        data: { status: "SUBMITTED", submittedAt: new Date(), confirmedById: null, confirmedAt: null },
      });
      await prisma.metricEntryRevision.create({
        data: { entryId: id, action: "SUBMIT", oldStatus: entry.status, newStatus: "SUBMITTED", reason, editedById: user.personId },
      });
      await audit("METRIC_ENTRY_SUBMITTED");
      return NextResponse.json({ success: true, status: "SUBMITTED" });
    }

    if (action === "confirm") {
      if (!canAdmin && !p.canConfirm) return jsonError("Bạn không có quyền xác nhận chỉ tiêu này", 403);
      if (entry.status !== "SUBMITTED") return jsonError("Chỉ xác nhận được bản ghi đang chờ kiểm tra", 400);
      await prisma.metricDailyEntry.update({
        where: { id },
        data: { status: "CONFIRMED", confirmedById: user.personId, confirmedAt: new Date() },
      });
      await prisma.metricEntryRevision.create({
        data: { entryId: id, action: "CONFIRM", oldStatus: entry.status, newStatus: "CONFIRMED", reason, editedById: user.personId },
      });
      await audit("METRIC_ENTRY_CONFIRMED");
      return NextResponse.json({ success: true, status: "CONFIRMED" });
    }

    if (action === "needs_fix") {
      if (!canAdmin && !p.canConfirm) return jsonError("Bạn không có quyền yêu cầu điều chỉnh", 403);
      if (!["SUBMITTED", "CONFIRMED"].includes(entry.status))
        return jsonError("Chỉ yêu cầu điều chỉnh với bản ghi đã gửi/xác nhận", 400);
      await prisma.metricDailyEntry.update({
        where: { id },
        data: { status: "NEEDS_FIX", confirmedById: null, confirmedAt: null },
      });
      await prisma.metricEntryRevision.create({
        data: { entryId: id, action: "NEEDS_FIX", oldStatus: entry.status, newStatus: "NEEDS_FIX", reason, editedById: user.personId },
      });
      await audit("METRIC_ENTRY_NEEDS_FIX");
      return NextResponse.json({ success: true, status: "NEEDS_FIX" });
    }

    if (action === "delete") {
      const deletableByEnterer = ["DRAFT", "RECORDED", "NEEDS_FIX"].includes(entry.status);
      if (!canAdmin && !(p.canEnter && deletableByEnterer))
        return jsonError("Bản ghi đã gửi/xác nhận — chỉ lãnh đạo được xóa", 403);
      await prisma.metricDailyEntry.delete({ where: { id } });
      await prisma.metricEntryRevision.create({
        data: { entryId: id, action: "DELETE", oldValue: entry.valueNumeric, oldStatus: entry.status, reason, editedById: user.personId },
      });
      await audit("METRIC_ENTRY_DELETED");
      return NextResponse.json({ success: true });
    }

    return jsonError("Thao tác không hợp lệ", 400);
  } catch (error: any) {
    console.error("PATCH /api/metrics/entries error:", error);
    return jsonError("Lỗi hệ thống khi cập nhật trạng thái số liệu", 500);
  }
}
