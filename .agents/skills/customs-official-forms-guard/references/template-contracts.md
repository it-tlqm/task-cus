# Official Vietnam Customs Form Contracts (`task-cus`)

Reference ground truth extracted from `D:\thanhnx\OpenCode\talung-integration` (`07438f0`) and original Customs documents (`docs/Dữ liệu-file-hai-quan-gui/`).

---

## 1. Frozen Binary Templates (`public/templates/`)

| # | File | Bytes | Frozen SHA-256 | Builder File | API Route (must be in `outputFileTracingIncludes`) |
|---:|---|---:|---|---|---|
| 1 | `bang1-01a-template.xlsx` | `19,642` | `77a6edb1a971bf5566b99050486782e588417da361ce390e80cd145665bdfecb` | `src/server/monthly-export.ts` | `/api/monthly-export` (`template="bang1"`) |
| 2 | `kehoach-thang-02c-template.xlsx` | `9,265` | `9d5b222b7878cfc3f56356b0f7debdcf17e9812ba626b74db4ea50be7d07b666` | `src/server/monthly-plan-02c.ts` | `/api/monthly-export` (`template="02c"`) |
| 3 | `bao-cao-2c-template.docx` | `21,970` | `d048c835bcc2f66d164e3f2223efc302d72a0f901630fff46ec3a8774a39de8c` | `src/server/official-reports.ts` (`buildOfficial2C`) | `/api/reports/official/[code]` (`code="2c"`) |
| 4 | `tong-hop-2d-template.xlsx` | `13,011` | `7de3145aac216b14616e17e8d7c1315f634c4465d57d71dbb1283968fedfc60e` | `src/server/official-reports.ts` (`buildOfficial2D`) | `/api/reports/official/[code]` (`code="2d"`) |
| 5 | `chi-tieu-2e-template.xlsx` | `77,892` | `dfbf6906ff4c0b2181fc863bd2a6b7f7ac55d447bfa326af90f3f13a8ccf80c5` | `src/server/official-reports.ts` (`buildOfficial2E`) | `/api/reports/official/[code]` (`code="2e"`) |
| 6 | `cong-van-template.docx` | `44,323` | `860864bf050c37dbef13a3c9c87eba6b5669eff3446d9ad31fe06593d91443e7` | `src/server/official-reports.ts` (`buildOfficialCongVan`) | `/api/reports/official/[code]` (`code="cong-van"`) |

---

## 2. Exact Cell, Formula & Placeholder Contracts

### 2.1 Bảng 1 + Biểu 01A (`bang1-01a-template.xlsx` — `src/server/monthly-export.ts`)
- **Required worksheets:** `"Bảng 1 (tính điểm CC)"` and `"Biểu 01A (CC)"`.
- **Capacity cap:** `BAND_CAP = 60` rows (located dynamically between header row with Col A = `"(1)"` and total row matching `/TỔNG/i`).
- **Person info rows:** `Bảng 1` cells `A4` (`Họ và tên:`), `A5` (`Vị trí việc làm/...:`), `A6` (`Đơn vị công tác:`); `Biểu 01A` cells `B8`, `B9`, `B10` written directly + `Tháng {month}/{year}` + signature cell `signRow + 7` col 1.
- **Locked row formulas (per data row `r`):**
  - Col 5 (`E`): `factor` (hệ số quy đổi)
  - Col 6 (`F`): `assignedQty` (số lượng giao)
  - Col 7 (`G`): `{ formula: "E{r}*F{r}" }` — SL giao quy đổi
  - Col 8 (`H`): `completedQty` (số lượng hoàn thành thực tế)
  - Col 9 (`I`): `{ formula: "E{r}*H{r}" }` — SL hoàn thành quy đổi
  - Col 10 (`J`): `completedDate` · Col 3 (`C`): `dueDate`
  - Col 11 (`K`): `{ formula: "IF(J{r}-C{r}>0,J{r}-C{r},0)" }` — số ngày chậm tiến độ
  - Col 12 (`L`): `{ formula: "I{r}-K{r}*25%*I{r}" }` — đạt tiến độ quy đổi
  - Col 13 (`M`): `reworkCount` — số lần làm lại
  - Col 14 (`N`): `{ formula: "I{r}-M{r}*25%*I{r}" }` — đạt chất lượng quy đổi
- **Locked summary & Biểu 01A formulas (verified in `src/server/scoring/bang1.ts`):**
  - `I20 = (ΣI / ΣG) × 100` (% Số lượng) · `L20 = (ΣL / ΣG) × 100` (% Tiến độ) · `N20 = (ΣN / ΣG) × 100` (% Chất lượng)
  - `D37 = (I20 + L20 + N20) / 3` (`d`, scale 0–100%)
  - `D38 = D37 × 70 / 100` (`score70`, max 70 pts)
  - `D39 = D38 + C31` (Total score, `C31` = common criteria max 30 pts, Total max 100 pts)
- **Print setup:** `Bảng 1` A4 Landscape `fitToWidth: 1, printArea: A1:N{lastRow}`; `Biểu 01A` A4 Portrait `fitToWidth: 1, fitToHeight: 1, printArea: A1:D57`; `wb.calcProperties.fullCalcOnLoad = true`.

