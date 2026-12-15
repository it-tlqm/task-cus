# BÀN GIAO DỰ ÁN `task-cus` CHO T3 CODES — 15/12/2026

> Tài liệu bàn giao tổng thể: trạng thái, quyền truy cập, kiến trúc, vận hành, nợ kỹ thuật và checklist bàn giao.
> **Không chứa mật khẩu/khóa bí mật.** Các giá trị bí mật bàn giao qua trình quản lý mật khẩu hoặc bằng cách mời vào tổ chức Vercel/Supabase/GitHub.

---

## 1. TÓM TẮT DỰ ÁN

| Hạng mục | Thông tin |
| --- | --- |
| Tên dự án | Hệ thống Quản lý Kế hoạch & Công việc — Hải quan cửa khẩu Quốc tế Tà Lùng |
| Mã nguồn | `talung-cus-work` |
| Production | <https://task-cus.vercel.app> |
| Git remote | `git@github.com-company:it-tlqm/task-cus.git` (GitHub org `it-tlqm`) |
| Vercel | Team `tlqm` — project `task-cus` (`prj_02zeMUKbgcnNVvrnxwc2KN8Yb1vk`) |
| Supabase | Project `ekswvjbpqblssxcdwagi` (`task-cus`), region `ap-northeast-1` |
| Stack | Next.js 15.5 (App Router) · React 19 · TypeScript · Prisma 6 · PostgreSQL (Supabase) · Tailwind CSS |
| Node runtime | Vercel dùng Node 24.x; local Node 20+ (khuyến nghị 24) + pnpm |
| Ngày bàn giao dự kiến | 15/12/2026 |
| Bên nhận | T3 Codes |
| Bên giao | Nhóm phát triển hiện tại (Hải quan Tà Lùng / đơn vị phát triển) |

### Tài liệu nên đọc theo thứ tự

