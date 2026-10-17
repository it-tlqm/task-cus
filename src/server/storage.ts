/**
 * Talung Customs Work Management - Storage Service Provider
 * Hỗ trợ lưu trữ tài liệu nghiệp vụ, biên bản kiểm tra, ảnh hiện trường.
 * Kiến trúc module cho phép chuyển đổi liền mạch giữa Supabase Storage và Cloudflare R2.
 *
 * AN TOÀN MÔI TRƯỜNG (Giai đoạn B0):
 *  - KHÔNG còn fallback URL Supabase Production hardcode. Thiếu cấu hình => StorageConfigError
 *    (fail-closed) — không bao giờ tự trỏ về Storage Production.
 *  - STORAGE_DRIVER="disabled" (hoặc "none"/"off") => chủ đích TẮT tính năng lưu tệp
 *    (dùng cho UAT đợt đầu khi chưa kiểm thử tệp đính kèm).
 *  - Preview UAT còn được chặn từ lớp runtime `assertPreviewIsolation()`
 *    (src/server/uat-safety.ts): URL Storage trỏ về host Production đã biết => TỪ CHỐI khởi động.
 */

export interface StorageUploadResult {
  url: string;
  key: string;
  size: number;
  mimeType: string;
  fileName: string;
}

export interface IStorageProvider {
  upload(
    buffer: Buffer,
    originalName: string,
    mimeType: string,
    subfolder?: string
  ): Promise<StorageUploadResult>;
  delete(key: string): Promise<boolean>;
  getPublicUrl(key: string): string;
}

/** Lỗi cấu hình Storage — luôn được ném ra thay vì âm thầm dùng giá trị mặc định nguy hiểm. */
export class StorageConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageConfigError";
  }
}

export type StorageDriver = "supabase" | "r2" | "disabled";

export interface ResolvedSupabaseStorageConfig {
  driver: "supabase";
  baseUrl: string;
  apiKey: string;
  bucket: string;
}
export interface ResolvedR2StorageConfig {
  driver: "r2";
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicDomain: string;
}
export interface ResolvedDisabledStorageConfig {
  driver: "disabled";
}
export type ResolvedStorageConfig =
  | ResolvedSupabaseStorageConfig
  | ResolvedR2StorageConfig
  | ResolvedDisabledStorageConfig;

const DISABLED_DRIVER_NAMES = ["disabled", "none", "off"];

/**
 * Phân giải cấu hình Storage thuần từ biến môi trường (không I/O — dùng được cho test).
 * Ném StorageConfigError nếu thiếu/không hợp lệ. KHÔNG có giá trị mặc định trỏ về Production.
 */
export function resolveStorageConfig(
  env: Record<string, string | undefined> = process.env
): ResolvedStorageConfig {
  const raw = (env.STORAGE_DRIVER || "").trim().toLowerCase();
  const driverName = raw || "supabase";

  if (DISABLED_DRIVER_NAMES.includes(driverName)) {
    return { driver: "disabled" };
  }

  if (driverName === "supabase") {
    const url = (env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
    if (!url) {
      throw new StorageConfigError(
        "Thiếu cấu hình Storage: NEXT_PUBLIC_SUPABASE_URL chưa được đặt. Hệ thống KHÔNG dùng URL mặc định nào (đã bỏ fallback Production) — hãy cấu hình Storage UAT hoặc đặt STORAGE_DRIVER=disabled."
      );
    }
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new StorageConfigError(
        "NEXT_PUBLIC_SUPABASE_URL không hợp lệ (không phải URL tuyệt đối, ví dụ: https://<ref-uat>.supabase.co)."
      );
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new StorageConfigError(
        `NEXT_PUBLIC_SUPABASE_URL không hợp lệ (scheme "${parsed.protocol}" — chỉ chấp nhận http/https).`
      );
    }
    const apiKey = (
      env.SUPABASE_SERVICE_ROLE_KEY ||
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      ""
    ).trim();
    if (!apiKey) {
      throw new StorageConfigError(
        "Thiếu khóa Storage: cần SUPABASE_SERVICE_ROLE_KEY (khuyến nghị) hoặc NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY của project UAT."
      );
    }
    const bucket = (env.SUPABASE_STORAGE_BUCKET || "").trim() || "task-attachments";
    return {
      driver: "supabase",
      baseUrl: url.replace(/\/+$/, ""),
      apiKey,
      bucket,
    };
  }

  if (driverName === "r2" || driverName === "cloudflare") {
    const accountId = (env.R2_ACCOUNT_ID || "").trim();
    const accessKeyId = (env.R2_ACCESS_KEY_ID || "").trim();
    const secretAccessKey = (env.R2_SECRET_ACCESS_KEY || "").trim();
    if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new StorageConfigError(
        "Thiếu cấu hình Cloudflare R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)."
      );
    }
    return {
      driver: "r2",
      accountId,
      accessKeyId,
      secretAccessKey,
      bucket: (env.R2_BUCKET_NAME || "").trim() || "talung-attachments",
      publicDomain: (env.R2_PUBLIC_DOMAIN || "").trim().replace(/\/+$/, ""),
    };
  }

  throw new StorageConfigError(
    `STORAGE_DRIVER không hợp lệ: "${driverName}" (chấp nhận: supabase | r2 | disabled).`
  );
}

