# Project Constraints — `task-cus` (Hải quan CKQT Tà Lùng)

Last reviewed: 2026-12-16  
Canonical Repo: `D:\thanhnx\OpenCode\talung-integration`  
Target Quality Bar: Chuẩn phần mềm Enterprise (đối chiếu MISA AMIS) × Tuân thủ tuyệt đối biểu mẫu hành chính Hải quan & Design System V5.

---

## 1. Floor (Luôn bắt buộc, không cần xin phép, không bao giờ nới lỏng)

- **Cấm phá vỡ tệp mẫu gốc Hải quan:** Tuyệt đối KHÔNG ghi đè, xóa, đổi tên hoặc đổi cấu trúc sheet/placeholder của 6 tệp trong `public/templates/` nếu chưa có xác nhận rõ bằng văn bản của chủ dự án và cập nhật SHA-256 trong `scripts/verify-customs-forms.mjs`.
- **Cấm làm sai lệch số liệu hành chính & quy định đã chốt trong `docs/`:**
  - Thiếu dữ liệu phải in `"…"` hoặc `"—"` (hoặc `null` trên Excel), tuyệt đối KHÔNG bịa số `0`, không tự gán hệ số cho hạng mục TX chưa có mã QĐ1277, không tự bịa ngưỡng điểm → xếp loại (`ADR-007`, `ADR-010`), không in kết quả tự chấm (`selfGradeChoice`) thay cho quyết định chính thức (`finalGrade`), không lọt bản ghi `DEMO`/`TEST`/`SYSTEM_ADMIN` vào báo cáo chính thức.
  - Giữ nguyên quyết định đã chốt ngày 29/10/2026 (`docs/CONG_VIEC_CHAM_DIEM_2026-10-29.md`): **tắt duyệt phiếu đánh giá** (cán bộ tự chấm 10 tiêu chí → lãnh đạo sửa trực tiếp và chọn `finalGrade`; chỉ giữ duyệt hoàn thành nhiệm vụ); **không tính lại tháng 9/2026**; công thức lãnh đạo 6 tiêu chí (`a/b/c` bình quân % theo số người có điểm, không tính người thiếu = 0); số lượng chỉ gắn cho chủ trì (phối hợp `ACCEPTED` chỉ ghi nhận, không tính điểm QĐ1277).
  - Giữ nguyên `ADR-006` (tách bạch Giao ban số liệu với KQ tháng), `ADR-008` (chỉ mốc `CONFIRMED` tính lũy kế, không seed số thật), `ADR-009` (giữ nguyên cấu hình 49 chỉ tiêu chưa bật duyệt đồng loạt), và Quy tắc #14 (KQ tháng bắt đầu từ T11/2026; nhiệm vụ hạn T10 hoàn thành T11 giữ ở T10 chống đếm trùng).
  - **Quy ước riêng tư (`ADR-010`):** Không đưa tên/dữ liệu cá nhân hoặc điểm thật từ workbook vào tài liệu commit trong Git.
- **Cấm phá chuẩn Design System V5 (`docs/V5_UI_COMPONENTS.md`, `docs/MOTION_SPEC.md`):** Giữ giao diện **nền trắng chủ đạo + nhận diện Hải quan Việt Nam** (`#1B3461` Navy · `#F2C41D` Vàng · `#C62222` Đỏ · `#0E7A4D` Xanh đạt · Sidebar sáng `#FFFFFF`). Cấm quay lại bảng màu xanh ngọc Stitch v2 (`#006A62` / `#17324D` sidebar tối), cấm `material-symbols-outlined`, cấm đưa mã kỹ thuật (`RBAC`, `SHA-256`, `MD5`, `XLSX`, tên bảng DB) ra giao diện người dùng, và cấm dark-mode / tím neon.
- **An toàn Production & Database:**
  - Tuyệt đối KHÔNG chạy `prisma migrate deploy` trên Production (Prod chưa có `_prisma_migrations`; mọi thay đổi DDL phải dùng script SQL idempotent `scripts/apply-*-ddl.ts` sau khi chạy `scripts/backup-production.ps1`, và mọi bảng mới phải bật RLS + thu hồi quyền `anon`/`authenticated`).
  - Tuyệt đối KHÔNG chạy `pnpm seed`, `seed-rich-uat-data.ts`, hoặc `reset-business-data.ts --apply` lên Production.
  - Không để lộ bí mật/khóa API trong mã nguồn, log, hoặc tài liệu.
