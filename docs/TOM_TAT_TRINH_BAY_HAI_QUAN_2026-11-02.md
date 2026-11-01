# TÓM TẮT TRÌNH BÀY — HỆ THỐNG QUẢN LÝ KẾ HOẠCH & CÔNG VIỆC

**Đơn vị:** Hải quan cửa khẩu Quốc tế Tà Lùng
**Hệ thống:** https://task-cus.vercel.app
**Ngày:** 02/11/2026
**Người trình bày:** …

---

## 1. MỤC TIÊU

Đưa toàn bộ công tác tuần/tháng của đơn vị lên một luồng thống nhất:

- Giao việc có căn cứ (kế hoạch, danh mục TX, sản phẩm QĐ1277).
- Cán bộ cập nhật tiến độ và kết quả ngay trên hệ thống.
- Lãnh đạo duyệt, nghiệm thu, chốt số liệu.
- Kết quả tháng tự tổng hợp, xuất được biểu mẫu báo cáo.
- Chấm công, giao ban, nghỉ phép, lịch trực dùng chung một nền.

---

## 2. ĐÃ HOÀN THIỆN VÀ ĐANG CHẠY

| Nhóm | Chức năng |
|---|---|
| Kế hoạch | Tạo kế hoạch tuần, hạng mục, đầu việc; trình duyệt – duyệt – ban hành |
| Giao việc | Giao chủ trì + phối hợp; hạn, ưu tiên, sản phẩm, hệ số, số lượng |
| Thực hiện | Nhận việc, cập nhật tiến độ, gửi hoàn thành, gửi kết quả đầu việc |
| Duyệt | Duyệt kế hoạch, nghiệm thu nhiệm vụ, xác nhận kết quả đầu việc, gia hạn |
| Kết quả tháng | Tự tổng hợp 3 nguồn; xem toàn đơn vị; chấm điểm Bảng 1; xuất 01A/2C/2D/2E |
| Báo cáo | Mẫu A, Mẫu B; Excel có thêm sheet **Lịch công tác** |
| Chấm công | Lưới tháng, nhập nhanh, bàn giao người trực, xuất Excel, **khóa kỳ theo cấu hình** |
| Giao ban | 7 tab số liệu, nhập số liệu ngày/tuần/tháng, so sánh kỳ trước |
| Nhắc việc | 16:30 hằng ngày: bàn giao ca, chấm công, nhập số liệu |
| Tự động | 00:00 ngày 02 hằng tháng: tự đồng bộ KQ tháng trước |
| Phân quyền | Ma trận vai trò × quyền sửa được, có nhật ký |
| Sao lưu | Script sao lưu logical hằng ngày + quy trình phục hồi |

---

## 3. LUỒNG CHUẨN TỪ THÁNG 11/2026

```
1. KẾ HOẠCH        Lãnh đạo tạo kế hoạch tuần → thêm đầu việc → trình duyệt → duyệt
        ↓
2. VIỆC CỦA TÔI    Cán bộ nhận việc → cập nhật tiến độ → gửi hoàn thành
        ↓
3. GIAO VIỆC       Lãnh đạo giao chủ trì/phối hợp, hạn, sản phẩm, số lượng
        ↓
4. DUYỆT           Nghiệm thu nhiệm vụ + xác nhận kết quả đầu việc
        ↓
5. KẾT QUẢ THÁNG   Đồng bộ → kiểm tra → chấm điểm → xuất biểu mẫu
```

**Nguyên tắc số lượng:**

- Có danh mục TX hoặc sản phẩm QĐ1277 → nhập **SL giao**, khi hoàn thành nhập **SL hoàn thành**.
- Không có nguồn → không nhập số lượng; việc vẫn ghi nhận nhưng **không tính điểm**.

---

## 4. PHÂN VAI

| Vai | Trách nhiệm chính |
|---|---|
| Lãnh đạo đơn vị | Duyệt kế hoạch, nghiệm thu, chốt KQ tháng, bật/tắt khóa kỳ chấm công |
| Trưởng bộ phận | Giao việc, theo dõi tiến độ, xác nhận kết quả đầu việc |
| Cán bộ | Nhận việc, cập nhật tiến độ, gửi hoàn thành, ghi nhật ký ca trực |
| Quản trị hệ thống | Tài khoản, phân quyền, danh mục, cấu hình, sao lưu |

---

## 5. VIỆC CẦN CHỐT TRONG BUỔI HỌP

1. **Bắt đầu từ tháng 11/2026**, không chạy bù dữ liệu tháng 10.
2. Ai chịu trách nhiệm **tạo và duyệt kế hoạch tuần** tháng 11.
3. Quy trình **xác nhận kết quả đầu việc**: ai duyệt, thời hạn bao lâu.
4. Quy trình **nghiệm thu nhiệm vụ**: ai duyệt, có bắt buộc nhập SL hoàn thành không.
5. Có bật **PITR** (sao lưu theo thời điểm) của Supabase hay không — phát sinh chi phí.
6. Người chịu trách nhiệm **kiểm tra sao lưu hằng tuần**.

---

## 6. MỐC TRIỂN KHAI

| Thời điểm | Việc |
|---|---|
| Tuần 45 (02–08/11) | Tạo kế hoạch tuần đầu tiên; tập huấn nhanh 30 phút |
| Tháng 11/2026 | Chạy thật toàn đơn vị; theo dõi và sửa quy trình |
| 02/12/2026 | Hệ thống tự đồng bộ KQ tháng 11 lần đầu |
| Hàng tuần | Kiểm tra sao lưu, đối chiếu dữ liệu |

---

## 7. TÀI LIỆU KÈM THEO

- `docs/CONG_VIEC_REVIEW_2026-11-01.md` — rà soát luồng công việc
- `docs/BACKUP_PITR_RUNBOOK.md` — quy trình sao lưu và phục hồi
- `docs/KICH_BAN_DEMO_10_PHUT.md` — kịch bản demo

---

> **Kết luận:** hệ thống đã sẵn sàng chạy thật từ tháng 11. Điều còn lại là chốt phân vai và quy trình duyệt, không phải làm thêm chức năng.
