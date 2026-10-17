/**
 * UAT SAFETY — cơ chế chống kết nối nhầm database/Storage Production (nhánh chore/uat-isolation).
 *
 * 4 lớp chốt chặn (fail-closed — không nhận diện được môi trường thì TỪ CHỐI):
 *   1. APP_ENV phải bằng "uat" (dấu nhận diện môi trường bắt buộc, không dựa vào NODE_ENV/VERCEL_ENV).
 *   2. Project ref Supabase trong DATABASE_URL/DIRECT_URL phải nằm trong
 *      UAT_DB_PROJECT_REFS (allowlist) và KHÔNG nằm trong PRODUCTION_DB_PROJECT_REFS (denylist).
 *      TỪ B0 (Giai đoạn B0 — harden): denylist LUÔN bao gồm ref Production đã biết
 *      (BUILTIN_PRODUCTION_DB_REFS) kể cả khi biến môi trường trống — tránh cấu hình thiếu
 *      làm lọt DB Production (vd: người vận hành lỡ đưa ref Production vào allowlist).
 *   3. DATABASE_URL và DIRECT_URL phải cùng một project Supabase.
 *   4. Ở tầng DB: bảng dấu `uat_marker` do bootstrap UAT tạo (xem scripts/uat-guard.ts).
 *
 * Lớp runtime: `assertPreviewIsolation()` được gọi trong src/server/db.ts —
 * chỉ áp dụng khi VERCEL_ENV === "preview"; Production và môi trường local không bị ảnh hưởng.
 * Từ B0, Preview còn phải đủ: JWT_SECRET (≥ 32 ký tự) và cấu hình Storage an toàn
 * (STORAGE_DRIVER=disabled, hoặc Supabase URL thuộc project UAT — KHÔNG được trỏ về Storage
 * Production đã biết; R2 chưa cho phép trong UAT đợt đầu).
 *
 * KHÔNG in/log đầy đủ chuỗi kết nối — chỉ in dạng đã che (maskConnectionUrl).
 * Xem thêm: docs/UAT_GIAI_DOAN_A_BAN_GIAO.md, docs/UAT_GIAI_DOAN_B0_HARDEN.md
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

/** Ref Production đã biết (không phải bí mật — vốn xuất hiện trong mã nguồn công khai). */
export const BUILTIN_PRODUCTION_DB_REFS: string[] = ["ekswvjbpqblssxcdwagi"];

/**
 * Host Storage Production đã biết — Preview/UAT mặc định KHÔNG được dùng.
 * (URL public, không phải bí mật.)
 */
export const KNOWN_PRODUCTION_STORAGE_HOSTS: string[] = ["ekswvjbpqblssxcdwagi.supabase.co"];

const SUPABASE_DIRECT_HOST_RE = /^db\.([a-z0-9]+)\.supabase\.(co|in|net)$/i;

