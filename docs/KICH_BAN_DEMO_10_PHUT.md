# KỊCH BẢN DEMO 10 PHÚT — HỆ THỐNG QUẢN LÝ KẾ HOẠCH & CÔNG VIỆC

**Ngày:** 02/11/2026
**Môi trường:** Production — https://task-cus.vercel.app
**Tài khoản demo:** tài khoản lãnh đạo đơn vị (có quyền duyệt) + 1 tài khoản cán bộ
**Thiết bị:** máy tính, trình duyệt Edge/Chrome, màn hình 1600×900

---

## A. CHUẨN BỊ TRƯỚC 15 PHÚT

### A0. Tập dượt trên máy local

```powershell
# Tạo dữ liệu demo (xóa bản cũ rồi tạo lại)
pnpm seed:demo

# Kiểm tra nhanh
pnpm seed:demo -- --check

# Xóa toàn bộ dữ liệu demo
pnpm seed:demo -- --reset
```

Tài khoản local:

| Tài khoản | Mật khẩu | Vai |
|---|---|---|
| `demold01` | `demo123` | Lãnh đạo đơn vị |
| `democb01` | `LocalTest@2026` | Cán bộ |
| `democb02` | `LocalTest@2026` | Cán bộ |

Dữ liệu seed tạo sẵn:

- 1 kế hoạch tuần 45 (DRAFT) + 2 hạng mục.
- 3 đầu việc: 2 đang thực hiện, 1 đã gửi kết quả (chờ xác nhận).
- 4 nhiệm vụ:
  - `DEMO-WF-001` chờ nghiệm thu (SL giao 12).
  - `DEMO-WF-002` đang thực hiện (SL giao 8).
  - `DEMO-WF-003` đã hoàn thành (10/10, có sản phẩm QĐ1277).
  - `DEMO-WF-004` đã hoàn thành, có 1 người phối hợp đã ACCEPT.
- KQ tháng 11 đã đồng bộ sẵn cho 2 cán bộ.

> Script chỉ chạy trên local. Không chạy trên Production.

### A1. Trên Production (nếu demo trực tiếp)

- [ ] Đăng nhập sẵn tài khoản lãnh đạo ở tab 1.
- [ ] Đăng nhập sẵn tài khoản cán bộ ở tab 2 (để demo nhận việc).
- [ ] `Ctrl + F5` tất cả các trang sẽ demo để tránh cache.
- [ ] Chuẩn bị sẵn trên Production:
  - 1 kế hoạch tuần tháng 11 (DRAFT) có 2–3 đầu việc.
  - 1 nhiệm vụ đang **Chờ nghiệm thu** (WAITING_REVIEW).
  - 1 đầu việc kế hoạch đang **Chờ xác nhận** (SUBMITTED).
- [ ] Nếu dữ liệu trống: tạo trước 1 nhiệm vụ và bấm gửi hoàn thành bằng tài khoản cán bộ.
- [ ] Tắt thông báo trình duyệt, điện thoại.

> Nếu buổi họp không có mạng: mở sẵn ảnh chụp các màn hình trong `docs/screenshots/`.

---

## B. KỊCH BẢN 10 PHÚT

### 0:00 – 1:00 · Mở đầu

**Nói:**
> “Hệ thống đi theo 5 bước: Kế hoạch → Việc của tôi → Giao việc → Duyệt → Kết quả tháng. Mỗi bước có người chịu trách nhiệm rõ ràng, số liệu tự chảy về KQ tháng, không phải nhập lại.”

**Chiếu:** trang **Tổng quan**, chỉ vào dải **Luồng công việc** trên đầu trang.

---

### 1:00 – 3:00 · Kế hoạch và giao việc

**Bấm:** menu **Kế hoạch** → **Tạo kế hoạch** (nếu chưa có) → **+ Thêm đầu việc mới**.

**Nói:**
> “Kế hoạch tuần là gốc. Mỗi đầu việc có người phụ trách, hạn, nhóm nghiệp vụ.”

**Bấm:** trong form đầu việc, chọn **danh mục TX** (hoặc sản phẩm QĐ1277) → bảng nguồn hiện ra.

**Nói:**
> “Chỉ khi gắn danh mục thường xuyên hoặc sản phẩm QĐ1277 mới cần nhập số lượng giao. Việc không có nguồn thì không nhập số lượng, chỉ ghi nhận.”

**Bấm:** lưu đầu việc → **Trình duyệt kế hoạch** → (chuyển tab lãnh đạo) **Duyệt**.

**Kết quả mong đợi:** kế hoạch chuyển **Đã duyệt**.

**Nếu lỗi:** dùng kế hoạch đã chuẩn bị sẵn, bỏ qua bước tạo.

---

### 3:00 – 4:30 · Cán bộ thực hiện

**Chuyển tab cán bộ:** menu **Việc của tôi**.

**Bấm:** mở nhiệm vụ → cập nhật tiến độ → **Hoàn thành**.

**Nói:**
> “Cán bộ nhập số lượng hoàn thành và ngày hoàn thành ngay khi gửi. Hệ thống bắt buộc số lượng nếu nhiệm vụ có nguồn TX/QĐ1277.”

**Kết quả mong đợi:** nhiệm vụ chuyển **Chờ nghiệm thu**.

---

### 4:30 – 5:30 · Lãnh đạo duyệt

**Chuyển tab lãnh đạo:** menu **Duyệt & xác nhận**.

**Bấm:** mở hồ sơ nhiệm vụ → **Đồng ý**.

