"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, MessageSquareWarning } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { Badge } from "@/components/v5/ui/badge";
import { Button } from "@/components/v5/ui/button";

interface Props {
  unitId: string;
  month: number;
  year: number;
  myTotalWork: number;
  myLeaveDays: number;
  myTripDays: number;
  myConfirmation?: { status: string; note?: string | null; confirmedAt?: string } | null;
  confirmedCount: number;
  disputedCount: number;
  totalPeople: number;
  onUpdated: () => void;
}

export function AttendanceConfirmationBar({
  unitId,
  month,
  year,
  myTotalWork,
  myLeaveDays,
  myTripDays,
  myConfirmation,
  confirmedCount,
  disputedCount,
  totalPeople,
  onUpdated,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [note, setNote] = useState(myConfirmation?.note || "");

  const send = async (status: "CONFIRMED" | "DISPUTED") => {
    if (busy) return;
    if (status === "DISPUTED" && note.trim().length < 3) {
      toast.error("Vui lòng nhập nội dung cần điều chỉnh (ít nhất 3 ký tự)");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          unitId,
          month,
          year,
          status,
          note: status === "DISPUTED" ? note.trim() : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không gửi được xác nhận chấm công");
      toast.success(json.message || "Đã ghi nhận xác nhận chấm công");
      setDisputeOpen(false);
      onUpdated();
    } catch (err: any) {
      toast.error(err?.message || "Lỗi gửi xác nhận");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-v5-line bg-v5-surface p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-v5-ink">Công tháng {month}/{year} của bạn:</span>
          <Badge variant="accent">{myTotalWork} công (X + 1/2)</Badge>
          {myTripDays > 0 && <Badge variant="outline">{myTripDays} công tác (CT)</Badge>}
          {myLeaveDays > 0 && <Badge variant="outline">{myLeaveDays} phép (P)</Badge>}
          {myConfirmation?.status === "CONFIRMED" && (
            <Badge variant="success">
              <CheckCircle2 className="mr-1 h-3 w-3" /> Bạn đã xác nhận
            </Badge>
          )}
          {myConfirmation?.status === "DISPUTED" && (
            <Badge variant="warning">
              <AlertCircle className="mr-1 h-3 w-3" /> Đã gửi thắc mắc
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] tabular-nums text-v5-muted">
            Toàn đơn vị: <strong>{confirmedCount}/{totalPeople}</strong> đã xác nhận
            {disputedCount > 0 ? ` · ${disputedCount} thắc mắc` : ""}
          </span>
          <Button
            size="sm"
            variant={myConfirmation?.status === "CONFIRMED" ? "outline" : "default"}
            onClick={() => send("CONFIRMED")}
            disabled={busy}
            className="min-h-[36px]"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            {myConfirmation?.status === "CONFIRMED" ? "Xác nhận lại" : "Xác nhận đúng công"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setDisputeOpen((v) => !v)}
            disabled={busy}
            className="min-h-[36px]"
          >
            <MessageSquareWarning className="h-3.5 w-3.5 text-v5-warning" /> Báo sai sót
          </Button>
        </div>
      </div>

      {disputeOpen && (
        <div className="flex flex-col gap-2 border-t border-v5-line pt-2.5 sm:flex-row sm:items-center">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Ngày 15/12 em đi công tác (CT) nhưng bảng công đang để trống..."
            className="h-9 flex-1 rounded-lg border border-v5-line bg-v5-bg px-3 text-xs text-v5-ink outline-none focus:border-v5-accent"
          />
          <Button size="sm" onClick={() => send("DISPUTED")} disabled={busy}>
            Gửi phản hồi
          </Button>
        </div>
      )}
    </div>
  );
}
