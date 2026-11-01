import { prisma } from "@/server/db";

/**
 * Vị trí kỹ thuật không thuộc phạm vi chấm công nghiệp vụ.
 * Khớp theo chức danh, không khớp theo tên người.
 */
const TECHNICAL_POSITION = /quản trị viên tin học|quản trị hệ thống/i;

export function isTechnicalPosition(title?: string | null) {
  return TECHNICAL_POSITION.test(title || "");
}

/**
 * Trả về danh sách personId cần loại khỏi bảng chấm công:
 * - Tài khoản có vai trò SYSTEM_ADMIN
 * - Cán bộ giữ chức danh kỹ thuật (Quản trị viên Tin học, ...)
 */
export async function getAttendanceExcludedPersonIds(personIds: string[]) {
  const excluded = new Set<string>();
  if (!personIds.length) return excluded;

  const [admins, assignments] = await Promise.all([
    prisma.account.findMany({
      where: {
        personId: { in: personIds },
        OR: [
          { roleGrants: { some: { role: { code: "SYSTEM_ADMIN" } } } },
          // Tài khoản quản trị kỹ thuật có thể chưa gắn role SYSTEM_ADMIN
          // nhưng username dạng admin/cbadmin vẫn phải ẩn khỏi chấm công.
          { username: { contains: "admin", mode: "insensitive" } },
        ],
      },
      select: { personId: true },
    }),
    prisma.personAssignment.findMany({
      where: { personId: { in: personIds } },
      select: { personId: true, position: { select: { title: true } } },
    }),
  ]);

  for (const account of admins) excluded.add(account.personId);
  for (const assignment of assignments) {
    if (isTechnicalPosition(assignment.position?.title)) excluded.add(assignment.personId);
  }
  return excluded;
}
