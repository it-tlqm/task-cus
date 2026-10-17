# ARCHITECTURE DECISION RECORDS (ADR)
## HỆ THỐNG QUẢN LÝ KẾ HOẠCH & ĐIỀU HÀNH CÔNG VIỆC — HẢI QUAN TÀ LÙNG (`talung-cus-work`)

Tài liệu này ghi lại các quyết định kiến trúc kỹ thuật quan trọng của dự án, lý do lựa chọn và hệ quả.

---

### ADR-001: Kiến trúc Modular Monolith trên nền Next.js 15 và PostgreSQL 16
- **Trạng thái:** ACCEPTED
- **Ngày:** 09/10/2026
- **Bối cảnh:** Hệ thống phục vụ quản lý kế hoạch nội bộ của cơ quan Hải quan với đội ngũ phát triển tinh gọn, yêu cầu bảo mật cao, triển khai mạng nội bộ (on-premise / private infrastructure).
- **Quyết định:** Áp dụng kiến trúc **Modular Monolith** sử dụng **Next.js 15 (App Router)**, **TypeScript**, **PostgreSQL 16** và **Prisma ORM**. Phân chia các domain modules ranh giới rõ ràng (`org-personnel`, `identity-access`, `planning`, `tasks`, `routine`, `reporting`).
- **Hệ quả:**
  - Tối ưu hóa chi phí vận hành và triển khai; không cần cụm hạ tầng microservices phức tạp.
  - Type-safety toàn diện từ cơ sở dữ liệu đến giao diện người dùng.
  - Dễ dàng kiểm thử, bảo trì và mở rộng trong tương lai.

---

### ADR-002: Quản lý Biểu mẫu Động bằng Schema JSONB và Phiên bản Bất biến
- **Trạng thái:** ACCEPTED
- **Ngày:** 09/10/2026
- **Bối cảnh:** Các biểu mẫu kết quả của từng hoạt động nghiệp vụ có thể thay đổi theo thời gian hoặc theo chỉ đạo cấp trên. Việc sửa mã nguồn React mỗi khi có chỉ tiêu mới là không khả thi.
- **Quyết định:** Xây dựng **Dynamic Form Engine** lưu định nghĩa trường trong bảng `form_template_versions` dưới dạng JSON Schema. Khi quản trị viên phát hành phiên bản mới, phiên bản cũ chuyển sang trạng thái bất biến (`IMMUTABLE`). Báo cáo quá khứ giữ nguyên liên kết tới phiên bản cũ. Dữ liệu nộp được kiểm tra hợp lệ bằng server-side Zod validator tự động sinh.
- **Hệ quả:**
  - Nghiệp vụ thay đổi biểu mẫu linh hoạt qua giao diện mà không phải sửa code.
  - Đảm bảo tính toàn vẹn lịch sử, báo cáo cũ không bị méo mó khi cấu hình mới ra đời.

---

### ADR-003: Định danh Nhiệm vụ Duy nhất (Distinct Task ID) và Chống Đếm Trùng KPI
- **Trạng thái:** ACCEPTED
- **Ngày:** 09/10/2026
- **Bối cảnh:** Một công việc từ kế hoạch tháng thường được đưa xuống kế hoạch tuần và ngày để thực hiện. Nếu sao chép (clone) bản ghi nhiệm vụ, dashboard sẽ đếm thành nhiều công việc khác nhau, làm sai lệch báo cáo khối lượng và tỷ lệ hoàn thành.
- **Quyết định:** Mỗi nhiệm vụ chỉ tồn tại **01 bản ghi duy nhất** trong bảng `tasks` với `id` cố định. Kế hoạch tháng, tuần, ngày liên kết với nhiệm vụ thông qua bảng trung gian `plan_task_links`. Mọi truy vấn KPI và thống kê trên Dashboard đều sử dụng `COUNT(DISTINCT task.id)`.
- **Hệ quả:**
  - Loại bỏ hoàn toàn lỗi đếm trùng công việc.
  - Tiến độ cập nhật ở một nơi được phản ánh đồng bộ trên tất cả các góc nhìn kế hoạch liên quan.

---

