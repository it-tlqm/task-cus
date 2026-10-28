import { prisma } from "@/server/db";
import { recordAuditEvent } from "@/server/audit";
import type { SessionUser } from "@/server/auth";
import {
  BUSINESS_CONFIG_DEFAULTS,
  getDefaultBusinessConfig,
  isBusinessConfigDomain,
  type BusinessConfigContext,
  type BusinessConfigDomainId,
} from "@/config/business-config";

export type ConfigScope =
  | { type: "GLOBAL" }
  | { type: "UNIT"; unitId: string }
  | { type: "ROLE"; role: string }
  | { type: "UNIT_ROLE"; unitId: string; role: string };

export type ConfigStatus = "draft" | "published";

export interface ConfigRowView {
  scope: string;
  draft: unknown | null;
  published: unknown | null;
  updatedAt?: string;
  updatedBy?: string;
}

const KEY_PREFIX = "cfg.";

export function scopeKey(scope: ConfigScope): string {
  switch (scope.type) {
    case "GLOBAL":
      return "GLOBAL";
    case "UNIT":
      return `UNIT:${scope.unitId}`;
    case "ROLE":
      return `ROLE:${scope.role}`;
    case "UNIT_ROLE":
      return `UNIT:${scope.unitId}:ROLE:${scope.role}`;
  }
}

function configKey(domain: BusinessConfigDomainId, scope: ConfigScope, status: ConfigStatus): string {
  return `${KEY_PREFIX}${domain}.${scopeKey(scope)}.${status}`;
}

function parseJson(value: string | null | undefined): unknown | null {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function deepMerge(base: unknown, override: unknown): unknown {
  if (override === undefined) return base;
  if (Array.isArray(override)) return override;
  if (isPlainObject(base) && isPlainObject(override)) {
    const out: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(override)) {
      out[key] = deepMerge(base[key], value);
    }
    return out;
  }
  return override;
}

function contextScopes(context: BusinessConfigContext): ConfigScope[] {
  const scopes: ConfigScope[] = [{ type: "GLOBAL" }];
  if (context.unitId) scopes.push({ type: "UNIT", unitId: context.unitId });
  if (context.role) scopes.push({ type: "ROLE", role: context.role });
  if (context.unitId && context.role) {
    scopes.push({ type: "UNIT_ROLE", unitId: context.unitId, role: context.role });
  }
  return scopes;
}

async function loadRows(keys: string[]) {
  if (keys.length === 0) return [];
  return prisma.systemConfig.findMany({ where: { key: { in: keys } } });
}

/** Cấu hình đã phát hành, gộp theo phạm vi toàn hệ thống → đơn vị → vai trò. */
export async function getBusinessConfig<T = unknown>(
  domain: BusinessConfigDomainId,
  context: BusinessConfigContext = {}
): Promise<T> {
  let resolved = getDefaultBusinessConfig(domain);
  const scopes = contextScopes(context);
  const rows = await loadRows(scopes.map((scope) => configKey(domain, scope, "published")));
  const byKey = new Map(rows.map((row) => [row.key, row]));
  for (const scope of scopes) {
    const row = byKey.get(configKey(domain, scope, "published"));
    if (!row) continue;
    const parsed = parseJson(row.value);
    if (parsed !== null) resolved = deepMerge(resolved, parsed);
  }
  return resolved as T;
}

/** Cấu hình nháp của một phạm vi cụ thể (dùng cho màn hình quản trị). */
export async function getDraftConfig(
  domain: BusinessConfigDomainId,
  scope: ConfigScope
): Promise<unknown | null> {
  const row = await prisma.systemConfig.findUnique({
    where: { key: configKey(domain, scope, "draft") },
  });
  return parseJson(row?.value);
}

/** Cấu hình đã phát hành của một phạm vi cụ thể. */
export async function getPublishedConfig(
  domain: BusinessConfigDomainId,
  scope: ConfigScope
): Promise<unknown | null> {
  const row = await prisma.systemConfig.findUnique({
    where: { key: configKey(domain, scope, "published") },
  });
  return parseJson(row?.value);
}

