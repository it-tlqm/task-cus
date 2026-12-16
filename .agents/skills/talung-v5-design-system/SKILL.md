---
name: talung-v5-design-system
description: >-
  Enforces the live V5 Vietnam Customs Design System (white-dominant surface,
  Vietnam Customs Navy #1B3461, Gold #F2C41D, Red #C62222, Light Sidebar #FFFFFF,
  Inter + tabular-nums, src/components/v5/ui/* primitives) and Enterprise UX /
  Mobile Parity rules for task-cus. Activate BEFORE creating or editing any
  Next.js page, shell, sidebar, modal, drawer, table, chart, or CSS file in
  src/app/ or src/components/. Explicitly supersedes legacy Stitch v2 docs/DESIGN.md.
---

# Talung V5 Vietnam Customs Design System

Use this skill for **every UI change** in `task-cus` so enterprise upgrades (Pha 0 / Pha 1 / Pha 2) stay 100% visually coherent, dignified for Vietnam Customs officers, and fast on both desktop and mobile.

## 1. Brand & Aesthetic Identity (Locked)

- **Visual DNA:** White-dominant government-enterprise clarity (`#F7F8FA` canvas + `#FFFFFF` crisp cards + `#E5E7EB` hairline borders) anchored by **Vietnam Customs official accents**:
  - Primary Action / Brand Navy: `v5-accent` / `v5-navy` (`#1B3461`, soft `#EEF2F8`)
  - Highlight / Gold Star: `v5-gold` (`#F2C41D`, soft `#FFF8DC`, ink `#6B4E00`)
  - Alert / Overdue / Red: `v5-danger` / `v5-red` (`#C62222`, soft `#FDECEC`)
  - Completed / On-track: `v5-success` (`#0E7A4D`, soft `#ECFDF3`)
  - Pending / Warning: `v5-warning` (`#B45309`, soft `#FFF8E1`)
- **Sidebar is ALWAYS light (`bg-v5-sidebar` = `#FFFFFF`, `text-v5-sidebar-text` = `#111827`).**
- **DO NOT regress to legacy `docs/DESIGN.md` v2 Stitch colors** (`#006A62` teal buttons, `#17324D` dark-navy sidebar) — those were superseded by V5!
- **DO NOT introduce generic SaaS/AI slop or banned legacy UI tokens:**
  - NO dark mode (`dark:*`), NO purple/violet/neon gradients, NO glassmorphism, NO decorative glow cards.
  - **NO `material-symbols-outlined`** (`docs/V5_UI_COMPONENTS.md`): Material Symbols font is removed. Import new icons from `lucide-react`, or use `V5Icon` (`src/components/v5/ui/icon.tsx`) for legacy icon names.
  - **NO technical jargon in user-facing UI (`docs/V5_UI_COMPONENTS.md`):** Never expose `RBAC`, `SHA-256`, `MD5`, `XLSX`, or raw DB table/column names in visible Vietnamese UI labels/buttons (use *"Phân quyền"*, *"Bản chốt đã niêm phong"*, *"Xuất Excel"* instead).
- **Typography, Motion & Visual QA (`docs/MOTION_SPEC.md`, `docs/INDEX.md`):**
  - `Inter` (`font-sans`) with `tabular-nums` on every KPI, revenue figure, score, date, task code, and table cell; contrast `>= 4.5:1`.
  - Crisp motion tokens (`120–150ms` fast / `180–220ms` base / `220–260ms` drawer panel / `260–300ms` mobile sheet) honoring `prefers-reduced-motion: reduce`.
  - **Visual QA rule (`docs/INDEX.md`):** UI verification MUST confirm elements are **actually visible** (`boundingBox > 0`, not CSS-hidden), not merely present in the DOM.

## 2. Mandatory Component Reuse (Do Not Reinvent Primitives)

Always import from `@/components/v5/ui/*` instead of hand-rolling raw Tailwind buttons/cards/badges:
- `Button` (`variant`: `default | secondary | outline | ghost | danger`; `size`: `default | sm | lg | icon`)
- `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`
- `Badge` (`variant`: `default | accent | success | warning | danger | outline`)
- `PageHeader` (`eyebrow`, `title`, `description`, `badges`, `actions`)
- `StatCard` (`label`, `value`, `unit`, `hint`, `footer`, `icon`, `tone`, `onClick` — supports keyboard `Enter`/`Space` for MISA-style clickable drill-down!)
- `DataTable`, `FilterBar`, `EmptyState`, `Progress`

Full token values, variants, and Vietnamese terminology glossary live in:
- [references/v5-tokens-and-components.md](./references/v5-tokens-and-components.md)

## 3. Enterprise UX & Mobile Parity Rules (MISA AMIS Bar inside V5)

1. **Single Responsive DOM Tree (NO duplicate mounts):** NEVER render separate desktop (`hidden lg:flex`) and mobile (`lg:hidden`) component subtrees that mount child sections twice and duplicate API fetches. Use one responsive layout (`grid`, `flex-col lg:flex-row`, and responsive Table → Card switching inside a single data flow).
2. **Navigation Budget:** Keep primary sidebar items `<= 7` (5 for `STAFF`) + 1 collapsed `/admin` entry. Never duplicate `/huong-dan` across multiple chrome spots (Topbar `?` only).
3. **Slide-Over Drawer Standard (MISA pattern):** Opening a task, approval item, or metric drill-down from any list/KPI card should open a right-side Slide-Over Drawer (`w-full max-w-[680px]`, `Esc` + backdrop close, sticky header & action footer, link `"Mở toàn trang ↗"`) so the user never loses scroll/filter context.
4. **Clickable Drill-Down:** Every KPI `StatCard` or dashboard count MUST pass `onClick` to drill down into the exact matching records — zero dead static metric tiles.
5. **Mobile Ergonomics (`390px` viewport):**
   - Minimum touch target `44px × 44px` on mobile actions (`min-h-[44px]`).
   - Safe area padding (`pb-safe`, `pt-safe`) on sticky bottom bars and headers.
   - Never trap mobile users inside `min-w-[980px]` / `min-w-[1450px]` tables without a mobile card view or explicit horizontal scroll container (`overflow-x-auto custom-scrollbar`).
   - Primary approval actions on mobile use a sticky bottom bar (`Trả lại / Làm rõ` left · `Phê duyệt` right in `bg-v5-accent`).
6. **Honest Status & Empty States:** Never hardcode `"Dữ liệu thật"` when `demoPresent` is true; never fabricate default reason/result text as if written by an officer; always show clear `EmptyState` with next action.
7. **Component Size Discipline:** Do not keep adding code to existing monolith pages (`> 1,000` lines). Extract focused feature modules/components (`< 300` lines each).

## 4. Mandatory Verification After UI Changes

Run before finishing any UI task or `/goal` milestone:
```bash
pnpm check:design
pnpm typecheck
```
