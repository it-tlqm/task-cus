# UAT — GIAI ĐOẠN B0: HARDEN TRƯỚC KHI KẾT NỐI CLOUD (BÀN GIAO)

**Ngày:** 18/10/2026 · **Nhánh:** `chore/uat-isolation` (local — **CHƯA push**) · **Trạng thái:** HOÀN TẤT PHẦN LOCAL — **CHỜ XÁC NHẬN GIAI ĐOẠN B1**

> B0 chỉ thay đổi **mã nguồn + tài liệu trên máy local và nhánh riêng**: **KHÔNG** tạo tài nguyên cloud,
> **KHÔNG** chạy migration/seed/reset trên bất kỳ DB thật nào, **KHÔNG** push nhánh, **KHÔNG** đụng Production.
> Mọi bước thao tác cloud dưới đây là **hướng dẫn thủ công cho Giai đoạn B1** (chờ người dùng xác nhận).
> Tiền đề: `docs/UAT_GIAI_DOAN_A_BAN_GIAO.md` + `docs/DECISIONS.md` (ADR-013).

---

## 1. Lỗ hổng cấu hình đã khắc phục

| # | Lỗ hổng (phát hiện trước khi tạo cloud) | Cách khắc phục trong B0 |
| --- | --- | --- |
| 1 | `uat:seed` cũ **làm trắng toàn bộ rồi nạp lại** — dễ phá dữ liệu UAT đang kiểm thử; không phân biệt "khởi tạo lần đầu" với "bổ sung" | Tách 3 lệnh độc lập: `uat:bootstrap` (chỉ DB trắng) · `uat:seed` (top-up **idempotent, không xoá**) · `uat:reset` (phá hủy **độc lập**, xác nhận kép). Dấu `uat_marker` được tạo **TRƯỚC** mọi thao tác xoá |
| 2 | `src/server/storage.ts` có **fallback URL Supabase Production hardcode** — Preview/UAT thiếu biến sẽ âm thầm ghi tệp lên Storage Production | Bỏ hoàn toàn fallback; `resolveStorageConfig()` ném `StorageConfigError` khi thiếu/malformed; thêm driver `disabled` (UAT đợt đầu tắt lưu tệp); lớp Preview **từ chối** URL Storage Production |
| 3 | Lớp chặn Preview cũ chỉ kiểm tra DB — thiếu `JWT_SECRET` hoặc cấu hình Storage vẫn khởi động (có thể thừa hưởng biến "All Environments") | `assertPreviewIsolation()` mở rộng qua `evaluatePreviewEnv(env)`: DB (ADR-013) + **JWT_SECRET ≥ 32 ký tự** + **quy tắc Storage** (disabled OK; supabase phải là host UAT + có khóa; R2 từ chối đợt đầu) — fail-closed |
| 4 | Nếu ai đó đưa nhầm ref Production vào allowlist khi biến denylist trống ⇒ guard cũ cho qua | **Denylist built-in** luôn chứa ref Production đã biết `ekswvjbpqblssxcdwagi` (kể cả khi `PRODUCTION_DB_PROJECT_REFS` trống) — hợp nhất với denylist cấu hình |
| 5 | `prisma/seed.ts` hardcode mật khẩu `demo123` cho 5 tài khoản DEMO (tệp nằm trong git) | Dùng `SEED_DEMO_PASSWORD` (≥ 8 ký tự, quản lý ngoài git) hoặc **sinh ngẫu nhiên riêng từng tài khoản**, chỉ **in MỘT LẦN** khi bootstrap; git/tài liệu không lưu giá trị |
| 6 | `uat:migrate` chạy thẳng `migrate deploy`, không kiểm tra trạng thái DB đích; máy thiếu IPv6 gặp lỗi khó hiểu | **Preflight bắt buộc** (kể cả dry-run): nhận diện DB, quy tắc marker/tài khoản (DB lạ ⇒ từ chối), **kiểm tra kết nối `DIRECT_URL` riêng** + hướng dẫn Session Pooler khi thiếu IPv6 |
| 7 | Không có dấu nhận diện UAT trên giao diện | Banner **"MÔI TRƯỜNG UAT — DỮ LIỆU MÔ PHỎNG…"** chỉ hiển thị khi `APP_ENV=uat` (Production/local không có biến này ⇒ không hiển thị) |
| 8 | Bộ test guard còn mỏng (20 test), chưa phủ marker/reset/Preview/Storage | Selftest mở rộng: **56 test guard** + **17 test storage** (thuần logic, không kết nối mạng) |

