/**
 * Cấu hình nghiệp vụ có thể chỉnh trên giao diện.
 *
 * Mỗi domain có bộ mặc định trong code; DB chỉ lưu phần thay đổi.
 * Cấu hình được chia theo phạm vi: toàn hệ thống → đơn vị → vai trò.
 */

export type BusinessConfigDomainId =
  | "uiLabels"
  | "notifications"
  | "evaluation"
  | "briefingReport"
  | "workflow"
  | "approval"
  | "dataQuality"
  | "formsRoutine"
  | "importProfiles"
  | "reportTemplates";

export type ConfigScopeType = "GLOBAL" | "UNIT" | "ROLE";

export interface BusinessConfigContext {
  unitId?: string | null;
  role?: string | null;
}

export interface NotificationEventConfig {
  enabled: boolean;
  title: string;
  content: string;
  actionLabel: string;
  tagType: "danger" | "warning" | "primary" | "success";
}

export interface EvaluationGrade {
  code: string;
  label: string;
  minScore: number | null;
  maxScore: number | null;
}

export interface WorkflowStatusConfig {
  label: string;
  color: string;
  terminal: boolean;
}

export interface WorkflowTransitionConfig {
  from: string;
  to: string;
  roles: string[];
  note?: string;
}

export interface ReportTemplateEntry {
  id: string;
  name: string;
  fileType: "DOCX" | "XLSX";
  reportType: "BRIEFING" | "MONTHLY" | "EVALUATION" | "OTHER";
  version: number;
  active: boolean;
  fileKey?: string;
  fileName?: string;
  uploadedAt?: string;
  uploadedBy?: string;
}

export interface UiLabelsConfig {
  labels: Record<string, string>;
}

export interface NotificationsConfig {
  dueSoonHours: number;
  maxWarningItems: number;
  events: Record<string, NotificationEventConfig>;
}

export interface EvaluationConfig {
  commonCriteriaMax: number;
  taskResultMax: number;
  latePenaltyPerDay: number;
  reworkPenaltyPerItem: number;
  selfGrades: string[];
  grades: EvaluationGrade[];
  autoApplyGrade: boolean;
}

export interface BriefingReportConfig {
  title: string;
  subtitleTemplate: string;
  columns: { week: string; month: string; quarter: string; year: string };
  fontFamily: string;
  fontSize: number;
  watermark: string;
}

export interface WorkflowConfig {
  statuses: Record<string, WorkflowStatusConfig>;
  transitions: WorkflowTransitionConfig[];
  rules: {
    allowSelfApprove: boolean;
    allowDeadlineChangeOnlyLeader: boolean;
    allowCancelOnlyLeader: boolean;
    blockResubmitWaiting: boolean;
  };
}

export interface ApprovalConfig {
  maxDepth: number;
  precheckEnabled: boolean;
  finalRoles: string[];
  allowSystemAdmin: boolean;
  requireSupervisionForStaff: boolean;
}

export interface DataQualityConfig {
  suspiciousLookbackDays: number;
  minPriorEntries: number;
  cumulativeMultiplier: number;
  cumulativeShare: number;
  outlierMultiplier: number;
  maxEntriesPerSave: number;
  maxImportRows: number;
}

export interface FormsRoutineConfig {
  routineHiddenRoles: string[];
  requireNoteOnNotOccurred: boolean;
  maxFileSizeMb: number;
  allowedFileTypes: string[];
}

export interface ImportProfilesConfig {
  metricEntries: {
    sheetName: string;
    columns: {
      code: string[];
      classification: string[];
      value: string[];
      note: string[];
    };
  };
}

export interface ReportTemplatesConfig {
  templates: ReportTemplateEntry[];
}

