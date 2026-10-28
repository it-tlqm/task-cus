# Rà soát toàn dự án: mức độ cấu hình không cần code

**Ngày:** 28/10/2026  
**Phạm vi:** toàn bộ mã nguồn `talung-integration` (≈92.000 dòng, 118 API route, 50 module server)  
**Mục tiêu:** xác định chỗ nào người dùng quản trị có thể tự cấu hình, chỗ nào còn hardcode, và lộ trình để “hầu như mọi thứ” chỉnh được trên giao diện.

---

## 1. Kết luận nhanh

1. **Nền tảng cấu hình đã khá tốt**: chỉ tiêu, chỉ tiêu giao, mốc lũy kế, quy tắc so sánh, tổ chức, phân quyền, danh mục, biểu mẫu, khối báo cáo, tham số vận hành đều đã có màn hình quản trị.
2. **Phần mới nhất** đã làm được **cấu hình tên ứng dụng, menu, thương hiệu, tên trang** tại `/admin/ui` — không cần sửa code.
3. **Nhưng nghiệp vụ lõi vẫn hardcode** ở 5 nhóm lớn:
   - Quy trình trạng thái công việc và tuyến phê duyệt.
   - Công thức/trọng số đánh giá, xếp loại.
   - Mẫu thông báo, mẫu báo cáo Word/Excel.
   - Ngưỡng cảnh báo dữ liệu, quy tắc nhập/xuất Excel.
   - Chữ hiển thị trong nội dung trang (bảng, nút, trạng thái, hướng dẫn).
4. **Không nên** biến mọi thứ thành cấu hình. Các phần bảo mật, kiểm tra quyền, đường dẫn, lõi tính toán nên giữ trong code; chỉ mở các tham số an toàn.
5. Để đạt mức “hầu như mọi thứ”, cần **4 lớp cấu hình**: nhãn giao diện → quy tắc nghiệp vụ → quy trình → mẫu nội dung. Làm từng lớp, có phiên bản và phê duyệt.

---

## 2. Bảng tổng hợp

| Lĩnh vực | Hiện trạng | Mức cấu hình | Thiếu gì | Ưu tiên |
| --- | --- | --- | --- | --- |
| Tên app/menu/thương hiệu | Mới làm local `/admin/ui` | **Cao** | Chưa deploy; chưa upload logo | P0 |
| Chỉ tiêu giao ban | Nhóm, chỉ tiêu, phân loại, đơn vị, kỳ nhập, kiểu nhập | **Cao** | Nhãn trạng thái, ngưỡng cảnh báo, chính sách % | P1 |
| Chỉ tiêu giao / mốc lũy kế | Target, baseline, comparison rule | **Cao** | UI còn kỹ thuật, thiếu template kỳ | P1 |
| Công việc | Trạng thái, chuyển trạng thái, quyền duyệt | **Thấp** | Toàn bộ state machine hardcode | P0/P1 |
| Kế hoạch | Tạo kỳ, trạng thái, Gantt | **Trung bình** | Quy tắc chuyển trạng thái, màu, ngưỡng | P1 |
| Phê duyệt | Tuyến theo sơ đồ giám sát | **Trung bình** | Độ sâu 5, điều kiện, vai trò hardcode | P1 |
| Đánh giá/xếp loại | Grade reference có trong SystemConfig | **Thấp** | Trọng số 30/70, phạt 25%, 4 mức, công thức | P0/P1 |
| Báo cáo Word/Excel | Builder config một phần | **Thấp** | Mẫu, cột, tiêu đề, font, watermark hardcode | P1 |
| Thông báo | Ngưỡng dueSoon/maxWarning cấu hình | **Thấp** | Tiêu đề/nội dung/nút hardcode | P0 |
| Tổ chức/phân quyền | Đơn vị, chức vụ, tài khoản, role/permission | **Cao** | Quy tắc scope/role ưu tiên hardcode | P1 |
| Nhật ký ca trực | Biểu mẫu trong DB | **Trung bình** | Quy tắc hiển thị/validation hardcode | P2 |
| Danh mục/nhập Excel | Catalog + import | **Trung bình** | Mapping cột, hồ sơ import, dedupe | P1 |
| Chất lượng dữ liệu | DEMO/REAL, cảnh báo mềm | **Thấp** | Ngưỡng median/gấp 5/gấp 20/30% | P1 |
| Chữ trong trang | Tên trang mới cấu hình | **Thấp** | Header bảng, nút, nhãn trạng thái, hint | P0 |
| Bảo mật/vận hành | Env + SystemConfig | **Trung bình** | Giới hạn upload, retention, session | P2 |

