/**
 * UAT GUARD SELFTEST — kiểm tra logic chống kết nối nhầm Production (KHÔNG kết nối mạng/DB).
 * Chạy: npm run uat:selftest
 * Đây là "bộ test xác nhận không kết nối nhầm Production" ở mức logic thuần:
 * các trường hợp Production/không xác định/thiếu cấu hình đều phải bị TỪ CHỐI.
 */
import {
  evaluateUatGuard,
  extractSupabaseProjectRef,
  maskConnectionUrl,
} from "../src/server/uat-safety";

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

// --- 1. Nhận diện project ref ---
check("extract ref từ host direct (db.<ref>.supabase.co)", extractSupabaseProjectRef(uatDirect) === UAT_REF);
check("extract ref từ host pooler (user postgres.<ref>)", extractSupabaseProjectRef(uatPooler) === UAT_REF);
check("host không phải Supabase (localhost) => null", extractSupabaseProjectRef("postgresql://user:pass@localhost:5432/db") === null);
check("chuỗi không hợp lệ => null", extractSupabaseProjectRef("khong-phai-url") === null);

// --- 2. Che thông tin khi in ---
const maskedPooler = maskConnectionUrl(uatPooler);
const maskedDirect = maskConnectionUrl(uatDirect);
check("mask pooler: KHÔNG lộ mật khẩu", !maskedPooler.includes("s3cret-UAT"), maskedPooler);
check("mask pooler: giữ project ref để nhận diện", maskedPooler.includes(UAT_REF), maskedPooler);
check("mask có ký hiệu che ***", maskedPooler.includes("***"), maskedPooler);
check("mask direct: KHÔNG lộ mật khẩu", !maskedDirect.includes("s3cret-UAT"), maskedDirect);
check("mask direct: giữ host Supabase", maskedDirect.includes(`db.${UAT_REF}.supabase.co`), maskedDirect);

// --- 3. Trường hợp ĐẠT ---
let r = evaluateUatGuard(baseInput);
check("happy path (UAT hợp lệ) => ĐẠT", r.ok && r.projectRef === UAT_REF, JSON.stringify(r.errors));
check("APP_ENV=' UAT ' (trim + case-insensitive) => ĐẠT", evaluateUatGuard({ ...baseInput, appEnv: " UAT " }).ok);

// --- 4. APP_ENV là dấu nhận diện bắt buộc ---
r = evaluateUatGuard({ ...baseInput, appEnv: undefined });
check("thiếu APP_ENV => TỪ CHỐI", !r.ok && r.errors.some((e) => e.includes("APP_ENV")));
r = evaluateUatGuard({ ...baseInput, appEnv: "production" });
check("APP_ENV=production => TỪ CHỐI", !r.ok, JSON.stringify(r.errors));

// --- 5. Allowlist / denylist ---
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
  !r.ok && r.errors.some((e) => e.includes("PRODUCTION_DB_PROJECT_REFS")),
  JSON.stringify(r.errors)
);
r = evaluateUatGuard({ ...baseInput, productionProjectRefs: "" });
check(
  "thiếu denylist => vẫn ĐẠT kèm CẢNH BÁO",
  r.ok && r.warnings.some((w) => w.includes("PRODUCTION_DB_PROJECT_REFS"))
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

console.log(`\nKẾT QUẢ UAT GUARD SELFTEST: ${passed} PASS / ${failed} FAIL`);
if (failed > 0) {
  console.error("=> SELFTEST KHÔNG ĐẠT — không được dùng các script UAT cho đến khi sửa xong.");
  process.exit(1);
}
console.log("=> SELFTEST ĐẠT — logic chốt chặn hoạt động đúng.");
