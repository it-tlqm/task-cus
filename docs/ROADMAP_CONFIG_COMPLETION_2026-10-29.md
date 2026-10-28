# Hoàn thiện lộ trình cấu hình không cần code — 29/10/2026

## Kết quả

Đã hoàn thiện **3 đợt** ở môi trường local, chưa deploy Production.

### Đợt 1

| Mục | Trạng thái | Ghi chú |
| --- | --- | --- |
| Từ điển nhãn 5 màn hình | ✅ | Nhãn tiêu đề, cột bảng, nút chính, tab của Công việc, Giao ban, Báo cáo, Kế hoạch, Quản trị |
| Mẫu thông báo | ✅ | 6 sự kiện, tiêu đề/nội dung/nút/màu, ngưỡng nhắc việc |
| Quy tắc đánh giá/xếp loại | ✅ | Trọng số, phạt trễ/làm lại, mức xếp loại, gợi ý xếp loại |
| Tiêu đề/cột báo cáo giao ban | ✅ | Tiêu đề, phụ đề, tên cột Tuần/Tháng/Quý/Năm |

### Đợt 2

| Mục | Trạng thái | Ghi chú |
| --- | --- | --- |
| State machine công việc | ✅ | Trạng thái, chuyển trạng thái, vai trò; guard cũ vẫn giữ |
| Tuyến phê duyệt | ✅ | Độ sâu tối đa, bật/tắt pre-check theo cấu hình |
| Ngưỡng chất lượng dữ liệu | ✅ | Lookback, trung vị, hệ số bất thường, giới hạn ô/lần lưu |
| Quy tắc biểu mẫu/nhật ký | ✅ | Vai trò ẩn nhật ký, giới hạn dung lượng/định dạng tệp |
| Hồ sơ nhập Excel | ✅ | Tên cột nhận diện, giới hạn dòng nhập |

### Đợt 3

| Mục | Trạng thái | Ghi chú |
| --- | --- | --- |
| Kho mẫu báo cáo Word/Excel | ✅ | Upload, tải, chọn áp dụng, xóa, phiên bản |
| Cấu hình theo đơn vị/vai trò | ✅ | Toàn hệ thống → đơn vị → vai trò → đơn vị + vai trò |
| Nháp → xem trước → phát hành | ✅ | Lưu nháp, phát hành, khôi phục, audit |
| Nhập/xuất cấu hình | ✅ | Xuất JSON, nhập nháp hoặc phát hành ngay |

---

## Kiến trúc

### Giá trị mặc định

`src/config/business-config.ts` chứa:

- 10 domain cấu hình.
- Bộ mặc định cho từng domain.
- Danh mục domain, nhóm Đợt 1/2/3.

### Lưu trữ

`src/server/business-config.ts` dùng bảng `system_configs` sẵn có:

```text
cfg.<domain>.<scope>.draft
cfg.<domain>.<scope>.published
```

Phạm vi:

```text
GLOBAL
UNIT:<unitId>
ROLE:<roleCode>
UNIT:<unitId>:ROLE:<roleCode>
```

Thứ tự gộp: mặc định → toàn hệ thống → đơn vị → vai trò → đơn vị + vai trò.

### API

| API | Việc |
| --- | --- |
| `GET /api/business-config?domain=` | Cấu hình đã gộp theo tài khoản đang đăng nhập |
| `GET/PUT/POST /api/admin/config` | Đọc, lưu nháp, phát hành, khôi phục, xuất/nhập |
| `GET/POST /api/admin/report-templates` | Kho mẫu báo cáo |
| `GET /api/report-templates/:id/file` | Tải file mẫu có kiểm tra đăng nhập |

### Giao diện

| Trang | Việc |
| --- | --- |
| `/admin/ui` | Tên app, menu, thương hiệu, tên trang |
| `/admin/config` | Nhãn, thông báo, đánh giá, báo cáo, workflow, phê duyệt, chất lượng dữ liệu, biểu mẫu, hồ sơ Excel |
| `/admin/report-templates` | Kho mẫu Word/Excel |

### Hook

- `useBusinessConfig(domain)` — tải cấu hình theo tài khoản, có cache.
- `useLabels()` — trả hàm `t(key, fallback)` cho nhãn giao diện.
- `refreshBusinessConfig(domain?)` — cập nhật sau khi lưu.

### Audit

Các hành động:

- `BUSINESS_CONFIG_DRAFT_SAVED`
- `BUSINESS_CONFIG_PUBLISHED`
- `BUSINESS_CONFIG_RESET`
- `BUSINESS_CONFIG_IMPORTED`

---

## Cách dùng