---

## 3. Những gì đã cấu hình được

### 3.1. Giao diện & thương hiệu (mới, local)

- `/admin/ui`: tên đơn vị, tagline, tên/mô tả Store, tên app, mô tả, nhóm, màu, icon, thứ tự, ẩn/hiện.
- Menu từng app: tên, tên ngắn, icon, thứ tự, ẩn/hiện.
- Nhóm ứng dụng: tên, mô tả.
- Tên trang trên thanh trên cùng.
- Lưu ở `system_configs.ui.config.v1`; có audit, khôi phục mặc định, không cần migration.

### 3.2. Giao ban / chỉ tiêu

- Nhóm chỉ tiêu, chỉ tiêu, phân loại, đơn vị, cách hiển thị.
- Kiểu giá trị: phát sinh, số dư, tự tính.
- Kỳ nhập: ngày/tuần/tháng/quý/năm.
- Kiểu nhập: phát sinh hoặc lũy kế ngày.
- Công thức chỉ tiêu tự tính (terms + dấu).
- Chỉ tiêu giao: BTC, UBND, kế hoạch tháng/quý/năm, khác.
- Mốc lũy kế: tháng/quý/năm/ledger/opening.
- Quy tắc so sánh, danh sách chỉ tiêu hiển thị trong khối so sánh.
- Phân công nhập theo người/nhóm/chỉ tiêu.
- Khóa kỳ báo cáo, phiên bản báo cáo, checksum.

### 3.3. Tổ chức & phân quyền

- Đơn vị, chức vụ, cán bộ, phân công chính/kiêm nhiệm, điều chuyển.
- Tài khoản, trạng thái, đặt lại mật khẩu.
- Role, permission, phạm vi (scope).
- Sơ đồ giám sát/phê duyệt.
- Nhật ký hệ thống.

### 3.4. Danh mục, biểu mẫu, báo cáo

- Danh mục công việc, nhóm danh mục, import Excel.
- Biểu mẫu động, trường dữ liệu.
- Khối báo cáo, mục nhận xét.
- Cấu hình builder báo cáo (gom nhóm, hiển thị không phát sinh, ngắt dòng).
- Tham số vận hành: `taskDueSoonHours`, `taskMaxWarningItems`, `deadlineRequireReason`, `notifyOnTaskAssign`, `unitDisplayName`.
- Ngưỡng xếp loại tham chiếu `evaluation.grade.reference` (chưa tự áp dụng).

---

## 4. Những gì còn hardcode / cần cấu hình

### 4.1. Quy trình công việc — ưu tiên cao

**File:** `src/server/task-transitions.ts`

Hardcode:

- Danh sách trạng thái: `NOT_STARTED`, `IN_PROGRESS`, `WAITING_REVIEW`, `COMPLETED`, `DONE`, `CANCELED`.
- Trạng thái kết thúc: `COMPLETED`, `DONE`, `CANCELED`.
- Ma trận chuyển trạng thái: trạng thái nào được sang trạng thái nào.
- Quy tắc:
  - Chỉ lãnh đạo được nghiệm thu.
  - Không tự nghiệm thu việc mình chủ trì.
  - Chỉ lãnh đạo được đổi hạn trực tiếp.
  - Chỉ lãnh đạo được hủy việc.
  - Không nộp lại khi đang `WAITING_REVIEW`.
  - Người phối hợp không được nộp thay.
