import {
  MINIAPP_CATEGORIES,
  MINIAPP_NAVIGATION,
  MINIAPPS,
  type Miniapp,
  type MiniappAccent,
  type MiniappCategory,
  type MiniappCategoryId,
  type MiniappIconName,
  type MiniappNavItem,
} from "@/config/miniapps";

export interface ResolvedMiniapp extends Miniapp {
  nav: MiniappNavItem[];
}

export interface UiBranding {
  unitName: string;
  tagline: string;
}

export interface UiStoreText {
  title: string;
  description: string;
}

export interface ResolvedUiConfig {
  branding: UiBranding;
  store: UiStoreText;
  categories: MiniappCategory[];
  apps: ResolvedMiniapp[];
  pageTitles: Record<string, string>;
}

export interface UiConfigOverrides {
  version: 1;
  branding?: Partial<UiBranding>;
  store?: Partial<UiStoreText>;
  categories?: Record<string, Partial<Pick<MiniappCategory, "label" | "description">>>;
  apps?: Record<
    string,
    {
      name?: string;
      description?: string;
      accent?: MiniappAccent;
      icon?: MiniappIconName;
      category?: MiniappCategoryId;
      hidden?: boolean;
      order?: number;
      nav?: Record<
        string,
        {
          label?: string;
          shortLabel?: string;
          icon?: MiniappIconName;
          hidden?: boolean;
          order?: number;
        }
      >;
    }
  >;
  pageTitles?: Record<string, string>;
}

export const DEFAULT_PAGE_TITLES: Record<string, string> = {
  "/store": "Kho ứng dụng",
  "/v5": "Tổng quan điều hành",
  "/v5/giao-ban": "Số liệu giao ban",
  "/v5/giao-ban/nhap": "Nhập số liệu",
  "/dashboard": "Bảng điều hành",
  "/my-work": "Công chức nhận việc",
  "/tasks": "Công việc",
  "/plans": "Kế hoạch",
  "/approvals": "Phê duyệt",
  "/reports": "Báo cáo",
  "/routine": "Nhật ký ca trực",
  "/calendar": "Lịch công tác",
  "/meetings": "Cuộc họp",
  "/roster": "Lịch trực",
  "/leaves": "Nghỉ phép",
  "/monthly-results": "Kết quả tháng",
  "/docs": "Tài liệu",
  "/products": "Sản phẩm",
  "/admin": "Quản trị",
  "/admin/organization": "Tổ chức & nhân sự",
  "/admin/permissions": "Phân quyền",
  "/admin/catalog": "Danh mục",
  "/admin/forms": "Biểu mẫu",
  "/admin/supervisions": "Giám sát",
  "/admin/audit": "Nhật ký hệ thống",
  "/admin/system": "Cấu hình hệ thống",
  "/admin/feedback": "Phản hồi",
  "/admin/ui": "Cấu hình giao diện",
  "/admin/config": "Cấu hình nghiệp vụ",
  "/admin/report-templates": "Kho mẫu báo cáo",
  "/huong-dan": "Hướng dẫn",
};

export const DEFAULT_UI_CONFIG: ResolvedUiConfig = {
  branding: {
    unitName: "Hải quan Tà Lùng",
    tagline: "Không gian điều hành",
  },
  store: {
    title: "Kho ứng dụng",
    description: "Mỗi nghiệp vụ là một ứng dụng riêng. Mở đúng việc cần làm, không phải nhớ menu.",
  },
  categories: MINIAPP_CATEGORIES.map((category) => ({ ...category })),
  apps: MINIAPPS.map((app) => ({
    ...app,
    nav: (MINIAPP_NAVIGATION[app.id] || []).map((item) => ({ ...item })),
  })),
  pageTitles: { ...DEFAULT_PAGE_TITLES },
};

export const MINIAPP_ACCENT_OPTIONS: Array<{ value: MiniappAccent; label: string }> = [
  { value: "navy", label: "Xanh Hải quan" },
  { value: "red", label: "Đỏ" },
  { value: "gold", label: "Vàng" },
  { value: "teal", label: "Xanh ngọc" },
];

