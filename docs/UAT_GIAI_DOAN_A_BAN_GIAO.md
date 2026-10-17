# UAT — GIAI ĐOẠN A: CHUẨN BỊ TÁCH MÔI TRƯỜNG (BÀN GIAO)

**Ngày:** 17/10/2026 · **Nhánh:** `chore/uat-isolation` · **Trạng thái:** ĐÃ CHUẨN BỊ XONG — CHỜ XÁC NHẬN ĐỂ SANG GIAI ĐOẠN B

> Giai đoạn A chỉ tạo **mã nguồn cấu hình, tài liệu và script an toàn trên nhánh riêng**.
> **CHƯA** tạo/sửa project cloud, **CHƯA** chạy migration, **CHƯA** seed/reset, **CHƯA** chỉnh Production,
> **CHƯA** push nhánh lên origin. Mọi bước thao tác cloud là hướng dẫn thủ công (mục 5).
> Bối cảnh/đề xuất gốc: `docs/DE_XUAT_MOI_TRUONG_UAT.md`.

> ⚠️ **CẬP NHẬT GIAI ĐOẠN B0 (18/10/2026) — một phần nội dung bên dưới đã được thay thế:**
> `uat:seed` thường **KHÔNG còn xoá dữ liệu** (tách riêng `uat:bootstrap` / `uat:seed` / `uat:reset`; reset cần
> `--yes` + `--confirm-ref <ref>`; dấu `uat_marker` được tạo trước mọi thao tác xoá). Storage đã bỏ fallback
> Production; denylist luôn chứa ref Production đã biết; mật khẩu DEMO không còn hardcode. Bàn giao mới nhất:
> `docs/UAT_GIAI_DOAN_B0_HARDEN.md`. Mọi thao tác cloud vẫn **CHƯA** thực hiện.

---

## 1. Nhánh và trạng thái Git

| Mục | Giá trị |
| --- | --- |
| Nhánh làm việc | `chore/uat-isolation` (tách từ `main` tại commit `dd6c5b4`) |
| Trạng thái | Commit chuẩn bị Giai đoạn A đã tạo **trên nhánh** (xem `git log chore/uat-isolation -1`) |
| Push origin | **CHƯA push** — cố ý |
| `main` / Production | Không thay đổi (vẫn `dd6c5b4` cho tới khi có lệnh) |

**Vì sao chưa push:** push nhánh sẽ khiến Vercel tạo **Preview Deployment ngay lập tức** — tức là
tạo tài nguyên cloud trước khi biến môi trường Preview được cấu hình tách khỏi Production.
Trình tự an toàn: **(1)** cấu hình env Preview (mục 5.3) → **(2)** người dùng xác nhận → **(3)** push.

---

## 2. Danh sách file đã chuẩn bị

| File | Loại | Mục đích |
| --- | --- | --- |
| `src/server/uat-safety.ts` | mới | Lõi logic guard: nhận diện project ref, che connection string, `evaluateUatGuard()`, `assertPreviewIsolation()` |
| `src/server/db.ts` | sửa 1 chỗ | Gọi `assertPreviewIsolation()` khi khởi tạo — **chỉ tác dụng trên Vercel Preview** (fail-closed) |
| `scripts/uat-guard.ts` | mới | Guard CLI + hàm dùng chung: `uat_marker`, `clearAllDemoTables()` (thứ tự an toàn khoá ngoại) |
| `scripts/uat-guard-selftest.ts` | mới | 20 test logic chống nhầm Production (thuần, không kết nối mạng) — **đã chạy: 20 PASS** |
| `scripts/uat-migrate.ts` | mới | `prisma migrate deploy` có guard; **mặc định dry-run**, cần `--apply`; không hỗ trợ `migrate reset` (cố ý) |
| `scripts/uat-seed.ts` | mới | Seed UAT idempotent: xoá trắng → nạp nền DEMO → định nghĩa giao ban → dấu DB → dữ liệu mô phỏng |
| `scripts/uat-reset.ts` | mới | Reset UAT: cần `--yes` + dấu `uat_marker` (Production không có bảng → luôn bị từ chối) |
| `.env.uat.example` | mới | Mẫu biến môi trường UAT (không chứa giá trị thật) |
| `.gitignore` | sửa | Thêm `.env.uat` (chặn commit credential UAT) |
| `package.json` | sửa | Thêm 5 lệnh `npm run uat:selftest / uat:guard / uat:migrate / uat:seed / uat:reset` |
| `docs/UAT_GIAI_DOAN_A_BAN_GIAO.md` | mới | Tài liệu này |
| `docs/DECISIONS.md` | sửa | ADR-013: chốt cơ chế fail-closed cho UAT/Preview |
| `docs/DE_XUAT_MOI_TRUONG_UAT.md` | sửa 1 dòng | Ghi chú trạng thái Giai đoạn A |
| `docs/HANDOVER_AND_TEST_GUIDE.md` | sửa | Bổ sung tài liệu mới vào danh mục |

