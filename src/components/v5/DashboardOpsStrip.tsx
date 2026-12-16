"use client";

import React from "react";
import Link from "next/link";
import {
  CalendarCheck2,
  CheckCheck,
  ChevronRight,
  FileSpreadsheet,
  PieChart,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Card } from "@/components/v5/ui/card";
import { Badge } from "@/components/v5/ui/badge";
import { canDo, type ClientSessionUser } from "@/hooks/usePermissions";

export interface DashboardOpsPulse {
  monthLabel: string;
  openApprovals: number;
  overdueApprovals: number;
  pendingLeaves: number;
  todayRosterCount: number;
  attendance: {
    status: "OPEN" | "LOCKED" | "NONE";
    entriesCount: number;
    disputesCount: number;
  };
  monthlyResults: {
    totalRows: number;
    untaggedRows: number;
    taggedRows: number;
  };
  activeSupervisions: number;
}

export function DashboardOpsStrip({
  pulse,
  user,
  inProgressTasks,
}: {
  pulse?: DashboardOpsPulse | null;
  user: ClientSessionUser | null | undefined;
  inProgressTasks: number;
}) {
  if (!pulse) return null;

  const canApprove = canDo(user ?? null, "plans.approve");
  const canManageCatalog = canDo(user ?? null, "catalog.manage");
  const attendanceLabel =
    pulse.attendance.status === "LOCKED"
      ? "Đã khóa bảng công"
      : pulse.attendance.status === "OPEN"
        ? "Đang mở chấm công"
        : "Chưa mở bảng công";

  return (
    <section aria-label="Điều hành nhanh theo phân hệ" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. Phê duyệt & SLA (hoặc Việc của tôi với STAFF) */}
      {canApprove ? (
        <Card className="flex flex-col justify-between p-3 transition-colors hover:border-v5-accent/40">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-v5-accent-soft text-v5-accent">
                <CheckCheck className="h-3.5 w-3.5" />
              </span>
              <span className="text-[12px] font-semibold text-v5-ink">Duyệt &amp; xác nhận</span>
            </div>
            {pulse.overdueApprovals > 0 ? (
              <Badge variant="danger">{pulse.overdueApprovals} quá hạn</Badge>
            ) : pulse.openApprovals > 0 ? (
              <Badge variant="warning">{pulse.openApprovals} chờ duyệt</Badge>
            ) : (
              <Badge variant="success">Sạch tồn đọng</Badge>
            )}
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="text-[11px] text-v5-muted">
              <b className="tabular-nums text-v5-ink">{pulse.openApprovals}</b> hồ sơ mở ·{" "}
              <b className="tabular-nums text-v5-ink">{pulse.pendingLeaves}</b> đơn nghỉ phép
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-3 border-t border-v5-line/70 pt-2 text-[11px]">
            <Link href="/approvals" className="inline-flex items-center gap-0.5 font-semibold text-v5-accent hover:underline">
              Duyệt hàng loạt <ChevronRight className="h-3 w-3" />
            </Link>
            <Link href="/work-item-reviews" className="text-v5-muted hover:text-v5-ink hover:underline">
              Đầu việc
            </Link>
          </div>
        </Card>
      ) : (
        <Card className="flex flex-col justify-between p-3 transition-colors hover:border-v5-accent/40">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-v5-accent-soft text-v5-accent">
                <UserCheck className="h-3.5 w-3.5" />
              </span>
              <span className="text-[12px] font-semibold text-v5-ink">Việc của tôi</span>
            </div>
            <Badge variant="accent">{inProgressTasks} đang làm</Badge>
          </div>
          <div className="mt-2.5 text-[11px] text-v5-muted">
            Cập nhật tiến độ, nộp minh chứng và ghi nhật ký ca trực hằng ngày.
          </div>
          <div className="mt-2.5 flex items-center gap-3 border-t border-v5-line/70 pt-2 text-[11px]">
            <Link href="/my-work" className="inline-flex items-center gap-0.5 font-semibold text-v5-accent hover:underline">
              Mở việc của tôi <ChevronRight className="h-3 w-3" />
            </Link>
            <Link href="/routine" className="text-v5-muted hover:text-v5-ink hover:underline">
              Ca trực
            </Link>
          </div>
        </Card>
      )}

      {/* 2. Trực & Chấm công */}
      <Card className="flex flex-col justify-between p-3 transition-colors hover:border-v5-accent/40">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-v5-accent-soft text-v5-accent">
              <CalendarCheck2 className="h-3.5 w-3.5" />
            </span>
            <span className="text-[12px] font-semibold text-v5-ink">Trực &amp; Chấm công</span>
          </div>
          {pulse.attendance.disputesCount > 0 ? (
            <Badge variant="danger">{pulse.attendance.disputesCount} khiếu nại</Badge>
          ) : pulse.attendance.status === "LOCKED" ? (
            <Badge variant="success">Đã khóa</Badge>
          ) : (
            <Badge variant="outline">{pulse.monthLabel}</Badge>
          )}
        </div>
        <div className="mt-2.5 text-[11px] text-v5-muted">
          {attendanceLabel} (<b className="tabular-nums text-v5-ink">{pulse.attendance.entriesCount}</b> ô) ·{" "}
          <b className="tabular-nums text-v5-ink">{pulse.todayRosterCount}</b> vị trí trực hôm nay
        </div>
        <div className="mt-2.5 flex items-center gap-3 border-t border-v5-line/70 pt-2 text-[11px]">
          <Link href="/attendance" className="inline-flex items-center gap-0.5 font-semibold text-v5-accent hover:underline">
            Chấm công <ChevronRight className="h-3 w-3" />
          </Link>
          <Link href="/roster" className="text-v5-muted hover:text-v5-ink hover:underline">
            Lịch trực
          </Link>
          <Link href="/leaves" className="text-v5-muted hover:text-v5-ink hover:underline">
            Nghỉ phép{pulse.pendingLeaves > 0 ? ` (${pulse.pendingLeaves})` : ""}
          </Link>
        </div>
      </Card>

      {/* 3. Kết quả tháng & QĐ1277 */}
      <Card className="flex flex-col justify-between p-3 transition-colors hover:border-v5-accent/40">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-v5-gold-soft text-v5-gold-ink">
              <PieChart className="h-3.5 w-3.5" />
            </span>
            <span className="text-[12px] font-semibold text-v5-ink">KQ tháng &amp; QĐ1277</span>
          </div>
          {pulse.monthlyResults.untaggedRows > 0 ? (
            <Badge variant="warning">{pulse.monthlyResults.untaggedRows} chưa gắn SP</Badge>
          ) : pulse.monthlyResults.totalRows > 0 ? (
            <Badge variant="success">Đủ SP QĐ1277</Badge>
          ) : (
            <Badge variant="outline">{pulse.monthLabel}</Badge>
          )}
        </div>
        <div className="mt-2.5 text-[11px] text-v5-muted">
          <b className="tabular-nums text-v5-ink">{pulse.monthlyResults.taggedRows}/{pulse.monthlyResults.totalRows}</b>{" "}
          dòng đã gắn sản phẩm QĐ1277 kỳ {pulse.monthLabel}
        </div>
        <div className="mt-2.5 flex items-center gap-3 border-t border-v5-line/70 pt-2 text-[11px]">
          <Link href="/monthly-results" className="inline-flex items-center gap-0.5 font-semibold text-v5-accent hover:underline">
            Kết quả tháng <ChevronRight className="h-3 w-3" />
          </Link>
          <Link href="/reports" className="text-v5-muted hover:text-v5-ink hover:underline">
            Biểu mẫu
          </Link>
        </div>
      </Card>

      {/* 4. Giao ban Excel / Thiết lập phân công phụ trách */}
      {canApprove && pulse.activeSupervisions === 0 ? (
        <Card className="flex flex-col justify-between border-v5-gold/60 bg-v5-gold-soft/25 p-3 transition-colors hover:border-v5-gold">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-v5-gold-soft text-v5-gold-ink">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
              <span className="text-[12px] font-semibold text-v5-ink">Phân công phụ trách</span>
            </div>
            <Badge variant="warning">Cần kích hoạt</Badge>
          </div>
          <div className="mt-2.5 text-[11px] text-v5-muted">
            Chưa có cặp giám sát Lãnh đạo → Công chức. Có thể tự đề xuất từ cơ cấu tổ chức trong 1 chạm.
          </div>
          <div className="mt-2.5 flex items-center gap-3 border-t border-v5-gold/30 pt-2 text-[11px]">
            <Link href="/admin/supervisions" className="inline-flex items-center gap-0.5 font-semibold text-v5-accent hover:underline">
              Kích hoạt 1 chạm <ChevronRight className="h-3 w-3" />
            </Link>
            {canManageCatalog && (
              <Link href="/admin/catalog" className="text-v5-muted hover:text-v5-ink hover:underline">
                Danh mục SP
              </Link>
            )}
          </div>
        </Card>
      ) : (
        <Card className="flex flex-col justify-between p-3 transition-colors hover:border-v5-accent/40">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-v5-accent-soft text-v5-accent">
                <FileSpreadsheet className="h-3.5 w-3.5" />
              </span>
              <span className="text-[12px] font-semibold text-v5-ink">Giao ban &amp; Nhập nhanh</span>
            </div>
            {pulse.activeSupervisions > 0 && (
              <Badge variant="outline">{pulse.activeSupervisions} phụ trách</Badge>
            )}
          </div>
          <div className="mt-2.5 text-[11px] text-v5-muted">
            Hỗ trợ nhập số liệu giao ban từ Excel, xem lịch sử thay đổi và xuất báo cáo Word.
          </div>
          <div className="mt-2.5 flex items-center gap-3 border-t border-v5-line/70 pt-2 text-[11px]">
            <Link href="/v5/giao-ban/nhap" className="inline-flex items-center gap-0.5 font-semibold text-v5-accent hover:underline">
              Nhập số liệu <ChevronRight className="h-3 w-3" />
            </Link>
            <Link href="/v5/giao-ban" className="text-v5-muted hover:text-v5-ink hover:underline">
              Giao ban
            </Link>
            {canManageCatalog && (
              <Link href="/admin/catalog" className="text-v5-muted hover:text-v5-ink hover:underline">
                Danh mục
              </Link>
            )}
          </div>
        </Card>
      )}
    </section>
  );
}