/** Đọc danh sách project ref từ chuỗi CSV/space-separated (trim + lowercase). */
export function parseRefList(csv?: string | null): string[] {
  if (!csv) return [];
  return csv
    .split(/[,\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Hợp nhất denylist từ biến môi trường với denylist mặc định (ref Production đã biết). */
export function effectiveProductionRefs(envDeny: string[]): string[] {
  const merged = new Set<string>([...envDeny, ...BUILTIN_PRODUCTION_DB_REFS]);
  return [...merged];
}

/**
 * Trích xuất Supabase project ref từ chuỗi kết nối.
 * - Direct: postgresql://postgres:PASS@db.<ref>.supabase.co:5432/postgres
 * - Pooler (transaction 6543 / session 5432):
 *     postgresql://postgres.<ref>:PASS@aws-0-<region>.pooler.supabase.com:<port>/postgres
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
  const envDeny = parseRefList(input.productionProjectRefs);
  const deny = effectiveProductionRefs(envDeny);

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
    errors.push(
      `Project ref "${ref}" nằm trong danh sách chặn Production (${deny.join(", ")}) — TỪ CHỐI (không được dùng credential Production).`
    );
  }
  if (envDeny.length === 0) {
    warnings.push(
      `PRODUCTION_DB_PROJECT_REFS chưa cấu hình — đang dùng denylist mặc định gồm ref Production đã biết (${BUILTIN_PRODUCTION_DB_REFS.join(", ")}). Khuyến nghị đặt biến này để chặn kép.`
    );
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

// ============================================================================
// Lớp runtime cho Vercel Preview (B0: bổ sung kiểm tra JWT + Storage)
// ============================================================================

export type EnvRecord = Record<string, string | undefined>;

export interface PreviewEnvProblem {
  area: "database" | "jwt" | "storage";
  message: string;
}

/** Chuẩn hoá tên driver Storage; mặc định "supabase" (giống src/server/storage.ts). */
export function getStorageDriver(env: EnvRecord): string {
  const raw = (env.STORAGE_DRIVER || "").trim().toLowerCase();
  return raw || "supabase";
}

/** Các giá trị driver nghĩa là TẮT lưu tệp (được phép cho UAT đợt đầu). */
export function isDisabledStorageDriver(driver: string): boolean {
  return ["disabled", "none", "off"].includes(driver.trim().toLowerCase());
}

/** Host Storage Production đã biết? */
export function isKnownProductionStorageHost(host?: string | null): boolean {
  if (!host) return false;
  return KNOWN_PRODUCTION_STORAGE_HOSTS.includes(host.trim().toLowerCase());
}

/**
 * Kiểm tra toàn bộ biến môi trường bắt buộc cho một deployment Preview UAT.
 * Trả về danh sách vấn đề (rỗng = đạt). KHÔNG in giá trị bí mật.
 */
export function evaluatePreviewEnv(env: EnvRecord): PreviewEnvProblem[] {
  const problems: PreviewEnvProblem[] = [];

  // --- Database: dùng lại guard 4 lớp ---
  const guard = evaluateUatGuard({
    databaseUrl: env.DATABASE_URL,
    directUrl: env.DIRECT_URL,
    appEnv: env.APP_ENV,
    uatProjectRefs: env.UAT_DB_PROJECT_REFS,
    productionProjectRefs: env.PRODUCTION_DB_PROJECT_REFS,
  });
  for (const e of guard.errors) problems.push({ area: "database", message: e });

  // --- JWT: bắt buộc có secret đủ mạnh (khác Production — không thể kiểm tra tự động "khác", xem tài liệu) ---
  const jwt = (env.JWT_SECRET || "").trim();
  if (!jwt) {
    problems.push({ area: "jwt", message: "Thiếu JWT_SECRET cho Preview UAT." });
  } else if (jwt.length < 32) {
    problems.push({
      area: "jwt",
      message: "JWT_SECRET quá ngắn (< 32 ký tự) — dùng chuỗi ngẫu nhiên ≥ 32 ký tự, KHÁC Production.",
    });
  }

  // --- Storage: không được dùng Storage Production; thiếu cấu hình phải TỪ CHỐI ---
  const driver = getStorageDriver(env);
  if (isDisabledStorageDriver(driver)) {
    // Chủ đích cho UAT đợt đầu — không kiểm tra thêm.
  } else if (driver === "supabase") {
    const url = (env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
    if (!url) {
      problems.push({
        area: "storage",
        message:
          'Thiếu NEXT_PUBLIC_SUPABASE_URL khi STORAGE_DRIVER="supabase" — cấu hình Storage UAT hoặc đặt STORAGE_DRIVER="disabled" (UAT đợt đầu chưa kiểm thử tệp đính kèm).',
      });
    } else {
      let host: string | null = null;
      let validUrl = false;
      try {
        const parsed = new URL(url);
        host = parsed.hostname.toLowerCase();
        validUrl = parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        validUrl = false;
      }
      if (!validUrl) {
        problems.push({
          area: "storage",
          message: "NEXT_PUBLIC_SUPABASE_URL không hợp lệ (phải là URL tuyệt đối http/https).",
        });
      } else if (isKnownProductionStorageHost(host)) {
        problems.push({
          area: "storage",
          message: `NEXT_PUBLIC_SUPABASE_URL trỏ về Storage Production đã biết (${KNOWN_PRODUCTION_STORAGE_HOSTS.join(", ")}) — TỪ CHỐI trên Preview/UAT.`,
        });
      }
      if (!env.SUPABASE_SERVICE_ROLE_KEY && !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
        problems.push({
          area: "storage",
          message:
            "Thiếu khóa Storage cho project UAT (SUPABASE_SERVICE_ROLE_KEY hoặc NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).",
        });
      }
    }
  } else if (driver === "r2" || driver === "cloudflare") {
    problems.push({
      area: "storage",
      message:
        'STORAGE_DRIVER="r2" chưa được phép cho UAT đợt đầu — đặt STORAGE_DRIVER="disabled" hoặc "supabase" với bucket UAT.',
    });
  } else {
    problems.push({
      area: "storage",
      message: `STORAGE_DRIVER không hợp lệ: "${driver}" (chấp nhận: supabase | r2 | disabled).`,
    });
  }

  return problems;
}

/**
 * Lớp runtime dùng trong src/server/db.ts:
 * Trên Vercel Preview, app TỪ CHỐI khởi động nếu không xác định được môi trường UAT đúng
 * hoặc thiếu biến kết nối bắt buộc (DB/JWT/Storage).
 * Không áp dụng cho Production (VERCEL_ENV="production") hoặc máy local (không có VERCEL_ENV).
 */
export function assertPreviewIsolation(): void {
  if (process.env.VERCEL_ENV !== "preview") return;

  const problems = evaluatePreviewEnv(process.env);
  if (problems.length === 0) return;

  throw new Error(
    "UAT-ISOLATION (fail-closed): deployment Preview không đạt kiểm tra tách môi trường — TỪ CHỐI khởi động.\n" +
      problems.map((p) => ` - [${p.area}] ${p.message}`).join("\n") +
      "\nXem hướng dẫn: docs/UAT_GIAI_DOAN_B0_HARDEN.md"
  );
}