### 2.2 Kế hoạch tháng 02C (`kehoach-thang-02c-template.xlsx` — `src/server/monthly-plan-02c.ts`)
- **Capacity cap:** `BAND_CAP = 25` rows (`d0 = headRow + 2` below `I. Nhiệm vụ được phân công`).
- **Columns:** 1=STT, 2=Nội dung, 3=Sản phẩm (+ minh chứng), 4=Thời gian (`completedDate || dueDate`), 5=Chỉ tiêu/KPI (`null` until real KPI source exists), 6=Ghi chú.
- **Signature tokens:** `{{SIGN_RIGHT}}` → `person.fullName`; `{{SIGN_LEFT}}` → `null` (leader signs by hand). Must set `fullCalcOnLoad = true`.

### 2.3 Báo cáo 2C (`bao-cao-2c-template.docx` — `buildOfficial2C`)
- **Docxtemplater placeholders (ALL must be supplied):**
  `quarterLabel`, `attachmentNo`, `attachmentDay`, `attachmentMonth`, `attachmentYear`, `assignedCount`, `completedCount`, `beforeDueCount`, `onTimeCount`, `lateCount`, `incompleteCount`, `lateTaskDetails`, `incompleteTaskDetails`, `docTotal`, `docOnTime`, `docLate`, `docLateDetails`, `issueNote`, `disbursementNote`, `inspectionNote`, `taxQuarter`, `taxYtd`, `taxPctBtc`, `taxTargetBtc`, `taxPctUbnd`, `taxTargetUbnd`, `taxYoyText`.
- **Missing data convention:** `"…"` (never `0` when unknown). Tax unit: **tỷ đồng** (`value / 1_000_000_000`), Vietnamese locale 2 decimals.

### 2.4 Tổng hợp đánh giá 2D (`tong-hop-2d-template.xlsx` — `buildOfficial2D`)
- **Header cells:** `A5` (title `QUÝ I..IV/YYYY` or `THÁNG M/YYYY`), `A6` (Ban hành kèm công văn số...), `G8` (`T{month}`).
- **Data band:** Rows `10..69` (max 60 people), Columns `1..8`:
  1=STT, 2=Họ tên, 3=Chức vụ, 4=Tổng điểm (`#,##0.0`), 5=Xếp loại chính thức, 6=(trống), 7=Điểm tháng cuối (`#,##0.0`), 8=Tự xếp loại viết tắt (`HTXS`/`HTT`/`HT`/`KHT`).
- **Sorting:** `UNIT_LEADER` (0) → `DEPARTMENT_LEADER` (1) → `STAFF` (2), then Vietnamese alphabetical `localeCompare("vi")`.
- **Compliance rule (CV 2431):** Column 5 MUST print ONLY official `finalGrade` (leave blank or `"Chưa quyết định"` if undecided — NEVER silently fall back to `selfGradeChoice`). Exclude `DEMO`/`TEST`/`SYSTEM_ADMIN`.

### 2.5 Chỉ tiêu kế hoạch 2E (`chi-tieu-2e-template.xlsx` — `buildOfficial2E`)
- **Header cell:** `A3` (title + công văn số).
- **Cleared numeric band:** Rows `8..24`, Columns `4..16` (preserving row labels, units, and formatting).
- **Row 12 (Số thu NSNN, tỷ đồng):** `D12` (KH quý), `E12` (TH quý), `F12` (`E12/D12`), `G12` (KH BTC), `H12` (KH Cục HQ), `I12` (KH Chi cục), `J12` (Phấn đấu), `K12` (Lũy kế năm), `L12..O12` (ratios `K12 / G12..J12`).

### 2.6 Công văn gửi Cục (`cong-van-template.docx` — `buildOfficialCongVan`)
- **Docxtemplater placeholders:** `documentNo`, `quarterLabel`, `issueDay`, `issueMonth`, `issueYear`, `signerTitle` (UPPERCASE), `signerName`.

---

## 3. Programmatic Official Exports (No Binary Template, Strict Structure)

| # | Official Export | Source File | Mandatory Structure Invariants |
|---:|---|---|---|
| 7 | **Sổ phân công nhiệm vụ** (`.xlsx`, theo `so phan cong nhiem vu.xls`) | `src/server/duty-export.ts` + `src/app/api/rosters/export/route.ts` | Strictly **1 department per workbook** (never mix units); **2×2 = 4 day blocks per sheet**; never hardcode unit name; per-person notes isolated to appendix sheet `"Ghi chú lịch trực"`; max 31 days/export. |
| 8 | **Báo cáo Giao ban tuần** (`.docx`, theo `Mau_Tuan_42.docx`) | `src/server/briefing-report-docx.ts` + `src/app/api/metrics/report/route.ts` | `Times New Roman`, 13pt (`size: 26`), border `404040`; supports both live preview (`current`) and immutable saved snapshot (`versionId`); excludes `DEMO` data. |
| 9 | **Bảng chấm công tháng** (`.xlsx`) | `src/app/api/attendance/export/route.ts` | Landscape A4, frozen header columns, per-unit authorization check, audit logged, respects symbol totals and leader-only A/B/C grade column. |
| 10 | **Báo cáo Excel công việc (Mẫu A / Mẫu B)** (`.xlsx`) | `src/lib/excel.ts` + `src/app/api/reports/export/route.ts` | Blocks `SYSTEM_ADMIN` (`403`); enforces strict anti-IDOR scope (`STAFF` only exports `personal` scope); supports SHA-256 snapshot replay (`snapshotId`). |
