# Kế hoạch khôi phục sử dụng hệ thống — 11/2026

## 1. Hiện trạng (dữ liệu Production ngày 21/11/2026)

- 38 tài khoản đang hoạt động; **29 người đã đăng nhập** ít nhất một lần từ 01/10.
- 9 tài khoản chưa đăng nhập lần nào, chủ yếu là HĐLĐ hoặc không có phân công nhập số liệu.
- 174 lần đăng nhập thành công; 80 lần sai mật khẩu, tập trung tháng 10 khi cấp tài khoản.
- Chỉ **6 người** từng lưu số liệu giao ban; **4 người nhập thường xuyên**.
- 6 người tạo nhiệm vụ; 3 người xuất KQ tháng.
- Lần cuối cùng:
  - Nhập số liệu: **10/11/2026**
  - Cập nhật nhiệm vụ: **03/11/2026**
  - Cập nhật đầu việc: **30/10/2026**
  - KQ tháng: **03/11/2026**
  - Đăng nhập: **15/11/2026** (chỉ tài khoản CNTT)
- Hệ thống vẫn chạy bình thường, không có lỗi chặn sử dụng. Chỉ 1 lần nhập Lũy kế bị chặn ngày 10/11, người dùng đã chuyển sang Phát sinh và lưu thành công ngay sau đó.

## 2. Nguyên nhân dự kiến

1. **Chưa có yêu cầu bắt buộc**: số liệu giao ban vẫn có thể làm bằng Excel, nên hệ thống là việc thêm.
2. **Lãnh đạo chưa dùng đầu ra**: nếu cuộc họp vẫn dùng file tổng hợp tay, cán bộ không có động lực nhập.
3. **Nhập liệu chưa khớp thói quen**: mặc định Lũy kế, trong khi phần lớn người nhập số phát sinh ngày/tuần.
4. **Một số tài khoản chưa đăng nhập lần đầu** hoặc chưa đổi mật khẩu.
5. **Chưa có đầu mối hỗ trợ và hướng dẫn ngắn** tại chỗ.

## 3. Mục tiêu 2 tuần

- 100% cán bộ có phân công số liệu đăng nhập và nhập thử.
- Các nhóm nghiệp vụ nhập đủ số liệu trước **16:00 thứ Sáu**.
- Giao ban tuần dùng dashboard hệ thống, không dùng Excel tổng hợp tay.
- 100% tài khoản chưa đăng nhập được cấp lại mật khẩu/hướng dẫn.

## 4. Việc cần làm

### Tuần 0 — Chuẩn bị

- Lãnh đạo gửi thông báo: từ tuần này, số liệu giao ban lấy từ hệ thống.
- Chọn đầu mối nhập liệu cho từng nhóm: Thuế, Kim ngạch, Tham vấn, QLRR, KSBL, Tổng hợp.
- CNTT rà soát tài khoản, cấp lại mật khẩu cho người chưa đăng nhập.
- Gửi khảo sát 5 phút (xem `KHAO_SAT_SU_DUNG_HE_THONG.md`).

### Tuần 1 — Đưa vào dùng

- 30 phút hướng dẫn trực tiếp: đăng nhập, nhập số, chuyển Phát sinh/Lũy kế, xem dashboard.
- Mỗi đầu mối nhập thử số của tuần hiện tại ngay trong buổi.
- Gửi hướng dẫn 1 trang và video 3 phút.
- Chốt deadline nhập số: trước 16:00 thứ Sáu.

### Tuần 2 — Duy trì

- Họp giao ban thứ Hai dùng dashboard hệ thống.
- Lãnh đạo điểm danh nhóm thiếu số liệu.
- Cuối tuần đo lại: số người đăng nhập, số ô nhập, số nhiệm vụ.
- Xử lý 3 vướng mắc hàng đầu.

## 5. Chỉ số đo

| Chỉ số | Hiện tại | Mục tiêu 2 tuần |
|---|---:|---:|
| Người đăng nhập trong tuần | 0–1 | ≥ 15 |
| Người nhập số liệu trong tuần | 0 | ≥ 6 |
| Nhóm nhập đủ số trước hạn | 0 | 6/6 |
| Nhiệm vụ tạo/cập nhật trong tuần | 0 | ≥ 10 |
| Lần xuất KQ tháng | 0 | ≥ 2 |

## 6. Quick wins kỹ thuật đề xuất

- Ghi nhớ kiểu nhập **Phát sinh/Lũy kế** theo tài khoản.
- Mặc định **Phát sinh** cho chỉ tiêu nhập theo ngày.
- Nút **Nhập nhanh** chỉ hiện chỉ tiêu của tôi.
- Hướng dẫn đổi mật khẩu / quên mật khẩu trên trang đăng nhập.
- Nhắc nhập số liệu vào thứ Sáu.

## 7. Nguyên tắc

> Số liệu giao ban lấy từ hệ thống. Excel chỉ để tham khảo, không dùng để tổng hợp chính thức.

Nếu lãnh đạo không dùng đầu ra của hệ thống, cán bộ sẽ không duy trì nhập liệu.
