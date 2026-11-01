import { prisma } from "./db";
import { recordAuditEvent } from "./audit";

export interface SystemConfigItem {
  id: string;
  key: string;
  value: string;
  dataType: "NUMBER" | "BOOLEAN" | "STRING" | "JSON";
  category: "TASK_MANAGEMENT" | "NOTIFICATION" | "DISPLAY" | "SECURITY" | "REPORT";
  description: string;
  updatedBy?: string | null;
  updatedAt: Date;
  createdAt: Date;
}

export const DEFAULT_CONFIGS: Array<{
  key: string;
  value: string;
  dataType: "NUMBER" | "BOOLEAN" | "STRING" | "JSON";
  category: "TASK_MANAGEMENT" | "NOTIFICATION" | "DISPLAY" | "SECURITY" | "REPORT";
  description: string;
  min?: number;
  max?: number;
}> = [
  {
    key: "taskDueSoonHours",
    value: "24",
    dataType: "NUMBER",
    category: "NOTIFICATION",
    description: "Khoảng thời gian cảnh báo nhiệm vụ sắp đến hạn (giờ)",
    min: 1,
    max: 168,
  },
  {
    key: "taskMaxWarningItems",
    value: "10",
    dataType: "NUMBER",
    category: "NOTIFICATION",
    description: "Số lượng nhiệm vụ cảnh báo tối đa được tạo trong mỗi đợt quét",
    min: 1,
    max: 50,
  },
  {
    key: "deadlineRequireReason",
    value: "true",
    dataType: "BOOLEAN",
    category: "TASK_MANAGEMENT",
    description: "Bắt buộc giải trình lý do khi cán bộ đề xuất lùi hạn nhiệm vụ",
  },
  {
    key: "notifyOnTaskAssign",
    value: "true",
    dataType: "BOOLEAN",
    category: "NOTIFICATION",
    description: "Tự động gửi thông báo điều hành khi cán bộ được giao nhiệm vụ mới",
  },
  {
    key: "unitDisplayName",
    value: "Hải quan cửa khẩu Quốc tế Tà Lùng",
    dataType: "STRING",
    category: "DISPLAY",
    description: "Tên chính thức của đơn vị hiển thị trên tiêu đề báo cáo và giao diện",
  },
  {
    key: "reportBuilderConfig",
    value: '{"grouping":"week","showNotOccurredLabel":true,"highlightNotOccurred":true,"wrapText":true}',
    dataType: "JSON",
    category: "REPORT",
    description: "Cấu hình Builder mẫu báo cáo XLSX (gom nhóm, nhãn không phát sinh, ngắt dòng)",
  },
  {
    key: "attendance.lockPastMonths",
    value: "false",
    dataType: "BOOLEAN",
    category: "SECURITY",
    description: "Khóa sửa chấm công các tháng trước tháng hiện tại",
  },
  {
    key: "metric.comparison.visibleCodes",
    value: '["THU_NSNN"]',
    dataType: "JSON",
    category: "REPORT",
    description:
      "Danh sách mã chỉ tiêu hiển thị trong khối So sánh kết quả thu NSNN (cấu hình theo từng chỉ tiêu)",
  },
];

/**
 * Đảm bảo các tham số cấu hình mặc định được khởi tạo trong PostgreSQL
 */
/**
 * NGƯỠNG XẾP LOẠI THAM CHIẾU — nguồn: Công văn 2431/HQKV16-TCCB ngày 25/9/2026
 * của Chi cục Hải quan khu vực XVI, mục II.5 (Đánh giá, xếp loại chất lượng
 * đối với CÔNG CHỨC) và mục V.1.2 (Tiêu chí xét "Hoàn thành xuất sắc nhiệm vụ").
 *
 * LƯU Ý QUAN TRỌNG:
 * - Ngưỡng gốc áp dụng cho "điểm đánh giá KPI theo quy định"
 *   (Quy định 366-QĐ/TW, Nghị định 335/2025/NĐ-CP).
 * - CHƯA có xác nhận rằng "điểm KPI" chính là tổng điểm Bảng 1
 *   (tiêu chí chung tối đa 30 + kết quả thực hiện nhiệm vụ tối đa 70).
 * → Hệ thống CHỈ hiển thị ngưỡng này làm THAM CHIẾU; KHÔNG tự suy ra mức xếp loại.
 * → Cấp thẩm quyền vẫn quyết định mức xếp loại cuối cùng.
 */
