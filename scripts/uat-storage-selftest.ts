/**
 * UAT STORAGE SELFTEST — xác nhận Storage KHÔNG còn fallback về Production (KHÔNG kết nối mạng).
 * Chạy: npm run uat:selftest:storage
 *
 * Kiểm tra:
 *  1. resolveStorageConfig(): thiếu URL => StorageConfigError (không có URL mặc định nào);
 *     URL malformed => lỗi; driver không hợp lệ => lỗi; "disabled" => tắt chủ đích.
 *  2. Thông điệp lỗi KHÔNG chứa host Production.
 *  3. getStorageProvider() với STORAGE_DRIVER=disabled => provider tắt, upload bị từ chối an toàn.
 *  4. getStorageProvider() khi thiếu NEXT_PUBLIC_SUPABASE_URL => THROW StorageConfigError (fail-closed).
 */
import {
  getStorageProvider,
  resetStorageProviderCacheForTests,
  resolveStorageConfig,
  StorageConfigError,
} from "../src/server/storage";
import { KNOWN_PRODUCTION_STORAGE_HOSTS } from "../src/server/uat-safety";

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

/** Gọi hàm và trả về message lỗi (chuỗi rỗng nếu không lỗi). */
function catchMessage(fn: () => unknown): string {
  try {
    fn();
    return "";
  } catch (e) {
    return String((e as Error)?.message ?? e);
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

const PROD_HOST = KNOWN_PRODUCTION_STORAGE_HOSTS[0] ?? "ekswvjbpqblssxcdwagi.supabase.co";
const UAT_URL = "https://uatref123456.supabase.co";

const ENV_KEYS = [
  "STORAGE_DRIVER",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_STORAGE_BUCKET",
];

async function run(): Promise<void> {
  const saved: Record<string, string | undefined> = {};
  for (const k of ENV_KEYS) saved[k] = process.env[k];

  try {
    // --- 1. resolveStorageConfig (thuần, truyền env tường minh) ---
    const msgNoUrl = catchMessage(() => resolveStorageConfig({}));
    check(
      "thiếu NEXT_PUBLIC_SUPABASE_URL => StorageConfigError (không có fallback)",
      msgNoUrl.includes("NEXT_PUBLIC_SUPABASE_URL") && msgNoUrl.includes("KHÔNG dùng URL mặc định"),
      msgNoUrl
    );
    check(
      "thông điệp lỗi thiếu URL KHÔNG chứa host Production",
      msgNoUrl.length > 0 && !msgNoUrl.includes(PROD_HOST),
      msgNoUrl
    );

    const disabledCfg = resolveStorageConfig({ STORAGE_DRIVER: "disabled" });
    check('STORAGE_DRIVER="disabled" => driver disabled (không cần URL)', disabledCfg.driver === "disabled");
    check(
      "các biến thể tắt: none/off",
      resolveStorageConfig({ STORAGE_DRIVER: "none" }).driver === "disabled" &&
        resolveStorageConfig({ STORAGE_DRIVER: " OFF " }).driver === "disabled"
    );

    for (const bad of ["khong-phai-url", "ftp://abc.supabase.co", "   "]) {
      const m = catchMessage(() =>
        resolveStorageConfig({ NEXT_PUBLIC_SUPABASE_URL: bad, SUPABASE_SERVICE_ROLE_KEY: "k" })
      );
      check(`URL malformed ("${bad.trim() || "(trắng)"}") => lỗi cấu hình`, m.length > 0, m);
    }

    const goodCfg = resolveStorageConfig({
      NEXT_PUBLIC_SUPABASE_URL: `${UAT_URL}/`,
      SUPABASE_SERVICE_ROLE_KEY: "k-uat",
    });
    check(
      "URL UAT hợp lệ => driver supabase, bỏ dấu / cuối, bucket mặc định",
      goodCfg.driver === "supabase" && goodCfg.baseUrl === UAT_URL && goodCfg.bucket === "task-attachments",
      JSON.stringify(goodCfg)
    );

    const msgNoKey = catchMessage(() => resolveStorageConfig({ NEXT_PUBLIC_SUPABASE_URL: UAT_URL }));
    check("URL có nhưng thiếu khóa => lỗi cấu hình", msgNoKey.includes("khóa Storage"), msgNoKey);

    const msgBadDriver = catchMessage(() => resolveStorageConfig({ STORAGE_DRIVER: "s3-custom" }));
    check("driver không hợp lệ => lỗi nêu tên biến", msgBadDriver.includes("STORAGE_DRIVER"), msgBadDriver);

    const msgR2 = catchMessage(() => resolveStorageConfig({ STORAGE_DRIVER: "r2" }));
    check("r2 thiếu credentials => lỗi cấu hình", msgR2.includes("R2"), msgR2);
    const r2Cfg = resolveStorageConfig({
      STORAGE_DRIVER: "r2",
      R2_ACCOUNT_ID: "a",
      R2_ACCESS_KEY_ID: "b",
      R2_SECRET_ACCESS_KEY: "c",
    });
    check("r2 đủ credentials => driver r2", r2Cfg.driver === "r2", JSON.stringify(r2Cfg));

    // --- 2. getStorageProvider với STORAGE_DRIVER=disabled ---
    process.env.STORAGE_DRIVER = "disabled";
    resetStorageProviderCacheForTests();
    const disabledProvider = getStorageProvider();
    await expectReject(
      "provider disabled: upload bị TỪ CHỐI an toàn (không gọi mạng)",
      disabledProvider.upload(Buffer.from("x"), "a.txt", "text/plain"),
      "TẮT"
    );
    check(
      "provider disabled: getPublicUrl trả chuỗi rỗng (không link Production)",
      disabledProvider.getPublicUrl("x") === ""
    );
    check("provider disabled: delete trả false (không thao tác)", (await disabledProvider.delete("x")) === false);

    // --- 3. getStorageProvider khi thiếu URL Supabase => THROW ngay (fail-closed) ---
    process.env.STORAGE_DRIVER = "supabase";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    resetStorageProviderCacheForTests();
    let thrown: unknown = null;
    try {
      getStorageProvider();
    } catch (e) {
      thrown = e;
    }
    const thrownMsg = thrown ? String((thrown as Error)?.message ?? thrown) : "";
    check(
      "thiếu URL: getStorageProvider() THROW (không âm thầm dùng Production)",
      thrown !== null && thrownMsg.includes("NEXT_PUBLIC_SUPABASE_URL") && !thrownMsg.includes(PROD_HOST),
      thrownMsg
    );
    check("lỗi ném ra đúng lớp StorageConfigError", thrown instanceof StorageConfigError);
  } finally {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    resetStorageProviderCacheForTests();
  }

  console.log(`\nKẾT QUẢ UAT STORAGE SELFTEST: ${passed} PASS / ${failed} FAIL`);
  if (failed > 0) {
    console.error("=> SELFTEST KHÔNG ĐẠT — không được dùng Storage cho tới khi sửa xong.");
    process.exit(1);
  }
  console.log("=> SELFTEST ĐẠT — Storage không còn khả năng fallback về Production.");
}

run().catch((e) => {
  console.error("Lỗi selftest:", (e as Error)?.message ?? e);
  process.exit(1);
});
