"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { canDo, type ClientSessionUser } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";

interface SubNavTab {
  label: string;
  href: string;
  exact?: boolean;
  permissions?: string[];
  hideForRoles?: string[];
}

interface WorkspaceGroup {
  id: string;
  match: (pathname: string) => boolean;
  tabs: SubNavTab[];
}

const WORKSPACE_GROUPS: WorkspaceGroup[] = [
  {
    id: "my-work",
    match: (p) => p === "/my-work" || p.startsWith("/my-work/") || p === "/routine" || p.startsWith("/routine/"),
    tabs: [
      { label: "Việc của tôi", href: "/my-work" },
      { label: "Nhật ký ca trực", href: "/routine", hideForRoles: ["UNIT_LEADER"] },
    ],
  },
  {
    id: "work",
    match: (p) =>
      p === "/tasks" ||
      p.startsWith("/tasks/") ||
      p === "/plans" ||
      p.startsWith("/plans/") ||
      p === "/calendar" ||
      p.startsWith("/calendar/") ||
      p === "/meetings" ||
      p.startsWith("/meetings/") ||
      p === "/docs" ||
      p.startsWith("/docs/"),
    tabs: [
      { label: "Nhiệm vụ", href: "/tasks" },
      { label: "Kế hoạch", href: "/plans", permissions: ["plans.view"] },
      { label: "Lịch công tác", href: "/calendar" },
      { label: "Cuộc họp", href: "/meetings" },
      { label: "Tài liệu", href: "/docs" },
    ],
  },
  {
    id: "approvals",
    match: (p) =>
      p === "/approvals" ||
      p.startsWith("/approvals/") ||
      p === "/work-item-reviews" ||
      p.startsWith("/work-item-reviews/"),
    tabs: [
      { label: "Hồ sơ phê duyệt", href: "/approvals", permissions: ["plans.approve"] },
      { label: "Xác nhận đầu việc", href: "/work-item-reviews", permissions: ["plans.approve"] },
    ],
  },
  {
    id: "giao-ban",
    match: (p) => p.startsWith("/v5/giao-ban") || p.startsWith("/giao-ban"),
    tabs: [
      { label: "Giao ban tuần", href: "/v5/giao-ban", exact: true, permissions: ["reports.view"] },
      { label: "Nhập số liệu", href: "/v5/giao-ban/nhap" },
      { label: "Báo cáo giao ban", href: "/giao-ban/bao-cao", permissions: ["reports.view"] },
      { label: "Cấu hình", href: "/giao-ban/cau-hinh", permissions: ["metrics.config"] },
    ],
  },
  {
    id: "operations",
    match: (p) =>
      p === "/attendance" ||
      p.startsWith("/attendance/") ||
      p === "/roster" ||
      p.startsWith("/roster/") ||
      p === "/leaves" ||
      p.startsWith("/leaves/"),
    tabs: [
      { label: "Chấm công", href: "/attendance" },
      { label: "Lịch trực", href: "/roster" },
      { label: "Nghỉ & công tác", href: "/leaves" },
    ],
  },
  {
    id: "reports",
    match: (p) =>
      p === "/monthly-results" ||
      p.startsWith("/monthly-results/") ||
      p === "/reports" ||
      p.startsWith("/reports/") ||
      p === "/products" ||
      p.startsWith("/products/"),
    tabs: [
      { label: "Kết quả tháng", href: "/monthly-results", permissions: ["reports.view"] },
      { label: "Báo cáo & Biểu mẫu", href: "/reports", permissions: ["reports.view"] },
      { label: "Sản phẩm QĐ1277", href: "/products", permissions: ["reports.view"] },
    ],
  },
  {
    id: "admin",
    match: (p) => p === "/admin" || p.startsWith("/admin/"),
    tabs: [
      { label: "Tổng quan", href: "/admin", exact: true, permissions: ["org.manage", "users.manage", "catalog.manage", "audit.view", "system.config"] },
      { label: "Tổ chức", href: "/admin/organization", permissions: ["org.manage"] },
      { label: "Phân quyền", href: "/admin/permissions", permissions: ["users.manage"] },
      { label: "Danh mục & SP", href: "/admin/catalog", permissions: ["catalog.manage"] },
      { label: "Biểu mẫu", href: "/admin/forms", permissions: ["form.manage"] },
      { label: "Phụ trách", href: "/admin/supervisions", permissions: ["plans.approve"] },
      { label: "Phản hồi", href: "/admin/feedback", permissions: ["users.manage", "system.config"] },
      { label: "Nhật ký", href: "/admin/audit", permissions: ["audit.view"] },
      { label: "Cấu hình", href: "/admin/system", permissions: ["system.config"] },
    ],
  },
];

function isTabActive(pathname: string, tab: SubNavTab): boolean {
  if (pathname === tab.href) return true;
  if (tab.exact) return false;
  if (tab.href === "/v5/giao-ban" && pathname === "/giao-ban") return true;
  if (tab.href === "/v5/giao-ban/nhap" && pathname === "/giao-ban/nhap") return true;
  return pathname.startsWith(`${tab.href}/`);
}

export function V5SubNav({ user }: { user: ClientSessionUser | null | undefined }) {
  const pathname = usePathname();
  const group = WORKSPACE_GROUPS.find((g) => g.match(pathname));
  if (!group) return null;

  const visibleTabs = group.tabs.filter((tab) => {
    if (tab.hideForRoles?.includes(user?.role || "")) return false;
    if (!tab.permissions?.length) return true;
    return tab.permissions.some((perm) => canDo(user ?? null, perm));
  });

  if (visibleTabs.length <= 1) return null;

  return (
    <nav
      aria-label="Điều hướng phân hệ"
      className="mb-3 flex items-center gap-1 overflow-x-auto rounded-lg border border-v5-line bg-v5-surface p-1 no-scrollbar"
    >
      {visibleTabs.map((tab) => {
        const active = isTabActive(pathname, tab);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "shrink-0 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors",
              active
                ? "bg-v5-accent text-white font-semibold shadow-sm"
                : "text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