**Đã kiểm chứng trước khi bàn giao (trên máy, không kết nối cloud):**

- `npm run uat:selftest` → **20 PASS / 0 FAIL**.
- `npm run typecheck` → sạch (phần `src` thay đổi biên dịch OK).
- Chạy guard/seed **không có env UAT** (máy đang có `.env` Production) → **TỪ CHỐI** trước khi mở kết nối.
- `uat:migrate` không cờ `--apply` → chỉ dry-run, in đích đã che, không thực thi.
- `uat:reset` thiếu `--yes` → từ chối trước khi kết nối.
- Chuỗi kết nối in ra luôn ở dạng `user:***@host` — không lộ mật khẩu.

---

## 3. Kiến trúc kết nối Production / UAT

```
                    ┌────────────────────────────--┐
                    │ Vercel: talung-cus-work      │
                    └──────────────┬───────────────┘
                                   │
        ┌──────────────────────────┴──────────────────────────┐
        ▼                                                     ▼
┌───────────────────────┐                          ┌───────────────────────────┐
│ PRODUCTION (giữ nguyên)│                          │ UAT (sẽ tạo — Giai đoạn B) │
│ branch main            │                          │ branch chore/uat-isolation │
│ env scope: Production  │                          │ env scope: Preview only    │
│ • Supabase ref prod    │                          │ • Supabase project #2      │
│   (ekswvjbpqblssxcdwagi)                          │   (ref mới, riêng)         │
│ • DATABASE_URL pooler  │                          │ • DATABASE_URL pooler 6543 │
│ • DIRECT_URL direct    │                          │ • DIRECT_URL direct 5432   │
│ • JWT_SECRET prod      │                          │ • JWT_SECRET MỚI (khác)    │
│ • Dữ liệu nghiệp vụ    │                          │ • 6 người DEMO + tài khoản │
│   thật (0 bản ghi)     │                          │   DEMO + số liệu mô phỏng  │
└───────────────────────┘                          └───────────────────────────┘
```

**4 lớp chốt chặn chống ghi nhầm Production (fail-closed — không xác định được là TỪ CHỐI):**

| Lớp | Cơ chế | Nơi thực thi |
| --- | --- | --- |
| 1 | `APP_ENV=uat` bắt buộc (không tin `NODE_ENV`/`VERCEL_ENV` để xác định DB an toàn) | `scripts/uat-guard.ts`, `src/server/uat-safety.ts` |
| 2 | Project ref trong `DATABASE_URL`/`DIRECT_URL` phải thuộc **allowlist** `UAT_DB_PROJECT_REFS` và **không** thuộc **denylist** `PRODUCTION_DB_PROJECT_REFS`; hai URL phải cùng project | như trên (kiểm tra tĩnh, không kết nối) |
| 3 | Dấu nhận diện **ở tầng DB**: bảng `uat_marker` giá trị `'uat'` do seed UAT tạo; reset từ chối nếu thiếu | `scripts/uat-seed.ts`, `scripts/uat-reset.ts` |
| 4 | Lớp runtime: trên Vercel Preview, app **từ chối khởi động** nếu không đạt kiểm tra tách môi trường | `assertPreviewIsolation()` trong `src/server/db.ts` (chỉ `VERCEL_ENV="preview"`; Production/local không bị ảnh hưởng) |

**Chi tiết đã kiểm chứng về nạp env:**

- `tsx` tự nạp `.env` khi chạy script ⇒ nếu vận hành chạy thiếu `--env-file=.env.uat`, tiến trình sẽ
  thấy credential Production của máy — **guard vẫn từ chối** (đã kiểm chứng thực tế).
