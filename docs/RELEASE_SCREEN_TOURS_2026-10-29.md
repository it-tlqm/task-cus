# Release: Tour riêng từng màn hình (Production 29/10/2026)

## Vấn đề đã sửa

Tour cũ là một chuỗi 6 bước điều hướng qua nhiều màn hình. Khi sang bước 4 (`/my-work`), layout đổi từ nhóm `/v5` sang layout gốc nên component tour bị remount, mất trạng thái và tự chạy lại/quay về bước đầu.

## Cách làm mới

- Bỏ tour toàn cục 6 bước.
- Mỗi màn hình có **tour riêng**, chỉ spotlight trên trang hiện tại.
- **Không dùng router.push**, không tự chuyển trang.
- Tự chạy lần đầu cho từng màn hình; lưu trạng thái theo tài khoản + màn hình:
  `talung.screenTour.v1.<username>.<tourId>`.
- Mở lại bằng nút **Hướng dẫn** trên thanh trên cùng hoặc `/duong-dan?tour=1`.
- Trang Hướng dẫn có danh sách **Tour theo màn hình**.

## Các màn hình có tour riêng

- Kho ứng dụng (bản local)
- Tổng quan điều hành
- Giao ban số liệu
- Nhập số liệu
- Công việc của tôi
- Công việc
- Kế hoạch
- Báo cáo
- Nhật ký ca trực
- Thông báo
- Cấu hình nghiệp vụ (bản local)
- Kho mẫu báo cáo (bản local)
- Hướng dẫn

Màn hình khác dùng tour chung 3 bước: tiêu đề, thao tác, nội dung.

## Deploy Production

- Branch: `release/metrics-dual-input`
- Commit: `4aed4f9`
- Deployment: `dpl_432N3gdm21F6uUkHpc8mKAJM2bzX`
- Health: `db=up`
- Phạm vi: chỉ sửa tour + điểm neo giao diện; **không** đưa Kho ứng dụng/cấu hình mới lên Production.

## Rollback

Quay lại bản tour cũ:
`dpl_967sUbyRRGWYFxNYTY5SJCubuZyk`

## Kiểm thử

- Product Tour: 33/33
- Task transitions: 10/10
- `tsc`: PASS
- `pnpm build`: PASS

Đã kiểm tra local:

- Vào `/my-work`, tour tự chạy 1/4.
- Bấm Tiếp tục 2 lần vẫn ở `/my-work`, không nhảy về dashboard.
- Mở lại từ nút Hướng dẫn hoạt động.
- Trang Hướng dẫn có danh sách tour.

## Ghi chú

- Bản local đầy đủ (Store, App shell, cấu hình nghiệp vụ) vẫn chưa deploy Production.
- Production hiện chỉ có tour riêng từng màn hình + các tính năng đã deploy trước đó.