export const DEFAULT_UI_LABELS: UiLabelsConfig = {
  labels: {
    "common.save": "Lưu",
    "common.cancel": "Hủy",
    "common.close": "Đóng",
    "common.search": "Tìm kiếm",
    "common.refresh": "Làm mới",
    "common.export": "Xuất file",
    "common.add": "Thêm mới",
    "common.edit": "Chỉnh sửa",
    "common.delete": "Xóa",
    "common.confirm": "Xác nhận",
    "common.back": "Quay lại",
    "my_work.eyebrow": "Công việc cá nhân",
    "my_work.title": "Công việc của tôi",
    "my_work.description": "Việc được giao, tiến độ và hạn xử lý trong ngày.",
    "my_work.kpi.active": "Cần xử lý hôm nay",
    "my_work.kpi.dueSoon": "Sắp đến hạn",
    "my_work.kpi.overdue": "Quá hạn",
    "my_work.kpi.waiting": "Chờ phê duyệt",
    "my_work.table.code": "Mã & tên đầu việc",
    "my_work.table.source": "Nguồn & danh mục",
    "my_work.table.deadline": "Hạn chót",
    "my_work.table.priority": "Ưu tiên",
    "my_work.table.collaborators": "Phối hợp",
    "my_work.table.progress": "Tiến độ",
    "my_work.table.actions": "Thao tác trực tiếp",
    "my_work.actions.add": "Thêm việc",
    "my_work.actions.journal": "Nhật ký",
    "my_work.tabs.all": "Tất cả",
    "my_work.tabs.waitingAccept": "Chờ nhận việc",
    "my_work.tabs.inProgress": "Đang thực hiện",
    "my_work.tabs.overdue": "Sắp hạn / Quá hạn",
    "my_work.tabs.waitingReview": "Chờ xác nhận",
    "my_work.tabs.completed": "Đã hoàn thành",
    "giao_ban.title": "Số liệu giao ban",
    "giao_ban.tabs.summary": "Tổng hợp",
    "giao_ban.tabs.detail": "Theo chỉ tiêu",
    "giao_ban.tabs.compare": "So sánh",
    "giao_ban.tabs.comment": "Nhận xét",
    "giao_ban.period.week": "Tuần",
    "giao_ban.period.month": "Tháng",
    "giao_ban.period.quarter": "Quý",
    "giao_ban.period.year": "Năm",
    "giao_ban.actions.entry": "Nhập số liệu",
    "giao_ban.actions.config": "Cấu hình",
    "giao_ban.actions.report": "Báo cáo",
    "reports.title": "Báo cáo",
    "reports.tabs.preview": "Báo cáo",
    "reports.tabs.builder": "Mẫu báo cáo",
    "reports.tabs.snapshots": "Kho đã chốt",
    "reports.actions.exportA": "Mẫu A",
    "reports.actions.exportB": "Mẫu B",
    "reports.actions.lock": "Chốt kỳ",
    "reports.filters.unit": "Phạm vi đơn vị",
    "reports.filters.officer": "Cán bộ thực hiện",
    "reports.filters.template": "Mẫu biểu báo cáo",
    "plans.title": "Kế hoạch",
    "plans.views.day": "Ngày",
    "plans.views.week": "Tuần",
    "plans.views.month": "Tháng",
    "plans.views.gantt": "Gantt",
    "plans.actions.create": "Tạo kế hoạch",
    "plans.filters.scope": "Phạm vi",
    "plans.filters.officer": "Phụ trách",
    "plans.filters.priority": "Ưu tiên",
    "admin.title": "Quản trị",
    "admin.tabs.configs": "Tham số vận hành",
    "admin.tabs.org": "Tổ chức",
    "admin.tabs.rbac": "Phân quyền",
    "admin.tabs.audit": "Nhật ký",
    "admin.tabs.backup": "Sao lưu",
    "admin.ui.title": "Cấu hình giao diện",
    "admin.config.title": "Cấu hình nghiệp vụ",
  },
};

export const DEFAULT_NOTIFICATIONS: NotificationsConfig = {
  dueSoonHours: 24,
  maxWarningItems: 10,
  events: {
    taskOverdue: {
      enabled: true,
      title: "Cảnh báo quá hạn thực hiện: [{{code}}]",
      content: "{{title}} — Hạn xử lý: {{deadline}} đã quá hạn. Cần khẩn trương giải quyết.",
      actionLabel: "Cập nhật tiến độ ngay",
      tagType: "danger",
    },
    taskDueSoon: {
      enabled: true,
      title: "Nhắc nhở sắp đến hạn: [{{code}}]",
      content: "{{title}} — Hạn chót: {{deadline}}.",
      actionLabel: "Xem nhiệm vụ",
      tagType: "warning",
    },
    planPending: {
      enabled: true,
      title: "Kế hoạch tuần đang trình duyệt: {{title}}",
      content: "Đơn vị: {{unit}} — Đang chờ lãnh đạo xem xét ký duyệt.",
      actionLabel: "Xem xét & Ký duyệt",
      tagType: "primary",
    },
    taskWaitingReview: {
      enabled: true,
      title: "Nhiệm vụ chờ nghiệm thu: [{{code}}] {{title}}",
      content: "Cán bộ: {{owner}} ({{unit}}) — Đã báo cáo hoàn thành, chờ nghiệm thu kết quả.",
      actionLabel: "Nghiệm thu kết quả",
      tagType: "warning",
    },
    deadlineRequest: {
      enabled: true,
      title: "Đề xuất gia hạn thời hạn: [{{code}}]",
      content: "Cán bộ {{owner}} đề xuất gia hạn đến {{requestedDeadline}}. Lý do: {{reason}}",
      actionLabel: "Xét duyệt gia hạn",
      tagType: "warning",
    },
    routineReminder: {
      enabled: true,
      title: "Nhắc ghi nhật ký ca trực",
      content: "Bạn chưa ghi nhật ký ca trực hôm nay.",
      actionLabel: "Vào ghi nhật ký",
      tagType: "primary",
    },
  },
};