- Khi chạy qua `npm run uat:*` (có `tsx --env-file=.env.uat`), giá trị `.env.uat` **thắng** `.env`.
- `.env.uat` phải lưu **UTF-8 không BOM** (bài học kiểm chứng: BOM làm dòng đầu không được nạp).

---

## 4. Biến môi trường cần thiết cho Preview (không kèm giá trị bí mật)

**Bắt buộc (scope Preview only):**

| Biến | Dùng ở đâu | Ghi chú |
| --- | --- | --- |
| `DATABASE_URL` | Runtime app (Prisma) | Pooler UAT `:6543` + `?pgbouncer=true&connection_limit=1` |
| `DIRECT_URL` | Prisma CLI (migrate) + script | Direct UAT `:5432` — phải **cùng project** với `DATABASE_URL` |
| `JWT_SECRET` | Ký/kiểm cookie đăng nhập | **Sinh mới, khác Production** |
| `APP_ENV` | Guard runtime/script | Giá trị `uat` |
| `UAT_DB_PROJECT_REFS` | Guard | Allowlist ref UAT (cách nhau dấu phẩy) |
| `PRODUCTION_DB_PROJECT_REFS` | Guard (khuyến nghị) | Denylist — mặc định điền ref Production hiện tại |

**Tùy chọn theo tính năng cần kiểm thử:**

| Nhóm | Biến | Ghi chú |
| --- | --- | --- |
| Hiển thị | `NEXT_PUBLIC_APP_TITLE` | Thêm "(UAT)" để phân biệt; không nhạy cảm |
| Tệp đính kèm | `STORAGE_DRIVER`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | Phải trỏ **bucket của project UAT**. ⚠ `src/server/storage.ts` có URL Supabase **Production hardcode làm mặc định** — thiếu biến này thì tệp có thể đi vào project Production (xem rủi ro mục 8) |
| Web push | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Không đặt ⇒ tính năng tự tắt |
| AI | `GOOGLE_GENERATIVE_AI_KEY` | Không đặt ⇒ tính năng tự tắt |
| R2 (nếu dùng) | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_DOMAIN` | Chỉ khi `STORAGE_DRIVER=r2` |

**Không còn được dùng trong mã nguồn** (đã kiểm chứng bằng grep — không cần đặt cho Preview):
`NEXT_PUBLIC_DEMO_MODE`, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN`, `NEXT_PUBLIC_ENABLE_DEMO_SWITCHER`.

**Quy tắc an toàn `NEXT_PUBLIC_*`:** chỉ chứa thông tin công khai được (title, URL Supabase, VAPID
public key). **Không** đặt mật khẩu DB, JWT secret, service role key, VAPID private key vào `NEXT_PUBLIC_*`.

**Biến hệ thống Vercel:** `VERCEL_ENV` do Vercel tự cấp — là mốc kích hoạt lớp runtime (không cần set).

---

## 5. Các bước NGƯỜI DÙNG cần thực hiện (thao tác thủ công)

> **Chưa thực hiện bất kỳ bước nào dưới đây.** Toàn bộ là hướng dẫn để thực hiện khi xác nhận.

### 5.1 Supabase — tạo project UAT

1. **Kiểm tra slot gói Free:** Supabase Dashboard → Organization → Usage/Settings.
   Gói Free = **2 project/tổ chức**; nếu tổ chức hiện tại đang dùng 1 (Production) → còn 1 slot.
   Nếu **hết slot**: dừng lại, báo để quyết định (tạo tổ chức Free mới **hoặc** nâng cấp — không tự nâng cấp, không phát sinh chi phí tự động).
2. **Tạo project mới:** name `talung-cus-work-uat`, region gần Việt Nam nhất (thường **Southeast Asia (Singapore)**). Đặt mật khẩu DB mạnh, lưu vào nơi quản lý bí mật (không vào git/chat).
3. Chờ provisioning → lấy **Reference ID** (Settings → General) và **connection strings** (Settings → Database):
   - Transaction pooler (port **6543**): dùng cho `DATABASE_URL` (thêm `?pgbouncer=true&connection_limit=1`).
   - Direct connection (port **5432**): dùng cho `DIRECT_URL`.
