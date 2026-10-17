/**
 * UAT MIGRATE — chạy `prisma migrate deploy` CHỈ trên database UAT đã qua guard.
 *
 * - Mặc định DRY-RUN: chỉ kiểm tra an toàn + in đích (đã che mật khẩu), KHÔNG thực thi.
 * - Thực thi thật: thêm --apply.
 * - Cố ý KHÔNG hỗ trợ `prisma migrate reset` (không bao giờ reset schema DB).
 *
 * Chạy:
 *   npm run uat:migrate              # dry-run
 *   npm run uat:migrate -- --apply   # chạy migrate deploy trên UAT
 */
import { spawnSync } from "node:child_process";
import { createUatClient, guardOrExit, readUatMarker } from "./uat-guard";

async function main(): Promise<void> {
  const result = guardOrExit();
  console.log(`Đích migration — DIRECT_URL (đã che): ${result.maskedDirectUrl}`);
  console.log(`Project ref UAT: ${result.projectRef}`);
  console.log("Lệnh sẽ chạy: npx prisma migrate deploy (Prisma dùng DIRECT_URL khi migrate)");

  if (!process.argv.includes("--apply")) {
    console.log("\nDRY-RUN — chưa thực thi. Thêm --apply để chạy migration thật trên database UAT.");
    return;
  }

  const child = spawnSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  if (child.status !== 0) {
    console.error(`=> migrate deploy THẤT BẠI (exit ${child.status ?? "?"}). Dừng, không tiếp tục bước sau.`);
    process.exit(child.status ?? 1);
  }

  const prisma = createUatClient();
  try {
    const marker = await readUatMarker(prisma);
    console.log(
      `Sau migrate: uat_marker = ${marker.tableExists ? marker.value ?? "(NULL)" : "(chưa có — bình thường với DB mới, sẽ tạo khi seed)"}`
    );
  } finally {
    await prisma.$disconnect();
  }
  console.log("=> MIGRATION UAT HOÀN TẤT.");
}

main().catch((e) => {
  console.error("Lỗi uat-migrate:", (e as Error)?.message ?? e);
  process.exit(1);
});