### ADR-004: Danh mục Đầu việc Cá nhân Biến Động (Personal Work Items) Thay Vì Checklist Cố Định
- **Trạng thái:** ACCEPTED
- **Ngày:** 09/10/2026
- **Bối cảnh:** Phản hồi từ phía Hải quan xác nhận: Cột C đổi tên thành **"Danh mục đầu việc"** và danh mục này thay đổi tùy theo công việc của từng cá nhân và từng kỳ; 48 dòng trong Excel gốc không phải là checklist bắt buộc cho mọi cán bộ.
- **Quyết định:** Tách bạch giữa danh mục mẫu tham khảo (`activity_templates`) và danh mục đầu việc thực tế của từng người theo kỳ (`personal_work_items`). Cán bộ có thể chọn từ mẫu (template) hoặc tự thêm đầu việc mới ngoài mẫu. Đầu việc tự tạo không mặc định sinh nghĩa vụ báo cáo bắt buộc trừ khi được phân công cụ thể.
- **Hệ quả:**
  - Hệ thống phản ánh sát thực tế công việc hàng ngày của cán bộ công chức Hải quan.
  - Tránh gánh nặng hành chính ảo khi ép mọi người phải thao tác trên 48 mục mẫu.

---

### ADR-005: Tạo Báo Cáo Excel (.xlsx) Hai Mẫu Độc Lập bằng ExcelJS và Chống Formula Injection
- **Trạng thái:** ACCEPTED
- **Ngày:** 09/10/2026
- **Bối cảnh:** Người dùng cần giữ bố cục quen thuộc của file Excel cũ để báo cáo lên cấp trên, đồng thời cần một mẫu chi tiết để tra cứu dữ liệu sâu. File Excel tải về phải an toàn, chống mã độc bảng tính.
- **Quyết định:** Sử dụng thư viện **ExcelJS** trực tiếp trong môi trường Node.js. Cung cấp 2 mẫu xuất:
  1. `Mẫu A (Legacy)`: Tái hiện chuẩn xác bố cục A1:H1, 8 cột và 5 nhóm tổng hợp của Excel gốc; cột C mang tiêu đề "Danh mục đầu việc" với các dòng việc thực tế dạng bullet.
  2. `Mẫu B (Detailed)`: Bảng dữ liệu phẳng chi tiết từng nhiệm vụ và hoạt động có phát sinh.
  Tất cả dữ liệu người dùng nhập nếu bắt đầu bằng `=`, `+`, `-`, `@` sẽ được tiền xử lý an toàn (Formula Sanitizer) trước khi ghi vào ô.
- **Hệ quả:**
  - Đáp ứng 100% nhu cầu in ấn / nộp báo cáo truyền thống lẫn phân tích số liệu hiện đại.
  - Bảo mật tuyệt đối trước các nguy cơ tấn công chèn mã lệnh vào bảng tính.

---

### ADR-006: Chốt YC-21 theo Phương án B — tách bạch Giao ban số liệu với KQ tháng
- **Trạng thái:** ACCEPTED
- **Ngày:** 17/10/2026
- **Bối cảnh:** YC-21 có hai cách hiểu: (a) chuyển "KQ tháng" vào nhóm Giao ban; (b) giữ KQ tháng nguyên chỗ, Giao ban chỉ quản lý số liệu nghiệp vụ + báo cáo tuần.
- **Quyết định:** Chọn **(b)**. Không đụng dữ liệu, API, chức năng KQ tháng. Nhóm menu Giao ban giữ bố cục bổ sung hiện tại (Số liệu / Nhập số liệu / Báo cáo Word / Cấu hình); chuẩn hóa Desktop/Mobile chỉ được làm theo hướng bổ sung, không mất chức năng.
- **Hệ quả:** Không cần thay đổi code điều hướng; có thể điều chỉnh khi đơn vị sử dụng xác nhận khác.

---

### ADR-007: Không tự đặt công thức chấm điểm KPI (mẫu 2C/2D/2E)
- **Trạng thái:** ACCEPTED
- **Ngày:** 17/10/2026
- **Bối cảnh:** Ba mẫu 2C (báo cáo kết quả, có đếm nhiệm vụ), 2D (điểm + xếp loại cá nhân), 2E (tỷ lệ hoàn thành chỉ tiêu) khác bản chất nhưng dễ bị gọi chung là "KPI" và gộp công thức.
- **Quyết định:** Lập bảng ánh xạ công thức (`docs/ANH_XA_BIEU_MAU_DANH_GIA.md` — bản 2, đính chính 17/10 đợt 2; tên cũ `KPI_2C_2D_2E_ANH_XA_CONG_THUC.md`) để đơn vị xác nhận trước. Chỉ triển khai tính điểm chính thức khi công thức gốc + ngưỡng xếp loại được duyệt. Điểm tính thử hiện có (KQ tháng) giữ nguyên nhãn "tham khảo — chưa chính thức", không dùng để xếp loại/khóa số.
- **Hệ quả:** Bước này không phát sinh code tính điểm; chờ đơn vị trả lời các câu hỏi chuẩn hóa. *(Đợt 2: công thức gốc 01A/01B/02A/02B đã trích xuất được từ `Dữ liệu.zip` — xem ADR-010; vẫn không tự triển khai khi chưa được duyệt.)*

