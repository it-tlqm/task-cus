/**
 * UAT GUARD — chốt chặn chống chạy nhầm lên Production (nhánh chore/uat-isolation).
 *
 * Nguyên tắc: fail-closed — không nhận diện được môi trường UAT thì TỪ CHỐI thực thi.
 * - Kiểm tra tĩnh (không kết nối): APP_ENV=uat, allowlist/denylist project ref (denylist luôn
 *   gồm ref Production đã biết), DATABASE_URL cùng project DIRECT_URL.
 * - Không in đầy đủ chuỗi kết nối (mật khẩu bị che).
 * - Vai trò các hàm (Giai đoạn B0):
 *     · uat:bootstrap  → ensureUatMarker (tạo dấu TRƯỚC mọi thao tác ghi/xoá) + seed nền + dữ liệu mô phỏng
 *     · uat:seed       → requireUatMarker (chỉ bổ sung idempotent, KHÔNG xoá)
 *     · uat:reset      → requireUatMarker + checkResetConfirmation + clearAllDemoTables + dropUatMarker
 *   clearAllDemoTables() CHỈ được dùng bởi uat-reset — seed thường không bao giờ gọi hàm này.
 *
 * Dùng CLI:
 *   npx tsx --env-file=.env.uat scripts/uat-guard.ts            # kiểm tra tĩnh
 *   npx tsx --env-file=.env.uat scripts/uat-guard.ts --connect  # + kiểm tra DB (dấu uat_marker, số tài khoản)
 */
import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import {
  describeUatGuard,
  evaluateUatGuard,
  type UatGuardResult,
} from "../src/server/uat-safety";

export const UAT_MARKER_KEY = "environment";
export const UAT_MARKER_VALUE = "uat";

/** Đọc cấu hình UAT từ biến môi trường của tiến trình hiện tại và chạy kiểm tra tĩnh. */
export function guardFromProcessEnv(): UatGuardResult {
  return evaluateUatGuard({
    databaseUrl: process.env.DATABASE_URL,
    directUrl: process.env.DIRECT_URL,
    appEnv: process.env.APP_ENV,
    uatProjectRefs: process.env.UAT_DB_PROJECT_REFS,
    productionProjectRefs: process.env.PRODUCTION_DB_PROJECT_REFS,
  });
}

/** Kiểm tra + in báo cáo; nếu không đạt thì thoát với mã lỗi (dùng cho uat-migrate/bootstrap/seed/reset). */
export function guardOrExit(): UatGuardResult {
  const result = guardFromProcessEnv();
  console.log(describeUatGuard(result));
  if (!result.ok) {
    console.error("=> TỪ CHỐI THỰC THI: môi trường hiện tại không đạt kiểm tra UAT (fail-closed).");
    process.exit(1);
  }
  return result;
}

export function createUatClient(): PrismaClient {
  return new PrismaClient({ log: ["error"] });
}

/** Chạy script con bằng tsx, kế thừa nguyên biến môi trường của tiến trình đã qua guard. */
export function runTsxScript(scriptPath: string): void {
  console.log(`   -> chạy: npx tsx ${scriptPath}`);
  const child = spawnSync("npx", ["tsx", scriptPath], {
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  if (child.status !== 0) {
    throw new Error(`Script ${scriptPath} thất bại (exit ${child.status ?? "?"}).`);
  }
}

/** Bảng đã tồn tại trong schema public? (kiểm tra trước mọi thao tác phụ thuộc bảng) */
export async function tableExists(prisma: PrismaClient, tableName: string): Promise<boolean> {
  if (!/^[a-z_][a-z0-9_]*$/.test(tableName)) {
    throw new Error(`Tên bảng không hợp lệ (chỉ nhận snake_case): ${tableName}`);
  }
  const rows = await prisma.$queryRawUnsafe<Array<{ t: string | null }>>(
    `SELECT to_regclass('public.${tableName}')::text AS t`
  );
  return Boolean(rows[0]?.t);
}

/** Đọc dấu nhận diện UAT ở tầng DB (bảng uat_marker do uat:bootstrap tạo). */
export async function readUatMarker(
  prisma: PrismaClient
): Promise<{ tableExists: boolean; value: string | null }> {
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ value: string }>>(
      `SELECT value FROM uat_marker WHERE key = 'environment' LIMIT 1`
    );
    return { tableExists: true, value: rows[0]?.value ?? null };
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (msg.includes("does not exist")) return { tableExists: false, value: null };
    throw e;
  }
}