4. *(Tùy chọn — chỉ khi kiểm thử tệp đính kèm)* Settings → API: lấy Project URL + service role key của **project UAT**. Đây là bí mật server-side.
5. **Không** import dữ liệu thật, không dùng chung mật khẩu DB với Production.

### 5.2 Máy vận hành (local)

1. Sau khi nhánh được push (bước 5.3.1), `git fetch` + `git checkout chore/uat-isolation`.
2. Copy `.env.uat.example` → **`.env.uat`**, điền giá trị UAT, lưu **UTF-8 không BOM**.
3. Chạy `npm run uat:guard` → phải báo **ĐẠT**; đối chiếu ref in ra với Reference ID trên dashboard UAT.

### 5.3 Vercel — cấu hình Preview tách Production

> **Trình tự an toàn bắt buộc: (a) tạo env UAT trước → (b) push nhánh sau.**

1. *(Chưa làm bây giờ)* Push nhánh `chore/uat-isolation` lên origin → Vercel tự tạo Preview Deployment.
2. Settings → Environment Variables: tạo các biến mục 4 với **scope = Preview** (không tick Production/Development).
3. **Rà soát biến Production hiện có:** mở từng biến bí mật (DB/JWT), xem cột Environments —
   cảnh báo nếu biến Production đang áp "All Environments" (khi đó Preview trước đây từng nhận credential Production).
   *(Lớp runtime mới sẽ chặn trường hợp này — nhưng vẫn nên chỉnh scope cho đúng.)*
4. **Deployment Protection (khuyến nghị bật):** Settings → Deployment Protection → Vercel Authentication
   cho Preview — tránh công khai tài khoản DEMO / dữ liệu thử ra Internet.
5. **Không** chỉnh/xoá biến Production; **không** cấu hình migrate tự động trong build (hiện build chỉ có
   `prisma generate && next build` — giữ nguyên).
6. Sau khi lưu env, redeploy Preview để áp biến.

### 5.4 Chạy UAT lần đầu (sau khi env + push xong)

```bash
npm run uat:migrate            # dry-run: xem đích đã che
npm run uat:migrate -- --apply # áp migration lên Supabase UAT
npm run uat:seed               # nạp DEMO + tạo dấu uat_marker
npm run uat:guard -- --connect # (tùy chọn) kiểm tra DB identity + dấu
```

- Mở **Preview URL** → `/api/health` phải hiện commit + `db: up`; tiêu đề app có "(UAT)".
- Kiểm tra chéo trên Supabase UAT (SQL Editor): `select * from uat_marker;` → 1 dòng `('environment','uat')`;
  `people` = 6, `metric_definitions` = 49, `duty_rosters` = 18, `briefing_report_versions` = 1.

### 5.5 Về sau (mỗi ca kiểm thử)

```bash
npm run uat:reset -- --yes     # làm trắng UAT (giữ schema + dấu)
npm run uat:seed               # nạp lại dữ liệu mẫu
```

---

## 6. Checklist an toàn database (trước mọi thao tác ghi)

| # | Bước kiểm | Lệnh/hành động | Kỳ vọng |
| --- | --- | --- | --- |
| 1 | Xác định đúng project UAT | `npm run uat:guard` | "ĐẠT"; ref khớp Reference ID trên dashboard UAT |
| 2 | `DATABASE_URL` ≡ `DIRECT_URL` cùng project | (guard tự kiểm) | Nếu lệch → TỪ CHỐI |
| 3 | Không trùngProduction (chặn kép) | (guard + denylist) | ref Production → TỪ CHỐI |
| 4 | Dấu môi trường ở tầng DB | `select * from uat_marker;` (Supabase UAT) | 1 dòng `environment = uat` |
| 5 | Trước seed | `npm run uat:seed` | DB chưa dấu mà **đã có tài khoản** → TỪ CHỐI (không tự xoá) |
| 6 | Trước reset | `npm run uat:reset -- --yes` | Thiếu `--yes` hoặc thiếu dấu UAT → TỪ CHỐI |
| 7 | Lệnh bị cấm | — | Không bao giờ chạy `prisma migrate reset` / `prisma db push`; script UAT không hỗ trợ reset schema |
| 8 | Không lộ bí mật | — | Guard chỉ in chuỗi đã che; không dán connection string vào chat/issue/log |
| 9 | Sau mỗi ca UAT | mở Production `/api/health` + kiểm tra danh sách tài khoản | Không có tài khoản/bản ghi UAT DEMO nào xuất hiện trên Production |
| 10 | Đối chiếu độc lập | Supabase UAT: `select count(*) from accounts;` | Khớp với kỳ vọng seed (5 tài khoản) — xác nhận đúng DB |