---

### ADR-008: Mốc lũy kế & chỉ tiêu giao — chỉ mốc CONFIRMED được tính; không seed số liệu chính thức
- **Trạng thái:** ACCEPTED
- **Ngày:** 17/10/2026
- **Bối cảnh:** Số liệu trong file Word/ảnh cũ (mốc hết Tuần 41 – 11/10/2026) là căn cứ đối chiếu, không được mặc nhiên coi là số liệu chính thức.
- **Quyết định:** Mốc tạo ở trạng thái Đề xuất (PROPOSED) → lãnh đạo/quản trị "Xác nhận mốc" → CONFIRMED; chỉ CONFIRMED được dùng tính lũy kế; lưu người đề xuất/người xác nhận/thời điểm + audit. Chỉ tiêu BTC, UBND tỉnh, KH tháng cấu hình theo kỳ hiệu lực (YEAR/QUARTER/MONTH). Không cộng lặp ngày đã nằm trong mốc. Không seed bất kỳ số liệu chính thức nào vào DB.
- **Hệ quả:** Ngày bắt đầu nhập liệu thật và mốc đầu tiên do Hải quan quyết định; hệ thống đã sẵn sàng vận hành.

---

### ADR-009: Phân loại mức xác nhận cho 49 chỉ tiêu — duyệt theo bậc, không bật đồng loạt
- **Trạng thái:** ACCEPTED
- **Ngày:** 17/10/2026
- **Bối cảnh:** 49/49 chỉ tiêu đang tắt "Cần kiểm tra"; không đồng ý coi mọi giá trị vừa nhập là dữ liệu chính thức.
- **Quyết định:** Đề xuất 4 mức A (12 — tiền/số dư trọng yếu), B (16 — kim ngạch & số liệu trọng yếu), C (18 — nhập là ghi nhận), D (3 — dẫn xuất tự tính) tại `docs/PHAN_LOAI_XAC_NHAN_49_CHI_TIEU.md`; phân biệt rõ **Đã nhập / Đã xác nhận / Đã chốt báo cáo**. Triển khai bằng cấu hình UI sau khi duyệt, thứ tự: mức A trước.
- **Hệ quả:** Chưa thay đổi bất kỳ cấu hình chỉ tiêu nào. *(Đợt 2, 17/10/2026: đơn vị chưa phê duyệt bật kể cả mức A — giữ nguyên trạng thái chờ.)*

---

### ADR-010: Đính chính & phân loại công thức gốc hệ chấm điểm cá nhân (đợt 2)
- **Trạng thái:** ACCEPTED
- **Ngày:** 17/10/2026
- **Bối cảnh:** Kết luận đợt 1 "chưa có phiếu 02A/02B trong hồ sơ" là **SAI** — rà soát lại **toàn bộ** `Dữ liệu.zip` (không lọc theo tên file) cho thấy **01A/01B/02A/02B nằm trong chính các workbook cá nhân dạng sheet**; đã trích xuất được công thức Excel gốc bằng công cụ (100% ô formula).
- **Quyết định:** (1) Ban hành bảng ánh xạ **bản 2** `docs/ANH_XA_BIEU_MAU_DANH_GIA.md` với quy ước nhãn `[GỐC]` / `[GỐC — biến thể]` / `[ĐỀ XUẤT / CHỜ XÁC NHẬN]` / `[KHÔNG CÓ CÔNG THỨC]` / `[KHÔNG NHẤT QUÁN]`; (2) công thức trích xuất **chỉ để tham chiếu** — chưa dùng để chấm điểm; (3) **không** đưa dữ liệu cá nhân / điểm thật từ workbook vào hệ thống hay tài liệu commit; (4) các khác biệt giữa file (số chia 24/4/3; Mục II của 02A thiếu/số tĩnh; cột K chặn âm hoặc không; thang Mục I; ngưỡng xếp loại không tồn tại) ghi thành **câu hỏi chờ xác nhận** — không tự chọn.
- **Hệ quả:** Ngưỡng "điểm → mức xếp loại" + quy ước Mục II quý vẫn là điều kiện bắt buộc trước khi tự động hóa; nhóm 2C/2D/2E tiếp tục xử lý riêng (2E: 0 ô công thức).

---