### 1. Đổi tên app / menu / thương hiệu

Vào `/admin/ui`:

1. Chọn tab **Thương hiệu**, **Ứng dụng & menu**, **Nhóm**, **Tên trang**.
2. Sửa.
3. Bấm **Lưu thay đổi**.

### 2. Sửa nhãn, thông báo, đánh giá, báo cáo

Vào `/admin/config`:

1. Chọn domain bên trái.
2. Chọn phạm vi: Toàn hệ thống / Đơn vị / Vai trò / Đơn vị + vai trò.
3. Sửa JSON (có nút **Nạp mặc định**, **Nạp bản phát hành**).
4. Bấm **Lưu nháp**.
5. Kiểm tra, bấm **Phát hành**.

### 3. Quản lý mẫu báo cáo

Vào `/admin/report-templates`:

1. Nhập tên, chọn loại báo cáo, phiên bản.
2. Chọn file `.docx` hoặc `.xlsx`.
3. Bấm **Tải mẫu lên**.
4. Dùng nút ngôi sao để chọn mẫu đang áp dụng; nút tải để tải lại; nút thùng rác để xóa.

### 4. Xuất / nhập cấu hình

- **Xuất**: tải JSON của domain đang chọn.
- **Nhập**: chọn file JSON; hệ thống hỏi phát hành ngay hay chỉ lưu nháp.

---

## Kiểm thử

| Bộ test | Kết quả |
| --- | --- |
| Business config | 41/41 |
| UI config | 38/38 |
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
| Task transitions | 10/10 |
| Scoring parity | 38/38 |
| Encoding | PASS |
| `tsc --noEmit` | PASS |
| `pnpm build` | PASS |

Đã kiểm tra thực tế:

- Đổi nhãn `my_work.title` trên `/admin/config` → tiêu đề Công việc đổi ngay.
- Đổi header bảng → bảng đổi ngay.
- Khôi phục mặc định → về như cũ.
- Upload mẫu `.docx` → tải lại đúng file 11KB → xóa sạch.
- Phạm vi đơn vị/vai trò ghi đè đúng, ngoài phạm vi giữ mặc định.

---

## Giới hạn hiện tại

Cần nói rõ để tránh hiểu là “mọi chuỗi trong toàn bộ giao diện đã cấu hình được”:

1. **Từ điển nhãn** đã nối vào các nhãn chính của 5 màn hình, chưa phải 100% mọi câu chữ.
   - Muốn phủ hết: tiếp tục thay chuỗi hardcode bằng `t("key")` theo từng màn hình.
2. **Nhãn trạng thái công việc** trong một số màn hình vẫn hardcode; state machine đã cấu hình nhưng chưa thay toàn bộ nhãn UI.
3. **Tuyến phê duyệt**: `maxDepth` và bật/tắt pre-check đã dùng config; một số nhánh pre-check cũ vẫn đọc biến môi trường làm fallback.
4. **Đánh giá**: công thức điểm đã dùng config ở luồng tính điểm và xuất Excel; một số báo cáo cũ dùng điểm đã lưu nên không tính lại.
5. **Mẫu báo cáo Word/Excel**: kho quản lý file/phiên bản/áp dụng; phần xuất Word/Excel hiện vẫn dùng layout code + tiêu đề/cột cấu hình, chưa tự động thay thế toàn bộ file mẫu.
6. **Biểu mẫu/nhật ký**: đã cấu hình vai trò ẩn nhật ký và giới hạn tệp; các quy tắc validation sâu vẫn trong code.
7. **Giao diện `/admin/ui`** chỉ áp dụng toàn hệ thống; cấu hình nghiệp vụ mới hỗ trợ theo đơn vị/vai trò.
8. **Editor JSON**: các domain phức tạp đang sửa bằng JSON, chưa có form kéo thả cho từng trường.

---

## Việc nên làm tiếp (không chặn nghiệm thu)

1. Chuyển toàn bộ chuỗi màn hình Công việc/Giao ban sang `t()`.
2. Form thân thiện cho thông báo/đánh giá/workflow thay vì JSON.
3. Nối nhãn trạng thái workflow vào các badge UI.
4. Áp dụng mẫu Word/Excel động bằng placeholder.
5. Form validation builder cho biểu mẫu/nhật ký.
6. Cấu hình giao diện theo đơn vị/vai trò.

---

## Trạng thái phát hành

- **Local only**, chưa deploy Production.
- Production hiện vẫn là `dpl_967sUbyRRGWYFxNYTY5SJCubuZyk` (chưa có Store, chưa có cấu hình mới).
- Không migration CSDL; dùng bảng `system_configs` sẵn có.