---

## 7. Phương án test và reset

### 7.1 Seed / Reset chuẩn

- **Seed** idempotent: mỗi lần chạy = xoá trắng (thứ tự an toàn khoá ngoại) → nạp lại y hệt. Chạy lại nhiều lần không sinh dữ liệu trùng.
- **Dữ liệu DEMO sinh ra:** 6 người/tài khoản tiểu thuyết (mã `CB-001..006`), 5 nhóm nghiệp vụ + 48 hoạt động mẫu,
  biểu mẫu, kế hoạch/nhiệm vụ mẫu, **lịch trực 6 ngày**, **số liệu giao ban 11 chỉ tiêu × 7 ngày**,
  **2 mốc lũy kế** (1 CONFIRMED + 1 PROPOSED), 2 chỉ tiêu giao, 3 phân công nhập liệu, 3 mục nhận xét,
  **1 phiên bản báo cáo tuần**, **danh mục sản phẩm DEMO** (8 sản phẩm, mã `DM-SP-UAT-DEMO-V1`), 4 kết quả tháng.
  Mọi bản ghi ghi chú **"UAT DEMO"**. Không có tên/điểm/số liệu thật từ workbook.
- Cuối log seed in **giá trị lũy kế kỳ vọng** (tính bằng chính `computeMetricSummary`) để đối chiếu với UI.

### 7.2 Hai bài test bảo mật BẮT BUỘC

**A. Trùng tài khoản sau chuẩn hóa username**

Mục tiêu: (1) không tạo được hai tài khoản alias xung đột; (2) không nhận nhầm người sau khi thêm tài khoản mới;
(3) sai mật khẩu và khóa tài khoản vẫn hoạt động. **Không triển khai bản vá trong gói UAT này.**

Kịch bản (trên UAT, đăng nhập bằng tài khoản quản trị DEMO):

1. Tạo người DEMO `P1` + tài khoản `uat006` (mật khẩu mạnh).
2. Tạo người DEMO `P2` + tài khoản `uat06` → **ghi nhận hành vi hiện tại**
   (hiện chỉ chặn trùng **đúng chuỗi**; `uat06` ≠ `uat006` nên có thể tạo được — lỗ đã biết từ đợt 2).
3. Đăng nhập lần lượt `uat006`, `uat06` → mỗi người vào **đúng** tài khoản của mình (khớp chính xác được ưu tiên).
4. Đăng nhập `UAT006` / `UAT06` (biến thể hoa–thường) → ghi nhận: chọn đúng tài khoản tương ứng **hoặc** báo lỗi
   mơ hồ (không được "nhận nhầm người").
5. Sai mật khẩu 5 lần với `uat06` → tài khoản bị khóa; thử tiếp `UAT06`, `uat06 ` (khoảng trắng) → **vẫn bị khóa**
   (khóa dùng chung theo khóa chuẩn hóa).
6. Ghi biên bản: hành vi thực tế + tác động + khuyến nghị.

Phương án khắc phục đề xuất (chỉ nêu — chờ lệnh riêng): trước khi tạo tài khoản, sinh tập biến thể chuẩn hóa
của username mới và đối chiếu với tập biến thể của **tất cả** tài khoản hiện có (dùng chung hàm với login);
giao nhau → từ chối kèm gợi ý. Kèm test đơn vị + test luồng tạo tài khoản. Không mở rộng thêm quy tắc chuẩn hóa.

**B. SYSTEM_ADMIN xác nhận số liệu nghiệp vụ**

Nguyên tắc: **quản trị kỹ thuật không mặc nhiên có thẩm quyền xác nhận số liệu thuế/kết quả nghiệp vụ** —
phải kiểm tra ở **Backend/API**, không chỉ ẩn thao tác trên UI.

Kịch bản (tài khoản `admin` DEMO — SYSTEM_ADMIN — có sẵn từ seed):

