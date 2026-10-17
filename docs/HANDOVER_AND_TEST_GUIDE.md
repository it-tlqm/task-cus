# TÀI LIỆU BÀN GIAO & HƯỚNG DẪN KIỂM THỬ NGHIỆM THU (UAT)
## HỆ THỐNG QUẢN LÝ KẾ HOẠCH & ĐIỀU HÀNH TÁC NGHIỆP HẢI QUAN CỬA KHẨU QUỐC TẾ TÀ LÙNG
**Dự án:** `talung-cus-work`  
**Google Stitch Project:** `1706229019122664463`  
**Ngày bàn giao:** 10/10/2026  
**Trạng thái hệ thống:** ĐÃ SẴN SÀNG KIỂM THỬ NGHIỆM THU (100% BUILD PASS, 24/24 AT CRITERIA PASS)

---

## 🔄 CẬP NHẬT 17/10/2026 (đọc trước khi dùng các mục bên dưới)

- **Hệ thống đang chạy thật tại:** `https://task-cus.vercel.app` (Vercel + Supabase). Mục I bên dưới (localhost) chỉ còn dùng cho môi trường phát triển.
- **Tài khoản demo cũ đã bị xóa khỏi hệ thống** — bảng tài khoản ở mục II là tài liệu lịch sử, KHÔNG dùng để đăng nhập. Tài khoản thật do quản trị cấp riêng (không ghi mật khẩu vào tài liệu bàn giao).
- **Đăng nhập chấp nhận nhiều định dạng gõ** (tên đăng nhập hoặc mã cán bộ): không phân biệt hoa/thường; bỏ qua dấu `-`, `_`, `.`, khoảng trắng; bỏ tiền tố danh sách ("1.", "1)"); tự khớp các dạng đệm số 0 (`cb018` ↔ `cb0018`). Khớp trùng nhiều tài khoản → từ chối. Sai mật khẩu 10 lần/10 phút → tạm khóa 10 phút.
- **Phân hệ Giao ban (bổ sung mới):** Số liệu giao ban / Nhập số liệu (phân công, có thể bật luồng Nháp → Gửi kiểm tra → Xác nhận) / Báo cáo giao ban (xuất Word theo mẫu, lưu phiên bản snapshot — đã lưu thì sửa số nguồn không đổi) / Cấu hình số liệu (49 chỉ tiêu, mốc lũy kế, chỉ tiêu giao — dành cho lãnh đạo/quản trị).
- **Kiểm tra sức khỏe hệ thống:** `GET /api/health` trả trạng thái DB + **mã commit đang chạy** (dùng đối chiếu phiên bản khi nghiệm thu).
- **Tài liệu mới cần đọc kèm:** `GIAO_BAN_SO_LIEU_PHASE1_PHAN_TICH.md` · `ANH_XA_BIEU_MAU_DANH_GIA.md` (bản 2 — đính chính; thay tên cũ `KPI_2C_2D_2E_ANH_XA_CONG_THUC.md`) · `PHAN_LOAI_XAC_NHAN_49_CHI_TIEU.md` · `TRANG_THAI_YC_01_25.md` · `DE_XUAT_MOI_TRUONG_UAT.md` · `RA_SOAT_AN_TOAN_DANG_NHAP_VA_PHAN_QUYEN.md` · `UAT_GIAI_DOAN_A_BAN_GIAO.md` · `UAT_GIAI_DOAN_B0_HARDEN.md`.

### Cập nhật tiếp ngày 17/10/2026 (đợt 2 — sau rà soát lại toàn bộ `Dữ liệu.zip`)