- Nhãn trạng thái, màu trạng thái nằm rải rác ở UI.

**Đề xuất:** bảng `WorkflowDefinition` / JSON có:
- `states`: mã, tên, màu, thứ tự, là trạng thái kết thúc.
- `transitions`: từ → đến, vai trò được phép, điều kiện, hành động, thông báo.
- `guards`: chủ trì/phối hợp, tự duyệt, đổi hạn, hủy.
- Phiên bản + ngày hiệu lực; màn hình xem trước và mô phỏng.

### 4.2. Tuyến phê duyệt

**File:** `src/server/approval-route.ts`

Hardcode:

- `DEFAULT_MAX_DEPTH = 5`.
- Cờ môi trường `V3_YC11_PRECHECK`.
- Cách xây tuyến từ sơ đồ giám sát + role.
- Điều kiện pre-check, quyền của lãnh đạo/phó phòng.
- Thứ tự ứng viên cuối.

**Đề xuất:** cấu hình tuyến:
- Số cấp tối đa.
- Có/không pre-check.
- Vai trò nào được duyệt ở từng cấp.
- Trường hợp thiếu người/kiêm nhiệm.
- Có mô phỏng trước khi áp dụng.

### 4.3. Đánh giá / xếp loại

**File:** `src/server/monthly-score.ts`, `src/server/evaluation/assessment.ts`

Hardcode:

- Phạt trễ: `lateDays * 0.25 * i`.
- Phạt làm lại: `reworkCount * 0.25 * i`.
- Điểm 70: `(d * 70) / 100`.
- Điểm tiêu chí chung: 0–30.
- 4 mức xếp loại cố định.
- Gợi ý xếp loại đang bật/tắt bằng SystemConfig nhưng chưa có UI thân thiện.

**Đề xuất:** màn hình quy tắc đánh giá:
- Trọng số 30/70.
- Hệ số phạt trễ/làm lại.
- Ngưỡng từng mức xếp loại.
- Điều kiện bắt buộc (đủ minh chứng, không quá hạn…).
- Xem trước trên dữ liệu thật, duyệt trước khi áp dụng.

### 4.4. Thông báo

**File:** `src/server/notifications.ts`, `src/lib/notification-display.ts`

Hardcode:

- Tiêu đề/nội dung/nhãn nút cho:
  - Quá hạn.
  - Sắp đến hạn.
  - Kế hoạch chờ duyệt.
  - Nhiệm vụ chờ nghiệm thu.
  - Đề xuất gia hạn.
  - Nhắc ghi nhật ký ca trực.
- Khóa chống trùng, màu tag, hành động.
- Lịch quét và kênh gửi.

**Đề xuất:** bảng mẫu thông báo:
- Mã sự kiện, tiêu đề, nội dung có biến `${task.code}`, `${deadline}`…
- Kênh: trong app, push, email.
- Người nhận theo vai trò/đơn vị.
- Điều kiện gửi, tần suất, chống trùng.
- Xem trước và gửi thử.

### 4.5. Báo cáo Word/Excel

**File:** `src/server/briefing-report.ts`, `briefing-report-docx.ts`, `monthly-export.ts`, `monthly-plan-02c.ts`, `evaluation-export.ts`

Hardcode:

- Tiêu đề báo cáo, tên cột, thứ tự cột.
- Font Times New Roman, cỡ chữ, lề, bề rộng cột.
- Watermark, dòng ký, cách đánh số.
- Mẫu Excel nằm trong `public/templates`, thay file phải deploy.
- Một số ánh xạ ô Excel cố định.