/**
 * Tạo (idempotent) bảng dấu UAT và ghi giá trị 'uat' — CHỈ gọi trong uat:bootstrap,
 * và phải gọi TRƯỚC mọi thao tác ghi/xoá của seed nền để luôn xác minh đúng DB trước.
 */
export async function ensureUatMarker(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS uat_marker (key TEXT PRIMARY KEY, value TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`
  );
  await prisma.$executeRawUnsafe(
    `INSERT INTO uat_marker (key, value) VALUES ('environment', 'uat') ON CONFLICT (key) DO NOTHING`
  );
  const marker = await readUatMarker(prisma);
  if (marker.value !== UAT_MARKER_VALUE) {
    throw new Error(`Dấu UAT trong DB không hợp lệ (value=${marker.value ?? "NULL"}) — TỪ CHỐI.`);
  }
}

/**
 * Yêu cầu DB PHẢI có dấu uat_marker='uat' — dùng cho uat-seed (bổ sung) và uat-reset.
 * DB Production/DB trắng/DB lạ không có dấu này => bị từ chối kể cả khi truyền nhầm tham số.
 */
export async function requireUatMarker(prisma: PrismaClient): Promise<void> {
  const marker = await readUatMarker(prisma);
  if (!marker.tableExists) {
    throw new Error(
      "DB chưa có bảng dấu uat_marker — đây không phải DB UAT đã bootstrap. Chạy `npm run uat:bootstrap` trước (chỉ hợp lệ trên DB trắng). TỪ CHỐI."
    );
  }
  if (marker.value !== UAT_MARKER_VALUE) {
    throw new Error(`Dấu UAT trong DB không đúng (value=${marker.value ?? "NULL"}). TỪ CHỐI.`);
  }
}

/**
 * Xoá dấu UAT khỏi DB (chỉ dùng trong uat:reset — sau reset DB trở về trạng thái trắng,
 * muốn dùng lại phải chạy uat:bootstrap; reset lần hai trên DB trắng sẽ bị từ chối vì thiếu dấu).
 */
export async function dropUatMarker(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS uat_marker`);
}

/**
 * Kiểm tra xác nhận reset (thuần — kiểm thử được không cần DB):
 * bắt buộc ĐỒNG THỜI --yes VÀ --confirm-ref <project-ref> khớp ref nhận diện.
 */
export function checkResetConfirmation(
  args: string[],
  detectedRef: string | null
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!args.includes("--yes")) {
    errors.push("Thiếu cờ --yes (xác nhận thao tác phá hủy dữ liệu UAT).");
  }
  const idx = args.indexOf("--confirm-ref");
  const provided = idx >= 0 ? (args[idx + 1] || "").trim().toLowerCase() : "";
  if (!provided) {
    errors.push("Thiếu --confirm-ref <project-ref> (gõ lại đúng project ref hiển thị để xác nhận).");
  } else if (!detectedRef) {
    errors.push("Không nhận diện được project ref của DB — không cho phép reset.");
  } else if (provided !== detectedRef.toLowerCase()) {
    errors.push(`--confirm-ref "${provided}" KHÔNG khớp project ref nhận diện "${detectedRef}".`);
  }
  return { ok: errors.length === 0, errors };
}

/** Thông tin nhận diện DB đang kết nối (không nhạy cảm). */
export async function databaseIdentity(
  prisma: PrismaClient
): Promise<{ database: string; serverAddr: string | null }> {
  const rows = await prisma.$queryRawUnsafe<Array<{ db: string; addr: string | null }>>(
    `SELECT current_database() AS db, inet_server_addr()::text AS addr`
  );
  return { database: rows[0]?.db ?? "?", serverAddr: rows[0]?.addr ?? null };
}

