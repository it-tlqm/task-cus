/**
 * UAT GUARD — chốt chặn chống chạy nhầm lên Production (Giai đoạn A — nhánh chore/uat-isolation).
 *
 * Nguyên tắc: fail-closed — không nhận diện được môi trường UAT thì TỪ CHỐI thực thi.
 * - Kiểm tra tĩnh (không kết nối): APP_ENV=uat, allowlist/denylist project ref, DATABASE_URL cùng project DIRECT_URL.
 * - Không in đầy đủ chuỗi kết nối (mật khẩu bị che).
 * - Hàm clearAllDemoTables() được dùng chung bởi uat-seed và uat-reset.
 *
 * Dùng CLI:
 *   npx tsx --env-file=.env.uat scripts/uat-guard.ts            # kiểm tra tĩnh
 *   npx tsx --env-file=.env.uat scripts/uat-guard.ts --connect  # + kiểm tra DB (dấu uat_marker, số tài khoản)
 */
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

/** Kiểm tra + in báo cáo; nếu không đạt thì thoát với mã lỗi (dùng cho uat-migrate/uat-seed/uat-reset). */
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

/** Đọc dấu nhận diện UAT ở tầng DB (bảng uat_marker do seed UAT tạo). */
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

/** Tạo (idempotent) bảng dấu UAT và ghi giá trị 'uat' — gọi trong uat-seed. */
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
 * Yêu cầu DB PHẢI có dấu uat_marker='uat' — dùng cho uat-reset.
 * DB Production không có bảng này => reset từ chối chạy kể cả khi truyền nhầm tham số.
 */
export async function requireUatMarker(prisma: PrismaClient): Promise<void> {
  const marker = await readUatMarker(prisma);
  if (!marker.tableExists) {
    throw new Error(
      "DB chưa có bảng dấu uat_marker — đây không phải DB UAT đã seed. Chạy `npm run uat:seed` trước. TỪ CHỐI."
    );
  }
  if (marker.value !== UAT_MARKER_VALUE) {
    throw new Error(`Dấu UAT trong DB không đúng (value=${marker.value ?? "NULL"}). TỪ CHỐI.`);
  }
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
 * Dùng chung cho uat-seed (nạp lại từ đầu) và uat-reset (làm trắng UAT).
 * KHÔNG xoá bảng uat_marker (bảng dấu môi trường, ngoài phạm vi Prisma schema).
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
        `Dấu uat_marker: ${marker.tableExists ? marker.value ?? "(NULL)" : "(chưa có — DB trắng UAT, sẽ tạo khi seed)"}`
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