1. **Tài liệu này** — bàn giao tổng thể.
2. [`PROJECT_CONTEXT.md`](../PROJECT_CONTEXT.md) — ngữ cảnh, PRD, blueprint (bản gốc, khá dài).
3. [`docs/INDEX.md`](INDEX.md) — mục lục toàn bộ tài liệu.
4. [`docs/HUONG_DAN_VAN_HANH_HAI_QUAN.md`](HUONG_DAN_VAN_HANH_HAI_QUAN.md) — sổ tay vận hành cho Chi cục.
5. [`docs/USER_GUIDE_LEADER.md`](USER_GUIDE_LEADER.md), [`docs/USER_GUIDE_OFFICER.md`](USER_GUIDE_OFFICER.md) — hướng dẫn theo vai trò.
6. [`docs/DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md) — lưu ý: phần Docker/Nginx là phương án on-prem dự phòng; bản đang chạy là Vercel + Supabase.
7. [`docs/BACKUP_PITR_RUNBOOK.md`](BACKUP_PITR_RUNBOOK.md) — sao lưu/phục hồi.
8. [`scripts/README.md`](../scripts/README.md) — mục lục script vận hành & kiểm thử.
9. [`docs/DECISIONS.md`](DECISIONS.md) — các quyết định kiến trúc (ADR).

---

## 2. TRẠNG THÁI HIỆN TẠI (15/12/2026)

### 2.1. Hạ tầng Production

- `GET /api/health` → `status: ok`, `db: up`.
- Deploy gần nhất: `dpl_F5hyAQgnHx28BP1WBnY24buHVvHD` (21/11/2026).
- Không có lỗi hệ thống đang mở.

### 2.2. Mức độ sử dụng

Hệ thống gần như **dừng sử dụng từ 10–15/11/2026**:

| Hoạt động | Lần cuối |
| --- | --- |
| Nhập số liệu giao ban | 10/11/2026 (Bế Hoài Châu) |
| Cập nhật nhiệm vụ | 03/11/2026 |
| Cập nhật đầu việc | 30/10/2026 |
| Kết quả tháng | 03/11/2026 |
| Đăng nhập | 15/11/2026 (chỉ tài khoản CNTT) |

- 38 tài khoản ACTIVE; 29 từng đăng nhập (từ 01/10); 9 chưa đăng nhập lần nào (chủ yếu HĐLĐ / không có phân công số liệu).
- 6 người từng lưu số liệu; 4 người nhập thường xuyên.
- Nguyên nhân dừng: tổ chức/quy trình nhiều hơn kỹ thuật (chưa bắt buộc dùng, lãnh đạo chưa dùng đầu ra, nhập liệu chưa khớp thói quen Excel).
- Kế hoạch khôi phục sử dụng: [`docs/KE_HOACH_KHOI_PHUC_SU_DUNG_2026-11.md`](KE_HOACH_KHOI_PHUC_SU_DUNG_2026-11.md)
- Phiếu khảo sát: [`docs/KHAO_SAT_SU_DUNG_HE_THONG.md`](KHAO_SAT_SU_DUNG_HE_THONG.md)

### 2.3. ⚠️ CẢNH BÁO BẮT BUỘC XỬ LÝ TRƯỚC KHI BÀN GIAO

1. **72 commit trên nhánh `release/metrics-dual-input` CHƯA được push lên `origin`.**
   - `origin/release/metrics-dual-input` đang dừng ở `7a5cc73` (31/10/2026).
   - Bản local `D:\thanhnx\OpenCode\talung-integration` có `30aae15` (21/11/2026) — chính là mã đang chạy Production.
   - Nếu bàn giao theo Git mà chưa push, T3 Codes sẽ **thiếu toàn bộ 72 commit** (gồm sửa lỗi KQ tháng, nhập bù, lịch sử nhập, ghi nhớ kiểu nhập…).
   - **Việc phải làm:** `git push origin release/metrics-dual-input` (và thống nhất merge vào `main`).
2. **Nhánh `main` đã cũ:** dừng ở `4c7eb52` (23/10/2026), **chậm 421 commit** so với `release/metrics-dual-input`.
   - Cần thống nhất: merge `release/metrics-dual-input` → `main` rồi bàn giao `main`, hoặc bàn giao nguyên trạng nhánh release và ghi rõ trong biên bản.
3. **Production đang deploy bằng Vercel CLI từ local** (`vc --prod`), không thấy cấu hình Git auto-deploy. Cần bàn giao cách deploy:
   - Hoặc T3 Codes được thêm vào Vercel team `tlqm` và deploy từ máy có quyền;
   - Hoặc chuyển hẳn project sang tài khoản/team của T3 Codes.
4. **Chưa có bản sao lưu mới gần đây xác nhận được:** PITR Supabase đang tắt, provider không có physical backup. Chạy `scripts/backup-production.ps1` trước khi bàn giao và lưu ở nơi ngoài máy hiện tại.

---

## 3. QUYỀN TRUY CẬP CẦN BÀN GIAO

| Tài nguyên | Hiện do | Việc cần làm khi bàn giao | Ghi chú |
| --- | --- | --- | --- |
| GitHub repo | Org `it-tlqm`, repo `task-cus` (SSH alias `github.com-company`) | Thêm T3 Codes làm collaborator/member org, hoặc transfer repo sang org của T3 Codes | Push 72 commit trước |
| Vercel | Team `tlqm` (`team_3joO9XtWXm0BaAdF5kohDo3H`), project `task-cus` | Mời T3 Codes vào team (role Member/Developer) hoặc transfer project | Chứa toàn bộ biến môi trường Production |
| Supabase | Project `ekswvjbpqblssxcdwagi` | Mời T3 Codes vào org/project (Owner hoặc Developer) hoặc transfer project | Gồm DB + Storage buckets |
| Domain | `task-cus.vercel.app` (subdomain Vercel) | Tự đi kèm project khi transfer/invite | Không có domain riêng |
| Biến môi trường | Vercel Production env | Mời vào team là đọc/ấy được; hoặc chuyển qua password manager | Danh sách mục 4 |
| Google AI key | `GOOGLE_GENERATIVE_AI_KEY` | Chuyển qua kênh bảo mật; cân nhắc cấp key mới cho T3 Codes | Bỏ trống thì nút AI tự ẩn, hệ thống vẫn chạy |
| Web Push (VAPID) | Cặp khóa VAPID Production | Chuyển qua kênh bảo mật | Đổi khóa sẽ làm subscription cũ mất hiệu lực |
| Local secrets | File `.env.local` trên máy này (không nằm trong Git) | **Không gửi qua chat/email**; dùng `vc env pull` sau khi được mời vào team hoặc password manager | Có `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`… |
| Wrapper `vc` / `sbc` | Token bảo vệ DPAPI trên máy này, tài khoản công ty | T3 Codes tự đăng nhập tài khoản của họ sau khi được mời | Không bàn giao token |

### 3.1. Tài khoản nên xử lý khi bàn giao xong

- Đổi/rotate (tạo mới rồi cập nhật Vercel):
  - `JWT_SECRET` — lưu ý: đổi sẽ buộc mọi người đăng nhập lại (chấp nhận được).
  - `CRON_SECRET` — cập nhật đồng bộ với lịch cron Vercel (header `Authorization: Bearer <CRON_SECRET>`).
  - `SUPABASE_SECRET_KEY` (service role) — nếu database password/keys bị lộ trước đó.
  - `GOOGLE_GENERATIVE_AI_KEY` — cấp key riêng cho T3 Codes.
- Tài khoản `admin.tk` / `cccntt` / `cbadmin01` trong hệ thống: xác nhận lại ai giữ quyền SYSTEM_ADMIN sau bàn giao.
- Tài khoản Vercel/Supabase/GitHub của người bàn giao: gỡ quyền nếu không còn phụ trách.

---

## 4. BIẾN MÔI TRƯỜNG

### 4.1. Production (Vercel `tlqm/task-cus`)

Danh sách tên biến (giá trị đọc từ Vercel Dashboard hoặc `vc env ls`):

| Nhóm | Biến |
| --- | --- |
| Database | `DATABASE_URL`, `DIRECT_URL` (Supabase Postgres; app kết nối role `postgres`, bypass RLS) |
| Auth | `JWT_SECRET` |
| Hiển thị | `NEXT_PUBLIC_APP_TITLE`, `NEXT_PUBLIC_DEMO_MODE`, `NEXT_PUBLIC_ENABLE_DEMO_SWITCHER`, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` |
| Supabase/Storage | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `STORAGE_DRIVER`, `SUPABASE_STORAGE_BUCKET` (`task-attachments`), `SUPABASE_STORAGE_PRIVATE`, `SUPABASE_EVIDENCE_BUCKET` (`work-evidence`), `WORK_EVIDENCE_MAX_MB` |
| AI | `GOOGLE_GENERATIVE_AI_KEY` (tùy chọn) |
| Push | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |
| Cron | `CRON_SECRET` |
| Feature flag | `V3_YC10_QUALITY` (mặc định `false`) |
| Khác | `V3_YC11_PRECHECK` (mặc định `false`, hiện không thấy đặt trên Vercel) |

### 4.2. Local dev

Sao chép `.env.example` → `.env.local` (hoặc `vc env pull`). Các biến tối thiểu:
`DATABASE_URL`, `DIRECT_URL` (nếu dùng Supabase), `JWT_SECRET`, `NEXT_PUBLIC_APP_URL`/`NEXTAUTH_URL`,
`STORAGE_DRIVER=local`, `LOCAL_STORAGE_DIR`, `WORK_EVIDENCE_MAX_MB`.

Local DB hiện dùng: `talung_v3_integration` (PostgreSQL local). Tài khoản test local:
`demold01/demo123` (UNIT_LEADER), `democb01/LocalTest@2026`.

Lệnh chạy local:

```powershell
pnpm install
pnpm prisma:generate
pnpm dev          # http://localhost:3000
pnpm build        # prisma generate && next build
pnpm start
pnpm typecheck
```

> **Quy ước CSDL đặc biệt:** Production **không dùng `prisma migrate deploy`**. Thay đổi schema được áp bằng các script idempotent `scripts/apply-*-ddl.ts` (xem `scripts/README.md` mục 2). Khi thêm cột/bảng phải cập nhật cả `prisma/schema.prisma` và script DDL tương ứng. Không chạy `pnpm seed` trên Production (script này xoá dữ liệu demo).

---

## 5. KIẾN TRÚC & CẤU TRÚC MÃ NGUỒN

### 5.1. Sơ đồ tổng quát

- **Next.js 15 App Router** — UI và API route chung repo.
- **PostgreSQL trên Supabase** — Prisma ORM, ~100 model.
- **Supabase Storage** — 2 bucket: `task-attachments` (đính kèm nhiệm vụ, private) và `work-evidence` (minh chứng công việc).
- **Vercel** — hosting + cron (`vercel.json`):
  - `/api/cron/reminders` lúc `09:30 UTC` = **16:30 giờ Việt Nam hằng ngày**.
  - `/api/cron/monthly-sync` lúc `17:00 UTC ngày 1` = **00:00 ngày 2 hằng tháng giờ VN**.
  - Cả hai bảo vệ bằng `CRON_SECRET`.
- **Không có worker/queue riêng** — mọi thứ chạy serverless trên Vercel.

### 5.2. Thư mục chính

| Đường dẫn | Nội dung |
| --- | --- |
| `src/app/api/**` | ~42 nhóm API route: auth, tasks, plans, personal-work-items, monthly-results, monthly-export, evaluation-export, metrics, attendance, rosters, leaves, approvals, reports, admin, cron… |
| `src/app/**` | Trang UI: `dashboard`, `tasks`, `my-work`, `plans`, `approvals`, `reports`, `monthly-results`, `giao-ban/nhap`, `giao-ban/cau-hinh`, `admin/*`, `v5/*`… |
| `src/server/**` | Business logic: `metrics.ts`, `metric-entry-normalize.ts`, `monthly-results-sync.ts`, `approval-case.ts`, `storage.ts`, `audit.ts`, `auth.ts`, `guard.ts`… |
| `src/lib/**` | Helper dùng chung: `metric-entry-period.ts`, `metric-input-mode.ts`… |
| `src/components/**` | Component UI (gồm `components/metrics/*`). |
| `prisma/schema.prisma` | Schema ~100 model. |
| `scripts/` | Script vận hành, DDL, seed, kiểm thử (xem `scripts/README.md`). |
| `docs/` | Tài liệu dự án (xem `docs/INDEX.md`). |
| `supabase/` | Metadata CLI liên kết project (không chứa secret trong Git). |
| `nginx/`, `Dockerfile`, `docker-compose.prod.yml` | Phương án triển khai on-prem dự phòng (chưa dùng ở Production). |

### 5.3. Các nhóm chức năng đã hoàn thiện gần đây

- **Giao ban số liệu**:
  - Nhập mặc định **Lũy kế**, có nút chuyển **Phát sinh**; gợi ý chuyển khi nhập lũy kế nhỏ hơn mốc đầu kỳ (lưu đồng thời bằng một nút).
  - Ghi nhớ kiểu nhập người dùng đã chọn qua `localStorage` (`giao-ban:input-mode`); người mới vẫn mặc định Lũy kế.
  - **Nhập bù không giới hạn ngày**: `allow_backdate_days = -1` cho 50/50 chỉ tiêu active trên Production.
  - Lịch sử nhập số liệu: API `/api/metrics/entry-history` + modal “Lịch sử nhập”.
  - Audit `METRIC_ENTRIES_SAVED` / `METRIC_ENTRIES_REJECTED` (hiển thị trạng thái **BLOCKED** trong Nhật ký hệ thống).
  - Quy tắc DEMO → REAL: người thật nhập số thật sẽ chuyển bản ghi DEMO thành REAL; bỏ mốc DEMO khi cộng REAL; chặn phát sinh âm; xoá DEMO đúng chỉ tiêu/phân loại khi lưu số thật.
  - Trang nhập hiển thị banner vàng + badge “Khóa ngày” + nút “Về hôm nay”; lưu thất bại hiện banner đỏ cố định; lỗi validation/lũy kế < mốc/khóa ngày được ghi audit lý do cụ thể.
  - Chỉ tiêu giao nhập được theo tháng và loại khác (`BTC`, `UBND`, `KH_THANG`, `KHAC`).
  - Kỳ nhập của `TV_TK` và `TV_CHO` đã chuyển sang **Ngày**; giữ nguyên dữ liệu cũ.
- **Công việc & KQ tháng**:
  - Phần việc phối hợp chỉ vào KQ tháng sau khi **ACCEPTED**; bị trả lại tự gỡ.
  - Nghiệm thu tự xác nhận đầu việc `SUBMITTED`, nhắc đầu việc `DRAFT`, audit `WORK_ITEM_AUTO_CONFIRM`.
  - Liên kết kế hoạch: tự tạo `PlanTaskLink` và `Task.workItemId` khi giao việc từ đầu việc.
  - Ẩn ô SL giao/hoàn thành khi việc không có nguồn TX/QĐ1277; thêm mục “Nguồn công việc” trong “Chỉnh sửa chỉ đạo” (audit `TASK_SOURCE_UPDATE`).
  - Giao việc tự đổi “Đơn vị chủ trì” theo người chủ trì; việc tự tạo lấy đơn vị hiện tại của người chủ trì.
  - Nút **Đồng bộ KQ tháng** + audit `MONTHLY_RESULTS_SYNC` + hiển thị lần cuối.
  - Đã sửa lỗi P2002 khi đồng bộ KQ tháng qua tháng (unique `(person_id, work_item_id)` toàn cục — tìm bản ghi cũ trên mọi tháng, bắt P2002 khi chạy đồng thời).
- **Chấm công**: khóa kỳ theo cấu hình `attendance.lockPastMonths` (mặc định `false`), chặn GET/POST tháng cũ, banner read-only.
- **Phân quyền**: ma trận quyền vai trò sửa được: `PATCH /api/admin/permissions` (chỉ SYSTEM_ADMIN, audit `ROLE_PERMISSION_UPDATE`).
- **Nhắc việc tự động**: cron 16:30 VN; **đồng bộ KQ tháng tự động**: 00:00 ngày 02.
- **Xuất biểu mẫu**: Excel 01A/01B/02A/02B, 2C/2D/2E, Công văn; Bảng 1 + 01A; sheet “Lịch công tác” cho Mẫu A/B.
- **Sao lưu**: `scripts/backup-production.ps1` (schema + data + SHA-256 + retention); `docs/BACKUP_PITR_RUNBOOK.md`.
- **Bảo mật DB**: đã bật RLS 89 bảng public, thu hồi toàn quyền `anon`/`authenticated`, chặn default privileges; app dùng role `postgres` bypass RLS và phân quyền ở tầng API.

---

## 6. QUY TRÌNH VẬN HÀNH (RUNBOOK)

### 6.1. Deploy Production

Hiện tại (theo cách đội cũ làm):

```powershell
# Trong D:\thanhnx\OpenCode\talung-integration
pnpm typecheck
pnpm build
vc --prod --yes --scope tlqm
# Kiểm tra
vc curl https://task-cus.vercel.app/api/health --scope tlqm
# hoặc: Invoke-WebRequest https://task-cus.vercel.app/api/health
```

- Health trả `deploymentId` để đối chiếu bản vừa deploy.
- **Lưu ý:** phải `git push` trước/sau khi deploy để mã nguồn trên Git khớp Production. T3 Codes nên chốt quy trình mới: push nhánh → Preview → Production, tránh deploy trực tiếp từ máy cá nhân.
- Rollback: Vercel Dashboard → Deployments → chọn bản tốt trước đó → **Promote to Production** (hoặc `vercel rollback`).

### 6.2. CSDL / DDL

- Không chạy `prisma migrate deploy` trên Production.
- Script DDL idempotent: `pnpm exec tsx scripts/apply-<tên>-ddl.ts` (xem `scripts/README.md`).
- Trước thay đổi schema lớn: chạy backup.
- Script nguy hiểm: `scripts/reset-business-data.ts`, `prisma/seed.ts` — **không chạy trên Production**.

### 6.3. Sao lưu / phục hồi

```powershell
# Cần đăng nhập sbc (tài khoản công ty có quyền project)
powershell -ExecutionPolicy Bypass -File scripts\backup-production.ps1
# Mặc định: D:\talung-backups\production (schema + data + sha256), giữ 30 ngày
```

- Chi tiết: [`docs/BACKUP_PITR_RUNBOOK.md`](BACKUP_PITR_RUNBOOK.md).
- Hiện trạng Supabase: `walg_enabled: true`, **`pitr_enabled: false`**, physical backups trống → chỉ có backup logical thủ công.
- Bật PITR là add-on trả phí của Supabase, cần lãnh đạo quyết định chi phí (chưa bật).

### 6.4. Cron & thông báo

- `vercel.json` khai báo 2 cron:
  - `/api/cron/reminders` — `30 9 * * *` (16:30 VN hằng ngày).
  - `/api/cron/monthly-sync` — `0 17 1 * *` (00:00 ngày 2 hằng tháng VN).
- Gọi thủ công cần header `Authorization: Bearer $CRON_SECRET`.
- Web Push dùng VAPID; đổi khóa VAPID sẽ mất subscription hiện có.

### 6.5. Kiểm tra sức khỏe & giám sát

- `GET /api/health` — kiểm tra DB + `deploymentId`.
- **Nhật ký hệ thống** (`/admin/audit`) — audit event đầy đủ, gồm lần lưu số liệu bị từ chối (`BLOCKED`).
- Vercel Dashboard → Logs / Observability.
- Chưa tích hợp Sentry/uptime monitoring bên ngoài.

### 6.6. Tài khoản Production

- Không ghi mật khẩu vào tài liệu. Danh sách tài khoản thật do Chi cục quản lý; tài khoản SYSTEM_ADMIN hiện có: `admin.tk` (Quản trị hệ thống — kỹ thuật), `cccntt` (CNTT), `cbadmin01` (Quản trị nghiệp vụ).
- Chức năng quản trị người dùng: `/admin/*` (Tổ chức, Phân quyền, Danh mục & sản phẩm, Biểu mẫu, Phản hồi, Giám sát, Nhật ký hệ thống, Cấu hình hệ thống).
- Đăng nhập sai quá 10 lần/10 phút sẽ khóa 10 phút (theo tài liệu bàn giao cũ).

---

## 7. NHỮNG ĐIỂM CẦN LƯU Ý / QUYẾT ĐỊNH ĐANG CHỜ

| # | Vấn đề | Trạng thái | Ghi chú cho T3 Codes |
| --- | --- | --- | --- |
| 1 | 72 commit local chưa push + `main` cũ 421 commit | **Chưa xử lý** | Bắt buộc push/merge trước khi bàn giao |
| 2 | Nhập bù không giới hạn ngày | Đã chốt | `allow_backdate_days = -1` toàn bộ 50 chỉ tiêu active Production |
| 3 | Số `TV_TK` ngày 01/11 = 166 (tuần 44) đang tính vào tháng 11 → tháng 11 = 182 | **Chờ chốt** | Giữ trong tháng 11 (182) hay chuyển thành mốc lũy kế năm 31/10 (tháng 11 = 16, tuần 44 trống) |
| 4 | Dọn 20 baseline + 10 chỉ tiêu kế hoạch DEMO | **Chờ quyết định** | Người thật nhập số thật sẽ tự chuyển REAL; phần DEMO còn lại chưa dọn |
| 5 | 9 nhiệm vụ cũ thiếu ngày/SL hoàn thành | **Chờ quyết định** | Bổ sung hay bỏ qua |
| 6 | Việc phát sinh không có đầu việc kế hoạch | **Theo dõi sau** | Được coi là KQ chính thức nhưng chưa làm ngay |
| 7 | PITR Supabase | **Chưa bật** | Add-on trả phí; cần quyết định ngân sách |
| 8 | Sử dụng hệ thống giảm mạnh từ 10/11 | Đã phân tích | Xem kế hoạch khôi phục sử dụng trong `docs/` |
| 9 | 9 tài khoản chưa đăng nhập lần nào | Đang mở | Chủ yếu HĐLĐ / không phân công số liệu; không chặn hệ thống |
| 10 | 8 cán bộ chưa gán đơn vị | Chưa cần | Người dùng đã xác nhận chưa làm giai đoạn này |
| 11 | Phân quyền dữ liệu Giao ban/Báo cáo theo đơn vị | Chưa cần | Ưu tiên sau |
| 12 | Chặn tài khoản CNTT sửa chấm công | Chưa cần | Ưu tiên sau |
| 13 | KQ tháng bắt đầu từ tháng 11/2026 | Đã chốt | Không chạy bù tháng 10 |
| 14 | Nhiệm vụ hạn tháng 10 hoàn thành tháng 11 | Đang theo quy tắc | Giữ ở KQ tháng 10 để tránh đếm trùng; nếu muốn chuyển sang tháng 11 phải chốt lại |
| 15 | Rủi ro bảo mật giấy tờ | Đã xử lý | RLS 89 bảng bật; `anon`/`authenticated` thu hồi quyền; app enforce auth/RBAC phía server |

### 7.1. Nợ kỹ thuật / cải tiến đề xuất

- **UX nhập liệu**: cân nhắc mặc định **Phát sinh** cho chỉ tiêu nhập theo ngày, nút “Nhập nhanh” chỉ hiện chỉ tiêu của tôi, nhắc nhập số vào thứ Sáu (xem `docs/KE_HOACH_KHOI_PHUC_SU_DUNG_2026-11.md` mục 6).
- **Rủi ro schema drift**: vì dùng `scripts/apply-*-ddl.ts` thủ công, cần kiểm tra `scripts/check-migrations.ts` và rà soát `prisma/schema.prisma` khớp DB Production trước khi thêm tính năng.
- **Sao lưu tự động**: chưa có cron backup tự động (script chạy tay). Nên đặt lịch hoặc bật PITR.
- **Domain/hạ tầng**: đang dùng domain `*.vercel.app`; nếu Chi cục yêu cầu tên miền riêng hoặc on-prem thì cần dự án mới (Docker/Nginx đã có sẵn trong repo nhưng chưa dùng).
- **Dữ liệu file nguồn Hải quan**: các thư mục như `Dữ liệu-file-hai-quan-gui/`, `Dữ liệu.zip` chỉ lưu cục bộ (gitignore), **không có trong Git** — nếu cần thì bàn giao riêng theo kênh an toàn.

---

## 8. CHECKLIST BÀN GIAO

### Giai đoạn A — Trước khi bàn giao (bên giao chuẩn bị)

- [ ] `git status` sạch; `git push origin release/metrics-dual-input` (72 commit).
- [ ] Quyết định & thực hiện: merge `release/metrics-dual-input` → `main` (hoặc ghi rõ nhánh bàn giao trong biên bản).
- [ ] Tạo tag phát hành (ví dụ `handover-2026-12-15`) trên commit Production hiện tại `30aae15`.
- [ ] Chạy `scripts/backup-production.ps1`; kiểm tra SHA-256; lưu bản sao ngoài máy hiện tại; bàn giao file backup qua kênh an toàn nếu cần.
- [ ] Chụp/lưu danh sách biến môi trường Vercel (tên + giá trị qua password manager, không để trong repo).
- [ ] Xác nhận `GET /api/health` Production OK và ghi `deploymentId`.
- [ ] Tổng hợp danh sách việc đang chờ (mục 7) và gửi trước cho T3 Codes 1–2 ngày.

### Giai đoạn B — Chuyển quyền truy cập

- [ ] GitHub: thêm T3 Codes vào repo `it-tlqm/task-cus` (hoặc transfer repo).
- [ ] Vercel: mời T3 Codes vào team `tlqm` với quyền đủ deploy project `task-cus` (hoặc transfer project).
- [ ] Supabase: mời T3 Codes vào project `ekswvjbpqblssxcdwagi` (DB + Storage).
- [ ] Bàn giao bí mật qua password manager: `JWT_SECRET`, `CRON_SECRET`, `SUPABASE_SECRET_KEY`, `GOOGLE_GENERATIVE_AI_KEY`, VAPID keys, DB connection strings (hoặc T3 Codes tự lấy từ Vercel env sau khi được mời).
- [ ] Kiểm tra T3 Codes tự clone repo + build + chạy local thành công.

### Giai đoạn C — Kênh chuyển giao kiến thức

- [ ] Buổi 1 (60–90 phút): kiến trúc, codebase, luồng nghiệp vụ chính (Giao ban số liệu, Công việc → Duyệt → KQ tháng, Chấm công, Xuất biểu mẫu).
- [ ] Buổi 2 (45 phút): live demo deploy Preview → Production, rollback, đọc Nhật ký hệ thống, xử lý cron.
- [ ] Buổi 3 (45 phút): CSDL, quy ước DDL thủ công, sao lưu/phục hồi, các quyết định đang chờ.
- [ ] T3 Codes thực hiện thử 1 thay đổi nhỏ (hoặc 1 bugfix) trên nhánh riêng, deploy Preview, được bên giao review.
- [ ] Bàn giao danh sách tài khoản quản trị hệ thống & người đầu mối nghiệp vụ phía Chi cục (nếu được phép).

### Giai đoạn D — Sau bàn giao

- [ ] Rotate các khóa bí mật quan trọng (`JWT_SECRET`, `CRON_SECRET`, `SUPABASE_SECRET_KEY`, `GOOGLE_GENERATIVE_AI_KEY`) và cập nhật Vercel.
- [ ] Gỡ quyền/token của người bàn giao không còn phụ trách (GitHub, Vercel, Supabase).
- [ ] Ký **Biên bản bàn giao** gồm: phạm vi, tài sản (repo/DB/hạ tầng), tình trạng, việc đang chờ, thời hạn hỗ trợ chuyển giao (nếu có), đầu mối hai bên.
- [ ] T3 Codes xác nhận tiếp nhận việc vận hành Production và đầu mối hỗ trợ người dùng.
- [ ] Lưu bản backup bàn giao và tài liệu này vào nơi lưu trữ chung của dự án.

---

## 9. LIÊN HỆ & ĐẦU MỐI

| Vai trò | Ghi chú |
| --- | --- |
| Đầu mối bàn giao kỹ thuật | Điền tên / email / điện thoại khi ký bàn giao |
| Đầu mối nghiệp vụ (Hải quan Tà Lùng) | Điền tên / chức danh khi ký bàn giao |
| Đầu mối tiếp nhận T3 Codes | Điền tên / email khi ký bàn giao |

---

*Tài liệu lập ngày 15/12/2026 trên cơ sở dữ liệu Production và mã nguồn tại thời điểm bàn giao. Cập nhật lại nếu có thay đổi trước ngày bàn giao chính thức.*