**Đề xuất:**
- Kho mẫu báo cáo: upload `.docx/.xlsx`, đặt biến `${ten_don_vi}`, `${ky}`, `${tong_thue}`…
- Cấu hình cột: tên, nguồn dữ liệu, định dạng, độ rộng, căn lề.
- Xem trước PDF/Excel trước khi phát hành.
- Phiên bản mẫu + ngày hiệu lực.

### 4.6. Chỉ tiêu — chính sách và nhãn

**File:** `src/server/metrics.ts`, `src/lib/metrics-contract.ts`

Hardcode:

- `PENDING_BUSINESS_METRIC_CODES` (PHI_LK_THU, PHI_CON, XOA_NO, NO_THUE, TV_CHO).
- `OFFICIAL_PERCENT_POLICY`: bắt buộc target xác nhận, dữ liệu đầy đủ, phân loại đầy đủ.
- Nhãn trạng thái: `DISPLAY_STATE_LABELS`, `TARGET_STATE_LABELS`, `DIRECTION_LABELS`, `PERCENT_REASON_LABELS`.
- Ngưỡng cảnh báo giá trị bất thường:
  - Trung vị 30 ngày.
  - Gấp 5 lần và ≥30% lũy kế năm.
  - Gấp 20 lần.
- Giới hạn 300 ô/lần lưu.
- Quy tắc ngày nhập/backdate.
- Cờ DEMO/REAL.

**Đề xuất:**
- Cấu hình chính sách % (bật/tắt từng điều kiện).
- Cấu hình ngưỡng cảnh báo.
- Từ điển nhãn trạng thái.
- Danh sách chỉ tiêu “chờ nghiệp vụ” thay vì hardcode.
- Giới hạn nhập theo vai trò/kỳ.

### 4.7. Nhập Excel & chất lượng dữ liệu

**File:** `src/lib/metric-excel-import.ts`, `src/server/work-catalog.ts`, `src/server/work-evidence.ts`

- Mapping cột Excel của danh mục đang cố định trong code/route.
- Hồ sơ import (cột nào bắt buộc, kiểu dữ liệu, giá trị mặc định) chưa có UI.
- Quy tắc chống trùng, chuẩn hóa mã, đơn vị.
- Kiểm tra minh chứng, kích thước/tệp.

**Đề xuất:** “Hồ sơ nhập Excel”:
- Chọn loại dữ liệu, tải file mẫu.
- Ánh xạ cột động.
- Quy tắc kiểm tra và biến đổi.
- Chạy thử, báo lỗi theo dòng, lưu lịch sử import.

### 4.8. Nhật ký ca trực / biểu mẫu

- Trường biểu mẫu trong DB, nhưng:
  - Quy tắc bắt buộc/validation hardcode.
  - Ẩn với lãnh đạo đơn vị hardcode.
  - Trạng thái “không phát sinh”, “đã gửi”, “đã xác nhận” hardcode.
  - Mẫu in/xuất hardcode.

**Đề xuất:** cấu hình hiển thị theo vai trò, quy tắc validation, mẫu in.

### 4.9. Kế hoạch / cuộc họp

- Trạng thái kế hoạch, lý do từ chối, quy tắc khóa.
- Cách sinh kỳ tuần/tháng/quý.
- Màu Gantt, ngưỡng cảnh báo.
- Biên bản cuộc họp, mẫu báo cáo.

**Đề xuất:** đưa vào cùng state machine và template layer.

### 4.10. Tổ chức / phân quyền

- Mã vai trò, thứ tự ưu tiên, độ rộng scope hardcode (`ROLE_PRIORITY`, `SCOPE_WIDTH`).
- `LEADERSHIP_UNIT_CODE` hardcode.
- Danh sách quyền của SYSTEM_ADMIN hardcode.
- Quy tắc phân công chính, ngày hiệu lực, điều chuyển.

**Đề xuất:** giữ kiểm tra quyền trong code, nhưng cấu hình:
- Vai trò nào được làm gì (đã có phần lớn).
- Thứ tự ưu tiên vai trò.
- Quy tắc scope.
- Đơn vị lãnh đạo.

