---
name: customs-official-forms-guard
description: >-
  Protects all official Vietnam Customs (Hải quan CKQT Tà Lùng) document templates,
  Excel/Word export contracts, QĐ1277 Bảng 1 / 01A / 02C / 2C / 2D / 2E / Công văn
  formulas, Sổ phân công, Bảng chấm công, and Báo cáo Giao ban layouts. Activate
  BEFORE editing any file under public/templates/, src/server/official-reports.ts,
  src/server/monthly-export.ts, src/server/monthly-plan-02c.ts, src/server/scoring/,
  src/server/duty-export.ts, src/server/briefing-report-docx.ts,
  src/app/api/monthly-export/, src/app/api/reports/, src/app/api/attendance/export/,
  src/app/api/rosters/export/, src/app/api/metrics/report/, src/app/api/evaluations/,
  or next.config.mjs.
---

# Customs Official Forms & Compliance Guard

Use this skill to guarantee that product upgrades, refactoring, and autonomous `/goal` runs **NEVER corrupt** official Vietnam Customs forms, templates, formulas, print areas, or compliance rules.

## 1. The 8 Non-Negotiable Rules

1. **Freeze binary templates (`public/templates/*`):** NEVER modify, overwrite, rename, or recreate the 6 binary template files (`bang1-01a-template.xlsx`, `bao-cao-2c-template.docx`, `chi-tieu-2e-template.xlsx`, `cong-van-template.docx`, `kehoach-thang-02c-template.xlsx`, `tong-hop-2d-template.xlsx`) without explicit written approval from the project owner and a corresponding SHA-256 update in `scripts/verify-customs-forms.mjs`.
2. **Edit-in-place, NEVER rebuild from scratch:**
   - Excel forms (`Bảng 1 + 01A`, `02C`, `2D`, `2E`) MUST load the shipped `.xlsx` via `ExcelJS` and write ONLY into documented data cells, preserving merges, borders, fonts, column widths, print setups, and native Excel formulas (`wb.calcProperties.fullCalcOnLoad = true`).
   - Word forms (`2C`, `Công văn`) MUST load the shipped `.docx` via `PizZip` + `Docxtemplater` and populate ONLY the documented `{placeholder}` keys.
3. **Never fabricate missing government data:**
   - Missing text/numeric values MUST remain `"…"` (Word), `"—"` (`MISSING_TEXT`), or `null` (Excel) — NEVER silently coerce missing values to `0` or fabricate `assignedQty = 1`.
   - Never print `selfGradeChoice` or `selfGradeSuggestion` as an official `finalGrade` on Report 2D (CV 2431 separation-of-duties rule).
   - Never allow self-approval (`reviewer === subject`) on `finalGrade`, leave requests, task reviews, or attendance grades.
4. **Zero leakage of non-official records:** Official reports MUST exclude `dataSource === "DEMO"`, demo/test usernames/codes, and `SYSTEM_ADMIN` technical accounts.
5. **Preserve QĐ1277 Bảng 1, Leader 01B/02B & Locked Decisions (`docs/CONG_VIEC_CHAM_DIEM_2026-10-29.md`, `docs/DECISIONS.md`):**
   - Keep `BANG1_FORMULA_VERSION = "BANG1-v1.0"` and fixed-decimal math (`src/server/scoring/decimal.ts`). Always clamp late days `K = max(0, completedDate - dueDate)`.
   - Keep `TX_CATALOG` factors and `QD1277_PRODUCT` factors strictly distinguishable via `factorSource`; NEVER auto-assign a factor to a TX item lacking a QĐ1277 product link.
   - Keep `score70 = d × 70 / 100` (Biểu 01A `D38`) distinct from raw `d` (0–100% scale, `D37`) so total score `C31 (<=30) + D38 (<=70) <= 100`.
   - **Leader 6-criteria formula (`01B`/`02B`, from Oct 2026 — NEVER recalculate Sep 2026):** `a/b/c` = equal-weight average `%` across all officers under scope (divide ONLY by officers who have scores; show missing count, NEVER count missing officers as `0`); `d/đ/e` = leader self-input (quarter `02B` = average of 3 months, editable); `D = (a+b+c+d+đ+e)/6`; task score = `D × 70 / 100`.
   - **Quantity & Collaborator rules:** Quantities attach ONLY to the primary owner (`chủ trì`); `ACCEPTED` collaborators record output without quantities and without QĐ1277 scoring.
   - **Evaluation workflow decision (29/10/2026):** Keep evaluation form direct-save (NO extra Submit/Approve workflow on the assessment form itself — officers self-score 10 common criteria, leaders edit directly and choose `finalGrade`, while task completion approval stays active). Never invent score-to-grade thresholds (`ADR-007`/`ADR-010`).
   - **Separation & Privacy (`ADR-005`, `ADR-006`, `ADR-008`, `ADR-010`):** Keep Excel Formula Injection sanitization (`=`, `+`, `-`, `@`); keep Giao ban separated from KQ tháng; count ONLY `CONFIRMED` metric baselines; NEVER commit real personal names/scores into Git docs.
6. **Preserve programmatic official print formats:**
   - `Sổ phân công nhiệm vụ` (`src/server/duty-export.ts`): strictly 1 department per workbook, 2×2 = 4 day-blocks per print sheet, per-person notes isolated to appendix sheet `"Ghi chú lịch trực"`.
   - `Báo cáo Giao ban tuần` (`src/server/briefing-report-docx.ts`): `Times New Roman` 13pt (`size: 26`), matching `Mau_Tuan_42.docx` structure.
   - `Bảng chấm công` (`src/app/api/attendance/export/route.ts`): landscape A4, frozen headers, accurate unit scoping.
7. **Preserve Vercel serverless template bundling:** Every API route reading `public/templates/*` via `fs` MUST remain listed in `next.config.mjs` → `outputFileTracingIncludes` (`"./public/templates/**"`). After `pnpm build`, verify `.next/server/app/.../route.js.nft.json` includes the templates.
8. **Respect template row capacities:** Never overflow fixed template bands (`Bảng 1`: 60 rows, `02C`: 25 rows, `2D`: 60 rows `R10..R69`, `2E`: `R8..R24`) — fail loudly with a clear Vietnamese message rather than overwriting signature blocks or total rows!

## 2. Detailed Contracts Reference

Before touching cell coordinates, sheet names, `{placeholders}`, or print areas, read the exact contract table in:
- [references/template-contracts.md](./references/template-contracts.md)

## 3. Mandatory Pre- & Post-Edit Workflow

1. **Before editing:** Check [references/template-contracts.md](./references/template-contracts.md) to confirm which cells, placeholders, sheet names, and formulas are locked for the form you are touching.
2. **During editing:** Keep all changes backward-compatible with existing data in Production (`ekswvjbpqblssxcdwagi`). When upgrading workflows (e.g., unifying `tasks` or adding `EvaluationCycle` / `CatalogProductMapping`), preserve the ledger shape consumed by `monthly-export.ts`, `monthly-plan-02c.ts`, and `official-reports.ts`.
3. **After editing (MANDATORY):** Run:
   ```bash
   pnpm check:customs
   pnpm typecheck
   ```
   If you touched `next.config.mjs` or any export API route, also run `pnpm build` and confirm all 6 templates appear in `.nft.json` for `/api/monthly-export` and `/api/reports/official/[code]`.
