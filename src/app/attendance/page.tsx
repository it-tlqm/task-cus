"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Handshake,
  Info,
  Loader2,
  Lock,
  LockOpen,
  Save,
} from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { usePermissions } from "@/hooks/usePermissions";
import { AttendanceConfirmationBar } from "@/components/v5/AttendanceConfirmationBar";

interface AttendancePerson {
  id: string;
  code: string;
  fullName: string;
  positionTitle?: string;
}

interface AttendanceEntry {
  id: string;
  personId: string;
  date: string;
  symbol: string;
  note?: string | null;
}

interface AttendanceGrade {
  personId: string;
  grade: string;
  reason?: string | null;
}

interface AttendanceHandover {
  id: string;
  date: string;
  fromPersonId: string;
  toPersonId: string;
  note?: string | null;
}

interface AttendanceLeave {
  personId: string;
  type: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
}

interface AttendanceData {
  unit: { id: string; name: string; code?: string };
  month: number;
  year: number;
  sheet: { id: string; status: string } | null;
  people: AttendancePerson[];
  entries: AttendanceEntry[];
  grades: AttendanceGrade[];
  confirmations?: Array<{ personId: string; status: string; note?: string | null; confirmedAt?: string }>;
  myConfirmation?: { personId: string; status: string; note?: string | null; confirmedAt?: string } | null;
  handovers: AttendanceHandover[];
  leaves?: AttendanceLeave[];
  canEdit: boolean;
  canGrade?: boolean;
  canLock?: boolean;
  canHandover?: boolean;
  locked?: boolean;
  sheetLocked?: boolean;
}

const SYMBOLS = ["X", "1/2", "P", "KP", "CT", "OFF"] as const;
const SYMBOL_LABEL: Record<string, string> = {
  X: "Có mặt",
  "1/2": "Nửa ngày",
  P: "Phép",
  KP: "Không phép",
  CT: "Công tác",
  OFF: "Nghỉ",
};

const LEAVE_LABEL: Record<string, string> = {
  NGHI_PHEP: "Nghỉ phép",
  NGHI_BU: "Nghỉ bù",
  CONG_TAC: "Công tác",
  NGHI_CUOI_TUAN: "Nghỉ cuối tuần",
};

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function dayLabel(year: number, month: number, day: number) {
  const d = new Date(year, month - 1, day);
  return ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][d.getDay()];
}

