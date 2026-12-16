"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarCheck2,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  FileBarChart2,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  PieChart,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { canDo, clearPermissionsCache, usePermissions, type ClientSessionUser } from "@/hooks/usePermissions";
import NotificationQuickView from "@/components/notifications/NotificationQuickView";
import CommandPalette from "@/components/layout/CommandPalette";
import { ChangePasswordModal } from "@/components/ui/ChangePasswordModal";
import { FeedbackButton } from "@/components/ui/FeedbackButton";
import { V5SubNav } from "@/components/v5/V5SubNav";
import { V5BottomNav } from "@/components/v5/V5BottomNav";
import { GlobalQuickAddModal } from "@/components/v5/GlobalQuickAddModal";
import { cn } from "@/lib/utils";
import { Button } from "@/components/v5/ui/button";

type SubNavItem = {
  label: string;
  href: string;
  exact?: boolean;
  permissions?: string[];
  hideForRoles?: string[];
};

type NavItem = {
  label: string;
  href: string;
  icon: React.ElementType;
  exact?: boolean;
  /** Các tiền tố URL thuộc cùng không gian làm việc này để giữ sáng mục sidebar. */
  matches?: string[];
  /** Các trang con xổ trực tiếp ngay dưới mục sidebar. */
  children?: SubNavItem[];
  /** Mặc định mở sẵn menu con (ví dụ cụm Quản trị cho quản trị viên). */
  defaultExpanded?: boolean;
  /** Mã quyền cần có (một trong các mã là đủ). Không khai báo = mọi người đều thấy. */
  permissions?: string[];
  hideForRoles?: string[];
};

const NAV_SECTIONS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Không gian làm việc",
    items: [
      {
        label: "Tổng quan",
        href: "/",
        icon: LayoutDashboard,
        exact: true,
        matches: ["/", "/v5", "/dashboard"],
        hideForRoles: ["SYSTEM_ADMIN"],
      },
      {
        label: "Việc của tôi",
        href: "/my-work",
        icon: UserCheck,
        matches: ["/my-work", "/routine"],
        hideForRoles: ["SYSTEM_ADMIN"],
        children: [
          { label: "Việc của tôi", href: "/my-work" },
          { label: "Nhật ký ca trực", href: "/routine", hideForRoles: ["UNIT_LEADER"] },
        ],
      },
      {
        label: "Công việc & Kế hoạch",
        href: "/tasks",
        icon: ClipboardList,
        matches: ["/tasks", "/plans", "/calendar", "/meetings", "/docs"],
        hideForRoles: ["SYSTEM_ADMIN"],
        children: [
          { label: "Giao việc & theo dõi", href: "/tasks" },
          { label: "Kế hoạch", href: "/plans", permissions: ["plans.view"] },
          { label: "Lịch công tác", href: "/calendar" },
          { label: "Cuộc họp", href: "/meetings" },
          { label: "Tài liệu", href: "/docs" },
        ],
      },
      {
        label: "Duyệt & xác nhận",
        href: "/approvals",
        icon: CheckCheck,
        matches: ["/approvals", "/work-item-reviews"],
        permissions: ["plans.approve"],
        hideForRoles: ["SYSTEM_ADMIN"],
        children: [
          { label: "Hồ sơ phê duyệt", href: "/approvals", permissions: ["plans.approve"] },
          { label: "Xác nhận đầu việc", href: "/work-item-reviews", permissions: ["plans.approve"] },
        ],
      },
      {
        label: "Giao ban & Số liệu",
        href: "/v5/giao-ban",
        icon: FileBarChart2,
        matches: ["/v5/giao-ban", "/giao-ban"],
        permissions: ["reports.view"],
        hideForRoles: ["SYSTEM_ADMIN"],
        children: [
          { label: "Giao ban tuần", href: "/v5/giao-ban", exact: true, permissions: ["reports.view"] },
          { label: "Nhập số liệu", href: "/v5/giao-ban/nhap" },
          { label: "Báo cáo giao ban", href: "/giao-ban/bao-cao", permissions: ["reports.view"] },
          { label: "Cấu hình giao ban", href: "/giao-ban/cau-hinh", permissions: ["metrics.config"] },
        ],
      },
      {
        label: "Trực & Chấm công",
        href: "/attendance",
        icon: CalendarCheck2,
        matches: ["/attendance", "/roster", "/leaves"],
        hideForRoles: ["SYSTEM_ADMIN"],
        children: [
          { label: "Chấm công", href: "/attendance" },
          { label: "Lịch trực", href: "/roster" },
          { label: "Nghỉ & công tác", href: "/leaves" },
        ],
      },
      {
        label: "KQ tháng & Báo cáo",
        href: "/monthly-results",
        icon: PieChart,
        matches: ["/monthly-results", "/reports", "/products"],
        permissions: ["reports.view"],
        hideForRoles: ["SYSTEM_ADMIN"],
        children: [
          { label: "Kết quả tháng", href: "/monthly-results", permissions: ["reports.view"] },
          { label: "Báo cáo & Biểu mẫu", href: "/reports", permissions: ["reports.view"] },
          { label: "Sản phẩm QĐ1277", href: "/products", permissions: ["reports.view"] },
        ],
      },
    ],
  },
  {
    label: "Quản trị",
    items: [
      {
        label: "Quản trị hệ thống",
        href: "/admin",
        icon: ShieldCheck,
        matches: ["/admin"],
        defaultExpanded: true,
        permissions: ["org.manage", "users.manage", "catalog.manage", "form.manage", "audit.view", "system.config", "plans.approve"],
        children: [
          { label: "Tổ chức & Nhân sự", href: "/admin/organization", permissions: ["org.manage"] },
          { label: "Phân quyền", href: "/admin/permissions", permissions: ["users.manage"] },
          { label: "Danh mục & SP", href: "/admin/catalog", permissions: ["catalog.manage"] },
          { label: "Phân công phụ trách", href: "/admin/supervisions", permissions: ["plans.approve"] },
          { label: "Biểu mẫu", href: "/admin/forms", permissions: ["form.manage"] },
          { label: "Phản hồi & Góp ý", href: "/admin/feedback", permissions: ["users.manage", "system.config"] },
          { label: "Nhật ký hệ thống", href: "/admin/audit", permissions: ["audit.view"] },
          { label: "Cấu hình hệ thống", href: "/admin/system", permissions: ["system.config"] },
        ],
      },
    ],
  },
];

