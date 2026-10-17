/**
 * UAT GUARD SELFTEST — kiểm tra logic chống kết nối nhầm Production (KHÔNG kết nối mạng/DB).
 * Chạy: npm run uat:selftest
 *
 * Bộ test thuần logic:
 *  1. Nhận diện project ref (direct/pooler/URL giả dạng).
 *  2. Che thông tin khi in (không lộ mật khẩu).
 *  3. Allowlist/denylist — denylist mặc định chứa ref Production đã biết (B0).
 *  4. Dấu uat_marker ở tầng DB (giả lập Prisma — không cần DB thật).
 *  5. Xác nhận reset (--yes + --confirm-ref).
 *  6. Danh sách bảng xoá của reset (không trùng, không chứa bảng marker).
 *  7. Biến môi trường Preview UAT (evaluatePreviewEnv: DB/JWT/Storage).
 */
import type { PrismaClient } from "@prisma/client";
import {
  BUILTIN_PRODUCTION_DB_REFS,
  evaluatePreviewEnv,
  evaluateUatGuard,
  extractSupabaseProjectRef,
  isKnownProductionStorageHost,
  maskConnectionUrl,
} from "../src/server/uat-safety";
import {
  checkResetConfirmation,
  clearAllDemoTables,
  DEMO_TABLE_CLEAR_ORDER,
  readUatMarker,
  requireUatMarker,
} from "./uat-guard";

let passed = 0;
let failed = 0;

function check(name: string, cond: boolean, detail?: string): void {
  if (cond) {
    passed++;
    console.log(`PASS - ${name}`);
  } else {
    failed++;
    console.error(`FAIL - ${name}${detail ? ` | ${detail}` : ""}`);
  }
}

async function expectReject(name: string, promise: Promise<unknown>, includes: string): Promise<void> {
  try {
    await promise;
    check(name, false, "đã resolve nhưng phải bị từ chối");
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    check(name, msg.includes(includes), msg);
  }
}

/** PrismaClient giả lập chỉ có $queryRawUnsafe — không kết nối mạng. */
function stubPrisma(queryRaw: (sql: string) => Promise<unknown>): PrismaClient {
  return { $queryRawUnsafe: (sql: string) => queryRaw(sql) } as unknown as PrismaClient;
}

const UAT_REF = "uatref123456";
const OTHER_REF = "otherref789";
const PROD_REF = "ekswvjbpqblssxcdwagi";

const uatPooler = `postgresql://postgres.${UAT_REF}:s3cret-UAT@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true`;
const uatDirect = `postgresql://postgres:s3cret-UAT@db.${UAT_REF}.supabase.co:5432/postgres`;
const prodDirect = `postgresql://postgres:s3cret-PROD@db.${PROD_REF}.supabase.co:5432/postgres`;

const baseInput = {
  databaseUrl: uatPooler,
  directUrl: uatDirect,
  appEnv: "uat",
  uatProjectRefs: UAT_REF,
  productionProjectRefs: PROD_REF,
};

