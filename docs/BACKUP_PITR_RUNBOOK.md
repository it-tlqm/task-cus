# QUY TRÌNH SAO LƯU & PHỤC HỒI (BACKUP / PITR) — TALUNG-CUS-WORK

- **Production:** `tlqm/task-cus` — `https://task-cus.vercel.app`
- **Supabase project:** `ekswvjbpqblssxcdwagi` (region `ap-northeast-1`)
- **Cập nhật lần cuối:** 01/11/2026
- **Liên quan:** [`scripts/backup-production.ps1`](../scripts/backup-production.ps1) · [`BACKUP_RESTORE_REMEDIATION_2026-10-24.md`](evidence/release/BACKUP_RESTORE_REMEDIATION_2026-10-24.md)

---

## 1. TRẠNG THÁI HIỆN TẠI (đã kiểm tra)

Lệnh kiểm tra (chỉ đọc):

```powershell
sbc backups list --project-ref ekswvjbpqblssxcdwagi
```

Kết quả 01/11/2026:

```json
{"region":"ap-northeast-1","walg_enabled":true,"pitr_enabled":false,"backups":[],"physical_backup_data":{}}
```

| Hạng mục | Trạng thái | Ý nghĩa |
|---|---|---|
| WAL-G | Bật | Hạ tầng có ghi WAL nhưng chưa tạo physical backup nào |
| PITR | **Tắt** | Không thể phục hồi về thời điểm bất kỳ |
| Physical backup | **Trống** | Chưa có bản backup do provider tạo |
| Backup logical | Thủ công | Chạy `scripts/backup-production.ps1` |

> **Kết luận:** hiện **chưa có** sao lưu tự động của provider và **chưa có PITR**.
> Rủi ro mất dữ liệu (RPO) tính từ lần chạy script gần nhất.

---

## 2. BẬT PITR (khuyến nghị — cần quyền quản trị Supabase)

PITR là add-on trả phí của Supabase, **không bật được bằng code/CLI trong repo**.

1. Đăng nhập <https://supabase.com/dashboard> bằng tài khoản quản trị tổ chức.
2. Chọn project `ekswvjbpqblssxcdwagi` → **Project Settings → Add-ons**.
3. Bật **Point in Time Recovery (PITR)**, chọn thời gian lưu (7/14/28 ngày).
4. Xác nhận chi phí với lãnh đạo trước khi bật.
5. Kiểm tra lại:

```powershell
sbc backups list --project-ref ekswvjbpqblssxcdwagi
```

Kỳ vọng: `"pitr_enabled": true` và `physical_backup_data` có mốc thời gian.

**RPO/RTO khi có PITR:** RPO ≈ 0 (theo WAL), RTO phụ thuộc dung lượng — thường 15–60 phút cho DB cỡ này.

---

## 3. SAO LƯU LOGICAL HẰNG NGÀY (đang dùng)

### 3.1 Chạy tay

```powershell
powershell -ExecutionPolicy Bypass -File scripts\backup-production.ps1
```

- Mặc định lưu tại `D:\talung-backups\production`
- Mỗi lần chạy tạo **2 file**: `_schema.sql` và `_data.sql` — phải giữ cả hai
- Giữ 30 ngày (`-RetentionDays 60` nếu cần lâu hơn)
- Mỗi bộ có file `.sha256` chứa mã của cả 2 file

### 3.2 Lên lịch Windows Task Scheduler (tự động 1 lệnh)

