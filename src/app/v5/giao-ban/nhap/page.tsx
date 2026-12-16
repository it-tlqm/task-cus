"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Copy,
  Eraser,
  History,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { usePermissions } from "@/hooks/usePermissions";
import FormattedNumberInput from "@/components/ui/FormattedNumberInput";
import { baseToInput, fmtDate } from "@/lib/metric-format";
import { getVnDateParts } from "@/lib/period-helper";
import {
  ENTRY_PERIODS,
  ENTRY_PERIOD_LABELS,
  shiftPeriodAnchor,
  type EntryPeriod,
} from "@/lib/metric-entry-period";
import { Badge } from "@/components/v5/ui/badge";
import { Button } from "@/components/v5/ui/button";
import { Card } from "@/components/v5/ui/card";
import { MetricExcelImport } from "@/components/metrics/MetricExcelImport";

interface EntryValue {
  classificationId: string;
  label: string;
  entryId: string | null;
  valueBase: number | null;
  enteredValueBase?: number | null;
  openingBalanceBase?: number | null;
  inputMode?: "INCREMENTAL" | "CUMULATIVE";
  status: string;
  note: string | null;
  enteredByName: string | null;
  canEdit: boolean;
  canSubmit: boolean;
  canConfirm: boolean;
  canFix: boolean;
}

interface EntryMetric {
  id: string;
  code: string;
  name: string;
  unitLabel: string;
  displayScale: number;
  decimals: number;
  valueKind: "FLOW" | "BALANCE";
  requireConfirm: boolean;
  note: string | null;
  canEnter: boolean;
  canConfirm: boolean;
  backdateDays: number;
  entryPeriod: EntryPeriod;
  period?: { type: EntryPeriod; start: string; end: string; key: string; label: string } | null;
  inputMode?: "INCREMENTAL" | "CUMULATIVE";
  editBlockedReason?: string | null;
  values: EntryValue[];
}

interface EntryGroup {
  id: string;
  code: string;
  name: string;
  metrics: EntryMetric[];
}

interface EntryData {
  date: string;
  selectedDate?: string;
  today: string;
  isToday: boolean;
  entryPeriod: EntryPeriod | null;
  period: { type: EntryPeriod; start: string; end: string; key: string; label: string } | null;
  anyEditable: boolean;
  groups: EntryGroup[];
}

interface HelperState {
  key: string;
  label: string;
  metricName: string;
  periodType: EntryPeriod;
  periodLabel: string;
  periodEnd: string;
}