export async function listConfigRows(domain: BusinessConfigDomainId): Promise<ConfigRowView[]> {
  const rows = await prisma.systemConfig.findMany({
    where: { key: { startsWith: `${KEY_PREFIX}${domain}.` } },
    orderBy: { key: "asc" },
  });
  const map = new Map<string, ConfigRowView>();
  for (const row of rows) {
    const rest = row.key.slice(`${KEY_PREFIX}${domain}.`.length);
    const dot = rest.lastIndexOf(".");
    if (dot < 0) continue;
    const scope = rest.slice(0, dot);
    const status = rest.slice(dot + 1);
    if (status !== "draft" && status !== "published") continue;
    const current = map.get(scope) || { scope, draft: null, published: null };
    if (status === "draft") current.draft = parseJson(row.value);
    else current.published = parseJson(row.value);
    if (row.updatedAt) current.updatedAt = row.updatedAt.toISOString();
    current.updatedBy = row.updatedBy || current.updatedBy;
    map.set(scope, current);
  }
  return Array.from(map.values());
}

function capText(value: unknown, max = 500): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.slice(0, max);
}

function capNumber(value: unknown, min: number, max: number, fallback?: number): number | undefined {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function capBool(value: unknown, fallback?: boolean): boolean | undefined {
  return typeof value === "boolean" ? value : fallback;
}

function capStringArray(value: unknown, maxItems = 50, maxLength = 100): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.slice(0, maxLength))
    .slice(0, maxItems);
}

/**
 * Chỉ giữ các khóa đã biết và chuẩn hóa kiểu dữ liệu. Cấu hình quá lớn hoặc
 * sai kiểu bị từ chối thay vì ghi đè mù.
 */