## 2. Kết quả test fail-closed (không kết nối DB thật nào)

**Test tự động (chạy trên máy, không mạng):**

| Bài test | Kết quả |
| --- | --- |
| `npm run uat:selftest` (guard 56 test: ref extraction, mask, allowlist/denylist mặc định, marker giả lập, xác nhận reset, danh sách bảng xoá, Preview env) | **56 PASS / 0 FAIL** |
| `npm run uat:selftest:storage` (17 test: thiếu URL, URL malformed, thiếu khóa, driver lạ, r2, disabled provider, factory fail-closed) | **17 PASS / 0 FAIL** |
| `npm run typecheck` | PASS (0 lỗi) |
| `npm run build` (prisma generate + next build) | PASS — 74/74 trang, không truy vấn ghi nào |

**Test live fail-closed (bằng chứng thật, đã dọn dẹp sau test):**

1. **`npm run uat:*` khi máy KHÔNG có `.env.uat`** → node dừng ngay `node: .env.uat: not found` (exit 9) — script không chạy dòng nào.
2. **Chạy trực tiếp `npx tsx scripts/uat-seed.ts` / `uat-bootstrap.ts` khi máy đang có `.env` Production** → guard nhận diện đúng ref `ekswvjbpqblssxcdwagi`, **TỪ CHỐI** (exit 1) với 3 lỗi: thiếu `APP_ENV`, thiếu allowlist, và **"ref nằm trong danh sách chặn Production"** — denylist mặc định mới chặn được **dù biến `PRODUCTION_DB_PROJECT_REFS` đang trống.**
3. **Với `.env.uat` giả (ref không tồn tại):** `uat:guard` ĐẠT kiểm tra tĩnh (exit 0) · `uat:reset --yes` → **TỪ CHỐI** thiếu `--confirm-ref` (exit 1, chưa mở kết nối) · `uat:reset --yes --confirm-ref wrong-ref` → **TỪ CHỐI** sai ref (exit 1) · `uat:seed` với DB không tồn tại → lỗi kết nối, **exit 1, không ghi gì**.
4. File `.env.uat` giả **đã xoá ngay sau khi test**; không có thao tác ghi nào lên bất kỳ DB.

## 3. Tình trạng seed/reset sau chỉnh sửa

### 3.1. Ba lệnh độc lập (state machine mới)

| Lệnh | Điều kiện chạy | Hành vi |
| --- | --- | --- |
| `npm run uat:bootstrap` | Guard ĐẠT + schema đã migrate + **DB trắng** (0 tài khoản, 0 hồ sơ cán bộ) + **chưa có** `uat_marker` | Preflight (chỉ đọc) → **tạo `uat_marker` TRƯỚC** → seed nền DEMO (`prisma/seed.ts`) → định nghĩa số liệu giao ban → dữ liệu mô phỏng idempotent → in giá trị đối chiếu. Lỗi giữa chừng ⇒ dừng, **không tự reset** (dấu vẫn còn ⇒ có thể reset có xác nhận rồi bootstrap lại) |
| `npm run uat:seed` | Guard ĐẠT + DB **đã bootstrap** (có `uat_marker='uat'`) | **Top-up idempotent**: chỉ tạo phần thiếu, **KHÔNG xoá/sửa** dữ liệu hiện có. Chạy lần hai không tạo trùng. Gặp trạng thái lạ ⇒ **DỪNG và báo**, không tự reset. Chạy trên DB trắng ⇒ từ chối kèm gợi ý chạy `uat:bootstrap` |
| `npm run uat:reset -- --yes --confirm-ref <ref>` | Guard ĐẠT + `uat_marker` hợp lệ + **`--yes` VÀ `--confirm-ref` khớp ref nhận diện** (case-insensitive) | Xoá dữ liệu theo thứ tự an toàn khoá ngoại → **DROP `uat_marker`** → DB trắng hoàn toàn (schema giữ nguyên). Reset lần hai trên DB trắng bị từ chối (thiếu dấu). Muốn dùng lại: `uat:bootstrap` |

