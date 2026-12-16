import { NextResponse } from "next/server";
import { SessionUser } from "./auth";
import { prisma } from "./db";
import { recordAuditEvent } from "./audit";

export class AuthorizationError extends Error {
  statusCode: number;
  constructor(message: string = "Bạn không có quyền thực hiện thao tác này", statusCode: number = 403) {
    super(message);
    this.name = "AuthorizationError";
    this.statusCode = statusCode;
  }
}

// Danh sách các quyền quản trị kỹ thuật mà SYSTEM_ADMIN nắm giữ
const SYSTEM_ADMIN_PERMISSIONS = [
  "org.manage",
  "catalog.manage",
  "audit.view",
  "system.config",
  "form.manage",
  "users.manage",
];

export function checkPermission(user: SessionUser, permission: string): boolean {
  // 1. UNIT_LEADER là Lãnh đạo đơn vị: Toàn quyền điều hành và xem xét nghiệp vụ
  // Tuyệt đối không tự động cấp quyền quản trị kỹ thuật hệ thống (system.config)
  if (user.role === "UNIT_LEADER") {
    if (permission === "system.config") {
      return Array.isArray(user.permissions) ? user.permissions.includes("system.config") : false;
    }
    return true;
  }

  // 2. SYSTEM_ADMIN: Chỉ có các quyền quản trị kỹ thuật, KHÔNG mặc nhiên có quyền đọc/sửa nội dung nghiệp vụ nhạy cảm
  if (user.role === "SYSTEM_ADMIN") {
    return (
      SYSTEM_ADMIN_PERMISSIONS.includes(permission) ||
      (Array.isArray(user.permissions) && user.permissions.includes(permission))
    );
  }

  // 3. Các vai trò khác: Kiểm tra theo danh sách quyền cụ thể được cấp
  return Array.isArray(user.permissions) ? user.permissions.includes(permission) : false;
}

export async function getAuthorizedUnitIds(
  user: SessionUser,
  isAdministrativeTask: boolean = false
): Promise<string[] | "ALL"> {
  // Lãnh đạo đơn vị được xem toàn bộ
  if (user.role === "UNIT_LEADER" || user.scopeType === "ORGANIZATION") {
    // Nếu là admin và là tác vụ quản trị tổ chức kỹ thuật thì cho ALL
    if (user.role === "SYSTEM_ADMIN" && !isAdministrativeTask) {
      return []; // Admin kỹ thuật không xem dữ liệu nghiệp vụ theo đơn vị
    }
    return "ALL";
  }

  const targetUnitId = user.scopeUnitId || user.unitId;
  if (!targetUnitId) {
    return [];
  }

  if (user.scopeType === "SUBTREE") {
    const allUnits = await prisma.orgUnit.findMany({ select: { id: true, parentId: true } });
    const result: string[] = [targetUnitId];
    const findChildren = (parentId: string) => {
      const children = allUnits.filter((u) => u.parentId === parentId);
      for (const c of children) {
        result.push(c.id);
        findChildren(c.id);
      }
    };
    findChildren(targetUnitId);
    return result;
  }

  // Mặc định phạm vi DEPARTMENT
  return [targetUnitId];
}

export async function buildScopedWhereClause(user: SessionUser, unitField: string = "unitId") {
  const authorizedUnits = await getAuthorizedUnitIds(user);
  if (authorizedUnits === "ALL") {
    return {};
  }
  return {
    [unitField]: { in: authorizedUnits },
  };
}

/**
 * Kiểm tra quyền hạn trực tiếp trên một Task cụ thể (Chống lỗ hổng IDOR)
 * Ngăn chặn cán bộ bộ phận A xem/sửa dữ liệu bộ phận B
 */
export async function verifyTaskAccess(
  user: SessionUser,
  taskId: string,
  action: "READ" | "WRITE"
): Promise<{ allowed: boolean; task?: any; reason?: string }> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      assignees: true,
      participantResults: { select: { personId: true } },
      unit: true,
    },
  });

  if (!task) {
    return { allowed: false, reason: "Nhiệm vụ không tồn tại" };
  }

  // 1. Lãnh đạo đơn vị có quyền truy cập
  if (user.role === "UNIT_LEADER") {
    return { allowed: true, task };
  }

  // 2. Admin kỹ thuật không có quyền truy cập nghiệp vụ nhiệm vụ
  if (user.role === "SYSTEM_ADMIN") {
    await recordAuditEvent({
      actorId: user.id,
      action: "IDOR_ATTEMPT_BLOCKED",
      resourceType: "Task",
      resourceId: taskId,
      newData: { reason: "SYSTEM_ADMIN attempted task access without operational grant" },
    });
    return { allowed: false, reason: "Quản trị kỹ thuật không có quyền truy cập nghiệp vụ chi tiết" };
  }

  const authorizedUnits = await getAuthorizedUnitIds(user);
  const isUnitAuthorized = authorizedUnits === "ALL" || authorizedUnits.includes(task.unitId);
  const isOwner = task.ownerId === user.personId;
  const isAssignee = task.assignees.some((a) => a.personId === user.personId);
  const isParticipant = task.participantResults.some((p) => p.personId === user.personId);
  const isAssigner = task.assignedById === user.personId || task.createdById === user.personId;

  if (action === "READ") {
    // Cán bộ chỉ xem việc mình liên quan: người giao, người phụ trách, người phối hợp.
    if (user.role === "STAFF") {
      if (isOwner || isAssignee || isParticipant || isAssigner) {
        return { allowed: true, task };
      }
    } else if (isUnitAuthorized || isOwner || isAssignee || isParticipant || isAssigner) {
      return { allowed: true, task };
    }

    // YC-11: người phụ trách trực tiếp (PersonSupervision đang hiệu lực) được xem
    // nhiệm vụ của người mình phụ trách để thực hiện pre-check — kể cả khác bộ phận.
    // Chỉ mở quyền ĐỌC; quyền pre-check/final vẫn kiểm tra theo tuyến ở service.
    if (user.personId) {
      const now = new Date();
      const supervised = await prisma.personSupervision.findFirst({
        where: {
          managerPersonId: user.personId,
          status: "CONFIRMED",
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
          subordinatePersonId: {
            in: [task.ownerId, ...task.assignees.map((a: any) => a.personId)],
          },
        },
        select: { id: true },
      });
      if (supervised) return { allowed: true, task };
    }
  } else if (action === "WRITE") {
    // Được sửa nếu là Trưởng bộ phận của đơn vị đó, hoặc là chủ sở hữu / người được phân công
    const isDeptLeader = user.role === "DEPARTMENT_LEADER" && isUnitAuthorized;
    if (isDeptLeader || isOwner || isAssignee) {
      return { allowed: true, task };
    }
  }

  // Ghi nhận hành vi vượt quyền IDOR vào audit log
  await recordAuditEvent({
    actorId: user.id,
    action: "IDOR_ATTEMPT_BLOCKED",
    resourceType: "Task",
    resourceId: taskId,
    newData: {
      userUnit: user.unitId,
      taskUnit: task.unitId,
      userRole: user.role,
      action,
    },
  });

  return {
    allowed: false,
    reason: "Bạn không có quyền truy cập nhiệm vụ thuộc bộ phận/cá nhân khác (Phạm vi bảo vệ)",
  };
}

export function jsonError(message: string, status: number = 400) {
  return NextResponse.json({ error: message, success: false }, { status });
}
