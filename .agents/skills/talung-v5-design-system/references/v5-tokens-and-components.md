# V5 Vietnam Customs Design System — Tokens, Primitives & Copy Glossary

Source of truth: `tailwind.config.ts` (`lines 85-152`), `src/app/globals.css` (`lines 5-269`), and `src/components/v5/ui/*`.

---

## 1. Locked Color Tokens (`--v5-*` & Tailwind `v5-*`)

| Role | CSS Variable | Tailwind Class Prefix | Hex Value | Usage |
|---|---|---|---|---|
| Canvas background | `--v5-bg` | `bg-v5-bg` | `#F7F8FA` | App shell background, table header bg |
| Card / Surface | `--v5-surface` | `bg-v5-surface` | `#FFFFFF` | Cards, tables, modals, drawers, inputs |
| Light Sidebar | — | `bg-v5-sidebar` | `#FFFFFF` | Desktop sidebar & mobile drawer nav |
| Primary Ink | `--v5-ink` | `text-v5-ink` | `#111827` | Headings, primary data, sidebar labels |
| Muted Ink | `--v5-muted` | `text-v5-muted` | `#64748B` | Captions, table headers, secondary metadata |
| Hairline Border | `--v5-line` | `border-v5-line` | `#E5E7EB` | Card borders, dividers, input outlines |
| Customs Navy Accent | `--v5-accent` | `bg-v5-accent` / `text-v5-accent` | `#1B3461` | Primary CTA buttons, active tab/nav, focus rings |
| Navy Soft Fill | `--v5-accent-soft` | `bg-v5-accent-soft` | `#EEF2F8` | Active sidebar item fill, accent badge bg |
| Customs Gold | `--v5-gold` | `border-v5-gold` / `bg-v5-gold` | `#F2C41D` | Star emblem, subtle warning border |
| Gold Soft / Ink | `--v5-gold-soft` / `--v5-gold-ink` | `bg-v5-gold-soft` / `text-v5-gold-ink` | `#FFF8DC` / `#6B4E00` | Warning badge fill & accessible dark gold text |
| Customs Red / Danger | `--v5-danger` | `bg-v5-danger` / `text-v5-danger` | `#C62222` | Overdue, rejected, destructive action, urgent badge |
| Danger Soft | `--v5-danger-soft` | `bg-v5-danger-soft` | `#FDECEC` | Error alert banner, overdue badge bg |
| Success Green | `--v5-success` | `text-v5-success` | `#0E7A4D` | Completed, approved, on-track KPI |
| Success Soft | `--v5-success-soft` | `bg-v5-success-soft` | `#ECFDF3` | Success badge bg |
| Warning Amber | — | `text-v5-warning` / `bg-v5-warning-soft` | `#B45309` / `#FFF8E1` | Waiting review, approaching deadline |

> **Explicitly Forbidden Colors (Legacy v2 Stitch & Off-Brand Slop):**
> - `#006A62`, `#0B766D`, `#98EFE4`, `#9BF2E7` (superseded v2 teal)
> - `#17324D`, `#001D36` (superseded v2 dark-navy sidebar)
> - `purple-*`, `violet-*`, `fuchsia-*`, `pink-*`, `dark:*` classes

---

## 2. Geometry, Shadows, Motion & Density (`.v5-shell` Contract)

- **Radii:** Cards `rounded-xl` (`12px`), Buttons/Inputs `rounded-lg` (`8px`), Badges `rounded-md` (`6px`), Chips/Pills `rounded-full`.
- **Elevation:** Flat-first hairline borders (`border-v5-line/80`); subtle shadow only on cards (`0 1px 2px rgba(16, 24, 40, 0.04)`) and overlays/drawers (`0 8px 24px rgba(16, 24, 40, 0.08)`).
- **Inputs & Controls:** Minimum height `36px` on desktop (`min-h-[36px]`), `44px` on mobile touch actions; focus ring `border-color: #1B3461` + `0 0 0 3px rgba(27, 52, 97, 0.1)`.
- **Tables (`.v5-shell table`):** `12px` compact administrative density, `thead th` background `#F7F8FA`, text `#64748B`, no ALL-CAPS shouting, `border-bottom: 1px solid #E5E7EB`, row hover `#FAFBFC`, `vertical-align: middle`, `tabular-nums`.
- **Motion:** Only crisp micro-transitions (`140ms` fast / `200ms` base / `240ms` drawer panel), respecting `@media (prefers-reduced-motion: reduce)`.

---

## 3. V5 UI Primitive Catalog (`src/components/v5/ui/`)

| Component | Import Path | Purpose & Key Props |
|---|---|---|
| `Button` | `@/components/v5/ui/button` | Primary/secondary/outline/ghost/danger buttons (`h-9` default, `h-8` sm, `h-10` lg) |
| `Card` (+ Header/Title/Description/Content) | `@/components/v5/ui/card` | Standard white container with hairline border |
| `Badge` | `@/components/v5/ui/badge` | Status/category pill (`default`, `accent`, `success`, `warning`, `danger`, `outline`) |
| `PageHeader` | `@/components/v5/ui/page-header` | Canonical top header per page (`eyebrow`, `title`, `description`, `badges`, `actions`) |
| `StatCard` | `@/components/v5/ui/stat-card` | Clickable KPI tile with `tone`, `icon`, `tabular-nums`, keyboard `onClick` |
| `DataTable` | `@/components/v5/ui/data-table` | Standardized dense table wrapper |
| `FilterBar` | `@/components/v5/ui/filter-bar` | Unified filter/search toolbar |
| `EmptyState` | `@/components/v5/ui/empty-state` | Clear empty-state card with icon + CTA |
| `Progress` | `@/components/v5/ui/progress` | Linear progress indicator |

---

## 4. Official Vietnamese Terminology Consistency

Use ONE consistent term across Sidebar, PageHeader, Buttons, Drawers, and Notifications:
- **Công việc** (unified task entity — avoid mixing "đầu việc" vs "nhiệm vụ" on the same button label!)
- **Việc của tôi** (`/my-work`) · **Phê duyệt** (`/approvals`) · **Giao ban & Số liệu** (`/giao-ban`)
- **Nhật ký ca trực** (NOT alternating with "Nhật ký tác nghiệp")
- **Chấm công** · **Lịch trực** · **Nghỉ phép**
- **Kết quả tháng** · **Đánh giá & Xếp loại**
- **Hải quan cửa khẩu Quốc tế Tà Lùng** (official unit name from `src/lib/unit-info.ts`)