export function sanitizeBusinessConfig(domain: BusinessConfigDomainId, input: unknown): unknown {
  if (!isPlainObject(input)) throw new Error("Cấu hình phải là một object JSON");
  const json = JSON.stringify(input);
  if (json.length > 200_000) throw new Error("Cấu hình quá lớn (tối đa 200KB)");

  switch (domain) {
    case "uiLabels": {
      const labelsInput = isPlainObject(input.labels) ? input.labels : {};
      const labels: Record<string, string> = {};
      for (const [key, value] of Object.entries(labelsInput).slice(0, 500)) {
        const cleanKey = key.trim().slice(0, 120);
        const cleanValue = capText(value, 500);
        if (cleanKey && cleanValue) labels[cleanKey] = cleanValue;
      }
      return { labels };
    }

    case "notifications": {
      const eventsInput = isPlainObject(input.events) ? input.events : {};
      const events: Record<string, unknown> = {};
      for (const [code, value] of Object.entries(eventsInput).slice(0, 50)) {
        if (!isPlainObject(value)) continue;
        const tag = value.tagType;
        events[code.slice(0, 80)] = {
          enabled: capBool(value.enabled, true),
          title: capText(value.title, 300) || "",
          content: capText(value.content, 1000) || "",
          actionLabel: capText(value.actionLabel, 80) || "Xem chi tiết",
          tagType: tag === "danger" || tag === "warning" || tag === "primary" || tag === "success" ? tag : "primary",
        };
      }
      return {
        dueSoonHours: capNumber(input.dueSoonHours, 1, 168, 24),
        maxWarningItems: capNumber(input.maxWarningItems, 1, 50, 10),
        events,
      };
    }

    case "evaluation": {
      const grades = Array.isArray(input.grades)
        ? input.grades
            .filter((item): item is Record<string, unknown> => isPlainObject(item))
            .slice(0, 10)
            .map((item, index) => ({
              code: capText(item.code, 40) || `GRADE_${index + 1}`,
              label: capText(item.label, 120) || `Mức ${index + 1}`,
              minScore: item.minScore === null ? null : capNumber(item.minScore, 0, 100, 0),
              maxScore: item.maxScore === null ? null : capNumber(item.maxScore, 0, 100, 100),
            }))
        : [];
      return {
        commonCriteriaMax: capNumber(input.commonCriteriaMax, 0, 100, 30),
        taskResultMax: capNumber(input.taskResultMax, 0, 100, 70),
        latePenaltyPerDay: capNumber(input.latePenaltyPerDay, 0, 5, 0.25),
        reworkPenaltyPerItem: capNumber(input.reworkPenaltyPerItem, 0, 5, 0.25),
        selfGrades: capStringArray(input.selfGrades, 10, 120) || [],
        grades,
        autoApplyGrade: capBool(input.autoApplyGrade, false),
      };
    }

    case "briefingReport": {
      const columns = isPlainObject(input.columns) ? input.columns : {};
      return {
        title: capText(input.title, 300) || "TỔNG HỢP SỐ LIỆU GIAO BAN",
        subtitleTemplate: capText(input.subtitleTemplate, 500) || "",
        columns: {
          week: capText(columns.week, 120) || "Tuần {{week}}",
          month: capText(columns.month, 120) || "Lũy kế Tháng {{month}}",
          quarter: capText(columns.quarter, 120) || "Lũy kế Quý {{quarter}}",
          year: capText(columns.year, 120) || "Lũy kế Năm {{year}}",
        },
        fontFamily: capText(input.fontFamily, 80) || "Times New Roman",
        fontSize: capNumber(input.fontSize, 8, 24, 13),
        watermark: capText(input.watermark, 200) || "",
      };
    }

    case "workflow": {
      const statusesInput = isPlainObject(input.statuses) ? input.statuses : {};
      const statuses: Record<string, unknown> = {};
      for (const [code, value] of Object.entries(statusesInput).slice(0, 30)) {
        if (!isPlainObject(value)) continue;
        statuses[code.slice(0, 40)] = {
          label: capText(value.label, 80) || code,
          color: capText(value.color, 30) || "slate",
          terminal: capBool(value.terminal, false),
        };
      }
      const transitions = Array.isArray(input.transitions)
        ? input.transitions
            .filter((item): item is Record<string, unknown> => isPlainObject(item))
            .slice(0, 100)
            .map((item) => ({
              from: capText(item.from, 40) || "",
              to: capText(item.to, 40) || "",
              roles: capStringArray(item.roles, 10, 40) || [],
              note: capText(item.note, 200) || "",
            }))
            .filter((item) => item.from && item.to)
        : [];
      const rules = isPlainObject(input.rules) ? input.rules : {};
      return {
        statuses,
        transitions,
        rules: {
          allowSelfApprove: capBool(rules.allowSelfApprove, false),
          allowDeadlineChangeOnlyLeader: capBool(rules.allowDeadlineChangeOnlyLeader, true),
          allowCancelOnlyLeader: capBool(rules.allowCancelOnlyLeader, true),
          blockResubmitWaiting: capBool(rules.blockResubmitWaiting, true),
        },
      };
    }

    case "approval":
      return {
        maxDepth: capNumber(input.maxDepth, 1, 10, 5),
        precheckEnabled: capBool(input.precheckEnabled, true),
        finalRoles: capStringArray(input.finalRoles, 10, 40) || ["UNIT_LEADER", "DEPARTMENT_LEADER"],
        allowSystemAdmin: capBool(input.allowSystemAdmin, false),
        requireSupervisionForStaff: capBool(input.requireSupervisionForStaff, true),
      };

    case "dataQuality":
      return {
        suspiciousLookbackDays: capNumber(input.suspiciousLookbackDays, 1, 365, 30),
        minPriorEntries: capNumber(input.minPriorEntries, 1, 100, 3),
        cumulativeMultiplier: capNumber(input.cumulativeMultiplier, 1, 100, 5),
        cumulativeShare: capNumber(input.cumulativeShare, 0, 1, 0.3),
        outlierMultiplier: capNumber(input.outlierMultiplier, 1, 1000, 20),
        maxEntriesPerSave: capNumber(input.maxEntriesPerSave, 1, 5000, 300),
        maxImportRows: capNumber(input.maxImportRows, 1, 10000, 2000),
      };

    case "formsRoutine":
      return {
        routineHiddenRoles: capStringArray(input.routineHiddenRoles, 20, 40) || ["UNIT_LEADER"],
        requireNoteOnNotOccurred: capBool(input.requireNoteOnNotOccurred, true),
        maxFileSizeMb: capNumber(input.maxFileSizeMb, 1, 200, 20),
        allowedFileTypes: capStringArray(input.allowedFileTypes, 30, 20) || [".pdf", ".docx", ".xlsx", ".png", ".jpg"],
      };

    case "importProfiles": {
      const metric = isPlainObject(input.metricEntries) ? input.metricEntries : {};
      const columns = isPlainObject(metric.columns) ? metric.columns : {};
      return {
        metricEntries: {
          sheetName: capText(metric.sheetName, 80) || "SoLieu",
          columns: {
            code: capStringArray(columns.code, 20, 80) || ["Mã chỉ tiêu", "Ma chi tieu", "Mã", "Code"],
            classification: capStringArray(columns.classification, 20, 80) || ["Phân loại", "Phan loai"],
            value: capStringArray(columns.value, 20, 80) || ["Giá trị", "Gia tri", "Value"],
            note: capStringArray(columns.note, 20, 80) || ["Ghi chú", "Ghi chu", "Note"],
          },
        },
      };
    }

    case "reportTemplates": {
      const templates = Array.isArray(input.templates)
        ? input.templates
            .filter((item): item is Record<string, unknown> => isPlainObject(item))
            .slice(0, 100)
            .map((item, index) => ({
              id: capText(item.id, 80) || `tpl-${index + 1}`,
              name: capText(item.name, 160) || `Mẫu ${index + 1}`,
              fileType: item.fileType === "XLSX" ? "XLSX" : "DOCX",
              reportType:
                item.reportType === "MONTHLY" || item.reportType === "EVALUATION" || item.reportType === "OTHER"
                  ? item.reportType
                  : "BRIEFING",
              version: capNumber(item.version, 1, 999, 1),
              active: capBool(item.active, false),
              fileKey: capText(item.fileKey, 300) || "",
              fileName: capText(item.fileName, 200) || "",
              uploadedAt: capText(item.uploadedAt, 40) || "",
              uploadedBy: capText(item.uploadedBy, 80) || "",
            }))
        : [];
      return { templates };
    }
  }
}