**Nguyên tắc chống xoá nhầm (đã cài trong mã):** dấu `uat_marker` được tạo **trước mọi thao tác ghi/xoá của bootstrap**; reset xác minh dấu trước khi xoá bất kỳ bảng nào; DB không nhận diện/rỗng chưa bootstrap đều bị từ chối; seed không bao giờ gọi hàm xoá.

### 3.2. Cơ chế idempotent (dựa trên unique constraint / đối chiếu)

| Nhóm dữ liệu | Khoá chống trùng |
| --- | --- |
| Số liệu giao ban theo ngày | unique `(metricId, classificationId, entryDate)` — `skipDuplicates` |
| Mốc lũy kế | unique `(metricId, classificationId, cumKind, asOfDate)` |
| Chỉ tiêu giao | unique `(metricId, classificationId, label, periodType, year, periodNo)` |
| Nhận xét giao ban | unique `(sectionId, periodType, periodKey)` |
| Phiên bản báo cáo | chỉ tạo khi kỳ **chưa có** phiên bản nào (đối chiếu `periodType+periodKey`) |
| Sản phẩm DEMO | `ProductItem.code` unique + version theo `code`, nhóm theo `(versionId, code)` |
| Không có unique (lịch trực, phân công, kết quả tháng) | đối chiếu `findFirst/findMany` theo bộ khoá nghiệp vụ trước khi tạo |

### 3.3. Dữ liệu DEMO đợt đầu (chốt — không dùng dữ liệu thật)

- **Tài khoản giả lập:** `lanhdao`, `truongnhom_a`, `canbo_a`, `canbo_b`, `admin` gắn người DEMO CB-001..CB-006 (tiểu thuyết). Mật khẩu: `SEED_DEMO_PASSWORD` hoặc sinh ngẫu nhiên **riêng từng tài khoản**, in một lần khi bootstrap — **quản lý riêng, không hardcode trong Frontend/git/tài liệu**.
- **Số liệu mô phỏng:** 11 chỉ tiêu × 7 ngày; 2 mốc lũy kế (1 `CONFIRMED` được tính + 1 `PROPOSED` để kiểm thử quy tắc **chỉ tính mốc đã xác nhận**); 2 chỉ tiêu giao; 3 phân công nhập liệu; 3 nhận xét; 1 phiên bản báo cáo tuần; lịch trực 18 bản ghi (6 ngày × 3 ca); 4 kết quả tháng. Mọi bản ghi ghi chú **"UAT DEMO"**.
- **Danh mục sản phẩm:** `DM-SP-UAT-DEMO-V1` — **8 sản phẩm DEMO nhỏ** (không import toàn bộ QĐ1277 ở vòng đầu).
- **Không sao chép** tên cán bộ / kết quả đánh giá / số liệu thuế thật từ workbook.
- **Chưa kích hoạt** AI, Push, Storage trong UAT đợt đầu (AI/Push tự tắt khi thiếu biến; Storage đặt `disabled` chủ đích).
- **Nhận diện UAT trên giao diện:** banner vàng ở đầu trang khi `APP_ENV=uat` + URL Preview + (mặc định Vercel Preview `noindex`).

## 4. Kiểm tra Storage không fallback Production

- `src/server/storage.ts` **đã bỏ** dòng fallback `https://ekswvjbpqblssxcdwagi.supabase.co` (không còn bất kỳ URL/host Production nào trong mã Storage).
- `resolveStorageConfig(env)` — hàm thuần, test được: thiếu `NEXT_PUBLIC_SUPABASE_URL` ⇒ `StorageConfigError` (thông điệp nêu rõ **không dùng URL mặc định nào**); URL malformed/scheme lạ ⇒ lỗi; thiếu khóa ⇒ lỗi; driver lạ ⇒ lỗi; `disabled`/`none`/`off` ⇒ tắt chủ đích **không cần cấu hình**.
- Provider `disabled`: `upload` **ném lỗi an toàn** ("Tính năng lưu tệp đang TẮT…"), `getPublicUrl` trả chuỗi rỗng, `delete` trả `false` + cảnh báo — không thao tác mạng nào.
- Factory `getStorageProvider()` fail-closed ngay khi cấu hình thiếu — không âm thầm dùng giá trị cũ.
- Lớp Preview (`evaluatePreviewEnv`): URL Storage thuộc host Production đã biết ⇒ **TỪ CHỐI khởi động**; driver `r2` chưa cho phép đợt đầu; thiếu khóa Storage khi bật supabase ⇒ TỪ CHỐI.
- Chứng minh bằng test: 17/17 PASS ở `uat:selftest:storage`, trong đó có case **"thông điệp lỗi KHÔNG chứa host Production"** và case **"thiếu URL ⇒ getStorageProvider() THROW"**.
- UAT đợt đầu: `STORAGE_DRIVER="disabled"` trong `.env.uat.example` (mặc định) — bật lại sau này chỉ cần đổi driver + điền URL/khóa **của project UAT**.

