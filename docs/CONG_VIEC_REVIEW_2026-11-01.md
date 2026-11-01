# RÀ SOÁT LUỒNG CÔNG VIỆC — 01/11/2026

- **Production:** `https://task-cus.vercel.app` (`tlqm/task-cus`)
- **Phạm vi:** Kế hoạch → Việc của tôi → Giao việc → Duyệt → Kết quả tháng
- **Dữ liệu kiểm tra:** đọc trực tiếp Production ngày 01/11/2026

---

## 1. BỐN CỬA TẠO VIỆC

| Cửa | Trang | Tạo ra | Điều kiện |
|---|---|---|---|
| Kế hoạch | `/plans` → Thêm đầu việc mới | `PersonalWorkItem` | Theo kỳ kế hoạch, có thể gắn hạng mục |
| Việc phát sinh | `/my-work` → Tạo việc phát sinh | `Task` (tự tạo) | Mọi tài khoản nghiệp vụ |
| Giao việc | `/tasks` → Giao việc | `Task` (giao người khác) | Lãnh đạo/trưởng bộ phận |
| KQ ngoài hệ thống | `/monthly-results` → Bổ sung KQ | `MonthlyWorkResult` | Chỉ ghi kết quả, không tạo nhiệm vụ |

Luồng chuẩn:

```
Kế hoạch tuần → Đầu việc kế hoạch → (giao việc) → Task
                                        │
                                        ├─ Chủ trì: cập nhật tiến độ → gửi hoàn thành
                                        ├─ Phối hợp: gửi phần việc → lãnh đạo ACCEPT
                                        └─ Nghiệm thu AGREE → COMPLETED
                                                  │
                                                  ▼
                                        KQ tháng (đồng bộ tay hoặc cron)
```

---

## 2. DỮ LIỆU PRODUCTION (01/11/2026)

| Hạng mục | Số lượng |
|---|---|
| Nhiệm vụ | 33 (21 chưa bắt đầu, 2 đang làm, 9 hoàn thành, 1 hủy) |
| Kế hoạch | 1 (DRAFT) |
| Đầu việc kế hoạch | 59 (58 DRAFT, 1 SUBMITTED, 0 CONFIRMED) |
| Phần việc phối hợp | 23 (14 chưa bắt đầu, 1 đang làm, 7 ACCEPTED, 1 khác) |
| Nhiệm vụ có liên kết kế hoạch | **0/33** |
| Nhiệm vụ có người phối hợp | 7/33 |
| KQ tháng 10/2026 | 2 dòng |

Nhận xét: hệ thống mới ở giai đoạn nhập liệu ban đầu. Kế hoạch duy nhất còn DRAFT nên chưa có đầu việc nào được xác nhận, kéo theo KQ tháng gần như trống.

---

## 3. LỖI ĐÃ SỬA TRONG ĐỢT NÀY

### 3.1. Nhiệm vụ tạo từ kế hoạch không có liên kết kế hoạch

- **Hiện tượng:** `Task` có `workItemId` nhưng không có `PlanTaskLink`.
- **Hậu quả:** báo cáo theo kỳ (Mẫu A/B) lọc theo `PlanTaskLink` nên **không thấy nhiệm vụ** dù nhiệm vụ có trong kế hoạch.
- **Đã sửa:** khi giao việc từ đầu việc thuộc hạng mục kế hoạch, hệ thống tự tạo `PlanTaskLink` và gán `Task.workItemId`.
- **Đã test:** tạo đầu việc gắn hạng mục → giao việc → có link `plan_task_links`, `Task.workItemId` đúng.

### 3.2. Nghiệm thu không chốt ngày và số lượng hoàn thành

- **Hiện tượng:** duyệt `AGREE` chỉ đổi `status = COMPLETED`; `completedDate` và `completedQty` để trống.
- **Hậu quả:** KQ tháng thiếu ngày hoàn thành, dòng bị đánh dấu thiếu dữ liệu, không đủ điều kiện tổng hợp chính thức.
- **Đã sửa:** khi nghiệm thu, chốt `completedDate` (ngày Việt Nam) và `completedQty` (theo số lượng giao, mặc định 1).
- **Đã test:** nhiệm vụ giao 7 → duyệt → `COMPLETED`, `completedQty = 7`, `completedDate = 01/11/2026`.

### 3.3. Phần việc phối hợp vào KQ tháng

- Chỉ lấy phần việc `ACCEPTED` (đã có bước xác nhận của người chủ trì/lãnh đạo).
- Không tính điểm QĐ1277, chỉ ghi nhận kết quả.
- Phần việc bị trả lại sẽ tự gỡ khỏi KQ tháng khi đồng bộ lại.

### 3.4. Đồng bộ KQ tháng tự động

- Cron `00:00 ngày 02 hằng tháng` (giờ VN) tổng hợp tháng trước cho toàn bộ người có việc.
- Bấm tay vẫn dùng được.

---

## 4. VIỆC CẦN LÀM TIẾP

| # | Việc | Mức độ |
|---|---|---|
| 1 | **Duyệt kế hoạch tuần đang DRAFT** để đầu việc chuyển khỏi DRAFT | Cao |
| 2 | **Xác nhận đầu việc** (58 DRAFT) — nếu không, KQ tháng chỉ ghi nhận ở dạng dự thảo | Cao |
| 3 | Tạo `PlanTaskLink` cho dữ liệu cũ nếu có nhiệm vụ thuộc kế hoạch nhưng chưa link | Trung bình |
| 4 | Bổ sung ngày/số lượng hoàn thành cho 9 nhiệm vụ cũ đã COMPLETED | Trung bình |
| 5 | Rà soát 26 nhiệm vụ chưa có người phối hợp — có đúng thực tế không | Thấp |

### 4.1. Câu lệnh kiểm tra dữ liệu cũ

```sql
-- Nhiệm vụ hoàn thành thiếu ngày/số lượng
select code, title, status, completed_qty, completed_date
from tasks
where status in ('COMPLETED','DONE')
  and (completed_date is null or completed_qty is null);

-- Nhiệm vụ thuộc đầu việc có hạng mục kế hoạch nhưng chưa có PlanTaskLink
select t.code, t.title, wi.plan_item_id
from tasks t
join personal_work_items wi on wi.id = t.work_item_id
where wi.plan_item_id is not null
  and not exists (select 1 from plan_task_links l where l.task_id = t.id);
```

> Hiện Production **chưa có** bản ghi nào thuộc trường hợp 2 (0 nhiệm vụ gắn hạng mục kế hoạch), nên không cần backfill ngay.

---

## 5. KẾT LUẬN

- 4 cửa tạo việc hoạt động đúng, phân quyền đúng.
- Luồng Kế hoạch → Task → Nghiệm thu → KQ tháng đã khép kín sau 2 lỗi được sửa.
- Nút thắt hiện tại là **dữ liệu**: kế hoạch còn DRAFT, đầu việc chưa xác nhận, nhiều nhiệm vụ chưa có người phối hợp.
- Không phát hiện lỗi phân quyền hay ghi trùng dữ liệu trong đợt rà soát này.