export async function saveDraftConfig(
  domain: BusinessConfigDomainId,
  scope: ConfigScope,
  data: unknown,
  user: SessionUser
): Promise<unknown> {
  const clean = sanitizeBusinessConfig(domain, data);
  const key = configKey(domain, scope, "draft");
  const old = await prisma.systemConfig.findUnique({ where: { key } });
  await prisma.systemConfig.upsert({
    where: { key },
    create: {
      key,
      value: JSON.stringify(clean),
      dataType: "JSON",
      category: "DISPLAY",
      description: `Cấu hình ${domain} — ${scopeKey(scope)} (nháp)`,
      updatedBy: user.personId,
    },
    update: {
      value: JSON.stringify(clean),
      updatedBy: user.personId,
    },
  });
  await recordAuditEvent({
    actorId: user.id,
    action: "BUSINESS_CONFIG_DRAFT_SAVED",
    resourceType: "SystemConfig",
    resourceId: key,
    oldData: parseJson(old?.value),
    newData: clean,
  });
  return clean;
}

export async function publishConfig(
  domain: BusinessConfigDomainId,
  scope: ConfigScope,
  user: SessionUser
): Promise<unknown> {
  const draft = await getDraftConfig(domain, scope);
  if (draft === null) throw new Error("Chưa có bản nháp để phát hành");
  const clean = sanitizeBusinessConfig(domain, draft);
  const key = configKey(domain, scope, "published");
  const old = await prisma.systemConfig.findUnique({ where: { key } });
  await prisma.systemConfig.upsert({
    where: { key },
    create: {
      key,
      value: JSON.stringify(clean),
      dataType: "JSON",
      category: "DISPLAY",
      description: `Cấu hình ${domain} — ${scopeKey(scope)} (đã phát hành)`,
      updatedBy: user.personId,
    },
    update: {
      value: JSON.stringify(clean),
      updatedBy: user.personId,
    },
  });
  await recordAuditEvent({
    actorId: user.id,
    action: "BUSINESS_CONFIG_PUBLISHED",
    resourceType: "SystemConfig",
    resourceId: key,
    oldData: parseJson(old?.value),
    newData: clean,
  });
  return clean;
}