## 5. File + commit mới trên nhánh

**Commit B0 trên nhánh `chore/uat-isolation`** (local — xem `git log chore/uat-isolation -1`), gồm:

| Loại | File | Nội dung chính |
| --- | --- | --- |
| Sửa | `src/server/uat-safety.ts` | Denylist built-in (chặn kép), `evaluatePreviewEnv` (DB + JWT + Storage), helper Storage-host |
| Sửa | `src/server/storage.ts` | Bỏ fallback Production, `StorageConfigError`, `resolveStorageConfig`, driver `disabled`, factory fail-closed |
| Sửa | `src/app/layout.tsx` | Banner nhận diện UAT (chỉ khi `APP_ENV=uat`) |
| Sửa | `prisma/seed.ts` | Bỏ hardcode `demo123` ⇒ `SEED_DEMO_PASSWORD`/ngẫu nhiên, in một lần |
| Sửa | `scripts/uat-guard.ts` | `runTsxScript`, `tableExists`, `dropUatMarker`, `checkResetConfirmation`, `databaseIdentity`; thứ tự xoá giữ nguyên; thông điệp hướng dẫn bootstrap |
| Sửa | `scripts/uat-seed.ts` | Viết lại: top-up idempotent, không xoá, yêu cầu marker |
| Sửa | `scripts/uat-reset.ts` | Viết lại: xác nhận kép, xoá dấu sau reset, chặn DB chưa bootstrap |
| Sửa | `scripts/uat-migrate.ts` | Preflight bắt buộc + test kết nối `DIRECT_URL` + hướng dẫn Session Pooler/IPv6 |
| Sửa | `scripts/uat-guard-selftest.ts` | Mở rộng lên 56 test (marker giả lập, reset confirm, Preview env, danh sách bảng xoá) |
| **Mới** | `scripts/uat-bootstrap.ts` | Khởi tạo lần đầu không phá hủy (marker trước mọi thao tác xoá) |
| **Mới** | `scripts/uat-demo-data.ts` | `ensureDemoData` dùng chung (create-if-missing) + in giá trị đối chiếu |
| **Mới** | `scripts/uat-storage-selftest.ts` | 17 test Storage không fallback Production |
| Sửa | `package.json` | Thêm `uat:bootstrap`, `uat:selftest:storage` |
| Sửa | `.env.uat.example` | `STORAGE_DRIVER="disabled"` mặc định, `SEED_DEMO_PASSWORD`, ghi chú Session Pooler/JWT/denylist |
| **Mới** | `docs/UAT_GIAI_DOAN_B0_HARDEN.md` | Tài liệu này |
| Sửa | `docs/DECISIONS.md` | ADR-014 (quyết định B0) |
| Sửa | `docs/HANDOVER_AND_TEST_GUIDE.md` | Bản tin B0; bỏ mật khẩu hardcode khỏi kịch bản test |
| Sửa | `docs/UAT_GIAI_DOAN_A_BAN_GIAO.md`, `docs/DE_XUAT_MOI_TRUONG_UAT.md` | Banner trỏ B0 (nội dung cũ đã thay đổi ở phần seed/reset/Storage) |

**Bất biến đã giữ:** `main` @ `dd6c5b4` nguyên vẹn; chưa push; `docs/Dữ liệu.zip` + `docs/Dữ liệu-file-hai-quan-gui/` vẫn untracked; `.env.uat` bị `.gitignore` chặn; không commit mật khẩu/hash nào.

