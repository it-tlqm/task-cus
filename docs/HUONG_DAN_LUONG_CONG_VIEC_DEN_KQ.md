# HƯỚNG DẪN LUỒNG CÔNG VIỆC → KẾT QUẢ THÁNG

**Hệ thống:** https://task-cus.vercel.app
**Phạm vi:** từ lúc lập kế hoạch đến khi ra Kết quả công tác tháng

---

## SƠ ĐỒ 5 BƯỚC

```
1. KẾ HOẠCH          Lãnh đạo lập kế hoạch tuần, thêm đầu việc, trình duyệt
        ↓
2. GIAO VIỆC         Lãnh đạo giao nhiệm vụ (chủ trì + phối hợp)
        ↓
3. VIỆC CỦA TÔI      Cán bộ nhận việc, cập nhật tiến độ, gửi hoàn thành
        ↓
4. DUYỆT             Lãnh đạo nghiệm thu nhiệm vụ + xác nhận đầu việc
        ↓
5. KẾT QUẢ THÁNG     Đồng bộ → kiểm tra → chấm điểm → xuất biểu mẫu
```

---

## BƯỚC 1 — KẾ HOẠCH (`/plans`)

**Ai làm:** Lãnh đạo đơn vị / Trưởng bộ phận

1. Vào menu **Kế hoạch** → bấm **Tạo kế hoạch**.
2. Chọn kỳ tuần, đơn vị → lưu (kế hoạch ở trạng thái **DRAFT**).
3. Bấm **+ Thêm đầu việc mới**:
   - Chọn nhóm nghiệp vụ (Thủ tục hải quan, Giám sát, …).
   - Nhập tên đầu việc, người phụ trách, hạn.
   - Nếu có danh mục TX/QĐ1277: chọn nguồn → nhập **SL giao** + đơn vị.
4. Bấm **Trình duyệt kế hoạch** → trạng thái **SUBMITTED**.
5. Lãnh đạo vào **Duyệt & xác nhận** → duyệt kế hoạch → **APPROVED**.

> Kế hoạch chưa duyệt vẫn thêm/giao việc được, nhưng nên duyệt trước để đầu việc vào đúng kỳ.

---

## BƯỚC 2 — GIAO VIỆC (`/tasks`)

**Ai làm:** Lãnh đạo / Trưởng bộ phận

1. Vào menu **Giao việc** → bấm **Giao việc**.
2. Điền:
   - **Tên nhiệm vụ**.
   - **Nguồn công việc** (tuỳ chọn):
     - Chọn **danh mục TX** hoặc **sản phẩm QĐ1277** → bảng nguồn hiện ra → nhập **SL giao** + đơn vị + hệ số.
     - Không chọn nguồn → **không nhập số lượng**; việc chỉ ghi nhận, không tính điểm.
   - **Đơn vị chủ trì**, **Cán bộ chủ trì**.
   - **Cán bộ phối hợp** (nếu có).
   - **Mức ưu tiên**, **Hạn hoàn thành**.
   - **Sản phẩm / Kết quả yêu cầu**.
3. Bấm **Giao việc** → hệ thống gửi thông báo cho người chủ trì.

**Kết quả:** nhiệm vụ ở trạng thái **Chưa bắt đầu**.

---

## BƯỚC 3 — VIỆC CỦA TÔI (`/my-work`)

**Ai làm:** Cán bộ được giao

1. Vào menu **Việc của tôi**.
2. Mở nhiệm vụ → bấm **Nhận việc** (nếu có) → trạng thái **Đang thực hiện**.
3. Cập nhật tiến độ trong quá trình làm.
4. Khi xong:
   - Bấm **Hoàn thành**.
   - Nhập **Số lượng hoàn thành** (bắt buộc nếu nhiệm vụ có nguồn TX/QĐ1277).
   - Nhập ngày hoàn thành, kết quả, minh chứng.
   - Gửi → trạng thái **Chờ nghiệm thu**.

**Người phối hợp:**
- Vào cùng nhiệm vụ → gửi **phần việc của mình** (kết quả + ngày).
- Trạng thái phần việc: **Đã gửi** → chờ lãnh đạo **Chấp nhận**.

**Đầu việc kế hoạch:**
- Mục **Đầu việc kế hoạch** trong Việc của tôi → **Gửi kết quả** (nhập SL hoàn thành, kết quả, minh chứng).

---

## BƯỚC 4 — DUYỆT (`/approvals`)

**Ai làm:** Lãnh đạo / Trưởng bộ phận

### 4.1. Nghiệm thu nhiệm vụ

1. Vào **Duyệt & xác nhận**.
2. Mở hồ sơ nhiệm vụ đang **Chờ nghiệm thu**.
3. Xem kết quả → bấm **Đồng ý**.
4. Hệ thống tự chốt:
   - Trạng thái **Hoàn thành**.
   - **Ngày hoàn thành** (nếu trống).
   - **SL hoàn thành = SL giao** (nếu trống).

