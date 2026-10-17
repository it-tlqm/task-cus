/**
 * UAT SAFETY — cơ chế chống kết nối nhầm database Production (Giai đoạn A, nhánh chore/uat-isolation).
 *
 * 4 lớp chốt chặn (fail-closed — không nhận diện được môi trường thì TỪ CHỐI):
 *   1. APP_ENV phải bằng "uat" (dấu nhận diện môi trường bắt buộc, không dựa vào NODE_ENV/VERCEL_ENV).
 *   2. Project ref Supabase trong DATABASE_URL/DIRECT_URL phải nằm trong
 *      UAT_DB_PROJECT_REFS (allowlist) và KHÔNG nằm trong PRODUCTION_DB_PROJECT_REFS (denylist).
 *   3. DATABASE_URL và DIRECT_URL phải cùng một project Supabase.
 *   4. Ở tầng DB: bảng dấu `uat_marker` do seed UAT tạo (xem scripts/uat-guard.ts).
 *
 * Lớp runtime: `assertPreviewIsolation()` được gọi trong src/server/db.ts —
 * chỉ áp dụng khi VERCEL_ENV === "preview"; Production và môi trường local không bị ảnh hưởng.
 *
 * KHÔNG in/log đầy đủ chuỗi kết nối — chỉ in dạng đã che (maskConnectionUrl).
 * Xem thêm: docs/UAT_GIAI_DOAN_A_BAN_GIAO.md
 */

export interface UatGuardInput {
  databaseUrl?: string | null;
  directUrl?: string | null;
  appEnv?: string | null;
  uatProjectRefs?: string | null;
  productionProjectRefs?: string | null;
}

export interface UatGuardResult {
  ok: boolean;
  projectRef: string | null;
  appEnv: string;
  errors: string[];
  warnings: string[];
  maskedDatabaseUrl: string;
  maskedDirectUrl: string;
}

const SUPABASE_DIRECT_HOST_RE = /^db\.([a-z0-9]+)\.supabase\.(co|in|net)$/i;

