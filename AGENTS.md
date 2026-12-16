# Workspace Rules — `task-cus` (Hải quan CKQT Tà Lùng)

## 0. Hợp đồng chất lượng bắt buộc (Always-On)

- **Đọc [`CONSTRAINTS.md`](./CONSTRAINTS.md) trước khi viết mã.** Tuyệt đối không nới lỏng `CONSTRAINTS.md` hoặc hạ ngưỡng kiểm tra để ép thay đổi đi qua.
- **Kho mã nguồn Production duy nhất:** Luôn thực hiện mọi chỉnh sửa trong `D:\thanhnx\OpenCode\talung-integration` (nhánh đang đồng bộ với `origin/main`). Không sửa nhầm trong worktree cũ `talung-cus-work`.
- **An toàn Production:**
  - Tuyệt đối KHÔNG chạy `prisma migrate deploy`, `pnpm seed`, `seed-rich-uat-data.ts`, hoặc `reset-business-data.ts --apply` lên DB Production (`ekswvjbpqblssxcdwagi`).
  - Mọi thao tác thay đổi dữ liệu/DDL trên Production phải có sao lưu mới nhất (`scripts/backup-production.ps1`) và xác nhận của chủ dự án.
- **Cổng xác minh trước khi kết thúc mọi tác vụ / mốc `/goal`:** Chạy `pnpm check:goal` (`typecheck` + `check:customs` + `check:design`). Trước khi push/deploy phải chạy `pnpm build` xanh 100%.

## 1. Bảo vệ Biểu mẫu Hải quan (Bắt buộc kích hoạt Skill)

- **Trước khi chạm bất kỳ file nào liên quan đến** `public/templates/*`, `src/server/official-reports.ts`, `src/server/monthly-export.ts`, `src/server/monthly-plan-02c.ts`, `src/server/scoring/bang1.ts`, `src/server/duty-export.ts`, `src/server/briefing-report-docx.ts`, `src/app/api/monthly-export/*`, `src/app/api/reports/*`, `src/app/api/attendance/export/*`, `src/app/api/rosters/export/*`, `src/app/api/metrics/report/*`, `src/app/api/evaluations/*`, hoặc `next.config.mjs`:
  - **BẮT BUỘC đọc và tuân thủ skill [`customs-official-forms-guard`](./.agents/skills/customs-official-forms-guard/SKILL.md).**
  - **Không sửa nhị phân 6 tệp trong `public/templates/`** nếu chưa có chấp thuận rõ ràng của chủ dự án.
  - **Không thay đổi công thức QĐ1277 Bảng 1 / 01A**, không bịa số lượng `= 1`, không in `selfGradeChoice` làm xếp loại chính thức 2D, không bỏ `outputFileTracingIncludes` trong `next.config.mjs`.
  - Sau khi sửa bắt buộc chạy `pnpm check:customs` đạt EXIT 0.

## 2. Chuẩn Design System V5 Hải quan (Bắt buộc kích hoạt Skill)

- **Trước khi tạo hoặc sửa bất kỳ màn hình, component UI, shell, modal, drawer, bảng hoặc CSS nào trong `src/app/**` hoặc `src/components/**`:**
  - **BẮT BUỘC đọc và tuân thủ skill [`talung-v5-design-system`](./.agents/skills/talung-v5-design-system/SKILL.md).**
  - Nguồn chuẩn duy nhất là **Design System V5** trong `tailwind.config.ts` (`v5-*`), `src/app/globals.css` (`--v5-*`, `.v5-shell`) và thư viện `src/components/v5/ui/*` — **KHÔNG dùng bảng màu xanh ngọc `#006A62` hay sidebar tối `#17324D` từ tài liệu cũ `docs/DESIGN.md` v2**.
  - Không dựng 2 cây DOM desktop/mobile trùng lặp; tái sử dụng component V5 (`Button`, `Card`, `Badge`, `PageHeader`, `StatCard`, `DataTable`, `FilterBar`, `EmptyState`).
  - Sau khi sửa bắt buộc chạy `pnpm check:design` đạt EXIT 0.

## 3. graphify

This project has a knowledge graph at `graphify-out/` with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` when `graphify-out/graph.json` exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than `GRAPH_REPORT.md` or raw grep output.
- Dirty `graphify-out/` files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If `graphify-out/wiki/index.md` exists, use it for broad navigation instead of raw source browsing.
- Read `graphify-out/GRAPH_REPORT.md` only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