/**
 * 1. Supabase Storage Provider (Đang hoạt động)
 * Nhận cấu hình đã phân giải — KHÔNG đọc trực tiếp biến môi trường, không có fallback.
 */
class SupabaseStorageProvider implements IStorageProvider {
  constructor(private readonly config: ResolvedSupabaseStorageConfig) {}

  getPublicUrl(key: string): string {
    return `${this.config.baseUrl}/storage/v1/object/public/${this.config.bucket}/${key}`;
  }

  async upload(
    buffer: Buffer,
    originalName: string,
    mimeType: string,
    subfolder: string = "tasks"
  ): Promise<StorageUploadResult> {
    // Chuẩn hóa tên tệp và tạo key duy nhất
    const ext = originalName.includes(".") ? originalName.split(".").pop() : "bin";
    const cleanBase = originalName
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1E00-\u1EFF-]/g, "_")
      .slice(0, 50);
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const storageKey = `${subfolder}/${cleanBase}-${uniqueSuffix}.${ext}`;

    const endpoint = `${this.config.baseUrl}/storage/v1/object/${this.config.bucket}/${storageKey}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: this.config.apiKey,
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": mimeType || "application/octet-stream",
        "x-upsert": "true",
      },
      body: buffer as unknown as BodyInit,
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("[Storage] Supabase upload failed:", response.status, errText);
      throw new Error(`Tải tệp lên Supabase Storage thất bại (${response.status}): ${errText}`);
    }

    const publicUrl = this.getPublicUrl(storageKey);

    return {
      url: publicUrl,
      key: storageKey,
      size: buffer.length,
      mimeType,
      fileName: originalName,
    };
  }

  async delete(key: string): Promise<boolean> {
    try {
      const endpoint = `${this.config.baseUrl}/storage/v1/object/${this.config.bucket}/${key}`;
      const response = await fetch(endpoint, {
        method: "DELETE",
        headers: {
          apikey: this.config.apiKey,
          Authorization: `Bearer ${this.config.apiKey}`,
        },
      });
      return response.ok;
    } catch (err) {
      console.error("[Storage] Supabase delete error:", err);
      return false;
    }
  }
}

/**
 * 2. Cloudflare R2 Storage Provider (Sẵn sàng kích hoạt khi chuyển đổi)
 * Sử dụng giao thức S3 tương thích của Cloudflare R2.
 */
class CloudflareR2StorageProvider implements IStorageProvider {
  constructor(private readonly config: ResolvedR2StorageConfig) {}

  getPublicUrl(key: string): string {
    if (this.config.publicDomain) {
      return `${this.config.publicDomain}/${key}`;
    }
    return `https://${this.config.accountId}.r2.cloudflarestorage.com/${this.config.bucket}/${key}`;
  }

  async upload(): Promise<StorageUploadResult> {
    // Khi người dùng chuyển sang R2, có thể dùng @aws-sdk/client-s3 với endpoint https://<accountid>.r2.cloudflarestorage.com
    throw new Error("Cloudflare R2 driver: Vui lòng cấu hình API credentials trong .env để kích hoạt.");
  }

  async delete(): Promise<boolean> {
    // S3 DeleteObjectCommand
    return true;
  }
}

/**
 * 3. Disabled Storage Provider (UAT đợt đầu — chủ đích tắt lưu tệp)
 */
class DisabledStorageProvider implements IStorageProvider {
  getPublicUrl(): string {
    return "";
  }

  async upload(): Promise<StorageUploadResult> {
    throw new StorageConfigError(
      "Tính năng lưu tệp đang TẮT trên môi trường này (STORAGE_DRIVER=disabled). Bật cấu hình Storage UAT nếu cần kiểm thử tệp đính kèm."
    );
  }

  async delete(): Promise<boolean> {
    console.warn("[Storage] Tính năng lưu tệp đang tắt — bỏ qua yêu cầu xoá tệp.");
    return false;
  }
}

/**
 * Factory lấy Storage Provider đang được kích hoạt theo STORAGE_DRIVER.
 * Ném StorageConfigError ngay tại đây nếu cấu hình thiếu/không hợp lệ (fail-closed).
 */
let cachedStorageProvider: IStorageProvider | null = null;

export function getStorageProvider(): IStorageProvider {
  if (cachedStorageProvider) return cachedStorageProvider;

  const config = resolveStorageConfig();
  switch (config.driver) {
    case "disabled":
      cachedStorageProvider = new DisabledStorageProvider();
      break;
    case "r2":
      cachedStorageProvider = new CloudflareR2StorageProvider(config);
      break;
    default:
      cachedStorageProvider = new SupabaseStorageProvider(config);
  }

  return cachedStorageProvider;
}

/** Chỉ dùng cho selftest: xoá cache để nạp lại cấu hình mới. */
export function resetStorageProviderCacheForTests(): void {
  cachedStorageProvider = null;
}