### ADR-011: Chốt trạng thái đợt 2 + tách quyền quản trị kỹ thuật ≠ phê duyệt nghiệp vụ
- **Trạng thái:** ACCEPTED
- **Ngày:** 17/10/2026
- **Bối cảnh:** Rà soát đợt 2 xác nhận các chốt an toàn giữ nguyên, đồng thời ghi nhận 2 điểm tiềm ẩn: (a) **tạo tài khoản** chỉ kiểm tra trùng **đúng chuỗi** → có thể tạo tài khoản có alias giao nhau với tài khoản cũ; (b) module **số liệu giao ban** coi SYSTEM_ADMIN là "quản trị số liệu" qua quyền `system.config` — trái nguyên tắc tách quyền (hiện **chưa có** tài khoản SYSTEM_ADMIN nào nên mới ở mức tiềm ẩn).
- **Quyết định:** (1) **Giữ nguyên:** 49 chỉ tiêu chưa bật kể cả mức A; mốc Tuần 41 chưa xác nhận; chỉ tiêu BTC/UBND/KH tháng chưa nhập; **không xoay JWT_SECRET** (chỉ xoay khi có căn cứ rò rỉ hoặc cần thu hồi toàn bộ phiên); không xóa biến môi trường Vercel bước này; không migration/seed/deploy đợt này. (2) **Nguyên tắc:** quản trị hệ thống **không mặc nhiên** có thẩm quyền xác nhận số liệu thuế/kết quả nghiệp vụ — việc tách quyền cụ thể cho module số liệu và siết kiểm tra trùng alias khi tạo tài khoản là **đề xuất chờ lệnh** (chưa sửa code đợt này), chi tiết tại `docs/RA_SOAT_AN_TOAN_DANG_NHAP_VA_PHAN_QUYEN.md`.
- **Hệ quả:** Hai điểm tiềm ẩn ở trạng thái "chờ quyết định"; khi triển khai phải kèm test phân quyền và test tạo tài khoản biến thể.

---

