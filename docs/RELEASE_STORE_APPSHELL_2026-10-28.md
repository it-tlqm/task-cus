# Release: Kho ứng dụng + App shell (Production 28/10/2026)

## Phạm vi

Đưa **toàn bộ bản local** lên Production:

- Kho ứng dụng (miniapp store).
- App shell chuẩn cho từng ứng dụng.
- Nhập Excel, nhập 2 kiểu Phát sinh/Lũy kế.
- Các thay đổi UX: Công việc, Kế hoạch, Báo cáo, Chi tiết công việc.
- Product Tour 6 bước.

## Kho ứng dụng

- Sau đăng nhập vào thẳng `/store`.
- Hero thống kê: số ứng dụng, đã ghim, dùng gần đây.
- Tìm kiếm, lọc nhóm, ghim, xóa lịch sử gần đây.
- Thẻ app có **lối tắt nghiệp vụ** (ví dụ Giao ban → Nhập số liệu, Cấu hình).
- Lịch sử gần đây lưu thời điểm mở: `talung.miniapps.recent.v2`.

## App shell

- Mỗi app có header riêng: icon, tên, mô tả, màu nhận diện, nút **Kho ứng dụng**.
- Menu app lấy từ `MINIAPP_NAVIGATION` trong `src/config/miniapps.ts`.
- Sidebar chỉ hiện menu của app đang mở, tô màu theo app.
- Mobile có menu nhanh trong header.
- App không thuộc quyền bị ẩn khỏi Store; backend vẫn là chốt chặn cuối.

## Deploy

- Branch: `codex/v3-full-release-20261025`
- Commit: `284a2d5`
- Deployment: `dpl_5ZAVKR5RhWBvCdmmADGQTLYFR119`
- Health: `db=up`
- **Không migration CSDL.**

## Rollback

- Bản trước (nhập liệu 2 kiểu + Product Tour, chưa có Store): `dpl_967sUbyRRGWYFxNYTY5SJCubuZyk`
- Bản trước đợt nâng cấp nhập liệu: `dpl_5UwoUvCFVXqCyZVF59fBeRCxK1gj`

## Kiểm thử

| Bộ test | Kết quả |
| --- | --- |
| Miniapp store | 42/42 |
| Product Tour | 25/25 |
| Nhập 2 kiểu | 20/20 |
| Lũy kế ngày | 11/11 |
| V5 preview | 51/51 |
| UX phase 4 | 8/8 |
| UX phase 5 | 31/31 |
| Nhập Excel | 23/23 |
| Xuất Word báo cáo | 25/25 |
| Chốt kỳ báo cáo | 12/12 |
| Encoding | PASS |
| `tsc --noEmit` | PASS |
| `pnpm build` | PASS |

Đã kiểm tra cục bộ: Store desktop/mobile, hero, ghim, lịch sử gần đây, lối tắt app; app shell Giao ban desktop/mobile; menu registry; tour tự chạy và mở lại từ Hướng dẫn.

## Lưu ý

- Đây là đợt deploy **toàn bộ bản local**, không chỉ Kho ứng dụng.
- Nếu cần quay lại bản chỉ có nhập liệu + tour, dùng `dpl_967sUbyRRGWYFxNYTY5SJCubuZyk`.
