/**
 * UAT SEED — BỔ SUNG dữ liệu DEMO theo kiểu IDEMPOTENT, KHÔNG XOÁ dữ liệu UAT đang có.
 *
 * Đặc tính (chốt từ Giai đoạn B0):
 *   - Chỉ chạy trên DB đã BOOTSTRAP (có dấu uat_marker='uat'). DB trắng => chạy `npm run uat:bootstrap`.
 *   - Chạy lần hai KHÔNG tạo trùng (create-if-missing / skipDuplicates theo khoá duy nhất).
 *   - KHÔNG xoá, KHÔNG sửa dữ liệu hiện có; KHÔNG bao giờ tự reset kể cả khi gặp xung đột —
 *     trạng thái lạ thì DỪNG và báo. Reset là thao tác ĐỘC LẬP: `npm run uat:reset -- --yes --confirm-ref <ref>`.
 *
 * Nội dung mỗi lần chạy:
 *   1. Đảm bảo định nghĩa số liệu giao ban (scripts/seed-giao-ban-metrics.ts — idempotent).
 *   2. Bổ sung dữ liệu mô phỏng còn thiếu: lịch trực 6 ngày gần nhất, số liệu giao ban 7 ngày,
 *      mốc lũy kế (1 CONFIRMED + 1 PROPOSED), chỉ tiêu giao, phân công nhập liệu, nhận xét,
 *      phiên bản báo cáo tuần, danh mục sản phẩm DEMO, kết quả tháng — mọi bản ghi ghi chú "UAT DEMO".
 *   3. In giá trị lũy kế kỳ vọng (tính bằng chính computeMetricSummary) để đối chiếu UI.
 *
 * KHÔNG lấy tên cán bộ / điểm đánh giá / số liệu thuế thật từ workbook làm dữ liệu DEMO.
 * Chạy:  npm run uat:seed        (script tự nạp .env.uat qua package.json)
 */
import { prisma } from "@/server/db";
import { guardOrExit, requireUatMarker, runTsxScript } from "./uat-guard";
import { ensureDemoData, printDemoSummary, printExpectedMetrics } from "./uat-demo-data";

async function main(): Promise<void> {
  const guard = guardOrExit();
  console.log(`Đích seed — DATABASE_URL (đã che): ${guard.maskedDatabaseUrl}`);
  console.log(`Project ref UAT: ${guard.projectRef}\n`);

  // --- 0. Yêu cầu DB ĐÃ bootstrap (có dấu uat_marker) — không bao giờ tự tạo/xoá ở đây ---
  try {
    await requireUatMarker(prisma);
  } catch (e) {
    console.error(`TỪ CHỐI: ${(e as Error)?.message ?? e}`);
    console.error("Gợi ý: nếu đây là DB UAT trắng chưa bootstrap → chạy `npm run uat:bootstrap` (không phá hủy dữ liệu).");
    process.exit(1);
  }
  console.log("Dấu uat_marker: hợp lệ (DB đã bootstrap).");

  // --- 1. Định nghĩa số liệu giao ban (idempotent — chỉ tạo phần thiếu) ---
  console.log("\n1) Đảm bảo định nghĩa số liệu giao ban (nhóm/chỉ tiêu/mục nhận xét/khối báo cáo)...");
  runTsxScript("scripts/seed-giao-ban-metrics.ts");

  // --- 2. Dữ liệu mô phỏng: chỉ tạo phần thiếu, không xoá/sửa ---
  console.log("\n2) Bổ sung dữ liệu MÔ PHỎNG còn thiếu (create-if-missing, không xoá)...");
  const { summary, anchors } = await ensureDemoData(prisma);
  printDemoSummary(summary);

  // --- 3. Giá trị lũy kế kỳ vọng để đối chiếu UI ---
  await printExpectedMetrics(anchors);

  console.log("\n=> SEED UAT HOÀN TẤT (idempotent — không xoá dữ liệu nào).");
  console.log("   Mật khẩu tài khoản DEMO: theo giá trị đã in khi bootstrap (hoặc SEED_DEMO_PASSWORD). Không hiển thị công khai.");
  console.log("   Làm trắng toàn bộ (thao tác độc lập, cần xác nhận): npm run uat:reset -- --yes --confirm-ref <ref>");
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error("Lỗi uat-seed:", (e as Error)?.message ?? e);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