### ADR-012: Môi trường UAT độc lập (đề xuất — chưa thực hiện)
- **Trạng thái:** PROPOSED
- **Ngày:** 17/10/2026
- **Bối cảnh:** Nghiệm thu hiện chạy trên hệ thống thật (Vercel + Supabase Production); cần nơi thử an toàn, reset được, không đụng dữ liệu thật.
- **Quyết định (đề xuất):** Tạo **1 project Supabase thứ hai (UAT)** + **Preview Deployment của Vercel** với bộ biến môi trường **Preview-only** (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` riêng); **cấm** sao chép dữ liệu cá nhân/điểm thật vào UAT; có script reset riêng chỉ chạy theo env UAT; kiểm tra chống nhầm Production trước mỗi lệnh. Chi tiết + tiêu chí nghiệm thu tại `docs/DE_XUAT_MOI_TRUONG_UAT.md`.
- **Hệ quả:** Chờ đơn vị duyệt mới thiết lập; trong lúc chờ, mọi nghiệm thu/ghi thử vẫn hạn chế trên hệ thống thật.

---

### ADR-013: Cơ chế chống nhầm môi trường UAT/Production — fail-closed 4 lớp (Giai đoạn A)
- **Trạng thái:** ACCEPTED (đã chuẩn bị mã nguồn trên nhánh `chore/uat-isolation`; CHƯA merge, CHƯA push, CHƯA tạo tài nguyên cloud)
- **Ngày:** 17/10/2026
- **Bối cảnh:** Vercel auto-deploy `main` lên Production. Cần UAT độc lập nhưng không được để bất kỳ lệnh/tiến trình nào âm thầm trỏ vào DB Production — đặc biệt khi Preview thiếu biến có thể thừa hưởng credential Production, và `tsx` tự nạp `.env` khi chạy script.
- **Quyết định:** (1) Không tin `NODE_ENV`/`VERCEL_ENV` để xác định DB an toàn — dùng dấu nhận diện tường minh: `APP_ENV=uat` + allowlist `UAT_DB_PROJECT_REFS` + denylist `PRODUCTION_DB_PROJECT_REFS` + dấu tầng DB (`uat_marker`); (2) mọi thao tác ghi UAT đi qua script có guard (`npm run uat:migrate|seed|reset`), migrate mặc định dry-run, reset cần `--yes`; (3) lớp runtime `assertPreviewIsolation()` trong `src/server/db.ts`: trên Vercel Preview app TỪ CHỐI khởi động nếu không đạt kiểm tra (Production/local không ảnh hưởng); (4) không in connection string đầy đủ — chỉ dạng đã che mật khẩu; (5) reset từ chối nếu DB không có dấu UAT kể cả khi truyền nhầm tham số.
- **Hệ quả:** Preview Deployment không xác định được môi trường UAT sẽ fail-closed (kể cả nhánh tính năng sau này — đúng chính sách, tránh âm thầm nối Production). Giai đoạn B (tạo Supabase UAT + env Preview + push + migrate + seed + nghiệm thu) chỉ thực hiện khi người dùng xác nhận; chi tiết: `docs/UAT_GIAI_DOAN_A_BAN_GIAO.md`.

---

### ADR-014: Giai đoạn B0 — harden thao tác dữ liệu UAT, Storage và cấu hình Preview (trước khi tạo cloud)
- **Trạng thái:** ACCEPTED (mã nguồn trên nhánh `chore/uat-isolation`; CHƯA push, CHƯA tạo tài nguyên cloud)
- **Ngày:** 18/10/2026
- **Bối cảnh:** Rà soát trước khi tạo Supabase UAT phát hiện 3 lỗ hổng quy trình: (a) `uat:seed` cũ **làm trắng dữ liệu rồi nạp lại** — dễ phá dữ liệu UAT đang kiểm thử và không phân biệt "khởi tạo lần đầu" với "bổ sung"; (b) `src/server/storage.ts` có **fallback URL Supabase Production hardcode** — Preview/UAT thiếu biến sẽ âm thầm ghi tệp lên Storage Production; (c) Vercel Preview có thể thừa hưởng biến kiểu "All Environments" (credential Production) mà lớp chặn cũ chỉ kiểm tra DB, chưa kiểm tra JWT/Storage.
- **Quyết định:** (1) **Tách 3 lệnh độc lập**: `uat:bootstrap` (chỉ chạy trên DB trắng: 0 tài khoản + chưa có marker; tạo `uat_marker` **TRƯỚC** mọi thao tác xoá rồi mới chạy seed nền) · `uat:seed` (top-up **idempotent**, cần marker, KHÔNG xoá, từ chối nếu chưa bootstrap, không tự reset khi xung đột) · `uat:reset` (cần `--yes` + `--confirm-ref <ref>` khớp ref nhận diện + marker hợp lệ; xoá dữ liệu xong **DROP `uat_marker`** → DB trắng, muốn dùng lại phải bootstrap). (2) **Storage fail-closed**: bỏ mọi fallback — `resolveStorageConfig()` ném `StorageConfigError` khi thiếu/malformed URL/khóa; thêm `STORAGE_DRIVER=disabled` cho UAT đợt đầu (tắt lưu tệp chủ đích); lớp Preview từ chối URL Storage thuộc host Production đã biết `ekswvjbpqblssxcdwagi.supabase.co`. (3) **`assertPreviewIsolation()` mở rộng** qua hàm thuần `evaluatePreviewEnv(env)` (unit-test được): DB (ADR-013) + `JWT_SECRET` bắt buộc ≥ 32 ký tự + quy tắc Storage (disabled hợp lệ; driver supabase phải là host UAT và có khóa; R2 bị từ chối đợt đầu). (4) **Denylist built-in** luôn chứa ref Production đã biết kể cả khi `PRODUCTION_DB_PROJECT_REFS` trống — chặn kép khi cấu hình thiếu. (5) **Mật khẩu DEMO không hardcode**: dùng `SEED_DEMO_PASSWORD` (≥ 8 ký tự, quản lý ngoài git) hoặc sinh ngẫu nhiên **riêng từng tài khoản**, chỉ in MỘT LẦN khi bootstrap. (6) **`uat:migrate` thêm preflight** bắt buộc (kể cả dry-run): trạng thái schema + quy tắc marker/tài khoản + kiểm tra kết nối `DIRECT_URL` riêng, kèm hướng dẫn dùng **Session Pooler** khi máy không hỗ trợ IPv6 (sao chép nguyên chuỗi từ Dashboard, không tự ghép). (7) **Banner UI nhận diện UAT** ("MÔI TRƯỜNG UAT — DỮ LIỆU MÔ PHỎNG…") chỉ hiển thị khi `APP_ENV=uat`.
- **Hệ quả:** Seed thường an toàn để chạy lại nhiều lần trên UAT đang có dữ liệu; xoá dữ liệu chỉ xảy ra qua lệnh `uat:reset` có xác nhận kép; Preview thiếu bất kỳ biến bắt buộc nào (DB/JWT/Storage) đều fail-closed ngay khi khởi động; chạy lộn script trên máy có credential Production bị chặn bởi denylist mặc định. Rủi ro tồn đọng: ~20 script dev legacy còn mặc định `demo123` — KHÔNG dùng trên UAT, xử lý ở gói riêng. Hướng dẫn tạo Supabase UAT + biến Vercel Preview: `docs/UAT_GIAI_DOAN_B0_HARDEN.md`.