## 6. Các bước tạo Supabase UAT (Giai đoạn B1 — thủ công, chờ xác nhận)

**Điều kiện tiên quyết:** người dùng xác nhận B1; chốt **region** và **danh sách người được truy cập UAT**; kiểm tra **slot gói Free** (tối đa 2 project/org — xem Supabase Dashboard).

1. Supabase → **New project**: tên `talung-cus-uat`, chọn region (khuyến nghị gần Việt Nam, ví dụ Singapore), **mật khẩu DB mạnh** → lưu vào trình quản lý mật khẩu (KHÔNG vào git/chat).
2. Đợi project ready → **Settings → General → Reference ID** → ghi lại **ref UAT**.
3. **Settings → Database → Connection string**, sao chép **nguyên chuỗi** (không tự ghép):
   - **Transaction pooler (port 6543)** → `DATABASE_URL`.
   - **Direct connection (port 5432)** → `DIRECT_URL`. Nếu máy báo lỗi mạng/IPv6: dùng **Session Pooler (port 5432)** thay thế (sao chép từ tab tương ứng).
4. Tạo `.env.uat` từ `.env.uat.example` (**UTF-8 không BOM**): `APP_ENV=uat`, `UAT_DB_PROJECT_REFS=<ref>`, `PRODUCTION_DB_PROJECT_REFS=ekswvjbpqblssxcdwagi`, 2 URL, `JWT_SECRET` mới (**khác Production**, ≥ 32 ký tự — sinh bằng `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`), `STORAGE_DRIVER=disabled`; tùy chọn `SEED_DEMO_PASSWORD`.
5. Kiểm tra kết nối: `npm run uat:guard -- --connect` — kỳ vọng: guard ĐẠT, dấu `uat_marker` chưa có, **0 tài khoản** (DB trắng).
6. Migrate: `npm run uat:migrate` (preflight + dry-run) → nếu OK: `npm run uat:migrate -- --apply`.
7. Bootstrap: `npm run uat:bootstrap` → **lưu mật khẩu DEMO in ra (chỉ hiển thị một lần)** vào nơi quản lý riêng.
8. Kiểm chứng idempotent: chạy lại `npm run uat:seed` — không tạo trùng, không xoá gì.
9. Khi cần dọn sạch: `npm run uat:reset -- --yes --confirm-ref <ref>` → sau đó `uat:bootstrap` lại (đây là thao tác phá hủy **duy nhất**).
10. Sang phần Vercel (mục 7) → chốt bật **Vercel Authentication** → **push nhánh** `chore/uat-isolation` (lúc này mới push) → kiểm tra Preview: `/api/health` (commit + env), đăng nhập tài khoản DEMO, chạy **checklist 14 điểm** (doc A) + **2 bài test bảo mật A/B** (P0 — xem mục 8).

## 7. Biến Vercel Preview cần cấu hình (chỉ scope **Preview**)

| Biến | Giá trị | Bắt buộc |
| --- | --- | --- |
| `APP_ENV` | `uat` | ✅ (dấu nhận diện) |
| `UAT_DB_PROJECT_REFS` | `<ref UAT>` | ✅ |
| `PRODUCTION_DB_PROJECT_REFS` | `ekswvjbpqblssxcdwagi` | ✅ (khuyến nghị — không cũng vẫn có denylist mặc định) |
| `DATABASE_URL` | Transaction pooler (6543) của project UAT | ✅ |
| `DIRECT_URL` | Direct (5432) hoặc Session Pooler của project UAT | ✅ (lớp runtime yêu cầu để kiểm tra tách môi trường) |
| `JWT_SECRET` | Chuỗi mới ≥ 32 ký tự, **khác Production** | ✅ (thiếu/ngắn ⇒ Preview TỪ CHỐI khởi động) |
| `STORAGE_DRIVER` | `disabled` (đợt đầu) | ✅ đợt đầu (hoặc `supabase` + URL/khóa **của UAT** nếu bật sau) |
| `NEXT_PUBLIC_APP_TITLE` | (tùy chọn, không nhạy cảm) | — |