- **ĐÍNH CHÍNH quan trọng:** biểu **01A/01B/02A/02B đã có** trong `Dữ liệu.zip` (nằm trong workbook cá nhân dạng sheet — không chỉ ở file có chữ "Mẫu"). Đã trích xuất **công thức Excel gốc** (Bảng 1 → 01A/01B → 02A/02B; tổng điểm = Điểm Mục I + 70% × Mục II). Kết luận cũ "chưa có 02A/02B" **không còn hiệu lực** → `ANH_XA_BIEU_MAU_DANH_GIA.md`.
- **Giữ nguyên, không thay đổi hệ thống:** 49 chỉ tiêu **chưa bật kể cả mức A**; mốc Tuần 41 **chưa xác nhận**; chỉ tiêu BTC/UBND/KH tháng **chưa nhập**; **chưa xoay JWT_SECRET**; **không xóa biến môi trường Vercel** trong bước này; **không migration/seed/deploy code** đợt này (chỉ tài liệu).
- **Rà soát đăng nhập (đợt 2):** an toàn — 20 tài khoản hiện có không trùng biến thể; alias đệm số 0 hoạt động đúng; khóa đếm dùng chung theo khóa chuẩn hóa; alias không lách được tài khoản khóa. 3 khuyến nghị (1 quan trọng: chặn trùng alias khi **tạo** tài khoản) → `RA_SOAT_AN_TOAN_DANG_NHAP_VA_PHAN_QUYEN.md`.
- **Nguyên tắc phân quyền (đơn vị nhấn mạnh):** quản trị hệ thống **không mặc nhiên** có thẩm quyền xác nhận số liệu thuế/kết quả nghiệp vụ — đã rà soát; ghi nhận 1 điểm tiềm ẩn cần xử lý khi được lệnh (module số liệu đang coi SYSTEM_ADMIN là "quản trị số liệu" qua quyền `system.config`; hiện **chưa có** tài khoản SYSTEM_ADMIN nào).
- **Đề xuất môi trường UAT riêng:** chỉ đề xuất (Supabase project #2 + Vercel Preview scoped) → `DE_XUAT_MOI_TRUONG_UAT.md`. **Chưa tạo/migrate/seed.**
- **Cập nhật YC:** bổ sung nội dung 6 mã YC-10/15/17/23/24/25 → `TRANG_THAI_YC_01_25.md`.
- **Gói công việc tiếp theo đề xuất (duy nhất 1 gói):** thiết lập **môi trường UAT độc lập** để nghiệm thu an toàn (tiêu chí nghiệm thu chi tiết trong doc UAT).

### Cập nhật 17/10/2026 (Giai đoạn A — chuẩn bị UAT trên nhánh riêng)

- **Giai đoạn A của gói UAT đã chuẩn bị xong trên nhánh `chore/uat-isolation` (CHƯA push):** guard chống nhầm DB 4 lớp (fail-closed), bộ script `npm run uat:migrate/seed/reset` (migrate dry-run mặc định, reset cần `--yes` + dấu `uat_marker`), selftest 20 test PASS, `.env.uat.example`, lớp runtime chặn Preview thiếu biến (`assertPreviewIsolation`).
- **Chưa tạo tài nguyên cloud, chưa migrate/seed, chưa đổi Production.** Chi tiết bàn giao 8 mục + checklist nghiệm thu 14 điểm + 2 bài test bảo mật bắt buộc: `UAT_GIAI_DOAN_A_BAN_GIAO.md`.

### Cập nhật 18/10/2026 (Giai đoạn B0 — harden trước khi kết nối cloud)

- **Tách cơ chế dữ liệu UAT thành 3 lệnh độc lập:** `npm run uat:bootstrap` (khởi tạo lần đầu — chỉ chạy trên DB trắng, không phá hủy, tạo dấu `uat_marker` TRƯỚC mọi thao tác xoá) · `npm run uat:seed` (bổ sung idempotent — **KHÔNG xoá dữ liệu đang có**, chạy lại không tạo trùng) · `npm run uat:reset -- --yes --confirm-ref <ref>` (thao tác phá hủy **độc lập**, cần dấu `uat_marker` + xác nhận kép; sau reset phải bootstrap lại).
- **Storage bỏ hoàn toàn fallback Production:** thiếu cấu hình ⇒ lỗi cấu hình an toàn (không tự dùng URL cũ); UAT đợt đầu đặt `STORAGE_DRIVER="disabled"` (tắt lưu tệp chủ đích); Preview/UAT từ chối URL Storage Production đã biết.
- **Mật khẩu DEMO không còn hardcode:** seed dùng `SEED_DEMO_PASSWORD` (quản lý riêng ngoài git) hoặc sinh ngẫu nhiên và in **một lần** khi chạy; tài liệu/git không lưu giá trị.
- **Guard mở rộng:** denylist luôn chứa ref Production đã biết (kể cả khi biến môi trường trống); `uat:migrate` có preflight + kiểm tra kết nối DIRECT_URL (gợi ý Session Pooler khi máy thiếu IPv6); selftest **56 + 17 test PASS**; typecheck + build PASS.
- **Giao diện UAT:** banner "MÔI TRƯỜNG UAT — DỮ LIỆU MÔ PHỎNG…" chỉ hiển thị khi `APP_ENV=uat` (Preview UAT).
- **Chưa thực hiện thao tác cloud nào trong B0.** Chi tiết bàn giao 8 mục + bước tạo Supabase/Vercel: `UAT_GIAI_DOAN_B0_HARDEN.md`.

---

## I. THÔNG TIN KẾT NỐI HỆ THỐNG

| Thành phần | Thông số / Địa chỉ truy cập |
| :--- | :--- |
| **Địa chỉ WebApp** | `http://localhost:3000` (hoặc `http://localhost:3000/login`) |
| **Cơ sở dữ liệu** | PostgreSQL (`talung_cus_work`), kết nối qua Prisma ORM |
| **Môi trường chạy** | Node.js / Next.js Production Server (Port 3000) |
| **Khuyến nghị trình duyệt** | Google Chrome, Microsoft Edge, Safari (Hỗ trợ tốt Desktop & Mobile DevTools) |

---

## II. DANH SÁCH TÀI KHOẢN ĐĂNG NHẬP & PHÂN QUYỀN

**ĐÃ VÔ HIỆU HÓA (17/10/2026):** toàn bộ tài khoản demo cũ và mật khẩu chung đã bị xóa khỏi hệ thống — bảng dưới đây chỉ mang tính lịch sử, KHÔNG dùng để đăng nhập.

| STT | Tên đăng nhập | Họ và tên | Chức danh & Đơn vị | Vai trò (Role) & Phạm vi (Scope) | Chức năng nghiệp vụ chính |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **`lanhdao`** | Đ/c Hoàng Văn Định | Chi cục trưởng<br>Ban Lãnh đạo Chi cục | `UNIT_LEADER`<br>Toàn đơn vị (`ORGANIZATION`) | - Xem Dashboard điều hành toàn diện<br>- Phê duyệt kế hoạch công tác toàn chi cục<br>- Xuất file Excel Mẫu A & Mẫu B<br>- Chốt kỳ số liệu, sinh mã băm SHA-256 |
| **2** | **`truongnhom_a`** | Đ/c Nguyễn Văn An | Trưởng bộ phận<br>BP Thủ tục Hải quan A | `DEPARTMENT_LEADER`<br>Bộ phận A (`DEPARTMENT`) | - Lập và trình duyệt kế hoạch Bộ phận A<br>- Giao việc, chỉ định cán bộ chủ trì/phối hợp<br>- Xét duyệt gia hạn hạn chót nhiệm vụ<br>- Xuất báo cáo thuộc Bộ phận A |
| **3** | **`canbo_a`** | Đ/c Trần Thị Mai | Cán bộ công chức<br>BP Thủ tục Hải quan A | `STAFF`<br>Bộ phận A (`DEPARTMENT`) | - Tác nghiệp tại trang "Việc của tôi"<br>- Khai báo đầu việc cá nhân biến động (3-6 việc)<br>- Ghi nhật ký thường xuyên & **1-chạm Không phát sinh**<br>- Bị chặn tải Excel (HTTP 403), chặn sửa việc Đội B |
| **4** | **`canbo_b`** | Đ/c Lê Hoàng Quân | Cán bộ công chức<br>BP Giám sát Hải quan B | `STAFF`<br>Bộ phận B (`DEPARTMENT`) | - Thực hiện nhiệm vụ kiểm tra giám sát Đội B<br>- Dùng để kiểm tra phân tách dữ liệu chống IDOR |
| **5** | **`admin`** | Đ/c Đặng Quốc Bảo | Quản trị viên hệ thống | `SYSTEM_ADMIN`<br>Hệ thống kỹ thuật | - Quản trị cơ cấu tổ chức & danh mục<br>- Trình thiết kế biểu mẫu động (Dynamic Forms v1->v2)<br>- Tra cứu lịch sử kiểm toán bất biến (Audit Trail)<br>- Bị Scope Guard chặn truy cập việc nghiệp vụ |

---

## III. DANH MỤC 16 MÀN HÌNH CHUẨN GOOGLE STITCH & TRANG HỆ THỐNG

### 1. Phân hệ Desktop (Màn hình máy tính)
| STT | Screen ID (Stitch) | Tên màn hình | Đường dẫn URL | Mô tả & Thành phần kiểm tra |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `089086aec3864b019c5af41b1319cf82` | Đăng nhập Desktop | `/login` | Bố cục 2 cột, form đăng nhập, 4 nút chọn nhanh tài khoản, ghi nhớ phiên |
| 2 | `12417506320912864407` | Dashboard KPI Điều hành | `/dashboard` | Thẻ chỉ số KPI, tỷ lệ hoàn thành, biểu đồ tiến độ 5 nhóm nghiệp vụ |
| 3 | `2443cdf63e214979b5a74c40779511ba` | Kế hoạch công tác | `/plans` | Danh sách kế hoạch tuần/tháng, trạng thái DRAFT/SUBMITTED/APPROVED |
| 4 | `25d2bbef1eed4a3bb5aef7fcee376979` | Danh sách nhiệm vụ | `/tasks` | Bộ lọc nghiệp vụ, tìm kiếm, phát lệnh giao việc, trạng thái tiến độ |
| 5 | `26cca4106e7047f0af538a76d53f9338` | Chi tiết nhiệm vụ | `/tasks/[id]` | Thông tin chi tiết, nhật ký cập nhật, đề xuất gia hạn, người phối hợp |
| 6 | `453d42cded034a6b807f9d88dcb5548d` | Việc của tôi | `/my-work` | Danh mục đầu việc cá nhân, cập nhật tiến độ tức thời, nộp nghiệm thu |
| 7 | `6835e08c233044cebdd3c966fef7fb1e` | Báo cáo & Thống kê | `/reports` | Xuất Excel Mẫu A (8 cột gốc), Mẫu B (13 cột chi tiết), Chốt kỳ SHA-256 |
| 8 | `d8279bd2bf0c4198b665f567223d0bf4` | Phê duyệt điều hành | `/approvals` | Nạp dữ liệu PostgreSQL: Nghiệm thu hoàn thành, Duyệt kế hoạch, Cho phép lùi hạn |

### 2. Phân hệ Mobile (Giao diện di động - Kiểm tra tại F12 DevTools hoặc thiết bị di động)
| STT | Screen ID (Stitch) | Tên màn hình | Đường dẫn URL | Mô tả & Thành phần kiểm tra |
| :---: | :--- | :--- | :--- | :--- |
| 8 | `6c85595ba47745ae9075391d1e280f87` | Đăng nhập Mobile | `/login` (Mobile) | Giao diện di động gọn gàng, bàn phím số/chữ tối ưu touch |
| 9 | `6de0e0a4a10f429b9af634b4709465ea` | Mobile Dashboard | `/dashboard` | Thẻ KPI cuộn dọc, Bottom Navigation bar, thông báo nổi |
| 10 | `76ee03a9efeb4a9a8c27ab0ddcaf0283` | Mobile Việc của tôi | `/my-work` | Danh sách nhiệm vụ chạm vuốt mượt mà, cập nhật 1 chạm |
| 11 | `7b483d3d95784cad9377ed26e2e6fd08` | Mobile Chi tiết việc | `/tasks/[id]` | Thẻ tiến độ, nút đề xuất lùi hạn, lịch sử hoạt động dạng timeline |
| 12 | `a1afd1c794c6454a8e161b43f25f4024` | Mobile Kế hoạch | `/plans` | Thẻ kế hoạch rút gọn, bộ lọc tuần/tháng linh hoạt |
| 13 | `a4e5421378a643b8a65a7ec5600b17aa` | Mobile Danh sách việc | `/tasks` | Danh sách dạng thẻ card tối ưu màn hình cảm ứng |
| 14 | `a82b540bccfa44f18a4613e415e5efa4` | Nhật ký công tác | `/routine` | Ghi nhận công việc định kỳ, **Nút 1-chạm "Không phát sinh"** |
| 15 | `cf3acf4ac7ce43edbb7642ce7bf521a9` | Thông báo & Cảnh báo | `/notifications` | Cảnh báo hạn chót khẩn cấp, nhắc việc định kỳ, đếm ngược |
| 16 | `d8279bd2bf0c...` / `e60360...` | Mobile Phê duyệt | `/approvals` | Trình duyệt và trả lại kế hoạch/gia hạn kèm lý do chỉ đạo |

### 3. Phân hệ Quản trị & Mở rộng (Milestone 4)
| STT | Phân hệ | Đường dẫn URL | Mô tả chức năng |
| :---: | :--- | :--- | :--- |
| 17 | Quản trị tổ chức | `/admin/organization` | Sơ đồ cây 6 phòng ban đơn vị, lịch sử bổ nhiệm & phân công |
| 18 | Biểu mẫu động | `/admin/forms` | Trình thiết kế biểu mẫu động (Dynamic Form Builder), phát hành v1 $\rightarrow$ v2 bất biến |
| 19 | Kiểm toán an ninh | `/admin/audit` | Tra cứu vết kiểm toán bất biến (Audit Trail) từ PostgreSQL |
| 20 | Cấu hình hệ thống | `/admin/system` | Tham số cấu hình vận hành, danh mục nhóm nghiệp vụ |

---

## IV. KỊCH BẢN KIỂM THỬ TỪNG BƯỚC CHO NGƯỜI DÙNG (UAT TEST STEPS)

### KỊCH BẢN 1: LÃNH ĐẠO ĐƠN VỊ ĐIỀU HÀNH & XUẤT BÁO CÁO EXCEL
1. **Đăng nhập:** Mở trình duyệt vào `http://localhost:3000/login`, nhập `lanhdao` với mật khẩu demo (giá trị in ra một lần khi chạy seed/bootstrap — không lưu trong tài liệu).
2. **Kiểm tra Dashboard:** Hệ thống tự động chuyển vào `/dashboard`. Kiểm tra 4 thẻ KPI tổng quan (Tổng nhiệm vụ, Tỷ lệ hoàn thành, Đúng hạn, Chậm tiến độ).
3. **Kiểm tra Xuất Excel:**
   - Vào menu **Báo cáo & Thống kê** (`/reports`).
   - Nhấn nút **"Xuất Kế hoạch Tuần (Mẫu A)"**: Trình duyệt sẽ tải về file `KeHoachTuan_MauA_...xlsx`. Mở file trên Microsoft Excel: Kiểm tra đúng tiêu chuẩn văn bản nhà nước, khối tiêu đề "CỤC HẢI QUAN TỈNH CAO BẰNG", bảng 8 cột A1:H1, 5 nhóm nghiệp vụ.
   - Nhấn nút **"Xuất Chi tiết Đầu việc (Mẫu B)"**: Tải về file `ChiTietDauViec_MauB_...xlsx` gồm 13 cột phân tích chi tiết.
4. **Kiểm tra Chốt kỳ số liệu (Snapshot SHA-256):**
   - Tại trang `/reports`, cuộn xuống mục "Khóa kỳ & Tạo Snapshot".
   - Nhấn nút **"Chốt kỳ số liệu"**. Hệ thống khóa kỳ thành công (`isLocked=true`) và hiển thị mã băm bảo mật SHA-256 bất biến (ví dụ `SHA256:838348a3...`).

---

### KỊCH BẢN 2: TRƯỞNG BỘ PHẬN ĐIỀU HÀNH & GIAO VIỆC
1. **Đăng nhập:** Đăng xuất hoặc mở tab ẩn danh mới, đăng nhập tài khoản `truongnhom_a` với mật khẩu demo (giá trị in ra khi chạy seed/bootstrap).
2. **Kiểm tra Kế hoạch:** Vào `/plans`, xem kế hoạch công tác của Đội Nghiệp vụ A.
3. **Phân công & Phối hợp:** Vào `/tasks`, chọn 1 nhiệm vụ. Xem danh sách người chủ trì và các cán bộ phối hợp (multi-assignee).
4. **Quản lý lùi hạn chót:** Nếu cán bộ gửi yêu cầu lùi hạn, Trưởng bộ phận vào mục duyệt hạn: Hệ thống bảo toàn nguyên vẹn `originalDeadline` (hạn gốc), chỉ gia hạn ngày kết thúc thực tế kèm ghi chú phê duyệt.

---

### KỊCH BẢN 3: CÁN BỘ CÔNG CHỨC TÁC NGHIỆP & 1-CHẠM KHÔNG PHÁT SINH
1. **Đăng nhập:** Đăng nhập tài khoản `canbo_a` với mật khẩu demo (giá trị in ra khi chạy seed/bootstrap).
2. **Quản lý Việc của tôi:**
   - Vào `/my-work`. Cán bộ thấy danh sách 3 đến 6 đầu việc thực tế trong tuần (không bị ép buộc checklist tĩnh 48 dòng).
   - Thử kéo thanh tiến độ hoặc cập nhật tình trạng công việc lên 100%. Nhiệm vụ chuyển trạng thái `WAITING_REVIEW` (Chờ nghiệm thu).
3. **Nhật ký công tác & 1-chạm Không phát sinh:**
   - Vào trang **Nhật ký công tác** (`/routine`).
   - Tìm mục hoạt động thường xuyên (ví dụ: *Kiểm tra hàng hóa luồng đỏ*).
   - Nhấn nút **"Không phát sinh" (1-chạm)**: Bản ghi được lưu ngay với trạng thái `NOT_OCCURRED`, không ép cán bộ phải nộp số liệu giả và không tính là vi phạm hay hạ tỷ lệ hoàn thành.
4. **Kiểm tra Hộp thư Cảnh báo:**
   - Vào `/notifications`. Cán bộ thấy thông báo việc khẩn cấp sắp đến hạn kèm thẻ màu đỏ cam và thời gian đếm ngược.

---

### KỊCH BẢN 4: KIỂM THỬ AN NINH PHÂN QUYỀN (ANTI-IDOR & BẢO VỆ DỮ LIỆU)
1. **Thử nghiệm Cán bộ không có quyền xuất file:**
   - Khi đang đăng nhập bằng `canbo_a`, thử truy cập trực tiếp đường dẫn tải Excel: `http://localhost:3000/api/reports/export?template=legacy`.
   - **Kết quả kỳ vọng:** Hệ thống trả về lỗi **HTTP 403 Forbidden** (*"Tài khoản không có quyền xuất báo cáo"*).
2. **Thử nghiệm Truy cập chéo bộ phận (Scope Guard Anti-IDOR):**
   - Cán bộ Đội A không thể sửa hay xem nhiệm vụ của Đội B. Mọi hành vi can thiệp chéo đều bị chặn lại và hệ thống tự động ghi nhật ký `IDOR_ATTEMPT_BLOCKED` vào cơ sở dữ liệu.
3. **Thử nghiệm Quản trị viên kỹ thuật:**
   - Đăng nhập `admin` với mật khẩu demo (giá trị in ra khi chạy seed/bootstrap).
   - Vào `/admin/audit` để xem toàn bộ lịch sử kiểm toán bảo mật.
   - Khi Admin cố truy cập API nhiệm vụ nghiệp vụ (`/api/tasks`), hệ thống trả về HTTP 403 Forbidden để bảo vệ bí mật công tác nghiệp vụ.

---

### KỊCH BẢN 5: QUẢN TRỊ VIÊN THIẾT KẾ BIỂU MẪU ĐỘNG (DYNAMIC FORM BUILDER)
1. **Đăng nhập:** Đăng nhập `admin` với mật khẩu demo (giá trị in ra khi chạy seed/bootstrap).
2. **Mở trình thiết kế:** Vào `/admin/forms`.
3. **Tạo & Phát hành phiên bản mới:**
   - Thêm trường dữ liệu (ví dụ: *Biển số xe*, *Số container*, *Tình trạng seal*).
   - Xem trước giao diện hiển thị ngay lập tức (Live Preview).
   - Nhấn **"Phát hành phiên bản mới"**: Hệ thống tạo bản ghi phiên bản mới (v1 $\rightarrow$ v2) trong PostgreSQL, tự động đánh dấu phiên bản cũ là `SUPERSEDED` mà không xóa hay làm xáo trộn dữ liệu lịch sử đã nộp.

---

## V. KẾT QUẢ KIỂM THỬ KỸ THUẬT TỰ ĐỘNG (24/24 TIÊU CHÍ PASS)

Toàn bộ 24 tiêu chí chấp nhận đã được kiểm tra nghiêm ngặt bằng kịch bản tự động `scripts/run-full-acceptance-suite.ts`:

```
================================================================================
       TALUNG-CUS-WORK — TOÀN BỘ 24 TIÊU CHÍ NGHIỆM THU (AT-01 -> AT-24)        
================================================================================

PHẦN 1: TỔ CHỨC, NHÂN SỰ & DANH MỤC MẪU (AT-01, AT-02)
  [AT-01] Cơ cấu tổ chức & lịch sử phân công nhân sự     -> ✓ PASS
  [AT-02] Nhập danh mục 5 nhóm và 48 hoạt động mẫu       -> ✓ PASS

PHẦN 2: CHẾ ĐỘ BÁO CÁO & ĐẦU VIỆC CÁ NHÂN LINH HOẠT (AT-03 -> AT-07, AT-21)
  [AT-03] Chế độ ON_OCCURRENCE không phát sinh trong kỳ  -> ✓ PASS
  [AT-04] Xác nhận 1-chạm 'Không phát sinh' cho việc định kỳ -> ✓ PASS
  [AT-05] Cảnh báo việc định kỳ đến hạn chưa báo cáo     -> ✓ PASS
  [AT-06] Chế độ NO_REPORT không sinh nghĩa vụ báo cáo   -> ✓ PASS
  [AT-07] Chế độ ON_ASSIGNMENT khi chưa được giao việc   -> ✓ PASS
  [AT-21] Danh mục đầu việc cá nhân biến động theo kỳ    -> ✓ PASS

PHẦN 3: LIÊN KẾT ĐA KỲ, ĐIỀU HÀNH & PHÊ DUYỆT (AT-08 -> AT-11, AT-22)
  [AT-08] Một Task liên kết đa kỳ đếm DISTINCT Task ID   -> ✓ PASS
  [AT-09] Cập nhật hoàn thành chuyển WAITING_REVIEW      -> ✓ PASS
  [AT-10] Bảo toàn hạn gốc khi phê duyệt gia hạn nhiệm vụ -> ✓ PASS
  [AT-11] Chu trình phê duyệt kế hoạch DRAFT->RETURN->APPROVE -> ✓ PASS
  [AT-22] Phân công chủ trì và phối hợp đa cán bộ        -> ✓ PASS

PHẦN 4: BÁO CÁO, EXCEL ENGINE & AN TOÀN FORMULA (AT-13, AT-14, AT-17, AT-23)
  [AT-13] Xuất Excel Mẫu A chuẩn Kế hoạch công tác.xlsx  -> ✓ PASS
  [AT-14] Xuất Excel Mẫu B chi tiết theo từng đầu việc   -> ✓ PASS
  [AT-17] Kiểm soát quyền reports.export khi tải file Excel -> ✓ PASS
  [AT-23] Triệt tiêu lỗ hổng Formula / CSV Injection     -> ✓ PASS

PHẦN 5: BIỂU MẪU ĐỘNG, SNAPSHOT & BẢO MẬT HỆ THỐNG (AT-12, AT-15, AT-16, AT-18, AT-19, AT-20, AT-24)
  [AT-12] Phiên bản biểu mẫu động bất biến (Dynamic Forms) -> ✓ PASS
  [AT-15] Chốt kỳ báo cáo và Snapshot mã băm SHA-256     -> ✓ PASS
  [AT-16] Chặn đứng hành vi truy cập chéo đơn vị (Anti-IDOR) -> ✓ PASS
  [AT-18] Khóa tài khoản Quản trị kỹ thuật khỏi dữ liệu nghiệp vụ -> ✓ PASS
  [AT-19] Chuẩn hóa mã phản hồi HTTP (200, 201, 307, 401, 403) -> ✓ PASS
  [AT-20] Giao diện chuẩn Responsive 8 Viewports (2560px->360px) -> ✓ PASS
  [AT-24] Ghi vết Audit Trail kiểm toán bất biến         -> ✓ PASS

================================================================================
TỔNG KẾT BỘ KIỂM THỬ CHẤP NHẬN: 24/24 TIÊU CHÍ ĐẠT CHUẨN (100% PASS)
================================================================================
```

---

## VI. CÁC LỆNH KIỂM THỬ NHANH DÀNH CHO KỸ THUẬT VIÊN

Nếu cần chạy lại các kịch bản kiểm tra tự động độc lập qua dòng lệnh Terminal:
```bash
# 1. Chạy toàn bộ 24 tiêu chí nghiệm thu chấp nhận
npx tsx scripts/run-full-acceptance-suite.ts

# 2. Kiểm thử riêng Milestone 3 (Báo cáo, Excel Exporter, Formula Sanitizer, Routine)
npx tsx scripts/test-milestone-3.ts

# 3. Kiểm thử an ninh bảo mật & Chống IDOR (Scope Guard)
npx tsx scripts/test-security-suite.ts

# 4. Kiểm tra Responsive 8 Viewports trên 16 màn hình
npx tsx scripts/verify-responsive-viewport.ts
```

---
*Hệ thống hiện đang duy trì hoạt động ổn định trên máy chủ nội bộ. Quý Lãnh đạo và các bộ phận có thể bắt đầu quá trình kiểm thử thực tế.*