**Nói:**
> “Khi nghiệm thu, hệ thống tự chốt ngày hoàn thành và số lượng hoàn thành nếu cán bộ để trống. Không còn cảnh KQ tháng thiếu dữ liệu.”

**Bấm:** nút **Xác nhận kết quả đầu việc** → mở danh sách đầu việc chờ xác nhận → xác nhận 1 dòng.

**Kết quả mong đợi:** nhiệm vụ **Hoàn thành**, đầu việc **Đã xác nhận**.

---

### 5:30 – 7:00 · Kết quả tháng

**Bấm:** menu **Kết quả tháng**.

**Nói:**
> “Màn hình mặc định xem **Tất cả cán bộ**, có cột Cán bộ. Một lần bấm đồng bộ là tổng hợp cho toàn đơn vị.”

**Bấm:** chọn **Tháng 11 / 2026** → **Đồng bộ KQ tháng**.

**Chỉ vào bảng:**
- Cột **Giao** — số lượng giao.
- Cột **Hoàn thành** — số lượng hoàn thành.
- Cột **Mã SP · Hệ số** — sản phẩm QĐ1277 và hệ số.
- Nhãn **Đủ điều kiện tổng hợp chính thức** / **Dự thảo**.

**Nói:**
> “Dòng đủ điều kiện là đã xác nhận đầu việc, sản phẩm đã xác nhận, có hệ số và đủ ngày/số lượng. Thiếu căn cứ thì vẫn ghi nhận nhưng không tính điểm.”

**Bấm:** chọn 1 cán bộ → xem **Điểm tính thử Bảng 1**.

**Kết quả mong đợi:** có dòng KQ tháng 11; điểm tính thử hiển thị hoặc báo thiếu căn cứ.

**Nếu lỗi:** bấm **Đồng bộ KQ tháng** lần 2; nếu vẫn trống, kiểm tra đúng tháng/năm.

---

### 7:00 – 8:00 · Báo cáo Excel

**Bấm:** menu **Báo cáo** → **Xuất Excel** (Mẫu A).

**Mở file vừa tải**, chuyển sang sheet **Lịch công tác**.

**Nói:**
> “Ngoài bảng kế hoạch, file báo cáo có thêm sheet Lịch công tác: việc đến hạn và nghỉ phép đã duyệt trong kỳ.”

**Kết quả mong đợi:** file mở được, có 2 sheet: **Biểu Kế Hoạch Tuần** và **Lịch công tác**.

---

### 8:00 – 9:00 · Chấm công và khóa kỳ

**Bấm:** menu **Chấm công** → lùi về tháng trước.

**Nói:**
> “Kỳ chấm công có thể khóa để không sửa số sau khi chốt. Bật/tắt trong Cấu hình hệ thống, không khóa cứng.”

**Bấm:** **Quản trị → Cấu hình hệ thống** → dòng `attendance.lockPastMonths`.

**Nói:**
> “Đang để TẮT. Khi đơn vị chốt số tháng nào thì bật, tháng trước sẽ chỉ xem và xuất Excel.”

---

### 9:00 – 9:30 · Nhắc việc tự động

**Nói (không thao tác):**
> “16:30 hằng ngày hệ thống nhắc người trực bàn giao ca, nhắc chấm công và nhắc nhập số liệu. 00:00 ngày 02 hằng tháng tự đồng bộ KQ tháng trước.”

---

### 9:30 – 10:00 · Chốt

**Nói:**
> “Hệ thống đã sẵn sàng. Việc cần chốt hôm nay: bắt đầu từ tháng 11, ai duyệt kế hoạch, ai xác nhận đầu việc, ai nghiệm thu nhiệm vụ, và có bật PITR hay không.”

**Mời 1–2 câu hỏi.**

---

## C. CÂU HỎI DỰ KIẾN VÀ TRẢ LỜI

| Câu hỏi | Trả lời |
|---|---|
| Dữ liệu tháng 10 có mất không? | Không. Dữ liệu cũ giữ nguyên, chỉ ẩn kế hoạch tuần 42. Hệ thống bắt đầu tính từ tháng 11. |
| Ai được sửa KQ tháng? | Lãnh đạo/trưởng bộ phận theo phạm vi; cán bộ chỉ xem của mình. |
| Việc không có sản phẩm có bị bỏ? | Không. Vẫn ghi nhận trong KQ tháng, chỉ không tính điểm QĐ1277. |
| Có nhập trùng việc không? | Hệ thống chống trùng theo đầu việc/nhiệm vụ và khóa idempotency. |
| Số liệu có tự mất khi nhập số thật? | Số DEMO bị người thật nhập đè sẽ tự chuyển thành số thật, có ghi nhật ký. |
| Sao lưu thế nào? | Script hằng ngày + SHA-256; PITR cần bật trong Supabase (đang chờ quyết). |

---

## D. PHƯƠNG ÁN DỰ PHÒNG

| Tình huống | Xử lý |
|---|---|
| Mạng yếu | Dùng ảnh chụp trong `docs/screenshots/` |
| KQ tháng trống | Bấm Đồng bộ lại; kiểm tra đúng tháng 11/2026 và phạm vi “Tất cả cán bộ” |
| Không có nhiệm vụ chờ duyệt | Bỏ qua bước 4, chuyển thẳng sang KQ tháng |
| Excel không mở | Mở bằng Excel thay vì trình xem trực tuyến |
| Tài khoản lãnh đạo không đăng nhập được | Dùng tài khoản quản trị đã chuẩn bị; báo kỹ thuật sau |