async function run(): Promise<void> {
  // --- 1. Nhận diện project ref ---
  check("extract ref từ host direct (db.<ref>.supabase.co)", extractSupabaseProjectRef(uatDirect) === UAT_REF);
  check("extract ref từ host pooler (user postgres.<ref>)", extractSupabaseProjectRef(uatPooler) === UAT_REF);
  check("host không phải Supabase (localhost) => null", extractSupabaseProjectRef("postgresql://user:pass@localhost:5432/db") === null);
  check("chuỗi không hợp lệ => null", extractSupabaseProjectRef("khong-phai-url") === null);
  check(
    "host giả dạng supabase (db.<ref>.supabase.co.evil.com) => null (không khớp nhầm)",
    extractSupabaseProjectRef("postgresql://u:p@db.abc.supabase.co.evil.com:5432/db") === null
  );
  check(
    "pooler nhưng user KHÔNG phải postgres.<ref> => null",
    extractSupabaseProjectRef("postgresql://admin@aws-0-x.pooler.supabase.com:6543/postgres") === null
  );
  check(
    "ref chữ HOA được chuẩn hoá về chữ thường",
    extractSupabaseProjectRef(`postgresql://postgres:x@db.${UAT_REF.toUpperCase()}.supabase.co:5432/postgres`) === UAT_REF
  );

  // --- 2. Che thông tin khi in ---
  const maskedPooler = maskConnectionUrl(uatPooler);
  const maskedDirect = maskConnectionUrl(uatDirect);
  check("mask pooler: KHÔNG lộ mật khẩu", !maskedPooler.includes("s3cret-UAT"), maskedPooler);
  check("mask pooler: giữ project ref để nhận diện", maskedPooler.includes(UAT_REF), maskedPooler);
  check("mask có ký hiệu che ***", maskedPooler.includes("***"), maskedPooler);
  check("mask direct: KHÔNG lộ mật khẩu", !maskedDirect.includes("s3cret-UAT"), maskedDirect);
  check("mask direct: giữ host Supabase", maskedDirect.includes(`db.${UAT_REF}.supabase.co`), maskedDirect);
  check("mask chuỗi rác: KHÔNG lộ nội dung thô", maskConnectionUrl("postgresql://user:bi-mat@") === "(chuỗi kết nối không hợp lệ)");

  // --- 3. Trường hợp ĐẠT ---
  let r = evaluateUatGuard(baseInput);
  check("happy path (UAT hợp lệ) => ĐẠT", r.ok && r.projectRef === UAT_REF, JSON.stringify(r.errors));
  check("APP_ENV=' UAT ' (trim + case-insensitive) => ĐẠT", evaluateUatGuard({ ...baseInput, appEnv: " UAT " }).ok);

  // --- 4. APP_ENV là dấu nhận diện bắt buộc ---
  r = evaluateUatGuard({ ...baseInput, appEnv: undefined });
  check("thiếu APP_ENV => TỪ CHỐI", !r.ok && r.errors.some((e) => e.includes("APP_ENV")));
  r = evaluateUatGuard({ ...baseInput, appEnv: "production" });
  check("APP_ENV=production => TỪ CHỐI", !r.ok, JSON.stringify(r.errors));

  // --- 5. Allowlist / denylist (B0: denylist luôn có ref Production mặc định) ---
  r = evaluateUatGuard({ ...baseInput, uatProjectRefs: "" });
  check("thiếu UAT_DB_PROJECT_REFS => TỪ CHỐI", !r.ok, JSON.stringify(r.errors));
  r = evaluateUatGuard({ ...baseInput, uatProjectRefs: OTHER_REF });
  check("ref ngoài allowlist => TỪ CHỐI", !r.ok, JSON.stringify(r.errors));
  r = evaluateUatGuard({
    databaseUrl: prodDirect,
    directUrl: prodDirect,
    appEnv: "uat",
    uatProjectRefs: `${UAT_REF},${PROD_REF}`,
    productionProjectRefs: PROD_REF,
  });
  check(
    "ref Production dù nằm trong allowlist => TỪ CHỐI (denylist chặn kép)",
    !r.ok && r.errors.some((e) => e.includes("danh sách chặn Production")),
    JSON.stringify(r.errors)
  );
  r = evaluateUatGuard({ ...baseInput, productionProjectRefs: "" });
  check(
    "thiếu denylist => vẫn ĐẠT kèm CẢNH BÁO (dùng denylist mặc định)",
    r.ok && r.warnings.some((w) => w.includes("PRODUCTION_DB_PROJECT_REFS"))
  );
  r = evaluateUatGuard({
    databaseUrl: prodDirect,
    directUrl: prodDirect,
    appEnv: "uat",
    uatProjectRefs: PROD_REF,
    productionProjectRefs: "",
  });
  check(
    "denylist TRỐNG + ref Production nằm allowlist => VẪN TỪ CHỐI (denylist mặc định)",
    !r.ok && r.errors.some((e) => e.includes("danh sách chặn Production")),
    JSON.stringify(r.errors)
  );
  check(
    "denylist mặc định phải chứa ref Production đã biết",
    BUILTIN_PRODUCTION_DB_REFS.includes(PROD_REF),
    BUILTIN_PRODUCTION_DB_REFS.join(",")
  );

  // --- 6. DATABASE_URL / DIRECT_URL phải cùng project ---
  r = evaluateUatGuard({
    ...baseInput,
    directUrl: `postgresql://postgres:x@db.${OTHER_REF}.supabase.co:5432/postgres`,
  });
  check("DATABASE_URL ≠ DIRECT_URL project => TỪ CHỐI", !r.ok && r.errors.some((e) => e.includes("KHÔNG cùng một project")), JSON.stringify(r.errors));

  // --- 7. Không nhận diện được môi trường => TỪ CHỐI ---
  r = evaluateUatGuard({
    databaseUrl: "postgresql://u:p@localhost:5432/db",
    directUrl: "postgresql://u:p@localhost:5432/db",
    appEnv: "uat",
    uatProjectRefs: UAT_REF,
  });
  check("DB không nhận diện được project ref => TỪ CHỐI", !r.ok, JSON.stringify(r.errors));
  r = evaluateUatGuard({ appEnv: "uat", uatProjectRefs: UAT_REF });
  check("thiếu DATABASE_URL và DIRECT_URL => TỪ CHỐI (≥2 lỗi)", !r.ok && r.errors.length >= 2, JSON.stringify(r.errors));

  // --- 8. Dấu uat_marker (giả lập Prisma — không cần DB) ---
  const missingTableStub = stubPrisma(async () => {
    throw new Error('relation "uat_marker" does not exist');
  });
  const wrongValueStub = stubPrisma(async () => [{ value: "production" }]);
  const okValueStub = stubPrisma(async () => [{ value: "uat" }]);

  const m1 = await readUatMarker(missingTableStub);
  check("readUatMarker: bảng chưa có => tableExists=false, value=null", m1.tableExists === false && m1.value === null);
  const m2 = await readUatMarker(wrongValueStub);
  check("readUatMarker: đọc đúng giá trị dấu", m2.tableExists === true && m2.value === "production");
  await expectReject(
    "requireUatMarker: DB trắng chưa bootstrap => TỪ CHỐI (hướng dẫn uat:bootstrap)",
    requireUatMarker(missingTableStub),
    "uat:bootstrap"
  );
  await expectReject(
    "requireUatMarker: dấu sai giá trị => TỪ CHỐI",
    requireUatMarker(wrongValueStub),
    "không đúng"
  );
  try {
    await requireUatMarker(okValueStub);
    check("requireUatMarker: dấu 'uat' hợp lệ => cho phép", true);
  } catch (e) {
    check("requireUatMarker: dấu 'uat' hợp lệ => cho phép", false, String((e as Error)?.message ?? e));
  }
  const connErrStub = stubPrisma(async () => {
    throw new Error("P1001: Can't reach database server");
  });
  await expectReject(
    "readUatMarker: lỗi kết nối KHÁC không bị nuốt (không coi là 'bảng chưa có')",
    readUatMarker(connErrStub),
    "P1001"
  );

  // --- 9. Xác nhận reset (--yes + --confirm-ref) ---
  check("reset: thiếu mọi cờ => TỪ CHỐI", !checkResetConfirmation([], UAT_REF).ok);
  check("reset: chỉ --yes => TỪ CHỐI (thiếu --confirm-ref)", !checkResetConfirmation(["--yes"], UAT_REF).ok);
  check(
    "reset: --confirm-ref SAI => TỪ CHỐI",
    !checkResetConfirmation(["--yes", "--confirm-ref", OTHER_REF], UAT_REF).ok
  );
  check(
    "reset: không nhận diện được ref (null) => TỪ CHỐI dù đủ cờ",
    !checkResetConfirmation(["--yes", "--confirm-ref", UAT_REF], null).ok
  );
  check(
    "reset: đủ --yes + --confirm-ref khớp (case-insensitive) => CHO PHÉP",
    checkResetConfirmation(["--yes", "--confirm-ref", UAT_REF.toUpperCase()], UAT_REF).ok
  );

  // --- 10. Danh sách bảng xoá của reset ---
  check(
    "danh sách xoá: không có bản ghi trùng",
    new Set(DEMO_TABLE_CLEAR_ORDER).size === DEMO_TABLE_CLEAR_ORDER.length
  );
  check(
    "danh sách xoá: KHÔNG chứa bảng dấu uat_marker",
    !DEMO_TABLE_CLEAR_ORDER.includes("uat_marker") && !DEMO_TABLE_CLEAR_ORDER.includes("uatMarker")
  );
  check(
    "danh sách xoá: tên model hợp lệ (camelCase)",
    DEMO_TABLE_CLEAR_ORDER.every((m) => /^[a-z][A-Za-z0-9]*$/.test(m))
  );
  check("danh sách xoá: có ít nhất 57 bảng (đủ phủ schema)", DEMO_TABLE_CLEAR_ORDER.length >= 57, String(DEMO_TABLE_CLEAR_ORDER.length));

  const called: string[] = [];
  const orderStub = new Proxy(
    {},
    {
      get: (_t, prop: string) => ({
        deleteMany: async () => {
          called.push(prop);
          return { count: 0 };
        },
      }),
    }
  ) as unknown as PrismaClient;
  await clearAllDemoTables(orderStub);
  check(
    "clearAllDemoTables: gọi deleteMany đủ & đúng thứ tự đã chốt",
    called.join(",") === DEMO_TABLE_CLEAR_ORDER.join(",")
  );

  const brokenStub = new Proxy(
    {},
    {
      get: (_t, prop: string) =>
        prop === "task" ? undefined : { deleteMany: async () => ({ count: 0 }) },
    }
  ) as unknown as PrismaClient;
  await expectReject(
    "clearAllDemoTables: thiếu model => THROW (không xoá thiếu im lặng)",
    clearAllDemoTables(brokenStub),
    "task"
  );

  // --- 11. Biến môi trường Preview UAT (DB + JWT + Storage) ---
  const basePreview: Record<string, string | undefined> = {
    APP_ENV: "uat",
    DATABASE_URL: uatPooler,
    DIRECT_URL: uatDirect,
    UAT_DB_PROJECT_REFS: UAT_REF,
    PRODUCTION_DB_PROJECT_REFS: PROD_REF,
    JWT_SECRET: "x".repeat(48),
    STORAGE_DRIVER: "disabled",
  };
  const previewProblems = (over: Record<string, string | undefined>) =>
    evaluatePreviewEnv({ ...basePreview, ...over });

  check("preview: env đầy đủ + storage disabled => 0 vấn đề", previewProblems({}).length === 0, JSON.stringify(previewProblems({})));
  check(
    "preview: thiếu APP_ENV => vấn đề database",
    previewProblems({ APP_ENV: undefined }).some((p) => p.area === "database")
  );
  check(
    "preview: DATABASE_URL trỏ Production => vấn đề database",
    previewProblems({ DATABASE_URL: prodDirect, DIRECT_URL: prodDirect }).some((p) => p.area === "database")
  );
  check(
    "preview: thiếu JWT_SECRET => vấn đề jwt",
    previewProblems({ JWT_SECRET: undefined }).some((p) => p.area === "jwt")
  );
  check(
    "preview: JWT_SECRET < 32 ký tự => vấn đề jwt",
    previewProblems({ JWT_SECRET: "ngan-qua" }).some((p) => p.area === "jwt")
  );
  check(
    "preview: storage mặc định (supabase) thiếu URL => vấn đề storage (không có fallback)",
    previewProblems({ STORAGE_DRIVER: undefined }).some(
      (p) => p.area === "storage" && p.message.includes("NEXT_PUBLIC_SUPABASE_URL")
    )
  );
  check(
    "preview: storage trỏ URL Production => TỪ CHỐI",
    previewProblems({
      STORAGE_DRIVER: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
      SUPABASE_SERVICE_ROLE_KEY: "k",
    }).some((p) => p.area === "storage" && p.message.includes("Production"))
  );
  check(
    "preview: storage URL malformed => vấn đề storage",
    previewProblems({
      STORAGE_DRIVER: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: "khong-phai-url",
      SUPABASE_SERVICE_ROLE_KEY: "k",
    }).some((p) => p.area === "storage")
  );
  check(
    "preview: storage thiếu khóa => vấn đề storage",
    previewProblems({
      STORAGE_DRIVER: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: `https://${UAT_REF}.supabase.co`,
    }).some((p) => p.area === "storage")
  );
  check(
    "preview: storage Supabase UAT hợp lệ => 0 vấn đề",
    previewProblems({
      STORAGE_DRIVER: "supabase",
      NEXT_PUBLIC_SUPABASE_URL: `https://${UAT_REF}.supabase.co`,
      SUPABASE_SERVICE_ROLE_KEY: "k",
    }).length === 0
  );
  check(
    "preview: driver r2 => TỪ CHỐI trong UAT đợt đầu",
    previewProblems({ STORAGE_DRIVER: "r2" }).some((p) => p.area === "storage" && p.message.includes("r2"))
  );
  check(
    "preview: driver lạ => vấn đề storage",
    previewProblems({ STORAGE_DRIVER: "s3-custom" }).some((p) => p.area === "storage")
  );
  check(
    "isKnownProductionStorageHost: nhận host Production, không nhận host UAT",
    isKnownProductionStorageHost(`${PROD_REF}.supabase.co`) &&
      !isKnownProductionStorageHost(`${UAT_REF}.supabase.co`)
  );

  console.log(`\nKẾT QUẢ UAT GUARD SELFTEST: ${passed} PASS / ${failed} FAIL`);
  if (failed > 0) {
    console.error("=> SELFTEST KHÔNG ĐẠT — không được dùng các script UAT cho đến khi sửa xong.");
    process.exit(1);
  }
  console.log("=> SELFTEST ĐẠT — logic chốt chặn hoạt động đúng.");
}

run().catch((e) => {
  console.error("Lỗi selftest:", (e as Error)?.message ?? e);
  process.exit(1);
});