const GRADE_REFERENCE_VALUE = JSON.stringify({
  source: "Công văn 2431/HQKV16-TCCB ngày 25/9/2026 của Chi cục Hải quan khu vực XVI (mục II.5, mục V.1.2)",
  note: "Ngưỡng áp dụng cho điểm đánh giá KPI theo quy định. Chưa xác nhận cách ánh xạ điểm KPI với tổng điểm Bảng 1 (30 + 70) — hệ thống KHÔNG tự áp dụng.",
  levels: [
    {
      grade: "Hoàn thành xuất sắc",
      minScore: 90,
      maxScore: null,
      extra: "Hoàn thành 100% nhiệm vụ được giao, đúng thời hạn; ít nhất 30% nhiệm vụ hoàn thành vượt mức yêu cầu; kết quả nổi trội, sản phẩm chất lượng.",
    },
    {
      grade: "Hoàn thành tốt",
      minScore: 70,
      maxScore: 89.999999,
      extra: "Không có nhiệm vụ chậm, muộn; không có nhiệm vụ bị xếp loại không hoàn thành nhiệm vụ.",
    },
    {
      grade: "Hoàn thành",
      minScore: 50,
      maxScore: 69.999999,
      extra: "Hoặc thuộc trường hợp nhiệm vụ chậm, muộn nhưng đã có giải pháp, biện pháp khả thi và cam kết hoàn thành trong quý liền kề.",
    },
    {
      grade: "Không hoàn thành",
      minScore: null,
      maxScore: 49.999999,
      extra: "Hoặc thuộc trường hợp nhiệm vụ chưa hoàn thành và không có giải pháp, biện pháp khả thi.",
    },
  ],
});

const EXTRA_CONFIGS: Array<{
  key: string;
  value: string;
  dataType: "NUMBER" | "BOOLEAN" | "STRING" | "JSON";
  category: "TASK_MANAGEMENT" | "NOTIFICATION" | "DISPLAY" | "SECURITY" | "REPORT";
  description: string;
}> = [
  {
    key: "evaluation.grade.reference",
    value: GRADE_REFERENCE_VALUE,
    dataType: "JSON",
    category: "REPORT",
    description:
      "Ngưỡng xếp loại tham chiếu theo CV 2431 (chỉ hiển thị, KHÔNG tự áp dụng — cần Hải quan xác nhận cách ánh xạ điểm KPI).",
  },
  {
    key: "evaluation.grade.autoApply",
    value: "false",
    dataType: "BOOLEAN",
    category: "REPORT",
    description:
      "Bật = hệ thống tự gợi ý mức xếp loại từ ngưỡng tham chiếu. Mặc định TẮT cho tới khi Hải quan xác nhận.",
  },
];

export async function ensureDefaultSystemConfigs(): Promise<void> {
  try {
    for (const def of [...DEFAULT_CONFIGS, ...EXTRA_CONFIGS]) {
      const existing = await prisma.systemConfig.findUnique({
        where: { key: def.key },
      });
      if (!existing) {
        await prisma.systemConfig.create({
          data: {
            key: def.key,
            value: def.value,
            dataType: def.dataType,
            category: def.category,
            description: def.description,
          },
        });
      }
    }
  } catch (err: any) {
    console.error("[SYSTEM CONFIG INIT ERROR]:", err.message);
  }
}

/**
 * Lấy toàn bộ danh sách cấu hình hệ thống từ PostgreSQL
 */
export async function getAllSystemConfigs(): Promise<SystemConfigItem[]> {
  await ensureDefaultSystemConfigs();
  const configs = await prisma.systemConfig.findMany({
    orderBy: [{ category: "asc" }, { key: "asc" }],
  });
  return configs as SystemConfigItem[];
}

/**
 * Lấy giá trị của một tham số theo key
 */
export async function getSystemConfig(key: string, defaultValue?: string): Promise<string> {
  const item = await prisma.systemConfig.findUnique({
    where: { key },
  });
  if (item) return item.value;
  const def = DEFAULT_CONFIGS.find((d) => d.key === key);
  return def ? def.value : defaultValue || "";
}

/**
 * Lấy giá trị kiểu số
 */
