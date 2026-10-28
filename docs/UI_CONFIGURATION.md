# Cấu hình giao diện không cần code

> Cấu hình nghiệp vụ (nhãn, thông báo, đánh giá, báo cáo, workflow, phê duyệt, chất lượng dữ liệu, biểu mẫu, hồ sơ Excel) nằm ở `/admin/config` — xem `docs/ROADMAP_CONFIG_COMPLETION_2026-10-29.md`.

## Đã có

Trang **Quản trị → Giao diện & tên hiển thị** (`/admin/ui`) cho phép cấu hình:

- **Thương hiệu**
  - Tên đơn vị
  - Dòng giới thiệu dưới tên đơn vị
  - Tên Store, mô tả Store
- **Ứng dụng**
  - Tên, mô tả
  - Nhóm, màu nhận diện, icon
  - Thứ tự, ẩn/hiện app
- **Menu trong từng app**
  - Tên đầy đủ, tên ngắn cho mobile
  - Icon, thứ tự, ẩn/hiện từng mục
- **Nhóm ứng dụng**
  - Tên nhóm, mô tả nhóm
- **Tên trang**
  - Tiêu đề hiển thị trên thanh trên cùng cho từng đường dẫn

Thay đổi có hiệu lực ngay sau khi bấm **Lưu thay đổi**, không cần deploy.

## Cách hoạt động

- Cấu hình mặc định nằm trong code: `src/config/miniapps.ts` + `src/config/ui-default.ts`.
- Phần tùy chỉnh lưu trong bảng `system_configs`, khóa `ui.config.v1` (JSON).
- `src/server/ui-config.ts` gộp mặc định + tùy chỉnh, kiểm tra dữ liệu.
- `src/hooks/useUiConfig.ts` tải cấu hình một lần, dùng chung cho Store, app header và sidebar.
- API:
  - `GET /api/ui/config` — bản đã gộp cho giao diện.
  - `GET/PUT/DELETE /api/admin/ui-config` — đọc, lưu, khôi phục mặc định.
- Mọi lần lưu/khôi phục đều ghi **nhật ký hệ thống** (`UI_CONFIG_UPDATED`, `UI_CONFIG_RESET`).
- Chỉ `UNIT_LEADER`, `SYSTEM_ADMIN` hoặc tài khoản có quyền `system.config` được sửa.
- Dữ liệu xấu bị chặn: không thể tạo app lạ, menu lạ, đường dẫn lạ, màu/icon/nhóm không hợp lệ.

## Chưa cấu hình được

Để đạt mức “hầu như mọi thứ”, còn các lớp sau:

1. **Chữ trong nội dung trang**
   - Tiêu đề bảng, tên cột, nhãn trạng thái, nút bấm, câu hướng dẫn.
   - Cần một **từ điển nhãn** (key → chuỗi) và thay dần các chuỗi hardcode.
2. **Biểu mẫu và thông báo**
   - Tiêu đề/nội dung thông báo, email, mẫu báo cáo.
   - Nên tách thành mẫu có biến, có preview.
3. **Hình ảnh thương hiệu**
   - Logo, favicon, ảnh đăng nhập.
   - Cần upload Storage + kiểm tra kích thước/định dạng.
4. **Theo đơn vị / theo vai trò**
   - Cùng một app nhưng mỗi đơn vị hoặc vai trò có tên/menu khác nhau.
   - Cần thêm phạm vi (`unitId`, `role`) vào cấu hình.
5. **Quy trình duyệt cấu hình**
   - Nháp → xem trước → phát hành.
   - Lịch sử phiên bản, so sánh, khôi phục một phần.
6. **Nhập/xuất cấu hình**
   - Xuất JSON để backup/chuyển môi trường, nhập lại khi cần.
7. **Đa ngôn ngữ**
   - Nếu sau này có đơn vị dùng ngôn ngữ khác.

## Thứ tự nên làm tiếp

1. Từ điển nhãn cho các màn hình chính (Công việc, Giao ban, Báo cáo).
2. Mẫu thông báo/email.
3. Upload logo/favicon.
4. Nháp → xem trước → phát hành.
5. Cấu hình theo đơn vị/vai trò.

## Kiểm thử

```bash
npx tsx scripts/test-ui-config.ts
npx tsx scripts/test-miniapp-store.ts
npx tsx scripts/test-encoding.ts
pnpm build
```

## Lưu ý

- Đây là thay đổi **local**, chưa deploy Production.
- Không thêm bảng/cột CSDL; dùng bảng `system_configs` sẵn có.
- Nếu cấu hình bị lỗi/không đọc được, hệ thống tự quay về bộ mặc định trong code.
