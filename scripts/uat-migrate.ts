/**
 * UAT MIGRATE — chạy `prisma migrate deploy` CHỈ trên database UAT đã qua guard.
 *
 * - Preflight (LUÔN chạy, kể cả dry-run):
 *     1. Guard tĩnh: APP_ENV=uat; ref trong allowlist; KHÔNG nằm denylist (kể cả denylist mặc định);
 *        DATABASE_URL ≡ DIRECT_URL cùng một project.
 *     2. Kết nối DATABASE_URL (chỉ đọc): nhận diện DB + trạng thái schema (đã migrate / DB trắng);
 *        nếu đã có bảng: kiểm tra dấu uat_marker (sai giá trị => từ chối; có tài khoản mà thiếu dấu => từ chối).
 *     3. Kết nối thử DIRECT_URL (Prisma migrate sẽ dùng DIRECT_URL) — bắt sớm lỗi mạng/IPv6
 *        với hướng dẫn chuyển sang Session Pooler (KHÔNG tự ghép connection string).
 * - Mặc định DRY-RUN: dừng sau preflight, KHÔNG thực thi.
 * - Thực thi thật: thêm --apply.
 * - Cố ý KHÔNG hỗ trợ `prisma migrate reset` (không bao giờ reset schema DB).
 *
 * Chạy:
 *   npm run uat:migrate              # preflight + dry-run
 *   npm run uat:migrate -- --apply   # preflight + migrate deploy trên UAT
 */
import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import {
  countAccounts,
  createUatClient,
  databaseIdentity,
  guardOrExit,
  readUatMarker,
  tableExists,
} from "./uat-guard";

/** In hướng dẫn khi kết nối thất bại — đặc biệt trường hợp Direct connection cần IPv6. */
function printConnectionGuidance(err: unknown): void {
  const msg = String((err as Error)?.message ?? err);
  console.error(`   -> LỖI KẾT NỐI: ${msg.split("\n")[0]}`);
  if (/P1001|P1003|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|Can't reach|can't reach/i.test(msg)) {
    console.error("   GỢI Ý: Direct connection Supabase (db.<ref>.supabase.co) cần IPv6 — máy này có thể không hỗ trợ IPv6.");
    console.error("   Hãy dùng SESSION POOLER cho DIRECT_URL: Supabase → Dashboard → Settings → Database → Session pooler");
    console.error("   (host dạng aws-0-<region>.pooler.supabase.com, port 5432, user postgres.<ref>).");
    console.error("   Sao chép NGUYÊN chuỗi từ Dashboard (không tự ghép connection string), cập nhật .env.uat rồi chạy lại.");
    console.error("   (Nếu migrate báo lỗi 'prepared statement' qua session pooler, thêm ?pgbouncer=true vào cuối chuỗi đó.)");
  }
}

async function main(): Promise<void> {
  const result = guardOrExit();
  console.log(`Đích migration — DIRECT_URL (đã che): ${result.maskedDirectUrl}`);
  console.log(`Project ref UAT: ${result.projectRef}`);
  console.log("Lệnh dự kiến: npx prisma migrate deploy (Prisma dùng DIRECT_URL khi migrate)");

  // ============================ PREFLIGHT ============================
  console.log("\nPREFLIGHT 1/2 — kết nối DATABASE_URL (chỉ đọc):");
  const prisma = createUatClient();
  try {
    let identity;
    try {
      identity = await databaseIdentity(prisma);
    } catch (e) {
      printConnectionGuidance(e);
      process.exit(1);
    }
    console.log(`   -> Kết nối OK (db=${identity.database}, server=${identity.serverAddr ?? "không rõ"}).`);

    const hasAccountsTable = await tableExists(prisma, "accounts");
    console.log(
      `   -> Trạng thái schema: ${hasAccountsTable ? "đã có bảng 'accounts'" : "trắng (chưa migrate — bình thường với project UAT mới)"}.`
    );
    if (hasAccountsTable) {
      const marker = await readUatMarker(prisma);
      const accounts = await countAccounts(prisma);
      console.log(
        `   -> Dấu uat_marker: ${marker.tableExists ? marker.value ?? "(NULL)" : "(chưa có)"} | tài khoản hiện có: ${accounts}.`
      );
      if (marker.tableExists && marker.value !== "uat") {
        console.error("   -> TỪ CHỐI: dấu uat_marker sai giá trị — không migrate lên DB không xác định.");
        process.exit(1);
      }
      if (!marker.tableExists && accounts > 0) {
        console.error(
          "   -> TỪ CHỐI: DB có tài khoản nhưng KHÔNG có dấu UAT — database không nhận diện được. Kiểm tra thủ công."
        );
        process.exit(1);
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log("\nPREFLIGHT 2/2 — kết nối thử DIRECT_URL (Prisma migrate sẽ dùng chuỗi này):");
  const directUrl = process.env.DIRECT_URL;
  if (!directUrl) {
    console.error("   -> TỪ CHỐI: thiếu DIRECT_URL.");
    process.exit(1);
  }
  const directClient = new PrismaClient({
    datasources: { db: { url: directUrl } },
    log: ["error"],
  });
  try {
    await directClient.$queryRawUnsafe(`SELECT 1`);
    console.log("   -> DIRECT_URL OK.");
  } catch (e) {
    printConnectionGuidance(e);
    process.exit(1);
  } finally {
    await directClient.$disconnect().catch(() => {});
  }

  // ============================ THỰC THI ============================
  if (!process.argv.includes("--apply")) {
    console.log("\nDRY-RUN — preflight ĐẠT, chưa thực thi. Thêm --apply để chạy migration thật trên database UAT.");
    return;
  }

  console.log("\nAPPLY — đang chạy: npx prisma migrate deploy ...");
  const child = spawnSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  if (child.status !== 0) {
    console.error(`=> migrate deploy THẤT BẠI (exit ${child.status ?? "?"}). Dừng, không tiếp tục bước sau.`);
    process.exit(child.status ?? 1);
  }

  const prismaAfter = createUatClient();
  try {
    const marker = await readUatMarker(prismaAfter);
    console.log(
      `Sau migrate: uat_marker = ${marker.tableExists ? marker.value ?? "(NULL)" : "(chưa có — bình thường với DB mới, sẽ tạo khi bootstrap)"}`
    );
  } finally {
    await prismaAfter.$disconnect();
  }
  console.log("=> MIGRATION UAT HOÀN TẤT. Tiếp theo (DB mới): npm run uat:bootstrap");
}

main().catch((e) => {
  console.error("Lỗi uat-migrate:", (e as Error)?.message ?? e);
  process.exit(1);
});