const PAGE_TITLES: Array<[string, string]> = [
  ["/v5/giao-ban/nhap", "Nhập số liệu"],
  ["/v5/giao-ban", "Giao ban"],
  ["/v5", "Tổng quan điều hành"],
  ["/dashboard/v4", "Bảng điều hành V4"],
  ["/dashboard", "Bảng điều hành"],
  ["/giao-ban/nhap", "Nhập số liệu"],
  ["/giao-ban/cau-hinh", "Cấu hình giao ban"],
  ["/giao-ban/bao-cao", "Báo cáo giao ban"],
  ["/giao-ban", "Giao ban"],
  ["/tasks", "Giao việc & theo dõi"],
  ["/plans", "Kế hoạch"],
  ["/approvals", "Duyệt & xác nhận"],
  ["/my-work", "Việc của tôi"],
  ["/routine", "Nhật ký ca trực"],
  ["/meetings", "Cuộc họp"],
  ["/calendar", "Lịch công tác"],
  ["/roster", "Lịch trực"],
  ["/attendance", "Chấm công"],
  ["/leaves", "Nghỉ phép"],
  ["/reports", "Báo cáo"],
  ["/monthly-results", "Kết quả tháng"],
  ["/products", "Sản phẩm QĐ1277"],
  ["/docs", "Tài liệu"],
  ["/work-item-reviews", "Xác nhận đầu việc"],
  ["/admin/organization", "Tổ chức & Nhân sự"],
  ["/admin/permissions", "Phân quyền"],
  ["/admin/catalog", "Danh mục & sản phẩm"],
  ["/admin/supervisions", "Phân công phụ trách"],
  ["/admin/forms", "Biểu mẫu"],
  ["/admin/feedback", "Phản hồi & Góp ý"],
  ["/admin/audit", "Nhật ký hệ thống"],
  ["/admin/system", "Cấu hình hệ thống"],
  ["/admin", "Quản trị"],
  ["/huong-dan", "Hướng dẫn"],
];