function todayVnStr(): string {
  const p = getVnDateParts(new Date());
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function statusLabel(status: string) {
  switch (status) {
    case "CONFIRMED":
      return "Đã xác nhận";
    case "SUBMITTED":
      return "Chờ kiểm tra";
    case "RECORDED":
      return "Đã nhập";
    case "DRAFT":
      return "Nháp";
    case "NEEDS_FIX":
      return "Cần sửa";
    default:
      return "Chưa nhập";
  }
}

function statusVariant(status: string): "success" | "warning" | "danger" | "default" | "accent" {
  if (status === "CONFIRMED") return "success";
  if (status === "SUBMITTED") return "warning";
  if (status === "RECORDED" || status === "DRAFT") return "accent";
  if (status === "NEEDS_FIX") return "danger";
  return "default";
}

function parseRawNumber(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  const normalized = text.replace(/\./g, "").replace(",", ".");
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function rawFromNumber(value: number): string {
  return String(Number(value.toFixed(6))).replace(".", ",");
}

const HISTORY_ACTION_LABELS: Record<string, string> = {
  CREATE: "Tạo mới",
  UPDATE: "Sửa",
  DELETE: "Xóa",
  SUBMIT: "Gửi duyệt",
  CONFIRM: "Xác nhận",
  NEEDS_FIX: "Yêu cầu sửa",
  RECORDED: "Ghi nhận",
};

const INPUT_MODE_STORAGE_KEY = "giao-ban:input-mode";

export default function V5EntryPage() {
  const { user } = usePermissions();
  const modeStorageKey = user?.id ? `${INPUT_MODE_STORAGE_KEY}:${user.id}` : INPUT_MODE_STORAGE_KEY;
  const [date, setDate] = useState(todayVnStr());
  const [data, setData] = useState<EntryData | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [initial, setInitial] = useState<Record<string, string>>({});
  const [modes, setModes] = useState<Record<string, "INCREMENTAL" | "CUMULATIVE">>({});
  const [initialModes, setInitialModes] = useState<Record<string, "INCREMENTAL" | "CUMULATIVE">>({});
  // Mặc định Phát sinh cho người mới (khớp thói quen nhập liệu ngày/tuần); vẫn ghi nhớ lựa chọn theo từng tài khoản.
  const [globalMode, setGlobalMode] = useState<"INCREMENTAL" | "CUMULATIVE">("INCREMENTAL");
  const globalModeRef = useRef<"INCREMENTAL" | "CUMULATIVE">("INCREMENTAL");
  const [cumulativePrompt, setCumulativePrompt] = useState<{
    period: EntryPeriod;
    entries: Array<{
      metricId: string;
      classificationId: string;
      value: string;
      inputMode: "INCREMENTAL" | "CUMULATIVE";
    }>;
    message: string;
  } | null>(null);
  const [promptSaving, setPromptSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyRows, setHistoryRows] = useState<any[]>([]);
  const [historyFrom, setHistoryFrom] = useState("");
  const [historyTo, setHistoryTo] = useState("");
  const [historyMetric, setHistoryMetric] = useState("");
  const [historyAction, setHistoryAction] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [onlyTodo, setOnlyTodo] = useState(false);
  const [keyOnly, setKeyOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [activeGroup, setActiveGroup] = useState<string>("ALL");
  const [helper, setHelper] = useState<HelperState | null>(null);
  const [helperLoading, setHelperLoading] = useState(false);
  const [helperError, setHelperError] = useState<string | null>(null);
  const [helperPrevious, setHelperPrevious] = useState("");
  const [helperPreviousDate, setHelperPreviousDate] = useState("");
  const [helperToday, setHelperToday] = useState("");

  const load = useCallback(async (day: string) => {
    setLoading(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/metrics/entries?date=${day}&allPeriods=1`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không tải được số liệu");
      const merged = json as EntryData;
      setData(merged);

      const next: Record<string, string> = {};
      const nextModes: Record<string, "INCREMENTAL" | "CUMULATIVE"> = {};
      for (const group of merged.groups) {
        for (const metric of group.metrics) {
          for (const value of metric.values) {
            const key = `${metric.id}|${value.classificationId}`;
            if (metric.valueKind === "FLOW") {
              if (globalModeRef.current === "CUMULATIVE") {
                const cumulativeBase =
                  value.valueBase == null
                    ? null
                    : metric.inputMode === "CUMULATIVE"
                      ? value.valueBase
                      : (value.openingBalanceBase ?? 0) + value.valueBase;
                next[key] = baseToInput(cumulativeBase, metric);
              } else {
                const increment =
                  metric.inputMode === "CUMULATIVE"
                    ? value.enteredValueBase ?? value.valueBase
                    : value.valueBase;
                next[key] = baseToInput(increment, metric);
              }
              nextModes[key] = globalModeRef.current;
            } else {
              next[key] = baseToInput(value.enteredValueBase ?? value.valueBase, metric);
              nextModes[key] = value.inputMode || "INCREMENTAL";
            }
          }
        }
      }
      setValues(next);
      setInitial(next);
      setModes(nextModes);
      setInitialModes(nextModes);
      setGlobalMode(globalModeRef.current);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tải được số liệu");
    } finally {
      setLoading(false);
    }
  }, []);

  // Ghi nhớ kiểu nhập theo từng tài khoản (tránh máy tính dùng chung ghi đè lựa chọn của cán bộ khác).
  useEffect(() => {
    try {
      const saved =
        window.localStorage.getItem(modeStorageKey) ||
        (user?.id ? null : window.localStorage.getItem(INPUT_MODE_STORAGE_KEY));
      if (saved === "INCREMENTAL" || saved === "CUMULATIVE") {
        globalModeRef.current = saved;
        setGlobalMode(saved);
      }
    } catch {
      // Trình duyệt chặn localStorage — giữ mặc định.
    }
  }, [modeStorageKey, user?.id]);

  useEffect(() => {
    load(date);
  }, [date, load]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const params = new URLSearchParams();
      if (historyFrom) params.set("from", historyFrom);
      if (historyTo) params.set("to", historyTo);
      if (historyMetric) params.set("metricId", historyMetric);
      if (historyAction) params.set("action", historyAction);
      const res = await fetch(`/api/metrics/entry-history?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không tải được lịch sử nhập số liệu");
      }
      setHistoryRows(json.data || []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không tải được lịch sử nhập số liệu"
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [historyFrom, historyTo, historyMetric, historyAction]);

  useEffect(() => {
    if (!historyOpen) return;
    loadHistory();
  }, [historyOpen, loadHistory]);

  const allValues = useMemo(
    () => (data?.groups || []).flatMap((group) => group.metrics.flatMap((metric) => metric.values.map((value) => ({ metric, value })))),
    [data]
  );
  const modeEligibleKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const group of data?.groups || []) {
      for (const metric of group.metrics) {
        if (metric.valueKind !== "FLOW") continue;
        for (const value of metric.values) {
          if (value.canEdit) keys.add(`${metric.id}|${value.classificationId}`);
        }
      }
    }
    return keys;
  }, [data]);
  const total = allValues.length;
  const filled = allValues.filter(({ metric, value }) => {
    const raw = values[`${metric.id}|${value.classificationId}`] || "";
    return raw.trim() !== "";
  }).length;
  const progress = total ? Math.round((filled / total) * 100) : 0;

  const changedCount = useMemo(() => {
    let count = 0;
    for (const key of Object.keys(values)) {
      const current = (values[key] || "").trim();
      if (current === "") continue;
      const before = (initial[key] || "").trim();
      const modeChanged = modes[key] !== initialModes[key];
      if (current !== before || modeChanged) count += 1;
    }
    return count;
  }, [values, initial, modes, initialModes]);

  const applyGlobalMode = (mode: "INCREMENTAL" | "CUMULATIVE") => {
    globalModeRef.current = mode;
    setGlobalMode(mode);
    try {
      window.localStorage.setItem(modeStorageKey, mode);
    } catch {
      // ignore
    }
    // Đổi kiểu nhập KHÔNG làm mất số cán bộ đang gõ dở:
    // - Ô chưa sửa: tự quy đổi hiển thị theo kiểu mới và đồng bộ initial (không tạo "chưa lưu" giả).
    // - Ô đang gõ dở: giữ nguyên số đã gõ, chỉ đổi cách hiểu (Phát sinh / Lũy kế) khi bấm Lưu.
    const nextValues: Record<string, string> = {};
    const nextInitial: Record<string, string> = {};
    const nextModes: Record<string, "INCREMENTAL" | "CUMULATIVE"> = {};
    const nextInitialModes: Record<string, "INCREMENTAL" | "CUMULATIVE"> = {};
    for (const { metric, value } of allValues) {
      const key = `${metric.id}|${value.classificationId}`;
      if (!modeEligibleKeys.has(key)) continue;
      const curVal = (values[key] || "").trim();
      const initVal = (initial[key] || "").trim();
      const isDirtyValue = curVal !== initVal;
      const storageMode = metric.inputMode === "CUMULATIVE" ? "CUMULATIVE" : "INCREMENTAL";
      const derivedDisplay =
        mode === "INCREMENTAL"
          ? baseToInput(
              storageMode === "CUMULATIVE" ? value.enteredValueBase ?? value.valueBase : value.valueBase,
              metric
            )
          : baseToInput(
              storageMode === "CUMULATIVE"
                ? value.valueBase
                : value.valueBase != null
                  ? (value.openingBalanceBase ?? 0) + value.valueBase
                  : null,
              metric
            );
      nextModes[key] = mode;
      if (isDirtyValue) {
        nextValues[key] = values[key] || "";
        nextInitial[key] = derivedDisplay;
        nextInitialModes[key] = initialModes[key] || mode;
      } else {
        nextValues[key] = derivedDisplay;
        nextInitial[key] = derivedDisplay;
        nextInitialModes[key] = mode;
      }
    }
    setModes((prev) => ({ ...prev, ...nextModes }));
    setInitialModes((prev) => ({ ...prev, ...nextInitialModes }));
    setValues((prev) => ({ ...prev, ...nextValues }));
    setInitial((prev) => ({ ...prev, ...nextInitial }));
  };

  const guardUnsaved = useCallback(() => {
    // Đang lưu/đang tải lại thì không chặn chuyển kỳ — tránh hộp thoại "chưa lưu"
    // xuất hiện ngay sau khi bấm Lưu.
    if (saving || loading) return true;
    if (changedCount === 0) return true;
    return window.confirm(
      `Bạn có ${changedCount} thay đổi chưa lưu. Chuyển kỳ sẽ bỏ các thay đổi này. Tiếp tục?`
    );
  }, [changedCount, saving, loading]);

  useEffect(() => {
    if (changedCount === 0) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [changedCount]);

  const missingMetrics = useMemo(
    () =>
      (data?.groups || [])
        .flatMap((group) => group.metrics)
        .filter((metric) =>
          metric.values.some((value) => {
            const raw = values[`${metric.id}|${value.classificationId}`] || "";
            return value.canEdit && raw.trim() === "";
          })
        ).length,
    [data, values]
  );

  const save = async () => {
    if (!data) return;
    const byPeriod = new Map<
      EntryPeriod,
      Array<{
        metricId: string;
        classificationId: string;
        value: string;
        inputMode: "INCREMENTAL" | "CUMULATIVE";
      }>
    >();
    for (const group of data.groups) {
      for (const metric of group.metrics) {
        for (const value of metric.values) {
          const key = `${metric.id}|${value.classificationId}`;
          const current = (values[key] || "").trim();
          if (current === "") continue;
          const before = (initial[key] || "").trim();
          const mode = modes[key] || "INCREMENTAL";
          if (current === before && mode === initialModes[key]) continue;
          const list = byPeriod.get(metric.entryPeriod) || [];
          list.push({
            metricId: metric.id,
            classificationId: value.classificationId,
            value: current,
            inputMode: mode,
          });
          byPeriod.set(metric.entryPeriod, list);
        }
      }
    }
    if (byPeriod.size === 0) {
      toast.error("Chưa có ô nào thay đổi");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      let saved = 0;
      let promoted = 0;
      for (const [period, entries] of byPeriod) {
        const res = await fetch("/api/metrics/entries", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ entries, entryPeriod: period, periodDate: date }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success) {
          // Nhập lũy kế nhỏ hơn mốc đầu kỳ: rất có thể người dùng đang nhập số phát sinh.
          // Không lưu, hỏi chuyển sang "Phát sinh" rồi lưu lại.
          const smallerThanOpening =
            Array.isArray(json?.errors) &&
            json.errors.some((e: any) =>
              String(e?.message || "").includes("nhỏ hơn lũy kế đầu kỳ")
            );
          if (smallerThanOpening) {
            setCumulativePrompt({
              period,
              entries,
              message: String(json.errors[0]?.message || ""),
            });
            return;
          }
          throw new Error(json?.errors?.[0]?.message || json.error || "Không lưu được số liệu");
        }
        saved += Number(json.saved || 0);
        promoted += Number(json.promotedToReal || 0);
        // Cập nhật ngay trạng thái đã lưu cho kỳ vừa thành công (tránh lệch nếu kỳ sau gặp popup).
        setInitial((prev) => {
          const next = { ...prev };
          for (const entry of entries) {
            const key = `${entry.metricId}|${entry.classificationId}`;
            next[key] = values[key] || "";
          }
          return next;
        });
        setInitialModes((prev) => {
          const next = { ...prev };
          for (const entry of entries) {
            next[`${entry.metricId}|${entry.classificationId}`] = entry.inputMode;
          }
          return next;
        });
      }
      toast.success(
        `Đã lưu ${saved} ô · ${fmtDate(date)}` +
          (promoted > 0 ? ` · ${promoted} số DEMO đã chuyển thành số thật` : ""),
      );
      await load(date);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không lưu được số liệu";
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const retryAsIncremental = async () => {
    if (!cumulativePrompt || promptSaving) return;
    setPromptSaving(true);
    setSaveError(null);
    try {
      const entries = cumulativePrompt.entries.map((entry) => ({
        ...entry,
        inputMode: "INCREMENTAL" as const,
      }));
      const res = await fetch("/api/metrics/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entries,
          entryPeriod: cumulativePrompt.period,
          periodDate: date,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(
          json?.errors?.[0]?.message || json.error || "Không lưu được số liệu"
        );
      }
      setModes((prev) => {
        const next = { ...prev };
        for (const entry of entries) {
          next[`${entry.metricId}|${entry.classificationId}`] = "INCREMENTAL";
        }
        return next;
      });
      setInitial((prev) => {
        const next = { ...prev };
        for (const entry of entries) {
          const key = `${entry.metricId}|${entry.classificationId}`;
          next[key] = values[key] || "";
        }
        return next;
      });
      setInitialModes((prev) => {
        const next = { ...prev };
        for (const entry of entries) {
          next[`${entry.metricId}|${entry.classificationId}`] = "INCREMENTAL";
        }
        return next;
      });
      // Chuyển luôn chế độ toàn trang sang Phát sinh & lưu bộ nhớ trước khi load()
      // để tránh load() bật ngược lại Lũy kế ngay sau khi lưu thành công.
      globalModeRef.current = "INCREMENTAL";
      setGlobalMode("INCREMENTAL");
      try {
        window.localStorage.setItem(modeStorageKey, "INCREMENTAL");
      } catch {
        // ignore
      }
      setCumulativePrompt(null);
      toast.success(
        `Đã lưu ${json.saved || entries.length} ô theo kiểu Phát sinh · ${fmtDate(date)}`,
      );
      await load(date);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không lưu được số liệu";
      setSaveError(message);
      toast.error(message);
    } finally {
      setPromptSaving(false);
    }
  };

  const copyPreviousPeriod = async () => {
    if (!data || copying) return;
    setCopying(true);
    try {
      const responses = await Promise.all(
        ENTRY_PERIODS.map(async (period) => {
          const prevAnchor = shiftPeriodAnchor(period, date, -1);
          const res = await fetch(`/api/metrics/entries?date=${prevAnchor}&entryPeriod=${period}`, {
            cache: "no-store",
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok || !json.success) throw new Error(json.error || "Không tải được số liệu kỳ trước");
          return json as EntryData;
        })
      );

      const previous = new Map<string, { periodValue: number | null; cumulative: number | null }>();
      for (const response of responses) {
        for (const group of response.groups || []) {
          for (const metric of group.metrics) {
            for (const value of metric.values) {
              const periodValue = value.enteredValueBase ?? value.valueBase;
              const cumulative =
                value.valueBase == null
                  ? null
                  : metric.inputMode === "CUMULATIVE"
                    ? value.valueBase
                    : (value.openingBalanceBase ?? 0) + value.valueBase;
              previous.set(`${metric.id}|${value.classificationId}`, { periodValue, cumulative });
            }
          }
        }
      }

      const updates: Record<string, string> = {};
      for (const group of data.groups) {
        for (const metric of group.metrics) {
          for (const value of metric.values) {
            if (!value.canEdit) continue;
            const key = `${metric.id}|${value.classificationId}`;
            if ((values[key] || "").trim() !== "") continue;
            const mode = modes[key] || "INCREMENTAL";
            if (mode === "CUMULATIVE") {
              // Lũy kế đầu kỳ hiện tại = số lũy kế cuối kỳ trước.
              const carry = value.openingBalanceBase ?? previous.get(key)?.cumulative ?? null;
              if (carry === null || carry === undefined) continue;
              updates[key] = baseToInput(carry, metric);
            } else {
              const previousValue = previous.get(key)?.periodValue;
              if (previousValue === null || previousValue === undefined) continue;
              updates[key] = baseToInput(previousValue, metric);
            }
          }
        }
      }

      const count = Object.keys(updates).length;
      if (count === 0) {
        toast.error("Không có ô trống nào để điền từ kỳ trước");
        return;
      }
      setValues((prev) => ({ ...prev, ...updates }));
      toast.success(`Đã điền ${count} ô trống từ kỳ trước. Kiểm tra lại rồi bấm Lưu.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không sao chép được kỳ trước");
    } finally {
      setCopying(false);
    }
  };

  const fillZeros = () => {
    if (!data) return;
    const updates: Record<string, string> = {};
    for (const group of data.groups) {
      for (const metric of group.metrics) {
        if (metric.valueKind !== "FLOW") continue;
        for (const value of metric.values) {
          if (!value.canEdit) continue;
          const key = `${metric.id}|${value.classificationId}`;
          if ((values[key] || "").trim() !== "") continue;
          const rowMode = modes[key] || globalModeRef.current;
          if (rowMode === "CUMULATIVE" && value.openingBalanceBase != null) {
            // Ở chế độ Lũy kế: phát sinh = 0 nghĩa là giữ nguyên mốc lũy kế đầu kỳ.
            updates[key] = baseToInput(value.openingBalanceBase, metric) || "0";
          } else {
            updates[key] = "0";
          }
        }
      }
    }
    const count = Object.keys(updates).length;
    if (count === 0) {
      toast.error("Không còn ô trống nào");
      return;
    }
    setValues((prev) => ({ ...prev, ...updates }));
    toast.success(`Đã điền không phát sinh cho ${count} ô trống. Kiểm tra lại rồi bấm Lưu.`);
  };

  const focusNextInput = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>("[data-entry-input]"));
    const index = inputs.indexOf(event.currentTarget);
    const next = inputs[index + 1];
    if (next) {
      next.focus();
      next.select();
    }
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!saving && changedCount > 0) void save();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [saving, changedCount, save]);

  const openHelper = async (metric: EntryMetric, value: EntryValue) => {
    if (!data) return;
    const key = `${metric.id}|${value.classificationId}`;
    setHelper({
      key,
      label: value.label || metric.name,
      metricName: metric.name,
      periodType: metric.entryPeriod,
      periodLabel: metric.period?.label || fmtDate(metric.period?.end || data.date),
      periodEnd: metric.period?.end || data.date,
    });
    setHelperPrevious("");
    setHelperPreviousDate("");
    setHelperToday("");
    setHelperError(null);
    setHelperLoading(true);
    try {
      const params = new URLSearchParams({
        metricId: metric.id,
        classificationId: value.classificationId,
        asOf: metric.period?.end || data.date,
      });
      if (metric.entryPeriod !== "DAY") params.set("entryPeriod", metric.entryPeriod);
      const res = await fetch(`/api/metrics/entries/cumulative?${params.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không lấy được lũy kế kỳ trước");
      setHelperPrevious(String(json.cumulativePrevious ?? "0"));
      setHelperPreviousDate(String(json.previousDate || ""));
    } catch (error) {
      setHelperError(error instanceof Error ? error.message : "Không lấy được lũy kế kỳ trước");
    } finally {
      setHelperLoading(false);
    }
  };

  const helperDelta = useMemo(() => {
    const todayValue = parseRawNumber(helperToday);
    const previousValue = parseRawNumber(helperPrevious);
    if (todayValue === null || previousValue === null) return null;
    return todayValue - previousValue;
  }, [helperToday, helperPrevious]);

  const applyHelper = () => {
    if (!helper || helperDelta === null) {
      toast.error("Nhập đủ lũy kế kỳ này và kỳ trước");
      return;
    }
    setValues((prev) => ({ ...prev, [helper.key]: rawFromNumber(helperDelta) }));
    setModes((prev) => ({ ...prev, [helper.key]: "INCREMENTAL" }));
    setHelper(null);
    toast.success("Đã điền số phát sinh. Kiểm tra lại rồi bấm Lưu số liệu.");
  };

  const groups = useMemo(() => {
    if (!data) return [];
    const query = search.trim().toLowerCase();
    const keyCodes = new Set(["THU_NSNN", "OTO_XE", "TRI_GIA_USD"]);
    const hasKeyMetric = data.groups.some((group) =>
      group.metrics.some((metric) => keyCodes.has(metric.code))
    );
    const applyKeyFilter = keyOnly && !query && hasKeyMetric;
    return data.groups
      .map((group) => ({
        ...group,
        metrics: group.metrics.filter((metric) => {
          if (applyKeyFilter && !keyCodes.has(metric.code)) return false;
          if (onlyTodo) {
            const hasMissing = metric.values.some((value) => {
              const raw = values[`${metric.id}|${value.classificationId}`] || "";
              return value.canEdit && raw.trim() === "";
            });
            if (!hasMissing) return false;
          }
          if (!query) return true;
          return (
            metric.name.toLowerCase().includes(query) ||
            metric.code.toLowerCase().includes(query) ||
            metric.values.some((value) => (value.label || "").toLowerCase().includes(query))
          );
        }),
      }))
      .filter((group) => group.metrics.length > 0);
  }, [data, onlyTodo, keyOnly, values, search]);

  const visibleGroups = useMemo(
    () => (activeGroup === "ALL" ? groups : groups.filter((group) => group.code === activeGroup)),
    [groups, activeGroup]
  );

  const visibleValues = useMemo(
    () =>
      visibleGroups.flatMap((group) =>
        group.metrics.flatMap((metric) =>
          metric.values.map((value) => ({ metric, value }))
        )
      ),
    [visibleGroups]
  );
  const visibleTotal = visibleValues.length;
  const visibleFilled = visibleValues.filter(({ metric, value }) => {
    const raw = values[`${metric.id}|${value.classificationId}`] || "";
    return raw.trim() !== "";
  }).length;

  const blockedReasons = useMemo(() => {
    const map = new Map<string, number>();
    for (const group of visibleGroups) {
      for (const metric of group.metrics) {
        if (!metric.editBlockedReason) continue;
        map.set(metric.editBlockedReason, (map.get(metric.editBlockedReason) || 0) + 1);
      }
    }
    return Array.from(map.entries());
  }, [visibleGroups]);
  const blockedCount = blockedReasons.reduce((sum, [, count]) => sum + count, 0);

  return (
    <div className="space-y-3 pb-24 lg:pb-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/v5/giao-ban"
              onClick={(event) => {
                if (!guardUnsaved()) event.preventDefault();
              }}
              className="inline-flex items-center gap-1 text-[11px] text-v5-muted hover:text-v5-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Giao ban
            </Link>
          </div>
          <div className="mt-1">
            <h1 className="text-2xl font-semibold tracking-tight text-v5-ink">Nhập số liệu</h1>
          </div>
          <p className="mt-1 text-sm text-v5-muted">
            Chỉ hiện chỉ tiêu bạn được phân công. Có thể chọn ngày trước để nhập bù. Số theo kỳ là tổng phát sinh trong kỳ, lưu tại ngày cuối kỳ.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              if (guardUnsaved()) load(date);
            }}
            aria-label="Làm mới"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <MetricExcelImport
            metrics={groups.flatMap((g) =>
              g.metrics.map((m) => ({
                id: m.id,
                code: m.code,
                name: m.name,
                unitLabel: m.unitLabel,
                canEnter: m.canEnter,
                values: m.values.map((v) => ({
                  classificationId: v.classificationId,
                  label: v.label,
                })),
              }))
            )}
            date={date}
            entryPeriod={data?.entryPeriod || "DAY"}
            periodLabel={data?.period?.label || fmtDate(date)}
            onImported={() => load(date)}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setHistoryFrom(`${date.slice(0, 7)}-01`);
              setHistoryTo(date);
              setHistoryOpen(true);
            }}
          >
            <History className="h-3.5 w-3.5" /> Lịch sử nhập
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link
              href="/huong-dan"
              onClick={(event) => {
                if (!guardUnsaved()) event.preventDefault();
              }}
            >
              <CircleHelp className="h-3.5 w-3.5" /> Hướng dẫn
            </Link>
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-v5-accent/20 bg-v5-accent-soft px-3 py-2 text-[11px] text-v5-ink">
        <CalendarDays className="h-4 w-4 text-v5-accent" />
        <span>
          Đang nhập theo <b>kỳ riêng của từng chỉ tiêu</b> · Ngày neo <b>{fmtDate(date)}</b>
          {" "}· Kiểu <b>{globalMode === "CUMULATIVE" ? "Lũy kế" : "Phát sinh"}</b>
        </span>
        <span className="text-v5-muted">
          {globalMode === "CUMULATIVE"
            ? "Đang nhập LŨY KẾ: nhập tổng cộng dồn đến hết kỳ, không nhập số phát sinh."
            : "Đang nhập PHÁT SINH: nhập số tăng thêm trong ngày/tuần/tháng."}
          {" "}Mỗi dòng tự lưu tại ngày cuối kỳ tương ứng — xem cột Kỳ nhập.
        </span>
      </div>

      {saveError && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-v5-danger/30 bg-v5-danger-soft px-3 py-2 text-[11px] text-v5-danger">
          <div>
            <div className="font-semibold">Không lưu được số liệu</div>
            <div className="mt-0.5">{saveError}</div>
          </div>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="shrink-0 rounded p-0.5 hover:bg-white/40"
            aria-label="Đóng thông báo lỗi"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {blockedCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-v5-gold/30 bg-v5-gold-soft px-3 py-2 text-[11px] text-v5-gold-ink">
          <span>
            <b>{blockedCount} chỉ tiêu</b> không thể nhập tại ngày <b>{fmtDate(date)}</b>.
            {blockedReasons[0] ? ` ${blockedReasons[0][0]}` : ""}
          </span>
          {date !== (data?.today || todayVnStr()) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (guardUnsaved()) setDate(data?.today || todayVnStr());
              }}
            >
              Về hôm nay
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-b border-v5-line pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border border-v5-line bg-v5-surface px-1 py-0.5">
            <span className="px-1 text-[10px] font-medium text-v5-muted">Kiểu nhập</span>
            <button
              type="button"
              aria-pressed={globalMode === "INCREMENTAL"}
              onClick={() => applyGlobalMode("INCREMENTAL")}
              className={`rounded px-2 py-1 text-[10px] font-semibold transition-colors ${
                globalMode === "INCREMENTAL"
                  ? "bg-v5-accent text-white shadow-sm"
                  : "text-v5-muted hover:text-v5-ink"
              }`}
            >
              Phát sinh
            </button>
            <button
              type="button"
              aria-pressed={globalMode === "CUMULATIVE"}
              onClick={() => applyGlobalMode("CUMULATIVE")}
              className={`rounded px-2 py-1 text-[10px] font-semibold transition-colors ${
                globalMode === "CUMULATIVE"
                  ? "bg-v5-gold text-v5-ink shadow-sm"
                  : "text-v5-muted hover:text-v5-ink"
              }`}
            >
              Lũy kế
            </button>
          </div>
          <div className="flex items-center gap-1 rounded-md border border-v5-line bg-v5-surface px-1">
            <button
              type="button"
              onClick={() => {
                const next = shiftPeriodAnchor("DAY", date, -1);
                if (guardUnsaved()) setDate(next);
              }}
              className="p-1.5 text-v5-muted hover:text-v5-ink"
              aria-label="Kỳ trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={date}
              max={data?.today || todayVnStr()}
              onChange={(event) => {
                if (guardUnsaved()) setDate(event.target.value);
                else event.currentTarget.value = date;
              }}
              className="h-8 border-0 bg-transparent px-1 text-[11px] text-v5-ink focus:ring-0"
            />
            <button
              type="button"
              onClick={() => {
                const next = shiftPeriodAnchor("DAY", date, 1);
                if (guardUnsaved()) setDate(next);
              }}
              disabled={shiftPeriodAnchor("DAY", date, 1) > (data?.today || todayVnStr())}
              className="p-1.5 text-v5-muted hover:text-v5-ink disabled:opacity-30"
              aria-label="Kỳ sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Badge variant="accent">Ngày neo {fmtDate(date)}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_264px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-v5-line bg-v5-surface px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyTodo(false)}
                aria-pressed={!onlyTodo}
                title="Hiện cả chỉ tiêu đã nhập đủ"
                className={`rounded px-2 py-1 text-[11px] font-semibold ${!onlyTodo ? "bg-v5-accent-soft text-v5-accent" : "text-v5-muted"}`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setOnlyTodo(true)}
                aria-pressed={onlyTodo}
                title="Ẩn chỉ tiêu đã nhập đủ"
                className={`rounded px-2 py-1 text-[11px] font-semibold ${onlyTodo ? "bg-v5-accent-soft text-v5-accent" : "text-v5-muted"}`}
              >
                Cần nhập ({missingMetrics})
              </button>
              <div className="flex items-center gap-1 rounded-md border border-v5-line bg-v5-bg p-0.5">
                <button
                  type="button"
                  onClick={() => setKeyOnly(true)}
                  aria-pressed={keyOnly}
                  title="Chỉ hiện Thu NSNN, Ô tô, Trị giá USD"
                  className={`rounded px-2 py-1 text-[11px] font-semibold ${
                    keyOnly ? "bg-v5-surface text-v5-accent shadow-sm" : "text-v5-muted"
                  }`}
                >
                  Chỉ tiêu chính
                </button>
                <button
                  type="button"
                  onClick={() => setKeyOnly(false)}
                  aria-pressed={!keyOnly}
                  title="Hiện toàn bộ chỉ tiêu được giao"
                  className={`rounded px-2 py-1 text-[11px] font-semibold ${
                    !keyOnly ? "bg-v5-surface text-v5-accent shadow-sm" : "text-v5-muted"
                  }`}
                >
                  Mọi chỉ tiêu
                </button>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={copyPreviousPeriod}
                disabled={copying || loading}
                title="Điền các ô đang trống bằng số của kỳ trước"
              >
                <Copy className="h-3.5 w-3.5" /> {copying ? "Đang chép…" : "Sao chép kỳ trước"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fillZeros}
                disabled={loading}
                title="Điền 0 cho các ô phát sinh còn trống"
              >
                <Eraser className="h-3.5 w-3.5" /> Điền 0 ô trống
              </Button>
              {onlyTodo && (
                <span className="text-[10px] text-v5-muted">Đang ẩn chỉ tiêu đã nhập đủ</span>
              )}
              {changedCount > 0 && <Badge variant="warning">{changedCount} chưa lưu</Badge>}
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <div className="relative min-w-0 flex-1 sm:w-56">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-v5-muted" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm chỉ tiêu..."
                  aria-label="Tìm chỉ tiêu"
                  className="h-8 w-full rounded-md border border-v5-line bg-v5-surface pl-7 pr-2 text-[11px] text-v5-ink outline-none focus:border-v5-accent"
                />
              </div>
              <span className="shrink-0 text-[11px] text-v5-muted">
                Đã nhập {visibleFilled}/{visibleTotal} ô · ngày {fmtDate(date)}
                {visibleTotal !== total && (
                  <span className="ml-1 text-[10px]">· tổng {filled}/{total}</span>
                )}
              </span>
            </div>
          </div>

          {loading && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-v5-line bg-v5-surface py-16 text-sm text-v5-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Đang tải số liệu…
            </div>
          )}

          {!loading && data && groups.length === 0 && (
            <div className="rounded-xl border border-dashed border-v5-line bg-v5-surface p-10 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-v5-success" />
              <div className="mt-2 text-sm font-semibold text-v5-ink">
                {search.trim()
                  ? "Không tìm thấy chỉ tiêu phù hợp"
                  : onlyTodo
                    ? "Đã nhập đủ các chỉ tiêu được giao"
                    : "Chưa có chỉ tiêu phù hợp"}
              </div>
              <div className="mt-1 text-[11px] text-v5-muted">
                {search.trim()
                  ? "Thử từ khóa khác hoặc chuyển sang tab Tất cả."
                  : onlyTodo
                    ? "Bạn có thể chuyển sang tab Tất cả để kiểm tra lại."
                    : "Kiểm tra phân công hoặc cấu hình kỳ nhập."}
              </div>
            </div>
          )}

          {!loading && (data?.groups?.length || 0) > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveGroup("ALL")}
                className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                  activeGroup === "ALL"
                    ? "border-v5-accent bg-v5-accent text-white"
                    : "border-v5-line bg-v5-surface text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
                }`}
              >
                Tất cả
              </button>
              {(data?.groups || []).map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setActiveGroup(group.code)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                    activeGroup === group.code
                      ? "border-v5-accent bg-v5-accent text-white"
                      : "border-v5-line bg-v5-surface text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
                  }`}
                >
                  {group.name}
                </button>
              ))}
            </div>
          )}

          {!loading && visibleGroups.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-v5-line bg-v5-surface">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-v5-line bg-v5-bg/60 text-[10px] uppercase tracking-wide text-v5-muted">
                    <th className="px-3 py-2 font-semibold">Chỉ tiêu</th>
                    <th className="px-2 py-2 font-semibold">Phân loại</th>
                    <th className="w-16 px-2 py-2 font-semibold">Đơn vị</th>
                    <th className="w-20 px-2 py-2 font-semibold">Kỳ nhập</th>
                    <th className="w-44 px-2 py-2 text-right font-semibold">Giá trị</th>
                    <th className="w-24 px-2 py-2 font-semibold">Trạng thái</th>
                    <th className="w-10 px-2 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {visibleGroups.map((group) => (
                    <React.Fragment key={group.id}>
                      <tr className="bg-v5-bg/50">
                        <td colSpan={7} className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-v5-muted">
                          {group.name}
                          <span className="ml-1 font-normal normal-case">· {group.metrics.length} chỉ tiêu</span>
                        </td>
                      </tr>
                      {group.metrics.map((metric) => (
                        <React.Fragment key={metric.id}>
                          {metric.values.map((value, valueIndex) => {
                            const key = `${metric.id}|${value.classificationId}`;
                            const status = value.status || "";
                            const rowMode = modes[key] || "INCREMENTAL";
                            const canChooseMode = metric.valueKind === "FLOW";
                            const canUseHelper = value.canEdit && metric.valueKind !== "BALANCE";
                            const isDirty =
                              (values[key] || "").trim() !== (initial[key] || "").trim() ||
                              modes[key] !== initialModes[key];
                            const openingDisplay =
                              value.openingBalanceBase != null
                                ? Number(value.openingBalanceBase / (metric.displayScale || 1)).toLocaleString("vi-VN", {
                                    maximumFractionDigits: metric.decimals ?? 2,
                                  })
                                : "0";
                            return (
                              <tr key={key} className="border-t border-v5-line/50 hover:bg-v5-bg/40">
                                {valueIndex === 0 && (
                                  <td rowSpan={metric.values.length} className="w-72 px-3 py-2 align-top">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[12px] font-semibold text-v5-ink">{metric.name}</span>
                                      {metric.requireConfirm && <Badge variant="warning">Cần kiểm tra</Badge>}
                                      {metric.valueKind === "BALANCE" && <Badge variant="accent">Số dư</Badge>}
                                      {metric.entryPeriod !== "DAY" && (
                                        <Badge variant="outline">
                                          Kỳ {ENTRY_PERIOD_LABELS[metric.entryPeriod].toLowerCase()}
                                        </Badge>
                                      )}
                                      {metric.editBlockedReason && (
                                        <Badge variant="outline" title={metric.editBlockedReason}>
                                          Khóa ngày
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="mt-0.5 text-[10px] text-v5-muted">
                                      {metric.valueKind === "FLOW" ? "Phát sinh / Lũy kế" : "Số dư"}
                                    </div>
                                  </td>
                                )}
                                <td className="px-2 py-2 align-top text-[11px] text-v5-muted">
                                  {value.label || "Tổng"}
                                  {canChooseMode && rowMode === "CUMULATIVE" && (
                                    <span className="ml-1 text-[9px] text-v5-gold-ink">(lũy kế)</span>
                                  )}
                                </td>
                                <td className="px-2 py-2 align-top text-[10px] text-v5-muted">{metric.unitLabel}</td>
                                <td className="px-2 py-2 align-top">
                                  <Badge variant="outline">{ENTRY_PERIOD_LABELS[metric.entryPeriod]}</Badge>
                                  {metric.period && (
                                    <div className="mt-0.5 whitespace-nowrap text-[9px] text-v5-muted">
                                      lưu {fmtDate(metric.period.end)}
                                    </div>
                                  )}
                                </td>
                                <td className="px-2 py-2 align-top">
                                  <FormattedNumberInput
                                    value={values[key] ?? ""}
                                    onValueChange={(raw) => setValues((prev) => ({ ...prev, [key]: raw }))}
                                    disabled={!value.canEdit || saving}
                                    title={metric.editBlockedReason || undefined}
                                    onKeyDown={focusNextInput}
                                    data-entry-input="true"
                                    placeholder={
                                      value.canEdit
                                        ? rowMode === "CUMULATIVE"
                                          ? "Tổng lũy kế…"
                                          : canChooseMode
                                            ? "Số phát sinh…"
                                            : "Nhập số…"
                                        : "—"
                                    }
                                    className="h-8 w-full rounded border border-v5-line bg-v5-surface px-2 text-right text-[12px] tabular-nums text-v5-ink outline-none focus:border-v5-accent focus:ring-2 focus:ring-v5-accent/10 disabled:bg-v5-bg disabled:text-v5-muted"
                                  />
                                  {rowMode === "CUMULATIVE" && canChooseMode && (
                                    <div className="mt-0.5 text-right text-[9px] text-v5-muted">
                                      Lũy kế trước:{" "}
                                      <span className="font-semibold tabular-nums text-v5-ink">{openingDisplay}</span>
                                      {(value.openingBalanceBase == null || value.openingBalanceBase === 0) && (
                                        <span className="ml-1 text-v5-gold-ink">· chưa có mốc</span>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="px-2 py-2 align-top">
                                  {isDirty ? (
                                    <Badge variant="warning">Chưa lưu</Badge>
                                  ) : (
                                    <Badge variant={statusVariant(status)}>{statusLabel(status)}</Badge>
                                  )}
                                  {value.enteredByName && (
                                    <div className="mt-0.5 hidden text-[9px] text-v5-muted lg:block">
                                      {value.enteredByName}
                                    </div>
                                  )}
                                </td>
                                <td className="px-2 py-2 text-right align-top">
                                  {canUseHelper && (
                                    <button
                                      type="button"
                                      onClick={() => openHelper(metric, value)}
                                      title="Tính số phát sinh từ lũy kế"
                                      className="rounded p-1 text-v5-muted hover:bg-v5-bg hover:text-v5-accent"
                                    >
                                      <Sparkles className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <aside className="space-y-3">
          <Card className="sticky top-[64px] p-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-v5-ink">Tiến độ nhập</div>
              <span className="text-xs font-semibold text-v5-accent">{progress}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-v5-line/60">
              <div className="h-full rounded-full bg-v5-accent transition-all" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[10px]">
              <div className="rounded-md bg-v5-bg p-2">
                <div className="text-v5-muted">Đã nhập</div>
                <div className="mt-0.5 text-base font-bold text-v5-ink">{filled}</div>
              </div>
              <div className="rounded-md bg-v5-bg p-2">
                <div className="text-v5-muted">Còn thiếu</div>
                <div className="mt-0.5 text-base font-bold text-v5-gold-ink">{Math.max(0, total - filled)}</div>
              </div>
            </div>
            <div className="mt-3 rounded-md border border-v5-gold/50 bg-v5-gold-soft p-2 text-[10px] text-v5-gold-ink">
              <div className="flex items-center gap-1 font-semibold">
                <CalendarDays className="h-3 w-3" /> Ngày neo {fmtDate(date)}
              </div>
              <div className="mt-1">Mỗi chỉ tiêu lưu tại ngày cuối kỳ tương ứng — xem cột Kỳ nhập.</div>
            </div>
            <Button className="mt-3 w-full" onClick={save} disabled={saving || changedCount === 0}>
              <Save className="h-3.5 w-3.5" /> {saving ? "Đang lưu…" : `Lưu ${changedCount || ""} thay đổi`}
            </Button>
            <div className="mt-1 text-center text-[9px] text-v5-muted">
              Enter sang ô kế tiếp · Ctrl+S lưu nhanh
            </div>
          </Card>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-v5-line bg-v5-surface/95 p-2 shadow-[0_-4px_16px_rgba(16,24,40,0.08)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-[1760px] items-center gap-2">
          <div className="min-w-0 flex-1 text-[10px] text-v5-muted">
            {changedCount > 0 ? `${changedCount} thay đổi chưa lưu` : "Chưa có thay đổi"}
          </div>
          <Button size="sm" onClick={save} disabled={saving || changedCount === 0}>
            <Save className="h-3.5 w-3.5" /> {saving ? "Đang lưu…" : "Lưu thay đổi"}
          </Button>
        </div>
      </div>

      {helper && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setHelper(null)}
            aria-label="Đóng"
          />
          <Card className="relative w-full max-w-lg p-0">
            <div className="flex items-start justify-between gap-3 border-b border-v5-line px-4 py-3">
              <div>
                <div className="text-sm font-semibold text-v5-ink">Tính từ lũy kế</div>
                <div className="mt-0.5 text-[11px] text-v5-muted">
                  {helper.metricName}
                  {helper.label && helper.label !== helper.metricName ? ` · ${helper.label}` : ""} · {helper.periodLabel}
                </div>
              </div>
              <button type="button" onClick={() => setHelper(null)} className="rounded p-1 text-v5-muted hover:bg-v5-bg">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-v5-muted">
                {helper.periodType === "DAY" ? "Lũy kế hôm nay" : `Lũy kế đến cuối kỳ (${fmtDate(helper.periodEnd)})`}
                <FormattedNumberInput
                  value={helperToday}
                  onValueChange={setHelperToday}
                  className="h-9 w-full rounded-md border border-v5-line bg-v5-surface px-2.5 text-right text-[12px] tabular-nums outline-none focus:border-v5-accent"
                  placeholder="Nhập lũy kế…"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-v5-muted">
                {helper.periodType === "DAY" ? `Lũy kế hôm trước${helperPreviousDate ? ` (${fmtDate(helperPreviousDate)})` : ""}` : `Lũy kế cuối kỳ trước${helperPreviousDate ? ` (${fmtDate(helperPreviousDate)})` : ""}`}
                <FormattedNumberInput
                  value={helperPrevious}
                  onValueChange={setHelperPrevious}
                  readOnly={!helperError}
                  disabled={helperLoading}
                  className="h-9 w-full rounded-md border border-v5-line bg-v5-bg px-2.5 text-right text-[12px] tabular-nums outline-none"
                  placeholder={helperLoading ? "Đang tính…" : "Chưa có dữ liệu"}
                />
              </label>
            </div>
            {helperError && <div className="mx-4 rounded-md bg-v5-danger-soft p-2 text-[10px] text-v5-danger">{helperError}</div>}
            <div className="mx-4 rounded-md border border-v5-line bg-v5-bg p-3">
              <div className="text-[10px] text-v5-muted">
                {helper.periodType === "DAY" ? "Số phát sinh ngày" : "Số phát sinh trong kỳ"} = lũy kế kỳ này − lũy kế kỳ trước
              </div>
              <div className={`mt-1 text-xl font-bold tabular-nums ${helperDelta !== null && helperDelta < 0 ? "text-v5-danger" : "text-v5-ink"}`}>
                {helperDelta === null ? "—" : helperDelta.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="flex justify-end gap-2 p-4 pt-3">
              <Button variant="outline" onClick={() => setHelper(null)}>Hủy</Button>
              <Button onClick={applyHelper} disabled={helperDelta === null}>Điền số phát sinh</Button>
            </div>
          </Card>
        </div>
      )}

      {cumulativePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md overflow-hidden">
            <div className="flex items-start gap-3 border-b border-v5-line p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-v5-gold-soft text-v5-gold-ink">
                <span className="text-[18px] font-bold">!</span>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-v5-ink">
                  Có vẻ đây là số phát sinh
                </h3>
                <p className="mt-1 text-[12px] text-v5-muted">
                  Số bạn nhập nhỏ hơn lũy kế trước. Chuyển sang{" "}
                  <b className="text-v5-ink">Phát sinh</b> và lưu lại?
                </p>
              </div>
            </div>
            <div className="max-h-32 overflow-y-auto bg-v5-bg p-3 text-[11px] text-v5-muted">
              {cumulativePrompt.message}
            </div>
            <div className="flex justify-end gap-2 border-t border-v5-line p-3">
              <Button
                variant="outline"
                onClick={() => setCumulativePrompt(null)}
                disabled={promptSaving}
              >
                Hủy
              </Button>
              <Button onClick={retryAsIncremental} disabled={promptSaving}>
                {promptSaving ? "Đang lưu..." : "Chuyển sang Phát sinh và lưu lại"}
              </Button>
            </div>
          </Card>
        </div>
      )}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-v5-line p-4">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-v5-accent" />
                <div>
                  <h3 className="text-sm font-semibold text-v5-ink">Lịch sử nhập số liệu</h3>
                  <p className="text-[11px] text-v5-muted">
                    Lọc theo thời gian nhập · giá trị cũ → mới
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="rounded-md p-1 text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-2 border-b border-v5-line bg-v5-bg p-3">
              <label className="flex flex-col gap-1 text-[10px] font-semibold text-v5-muted">
                Nhập từ ngày
                <input
                  type="date"
                  value={historyFrom}
                  onChange={(e) => setHistoryFrom(e.target.value)}
                  className="h-8 rounded border border-v5-line bg-v5-surface px-2 text-[11px] text-v5-ink"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] font-semibold text-v5-muted">
                Đến ngày
                <input
                  type="date"
                  value={historyTo}
                  onChange={(e) => setHistoryTo(e.target.value)}
                  className="h-8 rounded border border-v5-line bg-v5-surface px-2 text-[11px] text-v5-ink"
                />
              </label>
              <label className="flex min-w-[220px] flex-col gap-1 text-[10px] font-semibold text-v5-muted">
                Chỉ tiêu
                <select
                  value={historyMetric}
                  onChange={(e) => setHistoryMetric(e.target.value)}
                  className="h-8 rounded border border-v5-line bg-v5-surface px-2 text-[11px] text-v5-ink"
                >
                  <option value="">Tất cả chỉ tiêu</option>
                  {Array.from(
                    new Map(
                      (data?.groups || []).flatMap((group) =>
                        group.metrics.map(
                          (metric) => [metric.id, { id: metric.id, name: metric.name }] as const
                        )
                      )
                    ).values()
                  ).map((metric) => (
                    <option key={metric.id} value={metric.id}>
                      {metric.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[10px] font-semibold text-v5-muted">
                Hành động
                <select
                  value={historyAction}
                  onChange={(e) => setHistoryAction(e.target.value)}
                  className="h-8 rounded border border-v5-line bg-v5-surface px-2 text-[11px] text-v5-ink"
                >
                  <option value="">Tất cả</option>
                  {Object.entries(HISTORY_ACTION_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadHistory()}
                disabled={historyLoading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${historyLoading ? "animate-spin" : ""}`} />
                Tải lại
              </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[900px] text-[11px]">
                <thead className="sticky top-0 bg-v5-bg text-v5-muted">
                  <tr>
                    <th className="px-2 py-2 text-left font-semibold">Thời gian</th>
                    <th className="px-2 py-2 text-left font-semibold">Chỉ tiêu</th>
                    <th className="px-2 py-2 text-left font-semibold">Ngày</th>
                    <th className="px-2 py-2 text-left font-semibold">Hành động</th>
                    <th className="px-2 py-2 text-right font-semibold">Giá trị cũ → mới</th>
                    <th className="px-2 py-2 text-left font-semibold">Trạng thái</th>
                    <th className="px-2 py-2 text-left font-semibold">Người nhập</th>
                    <th className="px-2 py-2 text-left font-semibold">Lý do</th>
                  </tr>
                </thead>
                <tbody>
                  {historyLoading && (
                    <tr>
                      <td colSpan={8} className="px-3 py-6 text-center text-v5-muted">
                        Đang tải lịch sử…
                      </td>
                    </tr>
                  )}
                  {!historyLoading && historyRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-3 py-6 text-center text-v5-muted">
                        Chưa có lịch sử trong khoảng đã chọn.
                      </td>
                    </tr>
                  )}
                  {!historyLoading &&
                    historyRows.map((row) => (
                      <tr key={row.id} className="border-t border-v5-line hover:bg-v5-bg">
                        <td className="whitespace-nowrap px-2 py-1.5 text-v5-muted">
                          {new Date(row.editedAt).toLocaleString("vi-VN")}
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="font-semibold text-v5-ink">
                            {row.metricName || "(bản ghi đã xóa)"}
                          </div>
                          <div className="text-[10px] text-v5-muted">
                            {row.metricCode || ""}
                            {row.classificationLabel ? ` · ${row.classificationLabel}` : ""}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5">
                          {row.entryDate ? fmtDate(row.entryDate) : "—"}
                        </td>
                        <td className="px-2 py-1.5">
                          {HISTORY_ACTION_LABELS[row.action] || row.action}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {row.oldValue == null ? "—" : row.oldValue.toLocaleString("vi-VN")}
                          {" → "}
                          {row.newValue == null ? "—" : row.newValue.toLocaleString("vi-VN")}
                        </td>
                        <td className="px-2 py-1.5">
                          {row.newStatus || row.oldStatus || "—"}
                        </td>
                        <td className="px-2 py-1.5">
                          {row.editorName || "—"}
                          {row.editorCode ? (
                            <span className="ml-1 text-[10px] text-v5-muted">{row.editorCode}</span>
                          ) : null}
                        </td>
                        <td className="px-2 py-1.5 text-v5-muted">{row.reason || ""}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-v5-line p-3 text-[11px] text-v5-muted">
              <span>{historyRows.length} bản ghi (tối đa 200 gần nhất)</span>
              <Button variant="outline" size="sm" onClick={() => setHistoryOpen(false)}>
                Đóng
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
