/**
 * UAT BOOTSTRAP — khởi tạo UAT LẦN ĐẦU với cơ chế KHÔNG PHÁ HỦY dữ liệu.
 *
 * Điều kiện chạy (fail-closed):
 *   1. Đạt UAT guard tĩnh (APP_ENV=uat; ref trong allowlist; KHÔNG nằm denylist — kể cả
 *      denylist mặc định chứa ref Production; DATABASE_URL ≡ DIRECT_URL cùng project).
 *   2. Schema đã migrate (có bảng "accounts") — nếu chưa: chạy `npm run uat:migrate -- --apply` trước.
 *   3. DB TRẮNG: 0 tài khoản, 0 hồ sơ cán bộ, CHƯA có dấu uat_marker.
 *      DB đã có dữ liệu/dấu => TỪ CHỐI (dùng `npm run uat:seed` để bổ sung idempotent).
 *
 * Thứ tự an toàn (quan trọng — B0):
 *   guard → preflight chỉ đọc → TẠO DẤU uat_marker TRƯỚC → seed nền DEMO (mọi thao tác xoá
 *   của seed nền chỉ chạy SAU khi đã xác minh đúng DB UAT trắng) → định nghĩa giao ban →
 *   dữ liệu mô phỏng idempotent → in giá trị đối chiếu.
 *
 * Nếu seed nền lỗi giữa chừng: dấu uat_marker vẫn còn → có thể chạy `npm run uat:reset`
 * (thao tác riêng, cần xác nhận) rồi bootstrap lại. KHÔNG tự động reset.
 *
 * Chạy:  npm run uat:bootstrap
 */
import { prisma } from "@/server/db";
import {
  countAccounts,
  ensureUatMarker,
  guardOrExit,
  readUatMarker,
  runTsxScript,
  tableExists,
} from "./uat-guard";
import { ensureDemoData, printDemoSummary, printExpectedMetrics } from "./uat-demo-data";

async function main(): Promise<void> {
  const guard = guardOrExit();
  console.log(`Đích bootstrap — DATABASE_URL (đã che): ${guard.maskedDatabaseUrl}`);
  console.log(`Project ref UAT: ${guard.projectRef}\n`);

  // --- 0. Preflight: CHỈ ĐỌC — bootstrap chỉ hợp lệ trên DB trắng chưa có dấu ---
  console.log("0) PREFLIGHT (chỉ đọc, chưa ghi gì):");
  if (!(await tableExists(prisma, "accounts"))) {
    console.error(
      "TỪ CHỐI: chưa thấy bảng 'accounts' — schema chưa được migrate. Chạy trước: npm run uat:migrate -- --apply"
    );
    process.exit(1);
  }
  const marker = await readUatMarker(prisma);
  if (marker.tableExists) {
    console.error(
      "TỪ CHỐI: DB đã có dấu uat_marker (đã bootstrap trước đó). Dùng `npm run uat:seed` để bổ sung idempotent — " +
        "bootstrap không bao giờ chạy lại trên DB đã có dữ liệu."
    );
    process.exit(1);
  }
  const accountsBefore = await countAccounts(prisma);
  const peopleBefore = await prisma.person.count();
  if (accountsBefore > 0 || peopleBefore > 0) {
    console.error(
      `TỪ CHỐI: DB chưa có dấu UAT nhưng đã có dữ liệu (${accountsBefore} tài khoản, ${peopleBefore} hồ sơ cán bộ) — ` +
        "nghi ngờ không phải DB UAT trắng. KHÔNG tự xoá. Kiểm tra thủ công trước khi tiếp tục."
    );
    process.exit(1);
  }
  console.log("   -> DB trắng (0 tài khoản, 0 hồ sơ cán bộ) và chưa có dấu UAT: hợp lệ để bootstrap.");

  // --- 1. TẠO DẤU UAT TRƯỚC mọi thao tác ghi/xoá ---
  console.log("\n1) Tạo dấu nhận diện UAT ở tầng DB (TRƯỚC mọi thao tác ghi/xoá của seed nền)...");
  await ensureUatMarker(prisma);
  console.log("   -> uat_marker = 'uat'.");

  // --- 2 & 3. Seed nền DEMO (an toàn: đã xác minh DB trắng + có dấu) ---
  console.log("\n2) Nạp nền DEMO: cơ cấu tổ chức + người/tài khoản DEMO + 48 hoạt động mẫu...");
  runTsxScript("prisma/seed.ts");
  console.log("\n3) Nạp định nghĩa số liệu giao ban (nhóm/chỉ tiêu/mục nhận xét/khối báo cáo)...");
  runTsxScript("scripts/seed-giao-ban-metrics.ts");

  // Dấu phải còn nguyên sau seed nền (bảo vệ kép)
  const markerAfterSeed = await readUatMarker(prisma);
  if (!markerAfterSeed.tableExists || markerAfterSeed.value !== "uat") {
    console.error("THẤT BẠI: dấu uat_marker không còn đúng sau seed nền — dừng để kiểm tra thủ công.");
    process.exit(1);
  }

  // --- 4. Dữ liệu mô phỏng (idempotent, create-if-missing) ---
  console.log("\n4) Nạp dữ liệu MÔ PHỎNG (lịch trực, số liệu giao ban, mốc, chỉ tiêu, báo cáo, danh mục SP)...");
  const { summary, anchors } = await ensureDemoData(prisma);
  printDemoSummary(summary);
  await printExpectedMetrics(anchors);

  console.log("\n=> BOOTSTRAP UAT HOÀN TẤT.");
  console.log("   - Mật khẩu tài khoản DEMO: xem bảng in ở bước 2 (chỉ hiển thị một lần khi không đặt SEED_DEMO_PASSWORD).");
  console.log("   - Chạy lại `npm run uat:seed` bất kỳ lúc nào để bổ sung — KHÔNG xoá dữ liệu đang có.");
  console.log("   - Làm trắng hoàn toàn (thao tác riêng, cần xác nhận): npm run uat:reset -- --yes --confirm-ref <ref>");
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error("Lỗi uat-bootstrap:", (e as Error)?.message ?? e);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
