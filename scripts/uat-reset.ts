/**
 * UAT RESET — làm trắng toàn bộ dữ liệu nghiệp vụ/demo trên database UAT
 * (giữ nguyên schema + bảng dấu uat_marker; KHÔNG đụng tới bảng hệ thống khác).
 *
 * TỪ CHỐI chạy nếu bất kỳ điều kiện nào sau đây không đạt:
 *   1. Không đạt UAT guard tĩnh (APP_ENV=uat, allowlist/denylist, DATABASE_URL ≡ DIRECT_URL).
 *   2. DB không có dấu uat_marker='uat' — DB Production không có bảng này nên luôn bị từ chối,
 *      kể cả khi người vận hành truyền nhầm tham số.
 *   3. Thiếu cờ --yes (chống chạy nhầm).
 *
 * Chạy:  npm run uat:reset -- --yes
 * Sau reset: chạy `npm run uat:seed` để nạp lại dữ liệu mẫu.
 */
import {
  clearAllDemoTables,
  createUatClient,
  guardOrExit,
  readUatMarker,
  requireUatMarker,
} from "./uat-guard";

async function main(): Promise<void> {
  const guard = guardOrExit();
  console.log(`Đích reset — DATABASE_URL (đã che): ${guard.maskedDatabaseUrl}`);
  console.log(`Project ref UAT: ${guard.projectRef}`);

  if (!process.argv.includes("--yes")) {
    console.error("TỪ CHỐI: thiếu cờ --yes. Chạy đúng cú pháp: npm run uat:reset -- --yes");
    process.exit(1);
  }

  const prisma = createUatClient();
  try {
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
    console.log("Trước reset:", JSON.stringify(before));

    console.log("Đang làm trắng dữ liệu nghiệp vụ/demo (thứ tự an toàn khoá ngoại)...");
    await clearAllDemoTables(prisma);

    const marker = await readUatMarker(prisma);
    if (!marker.tableExists || marker.value !== "uat") {
      console.error("CẢNH BÁO: dấu UAT không còn sau reset — dừng để kiểm tra thủ công.");
      process.exit(1);
    }

    const after = {
      accounts: await prisma.account.count(),
      tasks: await prisma.task.count(),
      metricEntries: await prisma.metricDailyEntry.count(),
    };
    console.log("Sau reset:", JSON.stringify(after));
    console.log("=> UAT ĐÃ TRẮNG (schema + dấu uat_marker giữ nguyên). Chạy `npm run uat:seed` để nạp lại dữ liệu mẫu.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Lỗi uat-reset:", (e as Error)?.message ?? e);
  process.exit(1);
});