export const MINIAPP_ICON_OPTIONS: Array<{ value: MiniappIconName; label: string }> = [
  { value: "layout-dashboard", label: "Bảng điều khiển" },
  { value: "clipboard-list", label: "Danh sách việc" },
  { value: "bar-chart-3", label: "Biểu đồ cột" },
  { value: "calendar-days", label: "Lịch" },
  { value: "calendar-range", label: "Khoảng lịch" },
  { value: "file-text", label: "Văn bản" },
  { value: "pie-chart", label: "Biểu đồ tròn" },
  { value: "book-open-check", label: "Sổ tay" },
  { value: "building-2", label: "Tổ chức" },
  { value: "shield-check", label: "Khiên" },
  { value: "folder-kanban", label: "Danh mục" },
  { value: "package", label: "Sản phẩm" },
  { value: "circle-help", label: "Trợ giúp" },
  { value: "user-check", label: "Người dùng" },
  { value: "check-check", label: "Duyệt" },
  { value: "list-checks", label: "Danh sách kiểm" },
  { value: "plus-square", label: "Thêm mới" },
  { value: "settings", label: "Cấu hình" },
  { value: "calendar-check", label: "Lịch kiểm" },
  { value: "users", label: "Nhóm người" },
  { value: "folder", label: "Thư mục" },
  { value: "shield", label: "Bảo vệ" },
  { value: "file-check", label: "Văn bản duyệt" },
  { value: "activity", label: "Giám sát" },
  { value: "message-square", label: "Phản hồi" },
];

export function findMiniappByPathIn(
  apps: ResolvedMiniapp[],
  pathname: string | null | undefined
): ResolvedMiniapp | null {
  if (!pathname) return null;
  let best: ResolvedMiniapp | null = null;
  let bestLength = -1;
  for (const app of apps) {
    for (const prefix of app.paths) {
      const match = pathname === prefix || pathname.startsWith(`${prefix}/`);
      if (match && prefix.length > bestLength) {
        best = app;
        bestLength = prefix.length;
      }
    }
  }
  return best;
}

