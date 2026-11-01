"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCheck,
  ClipboardList,
  FileBarChart2,
  ListChecks,
} from "lucide-react";
import { Card } from "@/components/v5/ui/card";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    href: "/plans",
    label: "Kế hoạch",
    description: "Tạo đầu việc kế hoạch tuần",
    icon: CalendarDays,
  },
  {
    href: "/my-work",
    label: "Việc của tôi",
    description: "Nhận, thực hiện, tạo việc phát sinh",
    icon: ListChecks,
  },
  {
    href: "/tasks",
    label: "Giao việc",
    description: "Giao việc cho người khác",
    icon: ClipboardList,
  },
  {
    href: "/approvals",
    label: "Duyệt",
    description: "Duyệt kế hoạch, kết quả nhiệm vụ, đầu việc",
    icon: CheckCheck,
  },
  {
    href: "/monthly-results",
    label: "Kết quả tháng",
    description: "Đồng bộ & chấm điểm",
    icon: FileBarChart2,
  },
];

/**
 * Dải hướng dẫn luồng công việc dùng chung cho 4 trang:
 * Kế hoạch → Việc của tôi → Giao việc → Kết quả tháng.
 */
export function WorkflowGuide({ current }: { current?: string }) {
  return (
    <Card className="border-v5-accent/20 bg-v5-accent-soft/40 p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-v5-muted">
          Luồng công việc
        </span>
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          const active = current === step.href;
          return (
            <React.Fragment key={step.href}>
              <Link
                href={step.href}
                title={step.description}
                className={cn(
                  "inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition-fast",
                  active
                    ? "border-v5-accent bg-v5-accent text-white"
                    : "border-v5-line bg-v5-surface text-v5-ink hover:border-v5-accent/40 hover:text-v5-accent",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {step.label}
              </Link>
              {index < STEPS.length - 1 && (
                <ArrowRight className="h-3 w-3 shrink-0 text-v5-muted" />
              )}
            </React.Fragment>
          );
        })}
        <span className="ml-auto text-[10px] text-v5-muted">
          Việc ngoài hệ thống: bổ sung KQ ở Kết quả tháng
        </span>
      </div>
    </Card>
  );
}