export async function countAccounts(prisma: PrismaClient): Promise<number> {
  return prisma.account.count();
}

/**
 * Thứ tự xoá an toàn theo khoá ngoại (con → cha).
 * CHỈ dùng bởi uat:reset (thao tác phá hủy độc lập). uat:seed thường KHÔNG BAO GIỜ gọi hàm này.
 * KHÔNG xoá bảng uat_marker tại đây (bảng dấu môi trường — reset xoá riêng bằng dropUatMarker).
 */
export const DEMO_TABLE_CLEAR_ORDER: string[] = [
  // Nhóm con của task/plan
  "submissionValue",
  "resultSubmission",
  "routineEntry",
  "deadlineRequest",
  "taskUpdate",
  "taskAssignee",
  "planTaskLink",
  "commentReaction",
  "taskComment",
  "taskAttachment",
  // Nhóm tham chiếu task/người — xoá trước tasks/people
  "meetingConclusion",
  "meeting",
  "officialDoc",
  "leaveRequest",
  "pushSubscription",
  "notification",
  "reportSnapshot",
  "dutyRoster",
  "monthlyWorkResult",
  "feedback",
  // Kế hoạch / nhiệm vụ / kỳ / biểu mẫu / danh mục mẫu
  "task",
  "personalWorkItem",
  "planItem",
  "planVersion",
  "plan",
  "taskCounter",
  "reportingPeriod",
  "formTemplateVersion",
  "formTemplate",
  "activityTemplate",
  "activityGroup",
  // Danh mục sản phẩm (YC-11/12)
  "productItem",
  "productGroup",
  "productCatalogVersion",
  // Số liệu giao ban (YC-16 → YC-22)
  "metricEntryRevision",
  "metricDailyEntry",
  "metricBaseline",
  "metricPlanTarget",
  "metricEntryAssignment",
  "metricClassification",
  "metricDefinition",
  "metricGroup",
  "briefingNarrative",
  "reportBlock",
  "narrativeSection",
  "briefingReportVersion",
  // Tài khoản / tổ chức / cấu hình
  "auditEvent",
  "roleGrant",
  "rolePermission",
  "permission",
  "account",
  "personAssignment",
  "position",
  "person",
  "orgUnit",
  "organization",
  "systemConfig",
];

export async function clearAllDemoTables(prisma: PrismaClient): Promise<void> {
  for (const model of DEMO_TABLE_CLEAR_ORDER) {
    const delegate = (prisma as unknown as Record<string, { deleteMany: (args: object) => Promise<unknown> }>)[
      model
    ];
    if (!delegate || typeof delegate.deleteMany !== "function") {
      throw new Error(`Không tìm thấy model Prisma "${model}" — dừng để tránh xoá thiếu.`);
    }
    await delegate.deleteMany({});
  }
}

async function mainCli(): Promise<void> {
  const result = guardFromProcessEnv();
  console.log(describeUatGuard(result));
  if (!result.ok) process.exit(1);

  if (process.argv.includes("--connect")) {
    const prisma = createUatClient();
    try {
      const identity = await databaseIdentity(prisma);
      console.log(`DB hiện tại: ${identity.database} | server: ${identity.serverAddr ?? "(không rõ)"}`);
      const marker = await readUatMarker(prisma);
      console.log(
        `Dấu uat_marker: ${marker.tableExists ? marker.value ?? "(NULL)" : "(chưa có — DB trắng; chạy: npm run uat:bootstrap)"}`
      );
      console.log(`Số tài khoản hiện có: ${await countAccounts(prisma)}`);
      if (marker.tableExists && marker.value !== UAT_MARKER_VALUE) {
        console.error("=> Dấu UAT sai giá trị — TỪ CHỐI.");
        process.exit(1);
      }
    } finally {
      await prisma.$disconnect();
    }
  }
}

const isDirectRun = /[\\/]uat-guard\.ts$/.test(process.argv[1] ?? "");
if (isDirectRun) {
  mainCli().catch((e) => {
    console.error("Lỗi UAT guard:", (e as Error)?.message ?? e);
    process.exit(1);
  });
}