export function findPageTitle(pageTitles: Record<string, string>, pathname: string): string {
  const keys = Object.keys(pageTitles).sort((a, b) => b.length - a.length);
  const key = keys.find((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return (key && pageTitles[key]) || "Không gian điều hành";
}

export function categoryLabel(categories: MiniappCategory[], id: string): string {
  return categories.find((category) => category.id === id)?.label || id;
}

const ACCENTS = new Set<MiniappAccent>(["navy", "red", "gold", "teal"]);
const ICONS = new Set<string>(MINIAPP_ICON_OPTIONS.map((item) => item.value));
const CATEGORY_IDS = new Set<string>(MINIAPP_CATEGORIES.map((item) => item.id));

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (!text) return undefined;
  return text.slice(0, max);
}

function cleanOrder(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.max(0, Math.min(9999, Math.round(value)));
}

/**
 * Chỉ nhận các khóa đã tồn tại trong registry mặc định. Nhờ vậy người dùng có
 * thể đổi tên/nhãn/thứ tự nhưng không thể tạo route lạ hoặc làm hỏng menu.
 */
export function sanitizeUiConfigOverrides(input: unknown): UiConfigOverrides {
  const clean: UiConfigOverrides = { version: 1 };
  if (!input || typeof input !== "object") return clean;
  const source = input as Record<string, unknown>;

  const branding = source.branding;
  if (branding && typeof branding === "object") {
    const b = branding as Record<string, unknown>;
    const unitName = cleanText(b.unitName, 120);
    const tagline = cleanText(b.tagline, 120);
    if (unitName || tagline) clean.branding = { ...(unitName ? { unitName } : {}), ...(tagline ? { tagline } : {}) };
  }

  const store = source.store;
  if (store && typeof store === "object") {
    const s = store as Record<string, unknown>;
    const title = cleanText(s.title, 120);
    const description = cleanText(s.description, 300);
    if (title || description) clean.store = { ...(title ? { title } : {}), ...(description ? { description } : {}) };
  }

  const categories = source.categories;
  if (categories && typeof categories === "object") {
    clean.categories = {};
    for (const [id, value] of Object.entries(categories as Record<string, unknown>)) {
      if (!CATEGORY_IDS.has(id) || !value || typeof value !== "object") continue;
      const v = value as Record<string, unknown>;
      const label = cleanText(v.label, 60);
      const description = cleanText(v.description, 160);
      if (label || description) {
        clean.categories[id] = { ...(label ? { label } : {}), ...(description ? { description } : {}) };
      }
    }
    if (Object.keys(clean.categories).length === 0) delete clean.categories;
  }

  const apps = source.apps;
  if (apps && typeof apps === "object") {
    const knownApps = new Map(DEFAULT_UI_CONFIG.apps.map((app) => [app.id, app]));
    clean.apps = {};
    for (const [appId, value] of Object.entries(apps as Record<string, unknown>)) {
      const known = knownApps.get(appId);
      if (!known || !value || typeof value !== "object") continue;
      const v = value as Record<string, unknown>;
      const appOverride: NonNullable<UiConfigOverrides["apps"]>[string] = {};

      const name = cleanText(v.name, 80);
      const description = cleanText(v.description, 240);
      if (name) appOverride.name = name;
      if (description) appOverride.description = description;
      if (typeof v.accent === "string" && ACCENTS.has(v.accent as MiniappAccent)) {
        appOverride.accent = v.accent as MiniappAccent;
      }
      if (typeof v.icon === "string" && ICONS.has(v.icon)) {
        appOverride.icon = v.icon as MiniappIconName;
      }
      if (typeof v.category === "string" && CATEGORY_IDS.has(v.category)) {
        appOverride.category = v.category as MiniappCategoryId;
      }
      if (typeof v.hidden === "boolean") appOverride.hidden = v.hidden;
      const order = cleanOrder(v.order);
      if (order !== undefined) appOverride.order = order;

      const nav = v.nav;
      if (nav && typeof nav === "object") {
        const knownHrefs = new Set(known.nav.map((item) => item.href));
        const navOverride: NonNullable<NonNullable<UiConfigOverrides["apps"]>[string]["nav"]> = {};
        for (const [href, navValue] of Object.entries(nav as Record<string, unknown>)) {
          if (!knownHrefs.has(href) || !navValue || typeof navValue !== "object") continue;
          const n = navValue as Record<string, unknown>;
          const item: NonNullable<(typeof navOverride)[string]> = {};
          const label = cleanText(n.label, 60);
          const shortLabel = cleanText(n.shortLabel, 30);
          if (label) item.label = label;
          if (shortLabel) item.shortLabel = shortLabel;
          if (typeof n.icon === "string" && ICONS.has(n.icon)) item.icon = n.icon as MiniappIconName;
          if (typeof n.hidden === "boolean") item.hidden = n.hidden;
          const navOrder = cleanOrder(n.order);
          if (navOrder !== undefined) item.order = navOrder;
          if (Object.keys(item).length > 0) navOverride[href] = item;
        }
        if (Object.keys(navOverride).length > 0) appOverride.nav = navOverride;
      }

      if (Object.keys(appOverride).length > 0) clean.apps[appId] = appOverride;
    }
    if (Object.keys(clean.apps).length === 0) delete clean.apps;
  }

  const pageTitles = source.pageTitles;
  if (pageTitles && typeof pageTitles === "object") {
    clean.pageTitles = {};
    for (const [path, value] of Object.entries(pageTitles as Record<string, unknown>)) {
      if (!(path in DEFAULT_PAGE_TITLES)) continue;
      const title = cleanText(value, 80);
      if (title) clean.pageTitles[path] = title;
    }
    if (Object.keys(clean.pageTitles).length === 0) delete clean.pageTitles;
  }

  return clean;
}

export function mergeUiConfig(overrides: UiConfigOverrides | null | undefined): ResolvedUiConfig {
  const safe = sanitizeUiConfigOverrides(overrides);
  const branding = { ...DEFAULT_UI_CONFIG.branding, ...(safe.branding || {}) };
  const store = { ...DEFAULT_UI_CONFIG.store, ...(safe.store || {}) };
  const categories = DEFAULT_UI_CONFIG.categories.map((category) => ({
    ...category,
    ...(safe.categories?.[category.id] || {}),
  }));

  const apps = DEFAULT_UI_CONFIG.apps
    .map((app, appIndex) => {
      const override = safe.apps?.[app.id];
      const nav = app.nav
        .map((item, itemIndex) => {
          const navOverride = override?.nav?.[item.href];
          return {
            ...item,
            ...(navOverride || {}),
            __index: navOverride?.order ?? itemIndex + 1000,
            __hidden: navOverride?.hidden === true,
          };
        })
        .filter((item) => !item.__hidden)
        .sort((a, b) => a.__index - b.__index)
        .map(({ __index, __hidden, ...item }) => item);

      return {
        ...app,
        ...(override || {}),
        nav,
        __order: override?.order ?? appIndex + 1000,
        __hidden: override?.hidden === true,
      };
    })
    .filter((app) => !app.__hidden)
    .sort((a, b) => a.__order - b.__order)
    .map(({ __order, __hidden, ...app }) => app);

  return {
    branding,
    store,
    categories,
    apps,
    pageTitles: { ...DEFAULT_UI_CONFIG.pageTitles, ...(safe.pageTitles || {}) },
  };
}