**Quy trình soát biến "All Environments" (thủ công, trước push):**
1. Vercel → Project → **Settings → Environment Variables** → xem cột *Environments* của từng biến.
2. Rà các biến nhạy cảm: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `VAPID_PRIVATE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `GOOGLE_GENERATIVE_AI_KEY`, `R2_*`.
3. Biến nào đang để **"All Environments"**: **KHÔNG xoá** — chỉnh scope còn **Production**; sau đó **Add New** biến cùng tên chọn **Preview-only** với giá trị UAT (nếu biến không cần cho UAT thì bỏ trống — app tự tắt tính năng).
4. **Không push khi chưa cấu hình đủ** danh sách ✅ ở trên: Preview thiếu bất kỳ biến bắt buộc nào sẽ **fail-closed** ngay khi khởi động (mọi route lỗi — chủ đích, không nối nhầm Production).
5. Cân nhắc xoay/đổi giá trị `JWT_SECRET` riêng cho UAT — người dùng UAT không dùng chung phiên với Production.

**Vercel Authentication chỉ cho Preview (chuẩn bị sẵn — bật trước khi push):**
- Vercel → Project → **Settings → Deployment Protection → Vercel Authentication** → chọn mức **Standard Protection** (bảo vệ Preview/Deployment URL nhưng **KHÔNG** chặn domain Production) — **TUYỆT ĐỐI không chọn "All Deployments"** (sẽ chặn cả `task-cus.vercel.app` đang chạy thật).
- Thêm người kiểm thử: Team → Members → Invite (**Viewer**) với đúng danh sách đã chốt.
- Preview mặc định `noindex` — không bị Google lập chỉ mục.

## 8. Rủi ro còn lại

1. **~20 script dev legacy còn mặc định `demo123`** (`add-custom-item.ts`, `capture-*.ts`, `check-canbo-plans.ts`, `seed-production-officers.ts`…) + kịch bản test cũ — **KHÔNG dùng trên UAT**; dọn ở gói riêng. Đã loại `prisma/seed.ts` (seed chính) khỏi nhóm này.
2. **`prisma/seed.ts` vốn destructive by design** (xoá trước khi tạo): chỉ được chạy **gián tiếp qua `uat:bootstrap`** sau khi đã xác minh DB trắng + có dấu; **không bao giờ chạy `npm run seed` trực tiếp** trên UAT/Production.
3. **Direct connection cần IPv6:** máy không hỗ trợ sẽ lỗi — preflight của `uat:migrate` đã báo sớm kèm hướng dẫn Session Pooler; cần xác nhận máy vận hành thực tế khi làm B1.
4. **Build local đọc `.env` (giá trị Production) ở mức chỉ-đọc** — không ghi; nhưng tuyệt đối không chạy các lệnh ghi (`seed`) khi `.env` còn trỏ Production.
5. **Lỗi bảo mật A/B (P0) chưa vá — giữ nguyên theo yêu cầu:** (A) tạo tài khoản chỉ kiểm tra trùng đúng chuỗi ⇒ alias `uat06`/`uat006` có thể giao nhau; (B) SYSTEM_ADMIN xác nhận số liệu qua quyền `system.config`. Kế hoạch: dựng gói test trên UAT + bản vá riêng sau khi UAT hoạt động.
6. **Chưa chốt:** region UAT, danh sách người truy cập (cần cho Vercel Authentication), có bật Vercel Authentication ngay hay không, slot gói Free (2 project/org).
7. **Câu hỏi nghiệp vụ còn treo** (13 câu trong `ANH_XA_BIEU_MAU_DANH_GIA.md` mục 9, KPI, "1.4 Nợ thuế"/Thu NSNN, YC-16.3) — không ảnh hưởng hạ tầng UAT, ảnh hưởng phạm vi nghiệm thu tính năng.
8. **Fresh install khác biệt môi trường:** `.env.uat` phải UTF-8 no-BOM (PowerShell 5.1 sinh BOM làm mất dòng đầu) — đã ghi chú trong `.env.uat.example`.

---

### Phụ lục — Điểm dừng hiện tại

- **Đang dừng ở:** hết B0, nhánh `chore/uat-isolation` (local), **chưa push**.
- **Chờ:** người dùng xác nhận B1 (tạo Supabase UAT + cấu hình Vercel Preview) và trả lời các mục "Chưa chốt" ở mục 8.
- **Không làm gì thêm cho tới khi có xác nhận** (không tạo tài nguyên cloud, không push).