export async function resetConfig(
  domain: BusinessConfigDomainId,
  scope: ConfigScope,
  user: SessionUser
): Promise<void> {
  const keys = [configKey(domain, scope, "draft"), configKey(domain, scope, "published")];
  const rows = await prisma.systemConfig.findMany({ where: { key: { in: keys } } });
  if (rows.length === 0) return;
  await prisma.systemConfig.deleteMany({ where: { key: { in: keys } } });
  await recordAuditEvent({
    actorId: user.id,
    action: "BUSINESS_CONFIG_RESET",
    resourceType: "SystemConfig",
    resourceId: `${KEY_PREFIX}${domain}.${scopeKey(scope)}`,
    oldData: rows.map((row) => ({ key: row.key, value: parseJson(row.value) })),
    newData: null,
  });
}

export async function exportBusinessConfig(domain?: BusinessConfigDomainId): Promise<{
  version: 1;
  exportedAt: string;
  domains: Record<string, Array<{ scope: string; status: ConfigStatus; value: unknown }>>;
}> {
  const prefix = domain ? `${KEY_PREFIX}${domain}.` : KEY_PREFIX;
  const rows = await prisma.systemConfig.findMany({
    where: { key: { startsWith: prefix } },
    orderBy: { key: "asc" },
  });
  const domains: Record<string, Array<{ scope: string; status: ConfigStatus; value: unknown }>> = {};
  for (const row of rows) {
    const rest = row.key.slice(KEY_PREFIX.length);
    const dot = rest.lastIndexOf(".");
    if (dot < 0) continue;
    const head = rest.slice(0, dot);
    const status = rest.slice(dot + 1);
    if (status !== "draft" && status !== "published") continue;
    const domainId = head.split(".")[0];
    if (!isBusinessConfigDomain(domainId)) continue;
    const scope = head.slice(domainId.length + 1);
    (domains[domainId] ||= []).push({ scope, status, value: parseJson(row.value) });
  }
  return { version: 1, exportedAt: new Date().toISOString(), domains };
}

export async function importBusinessConfig(
  payload: unknown,
  user: SessionUser,
  options: { publish?: boolean } = {}
): Promise<{ imported: number }> {
  if (!isPlainObject(payload) || !isPlainObject(payload.domains)) {
    throw new Error("File cấu hình không hợp lệ");
  }
  let imported = 0;
  for (const [domainId, entries] of Object.entries(payload.domains)) {
    if (!isBusinessConfigDomain(domainId) || !Array.isArray(entries)) continue;
    for (const entry of entries.slice(0, 200)) {
      if (!isPlainObject(entry) || typeof entry.scope !== "string") continue;
      const clean = sanitizeBusinessConfig(domainId, entry.value);
      const status: ConfigStatus = options.publish ? "published" : "draft";
      const key = `${KEY_PREFIX}${domainId}.${entry.scope.slice(0, 200)}.${status}`;
      await prisma.systemConfig.upsert({
        where: { key },
        create: {
          key,
          value: JSON.stringify(clean),
          dataType: "JSON",
          category: "DISPLAY",
          description: `Cấu hình ${domainId} — ${entry.scope} (${status})`,
          updatedBy: user.personId,
        },
        update: { value: JSON.stringify(clean), updatedBy: user.personId },
      });
      imported += 1;
    }
  }
  await recordAuditEvent({
    actorId: user.id,
    action: "BUSINESS_CONFIG_IMPORTED",
    resourceType: "SystemConfig",
    resourceId: "business-config",
    newData: { imported, publish: !!options.publish },
  });
  return { imported };
}

export function defaultConfig(domain: BusinessConfigDomainId): unknown {
  return JSON.parse(JSON.stringify(BUSINESS_CONFIG_DEFAULTS[domain]));
}