function isActiveItem(pathname: string, item: NavItem): boolean {
  if (pathname === item.href) return true;
  if (item.matches?.length) {
    return item.matches.some((prefix) =>
      prefix === "/" ? pathname === "/" : pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }
  if (item.exact) return false;
  return pathname.startsWith(`${item.href}/`);
}

function isActiveSubItem(pathname: string, sub: SubNavItem): boolean {
  if (pathname === sub.href) return true;
  if (sub.exact) return false;
  if (sub.href === "/v5/giao-ban" && pathname === "/giao-ban") return true;
  if (sub.href === "/v5/giao-ban/nhap" && pathname === "/giao-ban/nhap") return true;
  return pathname.startsWith(`${sub.href}/`);
}

function SidebarNav({
  pathname,
  onNavigate,
  user,
}: {
  pathname: string;
  onNavigate?: () => void;
  user: ClientSessionUser | null | undefined;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});

  return (
    <nav className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
      {NAV_SECTIONS.map((section) => {
        const isCollapsed = !!collapsed[section.label];
        const items = section.items.filter((item) => {
          if (item.hideForRoles?.includes(user?.role || "")) return false;
          if (!item.permissions?.length) return true;
          return item.permissions.some((permission) => canDo(user ?? null, permission));
        });
        if (items.length === 0) return null;
        return (
          <div key={section.label} className="mb-3">
            <button
              type="button"
              onClick={() => setCollapsed((prev) => ({ ...prev, [section.label]: !prev[section.label] }))}
              aria-expanded={!isCollapsed}
              className="flex w-full items-center justify-between rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
            >
              <span>{section.label}</span>
              <ChevronDown className={cn("h-3 w-3 transition-transform", isCollapsed && "-rotate-90")} />
            </button>
            {!isCollapsed && (
              <div className="mt-1 space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = isActiveItem(pathname, item);
                  const visibleChildren = (item.children || []).filter((child) => {
                    if (child.hideForRoles?.includes(user?.role || "")) return false;
                    if (!child.permissions?.length) return true;
                    return child.permissions.some((permission) => canDo(user ?? null, permission));
                  });
                  const hasChildren = visibleChildren.length > 1;
                  const explicit = expandedItems[item.label];
                  const isExpanded =
                    hasChildren &&
                    (explicit !== undefined ? explicit : Boolean(item.defaultExpanded || active));

                  return (
                    <div key={item.label}>
                      <div
                        className={cn(
                          "group flex items-center rounded-md transition-colors",
                          active
                            ? "bg-v5-accent-soft text-v5-accent"
                            : "text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
                        )}
                      >
                        <Link
                          href={item.href}
                          onClick={onNavigate}
                          className={cn(
                            "flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-[12.5px]",
                            active ? "font-semibold text-v5-accent" : "text-inherit"
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="flex-1 truncate">{item.label}</span>
                        </Link>
                        {hasChildren ? (
                          <button
                            type="button"
                            aria-label={isExpanded ? `Thu gọn ${item.label}` : `Mở rộng ${item.label}`}
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedItems((prev) => ({ ...prev, [item.label]: !isExpanded }))
                            }
                            className="mr-1 grid h-7 w-7 shrink-0 place-items-center rounded text-v5-muted hover:bg-v5-surface/70 hover:text-v5-ink"
                          >
                            <ChevronDown
                              className={cn(
                                "h-3.5 w-3.5 transition-transform",
                                !isExpanded && "-rotate-90"
                              )}
                            />
                          </button>
                        ) : active ? (
                          <ChevronRight className="mr-2 h-3.5 w-3.5 shrink-0" />
                        ) : null}
                      </div>

                      {isExpanded && (
                        <div className="ml-[18px] mt-0.5 space-y-0.5 border-l border-v5-line pl-2.5 py-0.5">
                          {visibleChildren.map((sub) => {
                            const subActive = isActiveSubItem(pathname, sub);
                            return (
                              <Link
                                key={sub.href}
                                href={sub.href}
                                onClick={onNavigate}
                                className={cn(
                                  "flex items-center justify-between rounded-md px-2 py-1.5 text-[11.5px] transition-colors",
                                  subActive
                                    ? "bg-v5-accent-soft/80 font-semibold text-v5-accent"
                                    : "text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
                                )}
                              >
                                <span className="truncate">{sub.label}</span>
                                {subActive && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-v5-accent" />}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function BrandBlock() {
  return (
    <Link
      href="/"
      className="flex h-14 items-center gap-2.5 border-b border-v5-line px-4 transition-colors hover:bg-v5-bg/60"
    >
      <img src="/images/logo-haiquan.png" alt="Hải quan Tà Lùng" className="h-8 w-8 rounded-full object-contain" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold leading-tight text-v5-ink">Hải quan Tà Lùng</div>
        <div className="truncate text-[10px] text-v5-muted">Không gian điều hành</div>
      </div>
    </Link>
  );
}

function UserCard({
  user,
  onOpenPassword,
}: {
  user: ReturnType<typeof usePermissions>["user"];
  onOpenPassword: () => void;
}) {
  return (
    <div className="border-t border-v5-line p-3">
      <div className="flex items-center gap-2 rounded-md border border-v5-line px-2 py-2">
        <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-v5-accent-soft text-[10px] font-bold text-v5-accent">
          {(user?.fullName || "HQ").slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-semibold">{user?.fullName || "Đang tải…"}</div>
          <div className="truncate text-[9px] text-v5-muted">{user?.positionTitle || user?.role || "—"}</div>
        </div>
        <button
          type="button"
          aria-label="Đổi mật khẩu"
          title="Đổi mật khẩu"
          onClick={onOpenPassword}
          className="rounded p-1 text-v5-muted hover:bg-v5-bg hover:text-v5-accent"
        >
          <KeyRound className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Đăng xuất"
          title="Đăng xuất"
          onClick={async () => {
            try {
              await fetch("/api/auth/logout", { method: "POST" });
            } finally {
              clearPermissionsCache();
              window.location.href = "/login";
            }
          }}
          className="rounded p-1 text-v5-muted hover:bg-v5-bg hover:text-v5-danger"
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function V5Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, showAdminMenu } = usePermissions();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [today, setToday] = useState("");
  const pageTitle = PAGE_TITLES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))?.[1] || "Không gian điều hành";

  useEffect(() => {
    setToday(
      new Intl.DateTimeFormat("vi-VN", {
        weekday: "long",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date())
    );
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
        return;
      }
      if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key.toLowerCase() === "n" &&
        user?.role !== "SYSTEM_ADMIN"
      ) {
        const tag = (document.activeElement?.tagName || "").toUpperCase();
        const isEditable =
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          (document.activeElement as HTMLElement | null)?.isContentEditable;
        if (!isEditable && !commandOpen && !notificationsOpen && !changePasswordOpen) {
          event.preventDefault();
          setQuickAddOpen(true);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user?.role, commandOpen, notificationsOpen, changePasswordOpen]);

  useEffect(() => {
    const loadUnread = () => {
      fetch("/api/notifications", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (typeof json?.unreadCount === "number") setUnreadCount(json.unreadCount);
        })
        .catch(() => {});
    };
    loadUnread();
    window.addEventListener("notifications-updated", loadUnread);
    return () => window.removeEventListener("notifications-updated", loadUnread);
  }, []);

  return (
    <div className="v5-shell min-h-screen bg-v5-bg text-v5-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-v5-line bg-v5-surface lg:flex">
        <BrandBlock />
        <SidebarNav pathname={pathname} user={user} />
        <UserCard user={user} onOpenPassword={() => setChangePasswordOpen(true)} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Đóng menu"
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative flex h-full w-[88%] max-w-[310px] flex-col border-r border-v5-line bg-v5-surface shadow-sm">
            <div className="flex items-center justify-between border-b border-v5-line pr-2">
              <BrandBlock />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-2 text-v5-muted hover:bg-v5-bg hover:text-v5-ink"
                aria-label="Đóng menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SidebarNav
              pathname={pathname}
              onNavigate={() => setMobileOpen(false)}
              user={user}
            />
            <UserCard
              user={user}
              onOpenPassword={() => {
                setMobileOpen(false);
                setChangePasswordOpen(true);
              }}
            />
          </aside>
        </div>
      )}

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-v5-line bg-v5-surface/95 backdrop-blur">
          <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-v5-line text-v5-muted hover:bg-v5-bg hover:text-v5-ink lg:hidden"
              aria-label="Mở menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <img src="/images/logo-haiquan.png" alt="" className="h-7 w-7 rounded-full object-contain" />
              <span className="truncate text-sm font-semibold">{pageTitle}</span>
            </div>

            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <PanelLeft className="h-4 w-4 text-v5-muted" />
              <span className="text-[13px] font-semibold text-v5-ink">{pageTitle}</span>
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              {user && user.role !== "SYSTEM_ADMIN" && (
                <Button
                  size="sm"
                  onClick={() => setQuickAddOpen(true)}
                  title="Tạo nhanh công việc (phím tắt N)"
                  className="h-8 gap-1 px-2.5 text-[11px]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Tạo nhanh</span>
                </Button>
              )}
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="hidden h-8 items-center gap-2 rounded-md border border-v5-line bg-v5-surface px-2.5 text-[11px] text-v5-muted md:flex"
                title="Tìm kiếm (Ctrl/⌘ K)"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Tìm kiếm</span>
                <kbd className="rounded border border-v5-line bg-v5-bg px-1 text-[9px]">⌘K</kbd>
              </button>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                onClick={() => setCommandOpen(true)}
                aria-label="Tìm kiếm"
              >
                <Search className="h-4 w-4" />
              </Button>
              <span className="hidden text-[10px] text-v5-muted xl:inline">{today}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Thông báo${unreadCount > 0 ? ` (${unreadCount} chưa đọc)` : ""}`}
                className="relative"
                data-tour="notifications"
                onClick={() => setNotificationsOpen(true)}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-v5-danger px-1 text-center text-[8px] font-bold leading-4 text-white ring-2 ring-v5-surface">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Button>
              {showAdminMenu && (
                <Button variant="ghost" size="icon" aria-label="Cấu hình" asChild>
                  <Link href="/admin">
                    <Settings2 className="h-4 w-4" />
                  </Link>
                </Button>
              )}
              <Button variant="ghost" size="icon" aria-label="Trợ giúp" asChild>
                <Link href="/huong-dan">
                  <CircleHelp className="h-4 w-4" />
                </Link>
              </Button>
              <button
                type="button"
                onClick={() => setChangePasswordOpen(true)}
                title={`${user?.fullName || "Tài khoản"} — Bấm để đổi mật khẩu`}
                aria-label="Đổi mật khẩu tài khoản"
                className="ml-1 grid h-7 w-7 place-items-center rounded-full bg-v5-accent text-[10px] font-bold text-white transition-opacity hover:opacity-90"
              >
                {(user?.fullName || "HQ").slice(0, 2).toUpperCase()}
              </button>
            </div>
          </div>
        </header>

        <main
          data-tour="page-content"
          className="mx-auto w-full max-w-[1760px] px-3 pb-20 pt-3 lg:px-5 lg:pb-8 lg:pt-4"
        >
          <V5SubNav user={user} />
          {children}
        </main>
      </div>

      <V5BottomNav user={user} onOpenMenu={() => setMobileOpen(true)} />
      <GlobalQuickAddModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} user={user} />
      <NotificationQuickView open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
      <ChangePasswordModal isOpen={changePasswordOpen} onClose={() => setChangePasswordOpen(false)} />
      <FeedbackButton />
    </div>
  );
}