export const DEFAULT_EVALUATION: EvaluationConfig = {
  commonCriteriaMax: 30,
  taskResultMax: 70,
  latePenaltyPerDay: 0.25,
  reworkPenaltyPerItem: 0.25,
  selfGrades: ["Hoàn thành xuất sắc", "Hoàn thành tốt", "Hoàn thành", "Không hoàn thành"],
  grades: [
    { code: "EXCELLENT", label: "Hoàn thành xuất sắc", minScore: 90, maxScore: null },
    { code: "GOOD", label: "Hoàn thành tốt", minScore: 70, maxScore: 89.99 },
    { code: "PASS", label: "Hoàn thành", minScore: 50, maxScore: 69.99 },
    { code: "FAIL", label: "Không hoàn thành", minScore: null, maxScore: 49.99 },
  ],
  autoApplyGrade: false,
};

export const DEFAULT_BRIEFING_REPORT: BriefingReportConfig = {
  title: "TỔNG HỢP SỐ LIỆU GIAO BAN",
  subtitleTemplate: "Đánh giá kết quả thực hiện nhiệm vụ {{period}} ({{start}} - {{end}})",
  columns: {
    week: "Tuần {{week}}",
    month: "Lũy kế Tháng {{month}}",
    quarter: "Lũy kế Quý {{quarter}}",
    year: "Lũy kế Năm {{year}}",
  },
  fontFamily: "Times New Roman",
  fontSize: 13,
  watermark: "",
};

export const DEFAULT_WORKFLOW: WorkflowConfig = {
  statuses: {
    NOT_STARTED: { label: "Chưa bắt đầu", color: "slate", terminal: false },
    IN_PROGRESS: { label: "Đang thực hiện", color: "navy", terminal: false },
    WAITING_REVIEW: { label: "Chờ nghiệm thu", color: "gold", terminal: false },
    COMPLETED: { label: "Hoàn thành", color: "green", terminal: true },
    DONE: { label: "Hoàn thành", color: "green", terminal: true },
    CANCELED: { label: "Đã hủy", color: "red", terminal: true },
  },
  transitions: [
    { from: "NOT_STARTED", to: "IN_PROGRESS", roles: ["STAFF", "DEPARTMENT_LEADER", "UNIT_LEADER", "SYSTEM_ADMIN"] },
    { from: "IN_PROGRESS", to: "IN_PROGRESS", roles: ["STAFF", "DEPARTMENT_LEADER", "UNIT_LEADER", "SYSTEM_ADMIN"] },
    { from: "IN_PROGRESS", to: "WAITING_REVIEW", roles: ["STAFF", "DEPARTMENT_LEADER", "UNIT_LEADER", "SYSTEM_ADMIN"] },
    { from: "NOT_STARTED", to: "WAITING_REVIEW", roles: ["STAFF", "DEPARTMENT_LEADER", "UNIT_LEADER", "SYSTEM_ADMIN"] },
    { from: "WAITING_REVIEW", to: "COMPLETED", roles: ["UNIT_LEADER", "DEPARTMENT_LEADER"] },
    { from: "WAITING_REVIEW", to: "IN_PROGRESS", roles: ["UNIT_LEADER", "DEPARTMENT_LEADER"] },
    { from: "NOT_STARTED", to: "CANCELED", roles: ["UNIT_LEADER", "DEPARTMENT_LEADER"] },
    { from: "IN_PROGRESS", to: "CANCELED", roles: ["UNIT_LEADER", "DEPARTMENT_LEADER"] },
    { from: "WAITING_REVIEW", to: "CANCELED", roles: ["UNIT_LEADER", "DEPARTMENT_LEADER"] },
  ],
  rules: {
    allowSelfApprove: false,
    allowDeadlineChangeOnlyLeader: true,
    allowCancelOnlyLeader: true,
    blockResubmitWaiting: true,
  },
};

export const DEFAULT_APPROVAL: ApprovalConfig = {
  maxDepth: 5,
  precheckEnabled: true,
  finalRoles: ["UNIT_LEADER", "DEPARTMENT_LEADER"],
  allowSystemAdmin: false,
  requireSupervisionForStaff: true,
};

