"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck2,
  CheckCheck,
  ClipboardList,
  LayoutDashboard,
  Menu,
  UserCheck,
} from "lucide-react";
import { canDo, type ClientSessionUser } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";

interface BottomNavProps {
  user: ClientSessionUser | null | undefined;
  pendingApprovals?: number;
  onOpenMenu: () => void;
}

export function V5BottomNav({ user, pendingApprovals = 0, onOpenMenu }: BottomNavProps) {
  const pathname = usePathname();
  const isAdmin = user?.role === "SYSTEM_ADMIN";
  const canApprove = canDo(user ?? null, "plans.approve");

  if (isAdmin) return null;

  const items = [
    {
      label: "Tổng quan",
      href: "/",
      icon: LayoutDashboard,
      active: pathname === "/" || pathname === "/v5",
    },
    {
      label: "Việc tôi",
      href: "/my-work",
      icon: UserCheck,
      active: pathname === "/my-work" || pathname.startsWith("/routine"),
    },
    {
      label: "Công việc",
      href: "/tasks",
      icon: ClipboardList,
      active:
        pathname.startsWith("/tasks") ||
        pathname.startsWith("/plans") ||
        pathname.startsWith("/calendar") ||
        pathname.startsWith("/meetings"),
    },
    canApprove
      ? {
          label: "Duyệt",
          href: "/approvals",
          icon: CheckCheck,
          badge: pendingApprovals,
          active: pathname.startsWith("/approvals") || pathname.startsWith("/work-item-reviews"),
        }
      : {
          label: "Chấm công",
          href: "/attendance",
          icon: CalendarCheck2,
          active:
            pathname.startsWith("/attendance") ||
            pathname.startsWith("/roster") ||
            pathname.startsWith("/leaves"),
        },
  ];

  return (
    <nav
      aria-label="Điều hướng nhanh điện thoại"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-v5-line bg-v5-surface/95 backdrop-blur pb-safe lg:hidden"
    >
      <div className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors",
                item.active ? "text-v5-accent font-semibold" : "text-v5-muted"
              )}
            >
              <span className="relative">
                <Icon className="h-4 w-4" />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -right-2.5 -top-1.5 min-w-[16px] rounded-full bg-v5-danger px-1 text-center text-[9px] font-bold leading-4 text-white">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                ) : null}
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium text-v5-muted hover:text-v5-ink"
        >
          <Menu className="h-4 w-4" />
          <span>Thêm</span>
        </button>
      </div>
    </nav>
  );
}