### 4.11. Chữ trong nội dung trang

Đây là phần lớn nhất về khối lượng:

- Tiêu đề bảng, tên cột.
- Nút: “Lưu”, “Gửi duyệt”, “Báo hoàn thành”, “Chốt kỳ”…
- Nhãn trạng thái, ưu tiên, nguồn việc.
- Câu hướng dẫn, thông báo lỗi, empty state.
- Tooltip, mô tả trường.

**Đề xuất:** từ điển nhãn:
- Key dạng `screen.section.label`, ví dụ `my_work.table.deadline`.
- Lưu `ui.labels.v1`, có giá trị mặc định trong code.
- Màn hình quản trị tìm kiếm theo màn hình/key, sửa, xem trước.
- Fallback: thiếu key → dùng mặc định.
- Không cho sửa key, chỉ sửa giá trị.

### 4.12. Bảo mật / vận hành

- JWT fallback secret trong code (chỉ dev).
- Chính sách mật khẩu, thời hạn phiên.
- Giới hạn upload, loại tệp, dung lượng.
- Retention/purge storage.
- Lịch cron, push VAPID, email.
- Rate limit.

**Đề xuất:** giữ secret trong env, không đưa lên UI. Các giới hạn an toàn có thể đưa vào SystemConfig có kiểm tra.

---

## 5. Kiến trúc “no-code” đề xuất

### Lớp 1 — Giá trị mặc định trong code

- `src/config/*` giữ bộ mặc định.
- Luôn có fallback nếu DB lỗi/thiếu.
- Không cho người dùng tạo key/route mới.

### Lớp 2 — Từ điển nhãn

- `ui.labels.v1` (JSON) hoặc bảng `UiLabel`.
- Key cố định, giá trị thay đổi.
- Quản trị theo màn hình, có tìm kiếm và xem trước.
- Đây là lớp đem lại nhiều thay đổi nhất với rủi ro thấp.

### Lớp 3 — Quy tắc nghiệp vụ

- `business.rules.*` có schema rõ ràng:
  - Ngưỡng, trọng số, điều kiện, danh sách mã.
  - `effectiveFrom`, `effectiveTo`, `version`.
- Kiểm tra kiểu dữ liệu, giới hạn giá trị.
- Xem trước trên dữ liệu thật trước khi áp dụng.

### Lớp 4 — Quy trình

- State machine + transition + role + guard.
- Có sơ đồ trực quan, mô phỏng một hồ sơ.
- Không cho tạo trạng thái không có trong enum lõi nếu chưa có code xử lý.

### Lớp 5 — Mẫu nội dung

- Thông báo, email, báo cáo, biểu mẫu.
- Biến + điều kiện + kênh.
- Xem trước, gửi thử, phiên bản.

### Xuyên suốt

- **Nháp → xem trước → phát hành**.
- **Audit + rollback + import/export JSON**.
- **Phân quyền**: chỉ vai trò được giao; không cho sửa phần bảo mật.
- **Cache + resolver** để không query DB mỗi lần render.
- **Test tự động** cho cấu hình: schema, fallback, snapshot báo cáo.

---

## 6. Lộ trình ưu tiên

### Đợt 1 — P0 (nên làm ngay, rủi ro thấp)

1. **Từ điển nhãn** cho 5 màn hình chính:
   - Công việc, Giao ban, Báo cáo, Kế hoạch, Quản trị.
   - Tên cột, nút, trạng thái, câu hướng dẫn.
2. **Mẫu thông báo**:
   - Tiêu đề/nội dung/nút cho 6 sự kiện chính.
   - Xem trước, gửi thử.
3. **Quy tắc đánh giá**:
   - Trọng số 30/70, phạt trễ/làm lại, ngưỡng xếp loại.
   - Xem trước trên dữ liệu thật.