export const DEFAULT_DATA_QUALITY: DataQualityConfig = {
  suspiciousLookbackDays: 30,
  minPriorEntries: 3,
  cumulativeMultiplier: 5,
  cumulativeShare: 0.3,
  outlierMultiplier: 20,
  maxEntriesPerSave: 300,
  maxImportRows: 2000,
};

export const DEFAULT_FORMS_ROUTINE: FormsRoutineConfig = {
  routineHiddenRoles: ["UNIT_LEADER"],
  requireNoteOnNotOccurred: true,
  maxFileSizeMb: 20,
  allowedFileTypes: [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".png", ".jpg", ".jpeg"],
};

export const DEFAULT_IMPORT_PROFILES: ImportProfilesConfig = {
  metricEntries: {
    sheetName: "SoLieu",
    columns: {
      code: ["Mã chỉ tiêu", "Ma chi tieu", "Mã", "Code"],
      classification: ["Phân loại", "Phan loai", "Loại", "Loai"],
      value: ["Giá trị", "Gia tri", "Value"],
      note: ["Ghi chú", "Ghi chu", "Note"],
    },
  },
};

export const DEFAULT_REPORT_TEMPLATES: ReportTemplatesConfig = {
  templates: [],
};

export const BUSINESS_CONFIG_DEFAULTS: Record<BusinessConfigDomainId, unknown> = {
  uiLabels: DEFAULT_UI_LABELS,
  notifications: DEFAULT_NOTIFICATIONS,
  evaluation: DEFAULT_EVALUATION,
  briefingReport: DEFAULT_BRIEFING_REPORT,
  workflow: DEFAULT_WORKFLOW,
  approval: DEFAULT_APPROVAL,
  dataQuality: DEFAULT_DATA_QUALITY,
  formsRoutine: DEFAULT_FORMS_ROUTINE,
  importProfiles: DEFAULT_IMPORT_PROFILES,
  reportTemplates: DEFAULT_REPORT_TEMPLATES,
};

export const BUSINESS_CONFIG_DOMAINS: Array<{
  id: BusinessConfigDomainId;
  name: string;
  group: string;
  description: string;
}> = [
  {
    id: "uiLabels",
    name: "Nhãn giao diện",
    group: "Đợt 1",
    description: "Tên cột, nút bấm, nhãn trạng thái và câu hướng dẫn trên 5 màn hình chính.",
  },
  {
    id: "notifications",
    name: "Mẫu thông báo",
    group: "Đợt 1",
    description: "Tiêu đề, nội dung, nút hành động và ngưỡng nhắc việc.",
  },
  {
    id: "evaluation",
    name: "Đánh giá & xếp loại",
    group: "Đợt 1",
    description: "Trọng số, hệ số phạt, mức xếp loại và quy tắc gợi ý.",
  },
  {
    id: "briefingReport",
    name: "Báo cáo giao ban",
    group: "Đợt 1",
    description: "Tiêu đề, phụ đề, tên cột và định dạng file Word.",
  },
  {
    id: "workflow",
    name: "Quy trình công việc",
    group: "Đợt 2",
    description: "Trạng thái, chuyển trạng thái, vai trò được phép và quy tắc duyệt.",
  },
  {
    id: "approval",
    name: "Tuyến phê duyệt",
    group: "Đợt 2",
    description: "Độ sâu tuyến, pre-check và vai trò duyệt cuối.",
  },
  {
    id: "dataQuality",
    name: "Chất lượng dữ liệu",
    group: "Đợt 2",
    description: "Ngưỡng cảnh báo bất thường và giới hạn nhập liệu.",
  },
  {
    id: "formsRoutine",
    name: "Biểu mẫu & ca trực",
    group: "Đợt 2",
    description: "Vai trò ẩn nhật ký, quy tắc ghi chú và giới hạn tệp.",
  },
  {
    id: "importProfiles",
    name: "Hồ sơ nhập Excel",
    group: "Đợt 2",
    description: "Tên cột nhận diện khi nhập Excel cho chỉ tiêu.",
  },
  {
    id: "reportTemplates",
    name: "Kho mẫu báo cáo",
    group: "Đợt 3",
    description: "Danh mục mẫu Word/Excel, phiên bản và trạng thái áp dụng.",
  },
];

export function getDefaultBusinessConfig<T = unknown>(domain: BusinessConfigDomainId): T {
  return JSON.parse(JSON.stringify(BUSINESS_CONFIG_DEFAULTS[domain])) as T;
}

export function isBusinessConfigDomain(value: string): value is BusinessConfigDomainId {
  return value in BUSINESS_CONFIG_DEFAULTS;
}