1. Đăng nhập `admin`; lấy 1 bản ghi số liệu giao ban DEMO (từ UI hoặc `GET /api/metrics/entries`).
2. Gọi thẳng API: `PATCH /api/metrics/entries` với body `{ "id": "<id bản ghi>", "action": "confirm" }`.
3. **Ghi nhận hiện trạng:** quyền xác nhận đang suy ra từ `isMetricsAdmin` = `UNIT_LEADER` **hoặc** quyền
   `system.config` → SYSTEM_ADMIN **hiện có thể** xác nhận/nhập số liệu (điểm tiềm ẩn đã biết; Production
   hiện **chưa có** tài khoản SYSTEM_ADMIN nào nên chưa ảnh hưởng thực tế).
4. Kiểm tra thêm các đường ghi khác: `POST /api/metrics/entries` (nhập số), `POST/DELETE /api/metrics/report`
   (phiên bản báo cáo), `POST /api/metrics/admin` (cấu hình chỉ tiêu/mốc).
5. Kỳ vọng **sau khi vá:** HTTP 403 với thông điệp rõ — theo tiền lệ
   `/api/monthly-results` ("Quản trị kỹ thuật không được ghi kết quả nghiệp vụ").

Phương án khắc phục đề xuất (chọn 1, chờ lệnh riêng):

- **Ưu tiên:** tách quyền nghiệp vụ riêng `metrics.admin` / `metrics.confirm` — chỉ vai trò được cấp mới
  nhập/xác nhận; SYSTEM_ADMIN giữ `system.config` cho cấu hình hệ thống, **không** tự động thuộc nhóm xác nhận.
- Hoặc: loại SYSTEM_ADMIN khỏi `isMetricsAdmin` (nhanh nhưng kém linh hoạt hơn).
- Kèm test API-level: SYSTEM_ADMIN → 403; trưởng đơn vị → 200; cán bộ không phân công → 403.

### 7.3 Checklist 14 điểm nghiệm thu UAT

| # | Điểm kiểm | Cách kiểm (trên UAT) | Kỳ vọng |
| --- | --- | --- | --- |
| 1 | Preview kết nối Supabase UAT | `/api/health` + mở 1 trang có dữ liệu | DB up; dữ liệu đúng bộ seed |
| 2 | Preview KHÔNG kết nối Production | Trên Supabase Production: không xuất hiện dữ liệu mới; trên UAT: thấy dữ liệu UAT | Không có chéo |
| 3 | Migration chỉ chạy trên UAT | `npm run uat:migrate -- --apply` (log in đích đã che) | `_prisma_migrations` đầy đủ trên UAT; Production không đổi |
| 4 | Seed không tạo dữ liệu trùng | Chạy `npm run uat:seed` 2 lần; đếm `accounts`, `task` | Số lượng như nhau |
| 5 | Đăng nhập tài khoản thử | Đăng nhập lần lượt 5 tài khoản DEMO | Vào đúng vai trò, trang chủ đúng quyền |
| 6 | Phân quyền từng vai trò | Leader / trưởng bộ phận / 2 công chức / admin thử các màn hình | Đúng ma trận quyền; hệ thống chặn tại API |
| 7 | Gửi duyệt nhiều lần không tạo Task trùng | Gửi duyệt lặp (báo cáo/kế hoạch) 2–3 lần | Không sinh bản ghi trùng |
| 8 | Công chức nhập số liệu giao ban theo quyền | `canbo_a` nhập chỉ tiêu nhóm Kim ngạch (được phân công) và nhóm khác (không phân công) | Được/không được đúng phân công |
| 9 | Lũy kế từ dữ liệu mô phỏng tính đúng | So UI trang Tổng quan với **giá trị kỳ vọng in cuối log seed**; đối chiếu riêng `XNK_TK` (mốc CONFIRMED 100 + bản ghi sau ngày mốc) và `THU_NSNN` (mốc **PROPOSED** 5 tỷ **không** được cộng) | Khớp |
| 10 | Báo cáo Word giữ snapshot sau khi sửa dữ liệu nguồn | Tải Word của phiên bản v1 (seed sẵn) → sửa số liệu giao ban 1 ngày → tải lại bản đã chốt | Nội dung KHÔNG đổi |
| 11 | Phân ca trực & ghi nhận công việc không đổi Production | Tạo/sửa lịch trực, ghi nhận công việc trên UAT | Chỉ UAT thay đổi |
| 12 | Reset UAT an toàn + seed lại được | `npm run uat:reset -- --yes` → `npm run uat:seed` | Trắng rồi nạp lại OK |
| 13 | Production không phát sinh do UAT | Đăng nhập Production: danh sách tài khoản vẫn 20, 0 bản ghi nghiệp vụ | Không đổi |
| 14 | Không rò rỉ biến môi trường / thông tin đăng nhập | Kiểm tra trang đăng nhập không hiện tài khoản/mật khẩu DEMO; không có secret trong `NEXT_PUBLIC_*` | Sạch |