4. **Tiêu đề/cột báo cáo giao ban**:
   - Tên báo cáo, tên cột, thứ tự cột.

### Đợt 2 — P1

5. **State machine công việc + tuyến phê duyệt**:
   - Trạng thái, chuyển trạng thái, vai trò, điều kiện.
6. **Ngưỡng chất lượng dữ liệu**:
   - Cảnh báo bất thường, giới hạn nhập, quy tắc backdate.
7. **Quy tắc biểu mẫu/nhật ký**:
   - Trường bắt buộc, hiển thị theo vai trò, trạng thái.
8. **Hồ sơ nhập Excel**:
   - Mapping cột, kiểm tra, chạy thử.

### Đợt 3 — P2

9. **Kho mẫu báo cáo Word/Excel**:
   - Upload, biến, xem trước, phiên bản.
10. **Cấu hình theo đơn vị/vai trò**.
11. **Nháp → xem trước → phát hành**, so sánh phiên bản, import/export.
12. **Đa ngôn ngữ** (nếu cần).

---

## 7. Những gì không nên cho cấu hình

- Kiểm tra quyền và bảo mật (auth, permission, scope).
- Đường dẫn/route và cấu trúc dữ liệu.
- Lõi tính toán tài chính nếu chưa có quy trình kiểm thử/đối chiếu.
- Secret, khóa API, connection string.
- Mã trạng thái lõi mà code chưa xử lý.

Nguyên tắc: **cấu hình tham số và nội dung, không cấu hình mã thực thi**.

---

## 8. Phụ lục — file hardcode chính

| File | Nội dung hardcode |
| --- | --- |
| `src/server/task-transitions.ts` | Trạng thái, chuyển trạng thái, quyền duyệt, hủy, đổi hạn |
| `src/server/approval-route.ts` | Độ sâu 5, pre-check, tuyến theo giám sát |
| `src/server/monthly-score.ts` | Phạt 25%, điểm 70 |
| `src/server/evaluation/assessment.ts` | Điểm 0–30, 4 mức xếp loại |
| `src/server/notifications.ts` | Tiêu đề/nội dung/nút thông báo |
| `src/server/briefing-report.ts` | Tiêu đề, cột, kỳ báo cáo |
| `src/server/briefing-report-docx.ts` | Font, lề, bề rộng cột, watermark |
| `src/server/monthly-export.ts` | Mẫu Excel, ánh xạ ô |
| `src/server/monthly-plan-02c.ts` | Mẫu 02C, ánh xạ ô |
| `src/server/evaluation-export.ts` | Mẫu đánh giá |
| `src/server/metrics.ts` | Ngưỡng cảnh báo, giới hạn nhập, quy tắc kỳ |
| `src/lib/metrics-contract.ts` | Nhãn trạng thái, chính sách %, mã chờ nghiệp vụ |
| `src/server/guard.ts` | Role/scope/permission hardcode |
| `src/server/auth.ts` | Role priority, scope width, JWT fallback |
| `src/lib/notification-display.ts` | Nhãn/nút theo trạng thái task |
| `src/server/ui-config.ts` + `src/config/ui-default.ts` | Cấu hình UI mới (đã tốt) |
| `src/server/system-config.ts` | Tham số vận hành đã có |

---

## 9. Đề xuất bước tiếp theo

Nếu tiếp tục local, nên làm **Đợt 1** trước:

1. Từ điển nhãn cho 5 màn hình chính.
2. Mẫu thông báo.
3. Quy tắc đánh giá.
4. Tiêu đề/cột báo cáo giao ban.

Đây là nhóm mang lại nhiều thay đổi nhất mà **không đụng vào lõi quyền/bảo mật**, dễ nghiệm thu và dễ rollback.

Sau khi Đợt 1 ổn, mới làm state machine công việc và tuyến phê duyệt — vì đây là phần ảnh hưởng trực tiếp đến nghiệp vụ và cần test kỹ.