/** Đọc danh sách project ref từ chuỗi CSV/space-separated (trim + lowercase). */
export function parseRefList(csv?: string | null): string[] {
  if (!csv) return [];
  return csv
    .split(/[,\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Trích xuất Supabase project ref từ chuỗi kết nối.
 * - Direct: postgresql://postgres:PASS@db.<ref>.supabase.co:5432/postgres
 * - Pooler: postgresql://postgres.<ref>:PASS@aws-0-<region>.pooler.supabase.com:6543/postgres
 * Trả về null nếu không nhận diện được (=> guard sẽ từ chối).
 */
export function extractSupabaseProjectRef(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    const direct = SUPABASE_DIRECT_HOST_RE.exec(host);
    if (direct) return direct[1].toLowerCase();
    if (host.endsWith(".pooler.supabase.com")) {
      const user = decodeURIComponent(u.username || "");
      const m = /^postgres\.([a-z0-9]+)$/i.exec(user);
      if (m) return m[1].toLowerCase();
    }
    return null;
  } catch {
    return null;
  }
}

/** In chuỗi kết nối dạng đã che mật khẩu — giữ user/host/port/db để nhận diện project. */
export function maskConnectionUrl(rawUrl?: string | null): string {
  if (!rawUrl) return "(chưa đặt)";
  try {
    const u = new URL(rawUrl);
    const user = u.username ? decodeURIComponent(u.username) : "";
    const auth = user ? `${user}:***@` : "";
    const port = u.port ? `:${u.port}` : "";
    return `${u.protocol}//${auth}${u.hostname}${port}${u.pathname}${u.search}`;
  } catch {
    return "(chuỗi kết nối không hợp lệ)";
  }
}

/** Chạy toàn bộ kiểm tra tĩnh (không kết nối DB) và trả kết quả. */
export function evaluateUatGuard(input: UatGuardInput): UatGuardResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const appEnv = (input.appEnv ?? "").trim().toLowerCase();
  const allow = parseRefList(input.uatProjectRefs);
  const deny = parseRefList(input.productionProjectRefs);

  const dbRef = input.databaseUrl ? extractSupabaseProjectRef(input.databaseUrl) : null;
  const directRef = input.directUrl ? extractSupabaseProjectRef(input.directUrl) : null;

  if (!input.databaseUrl) {
    errors.push("Thiếu DATABASE_URL.");
  } else if (!dbRef) {
    errors.push(
      "Không nhận diện được Supabase project ref từ DATABASE_URL (chỉ chấp nhận host db.<ref>.supabase.co hoặc *.pooler.supabase.com với user postgres.<ref>)."
    );
  }

  if (!input.directUrl) {
    errors.push("Thiếu DIRECT_URL.");
  } else if (!directRef) {
    errors.push(
      "Không nhận diện được Supabase project ref từ DIRECT_URL (chỉ chấp nhận host db.<ref>.supabase.co hoặc *.pooler.supabase.com với user postgres.<ref>)."
    );
  }

  if (dbRef && directRef && dbRef !== directRef) {
    errors.push(`DATABASE_URL và DIRECT_URL KHÔNG cùng một project Supabase (${dbRef} ≠ ${directRef}).`);
  }

  if (appEnv !== "uat") {
    errors.push(
      `APP_ENV phải bằng "uat" (hiện tại: ${input.appEnv ? `"${input.appEnv}"` : "chưa đặt"}) — đây là dấu nhận diện môi trường bắt buộc.`
    );
  }

  const ref = dbRef ?? directRef;
  if (allow.length === 0) {
    errors.push("UAT_DB_PROJECT_REFS chưa cấu hình — bắt buộc có danh sách project UAT được phép ghi.");
  }
  if (ref && allow.length > 0 && !allow.includes(ref)) {
    errors.push(`Project ref "${ref}" không nằm trong UAT_DB_PROJECT_REFS (${allow.join(", ")}).`);
  }
  if (ref && deny.includes(ref)) {
    errors.push(`Project ref "${ref}" nằm trong PRODUCTION_DB_PROJECT_REFS — TỪ CHỐI (không được dùng credential Production).`);
  }
  if (deny.length === 0) {
    warnings.push("PRODUCTION_DB_PROJECT_REFS chưa cấu hình (khuyến nghị đặt để chặn kép nhầm Production).");
  }

  return {
    ok: errors.length === 0,
    projectRef: ref,
    appEnv,
    errors,
    warnings,
    maskedDatabaseUrl: maskConnectionUrl(input.databaseUrl),
    maskedDirectUrl: maskConnectionUrl(input.directUrl),
  };
}

/** Báo cáo dạng văn bản (đã che thông tin nhạy cảm) để in ra console. */
export function describeUatGuard(result: UatGuardResult): string {
  const lines: string[] = [];
  lines.push("=== UAT GUARD — kiểm tra tách môi trường (không in thông tin bí mật) ===");
  lines.push(`DATABASE_URL (đã che): ${result.maskedDatabaseUrl}`);
  lines.push(`DIRECT_URL   (đã che): ${result.maskedDirectUrl}`);
  lines.push(`APP_ENV: ${result.appEnv || "(chưa đặt)"}`);
  lines.push(`Project ref nhận diện: ${result.projectRef ?? "(KHÔNG nhận diện được)"}`);
  for (const w of result.warnings) lines.push(`CẢNH BÁO: ${w}`);
  for (const e of result.errors) lines.push(`LỖI: ${e}`);
  lines.push(result.ok ? "=> ĐẠT kiểm tra tĩnh (chưa kết nối DB)." : "=> KHÔNG ĐẠT — từ chối thực thi.");
  return lines.join("\n");
}

/**
 * Lớp runtime dùng trong src/server/db.ts:
 * Trên Vercel Preview, app TỪ CHỐI khởi động nếu không xác định được môi trường UAT đúng.
 * Không áp dụng cho Production (VERCEL_ENV="production") hoặc máy local (không có VERCEL_ENV).
 */
export function assertPreviewIsolation(): void {
  if (process.env.VERCEL_ENV !== "preview") return;

  const result = evaluateUatGuard({
    databaseUrl: process.env.DATABASE_URL,
    directUrl: process.env.DIRECT_URL,
    appEnv: process.env.APP_ENV,
    uatProjectRefs: process.env.UAT_DB_PROJECT_REFS,
    productionProjectRefs: process.env.PRODUCTION_DB_PROJECT_REFS,
  });

  if (!result.ok) {
    throw new Error(
      "UAT-ISOLATION (fail-closed): deployment Preview không đạt kiểm tra tách môi trường — TỪ CHỐI khởi động.\n" +
        result.errors.map((e) => ` - ${e}`).join("\n") +
        "\nXem hướng dẫn: docs/UAT_GIAI_DOAN_A_BAN_GIAO.md"
    );
  }
}