### 4.2. Xác nhận kết quả đầu việc

1. Trên trang **Duyệt & xác nhận**, bấm **Xác nhận kết quả đầu việc**.
2. Danh sách đầu việc đã gửi kết quả hiện ra.
3. Bấm **Xác nhận** (hoặc **Trả lại** kèm lý do).

**Kết quả:**
- Đầu việc chuyển **CONFIRMED** → vào KQ tháng chính thức.
- Phần việc phối hợp chuyển **ACCEPTED** → vào KQ tháng của người phối hợp.

---

## BƯỚC 5 — KẾT QUẢ THÁNG (`/monthly-results`)

**Ai làm:** Lãnh đạo / Trưởng bộ phận

1. Vào menu **Kết quả tháng**.
2. Chọn **Tháng**, **Năm**.
3. Ô phạm vi chọn **Tất cả cán bộ** (mặc định với lãnh đạo).
4. Bấm **Đồng bộ KQ tháng**.
5. Hệ thống gom 3 nguồn:

| Nguồn | Điều kiện vào KQ |
|---|---|
| Nhiệm vụ | Có hạn hoặc hoàn thành trong tháng |
| Đầu việc kế hoạch | Không gắn nhiệm vụ (tránh trùng) |
| Phần việc phối hợp | Đã được **ACCEPT** |

6. Kiểm tra bảng:
   - Cột **Cán bộ** (khi xem tất cả).
   - Cột **Giao** và **Hoàn thành**.
   - Cột **Mã SP · Hệ số**.
   - Nhãn **Đủ điều kiện tổng hợp chính thức** / **Dự thảo**.
7. Chọn 1 cán bộ để xem **Điểm tính thử Bảng 1**.
8. Xuất biểu mẫu:
   - **Xuất Bảng 1 + 01A**.
   - **Mẫu 2C / 2D / 2E**, **Công văn**.

---

## QUY TẮC SỐ LƯỢNG & TÍNH ĐIỂM

| Trường hợp | SL giao | SL hoàn thành | KQ tháng |
|---|---|---|---|
| Có nguồn TX/QĐ1277 | Bắt buộc nhập khi giao việc | Bắt buộc khi gửi hoàn thành | Quy đổi = SL × hệ số, tính điểm |
| Không có nguồn | Không nhập | Mặc định 1, sửa được | Ghi nhận, **không tính điểm** |
| Phần việc phối hợp | Không có | Không có | Ghi nhận, **không tính điểm** |

**Dòng KQ được coi là chính thức khi:**
- Đầu việc đã CONFIRMED.
- Sản phẩm đã xác nhận.
- Có hệ số.
- Đủ ngày hoàn thành và số lượng.

Thiếu một điều kiện → vẫn ghi nhận nhưng ở dạng **Dự thảo**, không vào điểm chính thức.

---

## CHECKLIST CUỐI THÁNG

- [ ] Tất cả nhiệm vụ trong tháng đã được nghiệm thu.
- [ ] Tất cả đầu việc đã gửi kết quả đã được xác nhận.
- [ ] Phần việc phối hợp đã ACCEPT.
- [ ] Vào **Kết quả tháng** → **Đồng bộ KQ tháng**.
- [ ] Kiểm tra không còn dòng **Dự thảo** do thiếu dữ liệu.
- [ ] Xuất **Bảng 1 + 01A**, **2C/2D/2E**.
- [ ] Lưu bản xuất và biên bản chốt.

---

## CÂU HỎI THƯỜNG GẶP

**Không thấy nhiệm vụ trong KQ tháng?**
- Kiểm tra đúng tháng/năm.
- Kiểm tra nhiệm vụ có hạn hoặc hoàn thành trong tháng đó không.
- Bấm **Đồng bộ KQ tháng**.

**KQ tháng trống dù đã có nhiệm vụ?**
- Ô phạm vi đang chọn “Cán bộ của tôi” → đổi sang **Tất cả cán bộ**.
- Hoặc chọn đúng cán bộ.

**Dòng KQ ghi “Dự thảo”?**
- Đầu việc chưa CONFIRMED, hoặc sản phẩm chưa xác nhận, hoặc thiếu hệ số/ngày/SL.
- Vào **Duyệt & xác nhận** để xử lý.

**Việc không có sản phẩm có bị mất?**
- Không. Vẫn vào KQ tháng, chỉ không tính điểm QĐ1277.

**Có phải đồng bộ tay không?**
- Có thể bấm tay bất cứ lúc nào.
- Hệ thống cũng tự đồng bộ **00:00 ngày 02 hằng tháng** cho tháng trước.