export default function AttendancePage() {
  const { user, loading: userLoading } = usePermissions();
  const canManageAttendance =
    user?.role === "UNIT_LEADER" || user?.role === "DEPARTMENT_LEADER";
  const now = new Date();
  const [unitId, setUnitId] = useState("");
  const [units, setUnits] = useState<Array<{ id: string; name: string; code?: string }>>([]);
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState<AttendanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [handoverFrom, setHandoverFrom] = useState("");
  const [handoverTo, setHandoverTo] = useState("");
  const [handoverNote, setHandoverNote] = useState("");
  const [handoverBusy, setHandoverBusy] = useState(false);
  const [quickDate, setQuickDate] = useState(() => isoDate(now));
  const [bulkBusy, setBulkBusy] = useState(false);
  const [brush, setBrush] = useState<string>("X");
  const [pending, setPending] = useState<Map<string, string | null>>(new Map());
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeFrom, setRangeFrom] = useState(() => isoDate(now));
  const [rangeTo, setRangeTo] = useState(() => isoDate(now));
  const [rangeOnlyBlank, setRangeOnlyBlank] = useState(true);
  const paintingRef = useRef(false);
  const pendingRef = useRef(pending);

  const canEdit = !!data?.canEdit;
  const canGrade = !!data?.canGrade;
  const canLock = !!data?.canLock;
  const canHandover = data?.canHandover ?? true;
  const locked = !!data?.locked;
  const sheetLocked = !!data?.sheetLocked;
  const [lockBusy, setLockBusy] = useState(false);

  const toggleSheetLock = async () => {
    if (!data || lockBusy) return;
    const nextAction = sheetLocked ? "unlock_sheet" : "lock_sheet";
    if (!sheetLocked && !confirm(`Khóa bảng chấm công tháng ${month}/${year}? Sau khi khóa sẽ không chỉnh sửa được cho tới khi mở khóa.`)) {
      return;
    }
    setLockBusy(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: nextAction, unitId: data.unit.id, month, year }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không thay đổi được trạng thái khóa bảng công");
      toast.success(json.message || "Đã cập nhật trạng thái bảng chấm công");
      await load(false);
    } catch (err: any) {
      toast.error(err?.message || "Lỗi khóa/mở khóa bảng công");
    } finally {
      setLockBusy(false);
    }
  };

  const load = useCallback(async (showLoading = true) => {
    if (!user) return;
    if (showLoading) setLoading(true);
    try {
      const params = new URLSearchParams({
        month: String(month),
        year: String(year),
        ...((unitId || user.unitId) ? { unitId: unitId || user.unitId } : {}),
      });
      const res = await fetch(`/api/attendance?${params.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không tải được bảng chấm công");
      setData(json);
    } catch (err: any) {
      toast.error(err.message || "Không tải được bảng chấm công");
    } finally {
      setLoading(false);
    }
  }, [month, year, user, unitId]);

  useEffect(() => {
    if (!canManageAttendance && user?.unitId) setUnitId(user.unitId);
  }, [user?.unitId, canManageAttendance]);

  useEffect(() => {
    if (!canManageAttendance) return;
    fetch("/api/org-units/tree", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const list: Array<{ id: string; name: string; code?: string; parentId?: string | null }> =
          json?.flatList || [];
        const root = list.find((unit) => !unit.parentId) || list[0];

        // Lãnh đạo bộ phận cũng chấm công toàn đơn vị: chỉ giới hạn danh sách chọn
        // trong đơn vị gốc + bộ phận của mình và các đơn vị con.
        let visibleUnits = list;
        if (user?.role === "DEPARTMENT_LEADER" && user.unitId) {
          const allowed = new Set<string>();
          if (root?.id) allowed.add(root.id);
          allowed.add(user.unitId);
          const addChildren = (parentId: string) => {
            for (const unit of list) {
              if (unit.parentId === parentId && !allowed.has(unit.id)) {
                allowed.add(unit.id);
                addChildren(unit.id);
              }
            }
          };
          addChildren(user.unitId);
          visibleUnits = list.filter((unit) => allowed.has(unit.id));
        }

        setUnits(visibleUnits);
        setUnitId((current) => current || root?.id || user?.unitId || "");
      })
      .catch(() => {});
  }, [canManageAttendance, user?.role, user?.unitId]);

  useEffect(() => {
    if (!userLoading) load();
  }, [load, userLoading]);

  const entryMap = useMemo(() => {
    const map = new Map<string, AttendanceEntry>();
    for (const entry of data?.entries || []) map.set(`${entry.personId}|${entry.date}`, entry);
    return map;
  }, [data]);

  const gradeMap = useMemo(() => {
    const map = new Map<string, AttendanceGrade>();
    for (const grade of data?.grades || []) map.set(grade.personId, grade);
    return map;
  }, [data]);

  const people = useMemo(() => {
    const list = [...(data?.people || [])];
    const isMe = (person: AttendancePerson) => person.id === user?.personId;
    const isLeader = (person: AttendancePerson) => /lãnh đạo|trưởng|phó/i.test(person.positionTitle || "");
    return list.sort((a, b) => {
      if (isLeader(a) !== isLeader(b)) return isLeader(a) ? -1 : 1;
      if (isMe(a) !== isMe(b)) return isMe(a) ? -1 : 1;
      return a.fullName.localeCompare(b.fullName, "vi");
    });
  }, [data?.people, user?.personId]);

  const today = isoDate(now);
  const tomorrowDate = new Date(now);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = isoDate(tomorrowDate);
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = isoDate(yesterdayDate);
  const todayHandover = data?.handovers.find((h) => h.date === today);
  const tomorrowHandover = data?.handovers.find((h) => h.date === tomorrow);
  const yesterdayHandover = data?.handovers.find((h) => h.date === yesterday);

  useEffect(() => {
    if (!people.length) return;
    setHandoverFrom(
      todayHandover?.fromPersonId || yesterdayHandover?.toPersonId || people[0]?.id || "",
    );
    setHandoverTo(tomorrowHandover?.toPersonId || people[1]?.id || people[0]?.id || "");
    setHandoverNote(todayHandover?.note || "");
  }, [people, todayHandover?.fromPersonId, todayHandover?.note, tomorrowHandover?.toPersonId, yesterdayHandover?.toPersonId]);

  const viewMap = useMemo(() => {
    const map = new Map(entryMap);
    for (const [key, symbol] of pending) {
      if (symbol === null) {
        map.delete(key);
        continue;
      }
      const [personId, date] = key.split("|");
      const current = map.get(key);
      map.set(key, {
        id: current?.id || `pending-${key}`,
        personId,
        date,
        symbol,
        note: current?.note ?? null,
      });
    }
    return map;
  }, [entryMap, pending]);

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  const applyBrush = useCallback(
    (personId: string, date: string) => {
      if (!canEdit) return;
      const key = `${personId}|${date}`;
      const symbol = brush === "ERASE" ? null : brush;
      setPending((prev) => {
        const next = new Map(prev);
        next.set(key, symbol);
        pendingRef.current = next;
        return next;
      });
    },
    [brush, canEdit],
  );

  const flushPaint = useCallback(async () => {
    const cells = Array.from(pendingRef.current.entries()).map(([key, symbol]) => {
      const [personId, date] = key.split("|");
      return { personId, date, symbol };
    });
    if (!cells.length || !data) return;
    setPending(new Map());
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "paint",
          unitId: data.unit.id,
          month,
          year,
          cells,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không lưu được chấm công");
      await load(false);
    } catch (err: any) {
      toast.error(err.message || "Không lưu được chấm công");
      await load(false);
    }
  }, [data, load, month, year]);

  useEffect(() => {
    const handleUp = () => {
      if (!paintingRef.current) return;
      paintingRef.current = false;
      void flushPaint();
    };
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [flushPaint]);

  const fillRange = async (
    fromDate: string,
    toDate: string,
    symbol: string | null,
    onlyBlank: boolean,
  ) => {
    if (!data || bulkBusy) return;
    setBulkBusy(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "range_fill",
          unitId: data.unit.id,
          month,
          year,
          fromDate,
          toDate,
          symbol,
          onlyBlank,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không điền được khoảng ngày");
      const label = symbol ? SYMBOL_LABEL[symbol] || symbol : "xóa";
      toast.success(
        onlyBlank
          ? `Đã điền ${label} cho ${json.count || 0} ô trống`
          : `Đã điền ${label} cho ${json.count || 0} ô`,
      );
      await load(false);
    } catch (err: any) {
      toast.error(err.message || "Không điền được khoảng ngày");
    } finally {
      setBulkBusy(false);
    }
  };

  const saveGrade = async (personId: string, grade: string, reason: string) => {
    if (!canEdit || !data) return;
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "grade",
          unitId: data.unit.id,
          month,
          year,
          personId,
          grade,
          reason,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không lưu được xếp loại");
      await load(false);
    } catch (err: any) {
      toast.error(err.message || "Không lưu được xếp loại");
    }
  };

  const saveHandover = async () => {
    if (!canHandover || !data) return;
    if (!handoverFrom || !handoverTo) {
      toast.warning("Chọn người bàn giao và người nhận bàn giao");
      return;
    }
    setHandoverBusy(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "handover",
          unitId: data.unit.id,
          month,
          year,
          date: today,
          fromPersonId: handoverFrom,
          toPersonId: handoverTo,
          note: handoverNote,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không lưu được bàn giao");
      toast.success("Đã lưu bàn giao người trực");
      await load(false);
    } catch (err: any) {
      toast.error(err.message || "Không lưu được bàn giao");
    } finally {
      setHandoverBusy(false);
    }
  };

  const bulk = async (
    action: "mark_all" | "copy_day" | "apply_leaves" | "clear_day",
    dateOverride?: string,
    symbolOverride?: string,
  ) => {
    if (!data || bulkBusy) return;
    const targetDate = dateOverride || quickDate;
    const symbol = symbolOverride || brush;
    setBulkBusy(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          unitId: data.unit.id,
          month,
          year,
          date: targetDate,
          symbol: symbol === "ERASE" ? "X" : symbol,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không thực hiện được thao tác nhanh");
      const label = symbol === "ERASE" ? "xóa" : SYMBOL_LABEL[symbol] || symbol;
      const messages: Record<string, string> = {
        mark_all: `Đã điền ${label} cho ${json.count || 0} người${json.skipped ? `, giữ ${json.skipped} ô đã chấm` : ""}`,
        copy_day: `Đã sao chép ${json.count || 0} dòng từ hôm trước${json.skipped ? `, giữ ${json.skipped} ô đã chấm` : ""}`,
        apply_leaves: `Đã điền phép/công tác cho ${json.count || 0} người`,
        clear_day: `Đã xóa ${json.count || 0} dòng của ngày ${targetDate}`,
      };
      toast.success(messages[action] || "Đã cập nhật");
      await load(false);
    } catch (err: any) {
      toast.error(err.message || "Không thực hiện được thao tác nhanh");
    } finally {
      setBulkBusy(false);
    }
  };

  const exportExcel = () => {
    if (!data) return;
    const params = new URLSearchParams({
      month: String(month),
      year: String(year),
      unitId: data.unit.id,
    });
    window.location.href = `/api/attendance/export?${params.toString()}`;
  };

  const days = daysInMonth(year, month);
  const dayNumbers = Array.from({ length: days }, (_, i) => i + 1);

  return (
    <div className="flex min-h-screen flex-col gap-4 bg-transparent p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-v5-muted">Lịch, trực &amp; báo cáo</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-v5-ink">Chấm công tháng</h1>
          <p className="mt-1 text-[12px] text-v5-muted">
            Người phụ trách trực chấm công cho cán bộ; cuối ngày bàn giao người trực cho ngày mai.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canLock && (
            <button
              type="button"
              onClick={toggleSheetLock}
              disabled={lockBusy}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                sheetLocked
                  ? "border-v5-warning/40 bg-v5-gold-soft text-v5-gold-ink hover:opacity-90"
                  : "border-v5-accent/30 bg-v5-accent-soft text-v5-accent hover:opacity-90"
              }`}
            >
              {sheetLocked ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              {sheetLocked ? "Mở khóa bảng công" : "Khóa bảng công"}
            </button>
          )}
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-v5-line bg-v5-surface px-3 text-[12px] font-semibold text-v5-ink hover:bg-v5-bg"
          >
            <Download className="h-4 w-4" /> Xuất Excel (.xlsx)
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-v5-line bg-v5-surface p-3">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-v5-ink">
          <CalendarDays className="h-4 w-4 text-v5-accent" />
          {canManageAttendance && units.length > 0 ? (
            <select
              value={unitId}
              onChange={(event) => setUnitId(event.target.value)}
              className="h-8 max-w-[320px] rounded border border-v5-line bg-v5-surface px-2 text-[12px] font-semibold text-v5-ink"
            >
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
          ) : (
            data?.unit.name || user?.unitName || "Đơn vị"
          )}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              if (month === 1) { setMonth(12); setYear((y) => y - 1); } else setMonth((m) => m - 1);
            }}
            className="rounded-md border border-v5-line p-1.5 text-v5-muted hover:bg-v5-bg"
            aria-label="Tháng trước"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[120px] text-center text-[13px] font-semibold text-v5-ink">
            Tháng {month}/{year}
          </span>
          <button
            type="button"
            onClick={() => {
              if (month === 12) { setMonth(1); setYear((y) => y + 1); } else setMonth((m) => m + 1);
            }}
            className="rounded-md border border-v5-line p-1.5 text-v5-muted hover:bg-v5-bg"
            aria-label="Tháng sau"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {data && user?.personId && (() => {
        const myEntries = (data.entries || []).filter((e) => e.personId === user.personId);
        const myTotalWork = myEntries.reduce(
          (sum, e) => sum + (e.symbol === "X" ? 1 : e.symbol === "1/2" ? 0.5 : 0),
          0
        );
        const myLeaveDays = myEntries.filter((e) => e.symbol === "P").length;
        const myTripDays = myEntries.filter((e) => e.symbol === "CT").length;
        const confs = data.confirmations || [];
        return (
          <AttendanceConfirmationBar
            unitId={data.unit.id}
            month={month}
            year={year}
            myTotalWork={myTotalWork}
            myLeaveDays={myLeaveDays}
            myTripDays={myTripDays}
            myConfirmation={data.myConfirmation}
            confirmedCount={confs.filter((c) => c.status === "CONFIRMED").length}
            disputedCount={confs.filter((c) => c.status === "DISPUTED").length}
            totalPeople={people.length}
            onUpdated={() => load(false)}
          />
        );
      })()}

      <div className="rounded-xl border border-v5-line bg-v5-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold text-v5-ink">
            <Handshake className="h-4 w-4 text-v5-accent" /> Bàn giao người trực
          </h2>
          <span className="text-[11px] text-v5-muted">
            Hôm nay: {today} {todayHandover ? `· ${people.find((p) => p.id === todayHandover.fromPersonId)?.fullName || ""} → ${people.find((p) => p.id === todayHandover.toPersonId)?.fullName || ""}` : "· chưa bàn giao"}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-4">
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-v5-muted">
            Người trực hôm nay
            <select
              value={handoverFrom}
              onChange={(e) => setHandoverFrom(e.target.value)}
              disabled={!canHandover}
              className="h-9 rounded-lg border border-v5-line bg-v5-surface px-2 text-[12px] font-normal text-v5-ink"
            >
              {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-v5-muted">
            Bàn giao cho ngày mai
            <select
              value={handoverTo}
              onChange={(e) => setHandoverTo(e.target.value)}
              disabled={!canHandover}
              className="h-9 rounded-lg border border-v5-line bg-v5-surface px-2 text-[12px] font-normal text-v5-ink"
            >
              {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-v5-muted md:col-span-2">
            Ghi chú bàn giao
            <input
              value={handoverNote}
              onChange={(e) => setHandoverNote(e.target.value)}
              disabled={!canHandover}
              placeholder="Tình hình ca trực, việc cần theo dõi..."
              className="h-9 rounded-lg border border-v5-line bg-v5-surface px-3 text-[12px] font-normal text-v5-ink"
            />
          </label>
        </div>
        {canHandover && (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={saveHandover}
              disabled={handoverBusy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-v5-accent px-3 text-[12px] font-semibold text-white hover:bg-v5-accent/90 disabled:opacity-50"
            >
              {handoverBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Lưu bàn giao
            </button>
          </div>
        )}
      </div>

      {locked && (
        <div className="flex items-start gap-2 rounded-xl border border-v5-warning/30 bg-v5-warning-soft p-3 text-[12px] text-v5-ink">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-v5-warning" />
          <div>
            <div className="font-semibold">Kỳ chấm công tháng {month}/{year} đã khóa</div>
            <div className="mt-0.5 text-v5-muted">
              Chỉ xem và xuất Excel. Quản trị viên có thể tắt khóa trong{" "}
              <a href="/admin/system" className="font-semibold text-v5-accent underline">
                Cấu hình hệ thống
              </a>
              .
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-v5-line bg-v5-surface">
        <div className="flex flex-wrap items-center gap-2 border-b border-v5-line px-3 py-2">
          <span className="text-[12px] font-semibold text-v5-ink">Bảng chấm công</span>
          <span className="text-[11px] text-v5-muted">
            {canEdit
              ? "Chọn ký hiệu rồi bấm hoặc kéo qua các ô để chấm. Bấm số ngày để điền cả cột."
              : "Chế độ xem"}
          </span>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-v5-line bg-v5-surface px-3 py-2">
            <span className="mr-1 text-[11px] font-semibold text-v5-ink">Ký hiệu:</span>
            {SYMBOLS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setBrush(s)}
                className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] transition-fast ${
                  brush === s
                    ? "border-v5-accent bg-v5-accent-soft font-semibold text-v5-accent"
                    : "border-v5-line bg-v5-bg text-v5-muted hover:text-v5-ink"
                }`}
              >
                <strong>{s}</strong> {SYMBOL_LABEL[s]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setBrush("ERASE")}
              className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] transition-fast ${
                brush === "ERASE"
                  ? "border-v5-danger bg-v5-danger-soft font-semibold text-v5-danger"
                  : "border-v5-line bg-v5-bg text-v5-muted hover:text-v5-ink"
              }`}
            >
              Tẩy ô
            </button>
            <span className="ml-2 text-[10px] text-v5-muted">
              Đang chọn: <strong className="text-v5-ink">{brush === "ERASE" ? "Tẩy" : brush}</strong>
            </span>
          </div>
        )}

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 border-b border-v5-line bg-v5-bg/60 px-3 py-2">
            <span className="text-[11px] font-semibold text-v5-ink">Thao tác nhanh</span>
            <input
              type="date"
              value={quickDate}
              max={today}
              onChange={(event) => setQuickDate(event.target.value)}
              className="h-8 rounded border border-v5-line bg-v5-surface px-2 text-[11px] text-v5-ink"
            />
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => (brush === "ERASE" ? bulk("clear_day") : bulk("mark_all"))}
              className="h-8 rounded border border-v5-success/40 bg-v5-success-soft px-2.5 text-[11px] font-semibold text-v5-success disabled:opacity-50"
            >
              {brush === "ERASE" ? "Xóa cả ngày" : `Điền ${brush} cả ngày`}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => bulk("copy_day")}
              className="h-8 rounded border border-v5-line bg-v5-surface px-2.5 text-[11px] font-semibold text-v5-ink disabled:opacity-50"
            >
              Sao chép hôm trước
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => bulk("apply_leaves")}
              className="h-8 rounded border border-v5-accent/30 bg-v5-accent-soft px-2.5 text-[11px] font-semibold text-v5-accent disabled:opacity-50"
            >
              Điền phép theo đơn
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setRangeOpen((open) => !open)}
              className="h-8 rounded border border-v5-line bg-v5-surface px-2.5 text-[11px] font-semibold text-v5-ink disabled:opacity-50"
            >
              Điền khoảng ngày
            </button>
            {bulkBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-v5-muted" />}
          </div>
        )}

        {canEdit && rangeOpen && (
          <div className="flex flex-wrap items-end gap-2 border-b border-v5-line bg-v5-surface px-3 py-2">
            <label className="flex flex-col gap-0.5 text-[10px] font-semibold text-v5-muted">
              Từ ngày
              <input
                type="date"
                value={rangeFrom}
                onChange={(event) => setRangeFrom(event.target.value)}
                className="h-8 rounded border border-v5-line bg-v5-surface px-2 text-[11px] font-normal text-v5-ink"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] font-semibold text-v5-muted">
              Đến ngày
              <input
                type="date"
                value={rangeTo}
                onChange={(event) => setRangeTo(event.target.value)}
                className="h-8 rounded border border-v5-line bg-v5-surface px-2 text-[11px] font-normal text-v5-ink"
              />
            </label>
            <label className="inline-flex h-8 items-center gap-1.5 rounded border border-v5-line bg-v5-bg px-2 text-[11px] text-v5-ink">
              <input
                type="checkbox"
                checked={rangeOnlyBlank}
                onChange={(event) => setRangeOnlyBlank(event.target.checked)}
              />
              Chỉ điền ô trống
            </label>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => fillRange(rangeFrom, rangeTo, brush === "ERASE" ? null : brush, rangeOnlyBlank)}
              className="h-8 rounded bg-v5-accent px-3 text-[11px] font-semibold text-white disabled:opacity-50"
            >
              Áp dụng
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => {
                setRangeFrom(`${year}-${String(month).padStart(2, "0")}-01`);
                setRangeTo(`${year}-${String(month).padStart(2, "0")}-${days}`);
              }}
              className="h-8 rounded border border-v5-line bg-v5-surface px-2.5 text-[11px] font-semibold text-v5-ink disabled:opacity-50"
            >
              Cả tháng
            </button>
            <span className="text-[10px] text-v5-muted">
              Đang áp dụng: <strong className="text-v5-ink">{brush === "ERASE" ? "Tẩy" : brush}</strong>
            </span>
          </div>
        )}

        {!!data?.leaves?.length && (
          <div className="flex flex-wrap items-center gap-2 border-b border-v5-line bg-v5-accent-soft/40 px-3 py-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-v5-ink">
              <Info className="h-3.5 w-3.5 text-v5-accent" />
              Đơn nghỉ phép đã duyệt ({data.leaves.length})
            </span>
            <div className="flex flex-wrap gap-1">
              {data.leaves.map((leave, index) => {
                const person = people.find((p) => p.id === leave.personId);
                const start = leave.startDate.slice(8);
                const end = leave.endDate.slice(8);
                const monthPart = leave.endDate.slice(5, 7);
                return (
                  <span
                    key={`${leave.personId}-${leave.startDate}-${index}`}
                    className="rounded border border-v5-line bg-v5-surface px-1.5 py-0.5 text-[10px] text-v5-ink"
                  >
                    <strong className="font-semibold">{person?.fullName || "?"}</strong>{" "}
                    {LEAVE_LABEL[leave.type] || leave.type} · {start}–{end}/{monthPart}
                  </span>
                );
              })}
            </div>
            {canEdit && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => bulk("apply_leaves")}
                className="ml-auto h-7 rounded border border-v5-accent/30 bg-v5-surface px-2 text-[10px] font-semibold text-v5-accent disabled:opacity-50"
              >
                Điền cho ngày đang chọn
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-[12px] text-v5-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Đang tải bảng chấm công...
          </div>
        ) : !people.length ? (
          <div className="py-16 text-center text-[12px] text-v5-muted">
            <Info className="mx-auto mb-2 h-5 w-5" />
            Đơn vị chưa có cán bộ đang hoạt động.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1450px] border-collapse text-left">
              <thead>
                <tr className="border-b border-v5-line bg-v5-bg text-[11px] font-semibold uppercase tracking-wide text-v5-muted">
                  <th className="sticky left-0 z-10 w-10 bg-v5-bg px-2 py-2 text-center">STT</th>
                  <th className="sticky left-10 z-10 w-56 bg-v5-bg px-2 py-2">Họ và tên</th>
                  {dayNumbers.map((day) => {
                    const label = dayLabel(year, month, day);
                    const weekend = label === "CN" || label === "T7";
                    const headerDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                    return (
                      <th
                        key={day}
                        className={`w-9 px-0.5 py-1 text-center ${weekend ? "bg-v5-gold-soft/70 text-v5-gold-ink" : ""}`}
                      >
                        <button
                          type="button"
                          disabled={!canEdit || bulkBusy}
                          onClick={() =>
                            fillRange(headerDate, headerDate, brush === "ERASE" ? null : brush, true)
                          }
                          title={
                            canEdit
                              ? `Điền ${brush === "ERASE" ? "tẩy" : brush} cho cả cột ngày ${day}/${month} (chỉ ô trống)`
                              : `${day}/${month}`
                          }
                          className="w-full rounded text-[9px] leading-tight disabled:cursor-default enabled:hover:bg-v5-accent-soft enabled:hover:text-v5-accent"
                        >
                          <span className="block">{label}</span>
                          <span className="block text-[10px]">{day}</span>
                        </button>
                      </th>
                    );
                  })}
                  <th className="w-16 px-1 py-2 text-center">TS công</th>
                  <th className="w-20 px-1 py-2 text-center">Xếp loại</th>
                  <th className="w-40 px-2 py-2">Lý do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-v5-line">
                {people.map((person, index) => {
                  const grade = gradeMap.get(person.id);
                  let total = 0;
                  return (
                    <tr key={person.id} className="hover:bg-v5-bg/60">
                      <td className="sticky left-0 z-10 bg-v5-surface px-2 py-1.5 text-center text-[11px] text-v5-muted">{index + 1}</td>
                      <td className="sticky left-10 z-10 bg-v5-surface px-2 py-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12px] font-semibold text-v5-ink">{person.fullName}</span>
                          {person.id === user?.personId && (
                            <span className="rounded bg-v5-accent-soft px-1.5 py-0.5 text-[9px] font-semibold text-v5-accent">
                              Bạn
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-v5-muted">{person.code}{person.positionTitle ? ` · ${person.positionTitle}` : ""}</div>
                      </td>
                      {dayNumbers.map((day) => {
                        const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                        const key = `${person.id}|${date}`;
                        const entry = viewMap.get(key);
                        const symbol = entry?.symbol || "";
                        if (symbol === "X") total += 1;
                        if (symbol === "1/2") total += 0.5;
                        const label = dayLabel(year, month, day);
                        const weekend = label === "CN" || label === "T7";
                        return (
                          <td key={day} className={`p-0.5 text-center ${weekend ? "bg-v5-gold-soft/25" : ""}`}>
                            <button
                              type="button"
                              disabled={!canEdit}
                              onPointerDown={(event) => {
                                if (!canEdit) return;
                                event.preventDefault();
                                paintingRef.current = true;
                                applyBrush(person.id, date);
                              }}
                              onPointerEnter={() => {
                                if (paintingRef.current) applyBrush(person.id, date);
                              }}
                              title={entry ? `${SYMBOL_LABEL[symbol] || symbol}${entry.note ? ` · ${entry.note}` : ""}` : "Chưa chấm công"}
                              className={`h-7 w-8 select-none rounded border text-[10px] font-semibold transition-fast ${
                                symbol
                                  ? symbol === "X"
                                    ? "border-v5-success/40 bg-v5-success-soft text-v5-success"
                                    : symbol === "1/2"
                                      ? "border-v5-gold/50 bg-v5-gold-soft text-v5-gold-ink"
                                      : symbol === "P" || symbol === "CT"
                                        ? "border-v5-accent/30 bg-v5-accent-soft text-v5-accent"
                                        : "border-v5-danger/30 bg-v5-danger-soft text-v5-danger"
                                  : "border-v5-line bg-v5-surface text-v5-muted hover:bg-v5-bg"
                              } ${canEdit ? "cursor-crosshair" : "cursor-default"}`}
                            >
                              {symbol || "·"}
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-1 py-1.5 text-center text-[12px] font-bold text-v5-ink">{total}</td>
                      <td className="px-1 py-1.5 text-center">
                        {canGrade && person.id !== user?.personId ? (
                          <select
                            value={grade?.grade || ""}
                            onChange={(e) => saveGrade(person.id, e.target.value, grade?.reason || "")}
                            className="h-7 rounded border border-v5-line bg-v5-surface px-1 text-[11px] font-semibold text-v5-ink"
                          >
                            <option value="">—</option>
                            <option value="A">A</option>
                            <option value="B">B</option>
                            <option value="C">C</option>
                          </select>
                        ) : (
                          <span className="text-[11px] font-semibold text-v5-ink">{grade?.grade || "—"}</span>
                        )}
                      </td>
                      <td className="px-1 py-1.5">
                        {canGrade && person.id !== user?.personId ? (
                          <input
                            defaultValue={grade?.reason || ""}
                            onBlur={(e) => {
                              if (e.target.value !== (grade?.reason || "")) {
                                saveGrade(person.id, grade?.grade || "", e.target.value);
                              }
                            }}
                            placeholder="Lý do xếp loại..."
                            className="h-7 w-full rounded border border-v5-line bg-v5-surface px-1.5 text-[11px] text-v5-ink"
                          />
                        ) : (
                          <span className="text-[11px] text-v5-muted">{grade?.reason || "—"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-v5-accent/20 bg-v5-accent-soft px-3 py-2 text-[11px] text-v5-muted">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-v5-accent" />
        <span>
          Người phụ trách trực chấm công hằng ngày. Cuối ngày lưu bàn giao cho người trực ngày mai; dữ liệu chấm công
          được giữ theo tháng và xuất được Excel (.xlsx) có định dạng.
        </span>
      </div>
    </div>
  );
}
