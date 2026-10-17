/**
 * UAT RESET — thao tác PHÁ HỦY ĐỘC LẬP: làm trắng dữ liệu nghiệp vụ/demo VÀ xoá dấu uat_marker.
 *
 * KHÔNG script nào khác tự gọi reset (seed gặp xung đột chỉ DỪNG và báo — không tự reset).
 *
 * Điều kiện chạy ĐỒNG THỜI (fail-closed):
 *   1. Đạt UAT guard tĩnh: APP_ENV=uat; ref trong allowlist; KHÔNG nằm denylist
 *      (denylist luôn gồm ref Production đã biết kể cả khi biến môi trường trống);
 *      DATABASE_URL ≡ DIRECT_URL cùng một project.
 *   2. DB có dấu uat_marker='uat' — DB trắng/chưa bootstrap hoặc DB lạ đều bị TỪ CHỐI.
 *   3. Xác nhận kép trên dòng lệnh: --yes VÀ --confirm-ref <project-ref> khớp ref nhận diện.
 *
 * Sau reset: DB trở về TRẠNG THÁI TRẮNG hoàn toàn (schema giữ nguyên, không còn dấu UAT).
 * Lần chạy reset tiếp theo trên DB trắng sẽ bị từ chối (thiếu dấu) — muốn dùng lại phải bootstrap.
 *
 * Chạy:  npm run uat:reset -- --yes --confirm-ref <ref>
 */
import {
  checkResetConfirmation,
  clearAllDemoTables,
  createUatClient,
  dropUatMarker,
  guardOrExit,
  readUatMarker,
  requireUatMarker,
} from "./uat-guard";

async function main(): Promise<void> {
  const guard = guardOrExit();
  console.log(`Đích reset — DATABASE_URL (đã che): ${guard.maskedDatabaseUrl}`);
  console.log(`Project ref UAT: ${guard.projectRef}`);

  // --- Xác nhận kép TRƯỚC khi mở kết nối ghi ---
  const confirmation = checkResetConfirmation(process.argv, guard.projectRef);
  if (!confirmation.ok) {
    for (const e of confirmation.errors) console.error(`TỪ CHỐI: ${e}`);
    console.error(`Chạy đúng cú pháp: npm run uat:reset -- --yes --confirm-ref ${guard.projectRef ?? "<project-ref>"}`);
    process.exit(1);
  }

  const prisma = createUatClient();
  try {
    // --- Dấu UAT phải có TRƯỚC mọi thao tác xoá ---
    try {
      await requireUatMarker(prisma);
    } catch (e) {
      console.error(`TỪ CHỐI: ${(e as Error)?.message ?? e}`);
      process.exit(1);
    }

    const before = {
      accounts: await prisma.account.count(),
      tasks: await prisma.task.count(),
      metricEntries: await prisma.metricDailyEntry.count(),
      reportVersions: await prisma.briefingReportVersion.count(),
      dutyRosters: await prisma.dutyRoster.count(),
    };
    console.log("\nThao tác sẽ thực hiện: XOÁ TOÀN BỘ dữ liệu nghiệp vụ/demo + xoá dấu uat_marker (schema giữ nguyên).");
    console.log("Dữ liệu hiện có (trước reset):", JSON.stringify(before));

    console.log("\nĐang làm trắng theo thứ tự an toàn khoá ngoại...");
    await clearAllDemoTables(prisma);

    console.log("Đang xoá dấu uat_marker (DB trở về trạng thái trắng)...");
    await dropUatMarker(prisma);

    const markerAfter = await readUatMarker(prisma);
    if (markerAfter.tableExists) {
      console.error("CẢNH BÁO: dấu uat_marker vẫn còn sau khi xoá — dừng để kiểm tra thủ công.");
      process.exit(1);
    }

    const after = {
      accounts: await prisma.account.count(),
      tasks: await prisma.task.count(),
      metricEntries: await prisma.metricDailyEntry.count(),
    };
    console.log("Dữ liệu sau reset:", JSON.stringify(after));
    console.log("\n=> UAT ĐÃ TRẮNG HOÀN TOÀN (schema giữ nguyên; không còn dấu uat_marker).");
    console.log("   Khởi tạo lại khi cần: npm run uat:bootstrap");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Lỗi uat-reset:", (e as Error)?.message ?? e);
  process.exit(1);
});