- **Kỷ luật chất lượng mã nguồn:**
  - Không thêm comment né lỗi mới (`@ts-ignore`, `@ts-nocheck`, `eslint-disable`) trừ ngoại lệ có ghi lý do.
  - Không viết stub rỗng (`throw new Error("Not implemented")`, `catch {}` nuốt lỗi im lặng).
  - Không xóa hoặc skip test đang chạy chỉ để ép xanh.
  - Không tự sửa file `CONSTRAINTS.md` này để nới lỏng rào chắn cho 1 thay đổi đi qua.

---

## 2. Enforced With Commands (Kiểm tra cơ học trước khi chốt bất kỳ mốc `/goal` nào)

| Chiều kiểm soát | Quy tắc bắt buộc | Lệnh kiểm tra | Thời điểm chạy |
|---|---|---|---|
| **TypeScript** | 0 lỗi kiểu | `pnpm typecheck` | Sau mỗi cụm sửa |
| **Biểu mẫu Hải quan** | 6/6 SHA-256 template khớp, Vercel tracing đủ, bất biến QĐ1277 & export nguyên vẹn | `pnpm check:customs` | Mọi sửa đổi liên quan báo cáo/chấm điểm/xuất file & cuối mốc |
| **Design System V5** | 100% token `--v5-*` & Tailwind V5 nguyên vẹn, sidebar sáng, 0 màu cấm off-brand trong UI V5 | `pnpm check:design` | Mọi sửa đổi UI/CSS & cuối mốc |
| **Cổng tổng hợp `/goal`** | Tất cả 3 cổng trên phải EXIT 0 | `pnpm check:goal` | Bắt buộc trước mỗi commit / hoàn thành mốc `/goal` |
| **Next.js Production Build** | 100% route build xanh + kiểm tra `.nft.json` đóng gói đủ `public/templates/*` | `pnpm build` | Trước khi push / deploy Production |

---

## 3. Guardrails cho Lộ trình Nâng cấp Enterprise (Pha 0 → Pha 1 → Pha 2)

1. **Tương thích ngược URL & dữ liệu:** Khi gộp route (42 → 12 bề mặt), mọi URL cũ phải có `redirect` (308/tạm thời) hoặc giữ alias, không để chết link thông báo cũ. Khi hợp nhất thực thể Công việc về `tasks`, bắt buộc theo lộ trình `expand → migrate (có script đối soát số liệu) → contract`, không xóa cứng bảng lịch sử.
2. **Đơn nhất DOM responsive:** Không tạo 2 cây render desktop/mobile song song ẩn bằng CSS (`hidden lg:flex` + `lg:hidden`) làm nhân đôi API call và lệch tính năng.
3. **Không đẻ thêm monolith:** Không làm phình thêm 6 tệp > 2.000 dòng (`plans/page.tsx`, `tasks/[id]/page.tsx`, `my-work/page.tsx`, `roster/page.tsx`, `reports/page.tsx`, `admin/organization/page.tsx`); mọi chức năng mới phải tách component/module gọn gàng.
4. **Hàng rào tách quyền (SoD):** Mọi hành động phê duyệt (`finalGrade`, duyệt đơn nghỉ, duyệt nhiệm vụ, xếp loại A/B/C) bắt buộc chặn tự duyệt (`reviewer !== subject`), và `SYSTEM_ADMIN` chỉ giữ 6 quyền kỹ thuật thuần (`org.manage`, `users.manage`, `catalog.manage`, `form.manage`, `audit.view`, `system.config`).

---

## 4. Measured Ratchets (Đo lường hiện trạng — chỉ được giảm nợ, không được tăng)

| Chỉ số | Mốc ngày 2026-12-16 | Hướng bắt buộc |
|---|---|---|
| Số tệp mẫu chính thức trong `public/templates/` | 6 tệp (SHA-256 khóa cứng) | Giữ nguyên 6/6 |
| Số route `src/app/**/page.tsx` | 42 routes | Giảm về ≤ 12 canonical routes |
| Số mục sidebar `V5Shell.tsx` | 24 mục | Giảm về ≤ 7 mục chính + 1 `/admin` |
| Lỗi P0 tuân thủ Biểu 2D & Deadlock D1–D4 | 14 lỗi đã định danh | Giảm về 0 ở Pha 0 |
