"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Save,
  Send,
  User,
  X,
} from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { Badge } from "@/components/v5/ui/badge";
import { Button } from "@/components/v5/ui/button";
import { Progress } from "@/components/v5/ui/progress";
import { formatVnDateTime } from "@/lib/datetime";
import { usePermissions } from "@/hooks/usePermissions";

interface Props {
  taskId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
}

const STATUS_META: Record<string, { label: string; variant: "default" | "accent" | "success" | "warning" | "danger" }> = {
  NOT_STARTED: { label: "Chưa bắt đầu", variant: "default" },
  IN_PROGRESS: { label: "Đang thực hiện", variant: "accent" },
  WAITING_REVIEW: { label: "Chờ nghiệm thu", variant: "warning" },
  COMPLETED: { label: "Hoàn thành", variant: "success" },
  DONE: { label: "Hoàn thành", variant: "success" },
  CANCELED: { label: "Đã hủy", variant: "danger" },
};

export function TaskQuickDrawer({ taskId, onClose, onUpdated }: Props) {
  const { user, canApprove } = usePermissions();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [task, setTask] = useState<any>(null);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => setMounted(true), []);

  const loadTask = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/tasks/${id}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không tải được chi tiết nhiệm vụ");
      const data = json.data || json;
      setTask(data);
      setProgress(Number(data.progressPercent ?? 0));
      setNote("");
    } catch (err: any) {
      toast.error(err?.message || "Không tải được nhiệm vụ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!taskId) return;
    void loadTask(taskId);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [taskId, loadTask, onClose]);

  if (!mounted || !taskId) return null;

  const isTerminal =
    task?.status === "COMPLETED" || task?.status === "DONE" || task?.status === "CANCELED";
  const isOwner = Boolean(user?.personId && task?.ownerId === user.personId);
  const canLeaderApprove =
    canApprove && task?.status === "WAITING_REVIEW" && task?.ownerId !== user?.personId;
  const st = STATUS_META[task?.status || ""] || { label: task?.status || "—", variant: "default" as const };

  const saveProgress = async (submitForReview = false) => {
    if (!task || busy) return;
    if (submitForReview && !note.trim() && !task.actualResultText?.trim()) {
      toast.error("Vui lòng nhập tóm tắt kết quả trước khi trình nghiệm thu");
      return;
    }
    setBusy(true);
    try {
      const body: Record<string, unknown> = submitForReview
        ? {
            status: "WAITING_REVIEW",
            progressPercent: 100,
            actualResultText: note.trim() || task.actualResultText,
            notes: note.trim() || undefined,
          }
        : {
            status: progress > 0 && task.status === "NOT_STARTED" ? "IN_PROGRESS" : undefined,
            progressPercent: progress,
            notes: note.trim() || undefined,
          };
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không cập nhật được nhiệm vụ");
      toast.success(submitForReview ? "Đã trình lãnh đạo nghiệm thu" : "Đã cập nhật tiến độ");
      await loadTask(task.id);
      onUpdated?.();
    } catch (err: any) {
      toast.error(err?.message || "Lỗi cập nhật");
    } finally {
      setBusy(false);
    }
  };

  const quickApprove = async () => {
    if (!task || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "COMPLETED",
          notes: note.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Không thể nghiệm thu");
      toast.success("Đã nghiệm thu hoàn thành nhiệm vụ");
      await loadTask(task.id);
      onUpdated?.();
    } catch (err: any) {
      toast.error(err?.message || "Lỗi nghiệm thu");
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex justify-end bg-slate-950/30 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Xem nhanh nhiệm vụ"
        className="flex h-full w-full max-w-[680px] flex-col border-l border-v5-line bg-v5-surface shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-v5-line px-4 py-3">
          <div className="min-w-0 flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-v5-accent">{task?.code || "…"}</span>
            {task && <Badge variant={st.variant}>{st.label}</Badge>}
            {task?.isOverdue && !isTerminal && <Badge variant="danger">Quá hạn</Badge>}
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/tasks/${taskId}`} onClick={onClose}>
                Mở toàn trang <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng ngăn xem nhanh"
              className="rounded-md p-1.5 text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
          {loading || !task ? (
            <div className="flex min-h-[240px] items-center justify-center gap-2 text-sm text-v5-muted">
              <Loader2 className="h-5 w-5 animate-spin text-v5-accent" />
              Đang tải thông tin nhiệm vụ…
            </div>
          ) : (
            <>
              <div>
                <h2 className="text-base font-bold text-v5-ink leading-snug">{task.title}</h2>
                {task.description && (
                  <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-v5-muted">
                    {task.description}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-lg border border-v5-line bg-v5-bg/60 p-3 text-xs">
                <div className="flex items-center gap-2">
                  <User className="h-3.5 w-3.5 text-v5-muted" />
                  <span className="text-v5-muted">Chủ trì:</span>
                  <span className="font-semibold text-v5-ink">{task.owner?.fullName || "—"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-3.5 w-3.5 text-v5-muted" />
                  <span className="text-v5-muted">Hạn:</span>
                  <span className="font-semibold tabular-nums text-v5-ink">
                    {task.currentDeadline ? formatVnDateTime(task.currentDeadline) : "—"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-v5-muted" />
                  <span className="text-v5-muted">Đơn vị:</span>
                  <span className="font-medium text-v5-ink">{task.unit?.name || "—"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-v5-muted" />
                  <span className="text-v5-muted">Ưu tiên:</span>
                  <span className="font-semibold text-v5-ink">{task.priority || "Trung bình"}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-v5-ink">Tiến độ thực hiện</span>
                  <span className="font-bold tabular-nums text-v5-accent">{progress}%</span>
                </div>
                <Progress value={progress} />
                {!isTerminal && isOwner && task.status !== "WAITING_REVIEW" && (
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={progress}
                    onChange={(e) => setProgress(Number(e.target.value))}
                    className="w-full accent-v5-accent"
                  />
                )}
              </div>

              {task.expectedResultText && (
                <div className="rounded-lg border border-v5-line bg-v5-surface p-3 text-xs">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-v5-muted">
                    Sản phẩm mục tiêu
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-v5-ink">{task.expectedResultText}</p>
                </div>
              )}

              {task.actualResultText && (
                <div className="rounded-lg border border-v5-success/30 bg-v5-success-soft/50 p-3 text-xs">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-v5-success">
                    Kết quả đã báo cáo
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-v5-ink">{task.actualResultText}</p>
                </div>
              )}

              {!isTerminal && (isOwner || canLeaderApprove) && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-v5-ink">
                    {canLeaderApprove ? "Ý kiến nghiệm thu của lãnh đạo" : "Cập nhật kết quả / ghi chú tiến độ"}
                  </label>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={
                      canLeaderApprove
                        ? "Ghi nhận xét nghiệm thu (không bắt buộc)..."
                        : "Mô tả ngắn kết quả đã làm hoặc nội dung cần báo cáo..."
                    }
                    className="w-full rounded-lg border border-v5-line bg-v5-surface p-2.5 text-xs text-v5-ink outline-none focus:border-v5-accent"
                  />
                </div>
              )}

              {Array.isArray(task.timeline) && task.timeline.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-v5-ink">Lịch sử gần nhất</div>
                  <div className="space-y-1.5">
                    {task.timeline.slice(-5).reverse().map((ev: any) => (
                      <div
                        key={ev.id}
                        className="rounded-lg border border-v5-line/70 bg-v5-bg/50 px-3 py-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-v5-ink">{ev.title}</span>
                          <span className="tabular-nums text-[10px] text-v5-muted">
                            {ev.at ? formatVnDateTime(ev.at) : ""}
                          </span>
                        </div>
                        {ev.detail && <p className="mt-0.5 text-v5-muted">{ev.detail}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {task && !isTerminal && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-v5-line bg-v5-surface px-4 py-3 pb-safe">
            {isOwner && task.status !== "WAITING_REVIEW" && (
              <>
                <Button variant="outline" size="sm" onClick={() => saveProgress(false)} disabled={busy}>
                  <Save className="h-3.5 w-3.5" /> Lưu tiến độ
                </Button>
                <Button size="sm" onClick={() => saveProgress(true)} disabled={busy}>
                  <Send className="h-3.5 w-3.5" /> Trình nghiệm thu
                </Button>
              </>
            )}
            {canLeaderApprove && (
              <Button size="sm" onClick={quickApprove} disabled={busy}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Nghiệm thu hoàn thành
              </Button>
            )}
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}