**Đặc biệt:** chạy kèm bài test A (tạo tài khoản alias xung đột) và bài test B (SYSTEM_ADMIN xác nhận số liệu
trái thẩm quyền) trước khi mở rộng UAT cho người dùng.

---

## 8. Rủi ro và điểm cần xác nhận

| # | Vấn đề | Mức | Đề xuất/trạng thái |
| --- | --- | --- | --- |
| 1 | Push nhánh = tạo Preview Deployment ngay | Cao nếu làm sai thứ tự | Luôn: tạo env Preview **trước** → xác nhận → push sau |
| 2 | Preview có thể công khai (tài khoản DEMO + mật khẩu mặc định theo seed) | Cao | Bật **Vercel Authentication** cho Preview (5.3.4); đổi mật khẩu DEMO ngay sau khi tạo môi trường nếu không bật |
| 3 | `storage.ts` có URL Supabase **Production hardcode** làm mặc định | Trung bình | Hoặc đặt biến storage trỏ UAT, hoặc chưa kiểm thử tệp ở đợt đầu — **cần chọn** |
| 4 | Supabase Free: ~7 ngày không dùng bị pause; quota 500MB | Thấp | UAT nhàn rỗi lâu → cần "đánh thức" (khởi động lại) trước ca test; dung lượng dư |
| 5 | Chạy script UAT không đúng npm scripts (thiếu `--env-file`) | Thấp | Guard chặn (đã kiểm chứng); kỷ luật dùng `npm run uat:*` |
| 6 | `.env.uat` dính BOM (Windows PowerShell 5.1) | Thấp | Lưu UTF-8 **no-BOM** (đã ghi chú trong file mẫu) |
| 7 | Danh mục sản phẩm: DEMO hay QĐ1277 thật? | Cần chốt | Mặc định seed = danh mục **DEMO** (đủ để test chức năng). Muốn chính xác mã/số → chạy thêm `import-product-catalog.ts --file <xlsx>` (chỉ ghi vào UAT) — **cần xác nhận** |
| 8 | Hai điểm sửa bảo mật (test A/B) chưa được code | Cần chốt | Chỉ thiết kế test + đề xuất; **chờ lệnh riêng** mới triển khai |
| 9 | Region Supabase UAT | Thấp | Đề xuất Singapore (ap-southeast-1); nếu UI gợi ý khác, chọn gần VN nhất |
| 10 | Danh sách người được truy cập UAT | Cần chốt | Ai giữ quyền Supabase UAT + Vercel Preview |
| 11 | Commit tài liệu vẫn auto-deploy Production | Thấp | Chấp nhận (không đổi runtime); nếu muốn "docs-only skip" → cần cấu hình Vercel riêng (việc khác) |
| 12 | Lớp runtime Preview làm **build Preview fail** nếu thiếu env | Thấp (cố ý) | Đúng chính sách fail-closed: mọi Preview không xác định được UAT sẽ dừng, kể cả nhánh tính năng sau này |

---

## 9. Điểm dừng

Đã hoàn thành **Giai đoạn A** đúng phạm vi cho phép: chỉ mã nguồn cấu hình + tài liệu + script an toàn trên
nhánh riêng. **Chưa** tạo/sửa tài nguyên cloud, **chưa** migrate, **chưa** seed/reset, **chưa** chỉnh
Production, **chưa** push.

Chờ xác nhận của người dùng cho Giai đoạn B (tạo Supabase UAT + cấu hình Vercel + push + migrate + seed +
chạy checklist) và các điểm cần chốt ở mục 8.