export async function getSystemConfigNumber(key: string, defaultValue: number = 24): Promise<number> {
  const val = await getSystemConfig(key);
  const parsed = parseInt(val, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Lấy giá trị kiểu boolean
 */
export async function getSystemConfigBoolean(key: string, defaultValue: boolean = true): Promise<boolean> {
  const val = await getSystemConfig(key);
  if (!val) return defaultValue;
  return val === "true" || val === "1";
}

export const METRIC_COMPARISON_VISIBLE_CODES_KEY = "metric.comparison.visibleCodes";
export const DEFAULT_METRIC_COMPARISON_VISIBLE_CODES = ["THU_NSNN"];

/**
 * Danh sách mã chỉ tiêu được bật trong khối So sánh thu NSNN.
 * Mặc định chỉ THU_NSNN; lưu dạng JSON array trong system_configs.
 */
export async function getMetricComparisonVisibleCodes(): Promise<string[]> {
  const fallback = DEFAULT_METRIC_COMPARISON_VISIBLE_CODES;
  const raw = await getSystemConfig(
    METRIC_COMPARISON_VISIBLE_CODES_KEY,
    JSON.stringify(fallback)
  );
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    return Array.from(
      new Set(
        parsed
          .filter((v): v is string => typeof v === "string")
          .map((v) => v.trim().toUpperCase())
          .filter(Boolean)
      )
    );
  } catch {
    return fallback;
  }
}

/**
 * Cập nhật một tham số cấu hình với validation chặt chẽ và ghi kiểm toán
 */
export async function updateSystemConfig(
  key: string,
  value: string,
  user: { id: string; fullName?: string; username: string; role: string }
): Promise<{ success: boolean; config?: SystemConfigItem; error?: string }> {
  const def = DEFAULT_CONFIGS.find((d) => d.key === key);
  if (!def) {
    return { success: false, error: `Tham số cấu hình "${key}" không nằm trong danh mục quản lý hợp lệ` };
  }

  // Validate value theo dataType
  let validatedValue = value.trim();

  if (def.dataType === "NUMBER") {
    const num = parseInt(validatedValue, 10);
    if (isNaN(num)) {
      return { success: false, error: `Giá trị của "${def.description}" phải là số nguyên hợp lệ` };
    }
    if (def.min !== undefined && num < def.min) {
      return { success: false, error: `Giá trị của "${def.description}" không được nhỏ hơn ${def.min}` };
    }
    if (def.max !== undefined && num > def.max) {
      return { success: false, error: `Giá trị của "${def.description}" không được vượt quá ${def.max}` };
    }
    validatedValue = num.toString();
  } else if (def.dataType === "BOOLEAN") {
    if (validatedValue !== "true" && validatedValue !== "false") {
      return { success: false, error: `Giá trị của "${def.description}" phải là "true" hoặc "false"` };
    }
    // Bảo vệ kỷ luật điều hành: Bắt buộc nêu lý do khi xin lùi hạn
    if (key === "deadlineRequireReason" && validatedValue === "false") {
      return {
        success: false,
        error: "Theo nguyên tắc kỷ luật theo dõi tiến độ, không được phép tắt yêu cầu giải trình lý do lùi hạn trừ khi có quyết định nghiệp vụ được phê duyệt bằng văn bản",
      };
    }
  } else if (def.dataType === "STRING") {
    if (!validatedValue) {
      return { success: false, error: `Giá trị của "${def.description}" không được để trống` };
    }
    if (validatedValue.length > 255) {
      return { success: false, error: `Giá trị của "${def.description}" không được vượt quá 255 ký tự` };
    }
  } else if (def.dataType === "JSON") {
    if (!validatedValue) {
      return { success: false, error: `Giá trị của "${def.description}" không được để trống` };
    }
    try {
      JSON.parse(validatedValue);
    } catch {
      return { success: false, error: `Giá trị của "${def.description}" phải là JSON hợp lệ` };
    }
    if (validatedValue.length > 4000) {
      return { success: false, error: `Giá trị của "${def.description}" không được vượt quá 4000 ký tự` };
    }
  }

  const existing = await prisma.systemConfig.findUnique({
    where: { key },
  });

  const updated = await prisma.systemConfig.upsert({
    where: { key },
    update: {
      value: validatedValue,
      updatedBy: user.fullName || user.username,
    },
    create: {
      key,
      value: validatedValue,
      dataType: def.dataType,
      category: def.category,
      description: def.description,
      updatedBy: user.fullName || user.username,
    },
  });

  // Ghi AuditEvent
  await recordAuditEvent({
    actorId: user.id,
    action: "SYSTEM_CONFIG_UPDATE",
    resourceType: "SystemConfig",
    resourceId: updated.id,
    oldData: existing ? { key, value: existing.value } : null,
    newData: {
      actorName: user.fullName || user.username,
      actorRole: user.role,
      key,
      value: updated.value,
      description: def.description,
    },
  });

  return { success: true, config: updated as SystemConfigItem };
}

