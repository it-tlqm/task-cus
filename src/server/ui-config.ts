import { prisma } from "@/server/db";
import { recordAuditEvent } from "@/server/audit";
import { checkPermission } from "@/server/guard";
import type { SessionUser } from "@/server/auth";
import {
  mergeUiConfig,
  sanitizeUiConfigOverrides,
  type ResolvedUiConfig,
  type UiConfigOverrides,
} from "@/config/ui-default";

const UI_CONFIG_KEY = "ui.config.v1";

export function canManageUiConfig(user: SessionUser): boolean {
  if (user.role === "UNIT_LEADER" || user.role === "SYSTEM_ADMIN") return true;
  return checkPermission(user, "system.config");
}

function parseOverrides(value: string | null | undefined): UiConfigOverrides {
  if (!value) return { version: 1 };
  try {
    return sanitizeUiConfigOverrides(JSON.parse(value));
  } catch {
    return { version: 1 };
  }
}

export async function loadUiConfigOverrides(): Promise<UiConfigOverrides> {
  const row = await prisma.systemConfig.findUnique({ where: { key: UI_CONFIG_KEY } });
  return parseOverrides(row?.value);
}

export async function loadResolvedUiConfig(): Promise<ResolvedUiConfig> {
  return mergeUiConfig(await loadUiConfigOverrides());
}

export async function saveUiConfigOverrides(
  input: unknown,
  user: SessionUser
): Promise<{ overrides: UiConfigOverrides; resolved: ResolvedUiConfig }> {
  const clean = sanitizeUiConfigOverrides(input);
  const oldRow = await prisma.systemConfig.findUnique({ where: { key: UI_CONFIG_KEY } });
  const oldOverrides = parseOverrides(oldRow?.value);

  const row = await prisma.systemConfig.upsert({
    where: { key: UI_CONFIG_KEY },
    create: {
      key: UI_CONFIG_KEY,
      value: JSON.stringify(clean),
      dataType: "JSON",
      category: "DISPLAY",
      description: "Tên ứng dụng, menu và thương hiệu hiển thị trên giao diện",
      updatedBy: user.personId,
    },
    update: {
      value: JSON.stringify(clean),
      dataType: "JSON",
      category: "DISPLAY",
      description: "Tên ứng dụng, menu và thương hiệu hiển thị trên giao diện",
      updatedBy: user.personId,
    },
  });

  await recordAuditEvent({
    actorId: user.id,
    action: "UI_CONFIG_UPDATED",
    resourceType: "SystemConfig",
    resourceId: row.key,
    oldData: oldOverrides,
    newData: clean,
  });

  return { overrides: clean, resolved: mergeUiConfig(clean) };
}

export async function resetUiConfig(user: SessionUser): Promise<ResolvedUiConfig> {
  const oldRow = await prisma.systemConfig.findUnique({ where: { key: UI_CONFIG_KEY } });
  if (oldRow) {
    await prisma.systemConfig.delete({ where: { key: UI_CONFIG_KEY } });
    await recordAuditEvent({
      actorId: user.id,
      action: "UI_CONFIG_RESET",
      resourceType: "SystemConfig",
      resourceId: UI_CONFIG_KEY,
      oldData: parseOverrides(oldRow.value),
      newData: { version: 1 },
    });
  }
  return mergeUiConfig({ version: 1 });
}