Chạy 1 lần để tự đăng ký tác vụ hằng ngày lúc `23:30` (ghi log vào `D:\talung-backups\production\scheduled-backup.log`):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-daily-backup-task.ps1
```

| Trường | Giá trị |
|---|---|
| TaskName | `Talung-Prod-Daily-Backup` |
| Trigger | Hằng ngày, 23:30 (giờ Việt Nam) |
| Action | `powershell.exe` chạy `scripts\backup-production.ps1` |
| Start in | `D:\thanhnx\OpenCode\talung-integration` |
| Điều kiện | Bật `StartWhenAvailable` (tự chạy bù nếu máy tắt lúc 23:30) |

Máy vận hành phải đang đăng nhập `sbc` (token bảo vệ bằng DPAPI, không lưu trong repo).

### 3.3 Kiểm tra bản sao lưu

```powershell
Get-ChildItem D:\talung-backups\production | Sort-Object LastWriteTime -Descending | Select-Object -First 6
Get-Content D:\talung-backups\production\talung_prod_<timestamp>.sha256
Get-FileHash D:\talung-backups\production\talung_prod_<timestamp>_schema.sql -Algorithm SHA256
Get-FileHash D:\talung-backups\production\talung_prod_<timestamp>_data.sql -Algorithm SHA256
```

Ba mã SHA-256 (1 trong file `.sha256` cho schema + 1 cho data) phải trùng với kết quả `Get-FileHash`.

### 3.4 Lưu trữ ngoài máy

Sao lưu phải được chép sang nơi khác (ổ ngoài hoặc kho lưu trữ nội bộ được phê duyệt) ít nhất **1 lần/tuần**. Không đưa file `.sql` lên repo/Git.

---

## 4. PHỤC HỒI

### 4.1 Phục hồi về thời điểm (khi đã bật PITR)

```powershell
sbc backups restore --project-ref ekswvjbpqblssxcdwagi --timestamp "2026-11-01T10:00:00Z"
```

> Thao tác này **ghi đè Production**. Bắt buộc:
> 1. Có phê duyệt của lãnh đạo và quản trị hệ thống.
> 2. Chụp một bản logical mới trước khi restore.
> 3. Thông báo người dùng ngừng nhập liệu trong thời gian phục hồi.

### 4.2 Phục hồi từ file logical (dùng `scripts/restore-production.ps1`)

> **Lưu ý FK vòng:** `pg_dump` cảnh báo vòng tham chiếu trên `org_units`, `plan_items`, `personal_work_items`, `tasks`. Script `scripts/restore-production.ps1` tự xác minh SHA-256 và tự bọc `SET session_replication_role = 'replica';` khi nạp dữ liệu để tránh lỗi khóa ngoại.

1. Kiểm chứng SHA-256 (chế độ dry-run, không ghi DB):
```powershell
powershell -ExecutionPolicy Bypass -File scripts\restore-production.ps1
```
2. Nạp vào database đích riêng (KHÔNG nạp đè Production khi chưa diễn tập):
```powershell
powershell -ExecutionPolicy Bypass -File scripts\restore-production.ps1 -Timestamp <timestamp> -Apply -TargetDbUrl "<connection-string-db-dich>"
```

3. Kiểm tra số dòng các bảng nghiệp vụ chính:

```sql
select 'persons' t, count(*) from persons
union all select 'accounts', count(*) from accounts
union all select 'tasks', count(*) from tasks
union all select 'plans', count(*) from plans
union all select 'attendance_entries', count(*) from attendance_entries
union all select 'metric_daily_entries', count(*) from metric_daily_entries;
```

4. Chỉ sau khi đối chiếu khớp mới đổi `DATABASE_URL` của Production sang DB phục hồi.

### 4.3 Diễn tập định kỳ

- **Tần suất:** mỗi quý.
- **Cách làm:** restore bản logical gần nhất vào database nháp, chạy `prisma migrate diff` và đếm dòng.
- **Ghi biên bản:** thời điểm, file dùng, SHA-256, kết quả, người thực hiện.

---

## 5. CHECKLIST VẬN HÀNH

- [ ] PITR đã bật (hoặc có văn bản chấp nhận rủi ro không bật)
- [ ] Task Scheduler chạy hằng ngày, có log thành công
- [ ] Bản sao lưu mới nhất < 24 giờ
- [ ] SHA-256 khớp
- [ ] Có bản chép ngoài máy trong 7 ngày gần nhất
- [ ] Diễn tập restore gần nhất < 3 tháng
- [ ] Không có file backup/mật khẩu trong Git

---

## 6. VIỆC CẦN LÃNH ĐẠO QUYẾT

1. Bật PITR (phát sinh chi phí add-on) hay chấp nhận chỉ backup logical hằng ngày.
2. Chọn nơi lưu trữ ngoài máy đúng quy định an ninh thông tin.
3. Chỉ định người chịu trách nhiệm kiểm tra backup hằng tuần.
