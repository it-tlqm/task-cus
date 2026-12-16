"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { CalendarClock, Loader2, Plus, X } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { Button } from "@/components/v5/ui/button";
import { canDo, type ClientSessionUser } from "@/hooks/usePermissions";
import { vnLocalToUtcIso } from "@/lib/datetime";

interface Props {
  open: boolean;
  onClose: () => void;
  user: ClientSessionUser | null | undefined;
}

function defaultQuickDeadline(): string {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T17:00`;
}

export function GlobalQuickAddModal({ open, onClose, user }: Props) {
  const [mounted, setMounted] = useState(false);
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState(defaultQuickDeadline);
  const [priority, setPriority] = useState<"Trung bình" | "Cao" | "Khẩn" | "Thấp">("Trung bình");
  const [ownerId, setOwnerId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [description, setDescription] = useState("");
  const [people, setPeople] = useState<Array<{ id: string; fullName: string }>>([]);
  const [units, setUnits] = useState<Array<{ id: string; name: string }>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [createdTask, setCreatedTask] = useState<{ id: string; code: string } | null>(null);

  const canAssignOthers = canDo(user ?? null, "tasks.assign");

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    setCreatedTask(null);
    setDeadline(defaultQuickDeadline());
    setOwnerId(user?.personId || "");
    setUnitId(user?.unitId || "");

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);

    if (canAssignOthers && people.length === 0) {
      Promise.all([
        fetch("/api/people?pageSize=200").then((r) => (r.ok ? r.json() : null)),
        fetch("/api/org-units/tree").then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([pJson, uJson]) => {
          const pList = Array.isArray(pJson) ? pJson : pJson?.data || [];
          setPeople(pList.map((p: any) => ({ id: p.id, fullName: p.fullName })));
          const uList = uJson?.flatList || [];
          setUnits(uList.map((u: any) => ({ id: u.id, name: u.name })));
        })
        .catch(() => {});
    }
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, user?.personId, user?.unitId, canAssignOthers, people.length, onClose]);

  if (!mounted || !open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `qa-${Date.now()}`;
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          currentDeadline: vnLocalToUtcIso(deadline),
          ownerId: (canAssignOthers ? ownerId : user?.personId) || user?.personId,
          unitId: (canAssignOthers ? unitId : user?.unitId) || user?.unitId,
          idempotencyKey,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Không thể tạo nhanh công việc");
        return;
      }
      const task = json.data || json;
      toast.success(`Đã tạo công việc [${task.code || "Mới"}]`);
      setCreatedTask({ id: task.id, code: task.code || "Mới" });
      setTitle("");
      setDescription("");
      window.dispatchEvent(new Event("tasks-updated"));
    } catch (err: any) {
      toast.error(err?.message || "Lỗi kết nối khi tạo công việc");
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/35 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tạo nhanh công việc"
        className="w-full max-w-lg rounded-t-2xl border border-v5-line bg-v5-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-v5-line px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-v5-accent text-white">
              <Plus className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-v5-ink">Tạo nhanh công việc</h2>
              <p className="text-[11px] text-v5-muted">Chỉ cần nhập tiêu đề — nhấn Enter để lưu ngay</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-md p-1.5 text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 p-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-v5-ink">
              Tên công việc <span className="text-v5-danger">*</span>
            </label>
            <input
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Tổng hợp báo cáo kim ngạch tuần 51..."
              className="h-10 w-full rounded-lg border border-v5-line bg-v5-surface px-3 text-sm text-v5-ink outline-none focus:border-v5-accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-v5-muted">
                <CalendarClock className="h-3.5 w-3.5" /> Hạn hoàn thành
              </label>
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="h-9 w-full rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink outline-none focus:border-v5-accent"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-v5-muted">Mức độ ưu tiên</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="h-9 w-full rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink outline-none focus:border-v5-accent"
              >
                <option value="Trung bình">Trung bình</option>
                <option value="Cao">Cao</option>
                <option value="Khẩn">Khẩn</option>
                <option value="Thấp">Thấp</option>
              </select>
            </div>
          </div>

          {canAssignOthers && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-v5-muted">Người chủ trì</label>
                <select
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink outline-none focus:border-v5-accent"
                >
                  <option value={user?.personId || ""}>Tôi ({user?.fullName || "mặc định"})</option>
                  {people
                    .filter((p) => p.id !== user?.personId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-v5-muted">Bộ phận</label>
                <select
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-v5-line bg-v5-surface px-2.5 text-xs text-v5-ink outline-none focus:border-v5-accent"
                >
                  {units.length === 0 && (
                    <option value={user?.unitId || ""}>{user?.unitName || "Đơn vị hiện tại"}</option>
                  )}
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-v5-muted">Ghi chú / yêu cầu (không bắt buộc)</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn gọn yêu cầu hoặc sản phẩm đầu ra..."
              className="w-full rounded-lg border border-v5-line bg-v5-surface p-2.5 text-xs text-v5-ink outline-none focus:border-v5-accent"
            />
          </div>

          {createdTask && (
            <div className="flex items-center justify-between rounded-lg border border-v5-success/30 bg-v5-success-soft px-3 py-2 text-xs text-v5-success">
              <span>Đã tạo thành công nhiệm vụ <strong>{createdTask.code}</strong>.</span>
              <Link
                href={`/tasks/${createdTask.id}`}
                onClick={onClose}
                className="font-semibold underline"
              >
                Mở chi tiết →
              </Link>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-v5-line pt-3">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Đóng
            </Button>
            <Button type="submit" size="sm" disabled={submitting || !title.trim()}>
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              {submitting ? "Đang tạo..." : "Tạo công việc"}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
