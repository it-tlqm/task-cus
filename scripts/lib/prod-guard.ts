/**
 * Hàng rào chống chạy nhầm script xóa/nạp dữ liệu demo lên CSDL Production.
 *
 * Từ chối chạy nếu URL kết nối trỏ vào host cloud/Supabase (hoặc project ref Production)
 * trừ khi người vận hành truyền rõ cờ `--confirm-production=TOI_CHAP_NHAN_XOA_PROD`.
 */

const PROD_HOST_PATTERNS = [
  /ekswvjbpqblssxcdwagi/i,
  /\.supabase\.co\b/i,
  /\.supabase\.com\b/i,
  /pooler\.supabase\./i,
];

const CONFIRM_FLAG = "--confirm-production=TOI_CHAP_NHAN_XOA_PROD";

export function assertSafeDatabaseTarget(
  scriptName: string,
  dbUrl: string | undefined = process.env.DIRECT_URL || process.env.DATABASE_URL
): void {
  const url = String(dbUrl || "").trim();
  if (!url) return;

  const isProdLike = PROD_HOST_PATTERNS.some((re) => re.test(url));
  if (!isProdLike) return;

  if (process.argv.includes(CONFIRM_FLAG)) {
    console.warn(`[PROD-GUARD] ${scriptName}: Đã nhận cờ xác nhận Production — tiếp tục thực thi.`);
    return;
  }

  let hostLabel = "(cloud/supabase)";
  try {
    hostLabel = new URL(url).host || hostLabel;
  } catch {
    // giữ nhãn mặc định, tuyệt đối không in URL chứa mật khẩu
  }

  console.error("==================================================================");
  console.error(`[CHAN AN TOAN] ${scriptName} TU CHOI CHAY TREN CSDL CLOUD/PRODUCTION!`);
  console.error(`  Host dich: ${hostLabel}`);
  console.error(`  Script nay co thao tac XOA/GHI DE du lieu.`);
  console.error(`  Neu THUC SU muon chay, bat buoc backup truoc va truyen them:`);
  console.error(`    ${CONFIRM_FLAG}`);
  console.error("==================================================================");
  process.exit(1);
}
