import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { authenticateRequest } from "@/server/auth";
import { getAuthorizedUnitIds, jsonError } from "@/server/guard";
import { getAttendanceExcludedPersonIds } from "@/server/attendance-scope";
import { createNotification } from "@/server/notifications";
import { todayInVietnam } from "@/server/work-dates";
import { getSystemConfigBoolean } from "@/server/system-config";
import { recordAuditEvent } from "@/server/audit";

const SYMBOLS = new Set(["X", "1/2", "P", "KP", "CT", "OFF"]);

function isoDate(value: Date | string) {
  return new Date(value).toISOString().slice(0, 10);
}

function startOfMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month - 1, 1));
}

function endOfMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
}

/**
 * Khóa kỳ chấm công (bật/tắt trong Cấu hình hệ thống):
 * chỉ chặn các tháng TRƯỚC tháng hiện tại theo giờ Việt Nam.
 */
async function isAttendancePeriodLocked(year: number, month: number): Promise<boolean> {
  const enabled = await getSystemConfigBoolean("attendance.lockPastMonths", false);
  if (!enabled) return false;
  const today = todayInVietnam();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  return year < currentYear || (year === currentYear && month < currentMonth);
}

async function resolveUnitId(user: any, requested?: string | null) {
  const authorized = await getAuthorizedUnitIds(user);
  // Cán bộ đang trực chấm công hôm nay được làm việc trên đơn vị đã bàn giao.
  if (user.role === "STAFF") {
    const dutyUnitId = await getDutyUnitId(user.personId);
    if (dutyUnitId) return { error: null, unitId: dutyUnitId, authorized };
  }
  // Chấm công là toàn đơn vị: lãnh đạo bộ phận cũng mặc định về đơn vị gốc.
  let rootId: string | null = null;
  if (user.role === "DEPARTMENT_LEADER") {
    const root = await prisma.orgUnit.findFirst({ where: { parentId: null }, select: { id: true } });
    rootId = root?.id || null;
  }
  const unitId = requested || rootId || user.unitId || (authorized === "ALL" ? "" : authorized[0]);
  if (!unitId) return { error: "Chưa xác định đơn vị chấm công", unitId: null, authorized };
  if (rootId && unitId === rootId) return { error: null, unitId, authorized };
  if (authorized !== "ALL" && !authorized.includes(unitId)) {
    return { error: "Bạn không có quyền chấm công cho đơn vị này", unitId: null, authorized };
  }
  return { error: null, unitId, authorized };
}

async function getUnitScope(unitId: string) {
  const units = await prisma.orgUnit.findMany({ select: { id: true, parentId: true } });
  const current = units.find((unit) => unit.id === unitId);
  const ids = [unitId];
  const walk = (parentId: string) => {
    for (const unit of units) {
      if (unit.parentId === parentId && !ids.includes(unit.id)) {
        ids.push(unit.id);
        walk(unit.id);
      }
    }
  };
  walk(unitId);
  return { ids, isRoot: !!current && !current.parentId };
}

/** Đơn vị gốc của một đơn vị (đi lên theo parentId). */
async function getRootUnitId(unitId: string) {
  const units = await prisma.orgUnit.findMany({ select: { id: true, parentId: true } });
  let current = units.find((unit) => unit.id === unitId);
  if (!current) return unitId;
  while (current.parentId) {
    const parent = units.find((unit) => unit.id === current!.parentId);
    if (!parent) break;
    current = parent;
  }
  return current.id;
}

/** Đơn vị mà người dùng đang là người trực chấm công hôm nay (nếu có). */
async function getDutyUnitId(personId: string) {
  const today = new Date(`${todayInVietnam()}T00:00:00.000Z`);
  const yesterday = new Date(today.getTime() - 86400000);
  const handovers = await prisma.attendanceHandover.findMany({
    where: {
      OR: [
        { date: today, fromPersonId: personId },
        { date: yesterday, toPersonId: personId },
      ],
    },
    select: { unitId: true, date: true },
    orderBy: { updatedAt: "desc" },
  });
  // Ưu tiên bản ghi hôm nay; nếu chưa có thì lấy người được bàn giao từ hôm qua.
  const todayHandover = handovers.find((h) => h.date.getTime() === today.getTime());
  const unitId = todayHandover?.unitId || handovers[0]?.unitId || null;
  return unitId ? getRootUnitId(unitId) : null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);

    const { searchParams } = new URL(req.url);
    const todayVn = todayInVietnam();
    const month = Number(searchParams.get("month") || todayVn.slice(5, 7));
    const year = Number(searchParams.get("year") || todayVn.slice(0, 4));
    if (month < 1 || month > 12 || year < 2000 || year > 2100) {
      return jsonError("Tháng/năm không hợp lệ", 400);
    }

    const resolved = await resolveUnitId(user, searchParams.get("unitId"));
    if (!resolved.unitId) return jsonError(resolved.error || "Không xác định được đơn vị", 403);

    const selectedUnitId = resolved.unitId;
    const selectedScope = await getUnitScope(selectedUnitId);
    const rootUnitId = await getRootUnitId(selectedUnitId);
    const rootScope = await getUnitScope(rootUnitId);

    const [unit, people, sheets] = await Promise.all([
      prisma.orgUnit.findUnique({ where: { id: selectedUnitId }, select: { id: true, name: true, code: true } }),
      prisma.person.findMany({
        where: selectedScope.isRoot
          ? { status: "ACTIVE" }
          : {
              status: "ACTIVE",
              assignments: { some: { unitId: { in: selectedScope.ids } } },
            },
        select: {
          id: true,
          code: true,
          fullName: true,
          assignments: {
            where: { unitId: { in: selectedScope.ids } },
            select: { position: { select: { title: true } } },
          },
        },
        orderBy: { fullName: "asc" },
      }),
      prisma.attendanceSheet.findMany({
        where: { unitId: { in: rootScope.ids }, month, year },
        select: { id: true, unitId: true, status: true, updatedAt: true },
      }),
    ]);

    const excludedIds = await getAttendanceExcludedPersonIds(people.map((person) => person.id));
    const attendancePeople = people.filter((person) => !excludedIds.has(person.id));
    const attendancePersonIds = new Set(attendancePeople.map((person) => person.id));
    const sheetIds = sheets.map((sheet) => sheet.id);

    const [rawEntries, rawGrades, rawHandovers, leaves] = await Promise.all([
      sheetIds.length
        ? prisma.attendanceEntry.findMany({
            where: { sheetId: { in: sheetIds } },
            select: {
              id: true,
              sheetId: true,
              personId: true,
              date: true,
              symbol: true,
              note: true,
              updatedAt: true,
            },
          })
        : [],
      sheetIds.length
        ? prisma.attendanceGrade.findMany({
            where: { sheetId: { in: sheetIds } },
            select: { id: true, sheetId: true, personId: true, grade: true, reason: true, updatedAt: true },
          })
        : [],
      prisma.attendanceHandover.findMany({
        where: {
          unitId: { in: rootScope.ids },
          date: { gte: startOfMonth(year, month), lte: endOfMonth(year, month) },
        },
        orderBy: { date: "asc" },
      }),
      prisma.leaveRequest.findMany({
        where: {
          status: "APPROVED",
          personId: { in: attendancePeople.map((person) => person.id) },
          startDate: { lte: endOfMonth(year, month) },
          endDate: { gte: startOfMonth(year, month) },
        },
        select: { personId: true, type: true, startDate: true, endDate: true, reason: true },
        orderBy: { startDate: "asc" },
      }),
    ]);

    // Gộp dữ liệu từ mọi sheet trong cây đơn vị (dữ liệu cũ có thể nằm ở sheet bộ phận).
    const entryByKey = new Map<string, (typeof rawEntries)[number]>();
    for (const entry of rawEntries) {
      if (!attendancePersonIds.has(entry.personId)) continue;
      const key = `${entry.personId}|${isoDate(entry.date)}`;
      const current = entryByKey.get(key);
      if (!current || entry.updatedAt > current.updatedAt) entryByKey.set(key, entry);
    }
    const entries = Array.from(entryByKey.values());

    const gradeByPerson = new Map<string, (typeof rawGrades)[number]>();
    for (const grade of rawGrades) {
      if (!attendancePersonIds.has(grade.personId)) continue;
      const current = gradeByPerson.get(grade.personId);
      if (!current || grade.updatedAt > current.updatedAt) gradeByPerson.set(grade.personId, grade);
    }
    const grades = Array.from(gradeByPerson.values());

    // Gộp bàn giao từ các đơn vị con; cùng ngày thì lấy bản ghi cập nhật mới nhất.
    const handoverByDate = new Map<string, (typeof rawHandovers)[number]>();
    for (const handover of rawHandovers) {
      const key = isoDate(handover.date);
      const current = handoverByDate.get(key);
      if (!current || handover.updatedAt > current.updatedAt) handoverByDate.set(key, handover);
    }
    const handovers = Array.from(handoverByDate.values()).sort(
      (a, b) => a.date.getTime() - b.date.getTime(),
    );

    const sheet =
      sheets.find((item) => item.unitId === selectedUnitId) ||
      sheets.find((item) => item.unitId === rootUnitId) ||
      null;

    const isDuty = (await getDutyUnitId(user.personId)) === resolved.unitId;
    const isLeader = user.role === "UNIT_LEADER" || user.role === "DEPARTMENT_LEADER";
    const periodLocked = await isAttendancePeriodLocked(year, month);
    const sheetLocked = sheet?.status === "LOCKED";
    const locked = periodLocked || sheetLocked;
    const confirmations = sheet
      ? await prisma.attendanceConfirmation.findMany({
          where: { sheetId: sheet.id },
          select: { personId: true, status: true, note: true, confirmedAt: true },
        })
      : [];
    const myConfirmation = confirmations.find((c) => c.personId === user.personId) || null;
    return NextResponse.json({
      success: true,
      unit: unit || { id: resolved.unitId, name: "Đơn vị", code: "" },
      month,
      year,
      sheet,
      locked,
      sheetLocked,
      periodLocked,
      people: attendancePeople.map((p) => ({
        id: p.id,
        code: p.code,
        fullName: p.fullName,
        positionTitle: p.assignments[0]?.position?.title || "",
      })),
      entries: entries.map((e) => ({ ...e, date: isoDate(e.date) })),
      grades,
      confirmations,
      myConfirmation,
      handovers: handovers.map((h) => ({ ...h, date: isoDate(h.date) })),
      leaves: leaves.map((leave) => ({
        ...leave,
        startDate: isoDate(leave.startDate),
        endDate: isoDate(leave.endDate),
      })),
      canEdit: !locked && (isLeader || isDuty),
      canGrade: !locked && isLeader,
      canLock: isLeader && !periodLocked,
      canHandover: !locked && (isLeader || isDuty),
      isDuty,
    });
  } catch (error: any) {
    return jsonError("Lỗi khi tải bảng chấm công: " + error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    if (!user) return jsonError("Yêu cầu đăng nhập", 401);

    const body = await req.json();
    const action = String(body.action || "");

    const month = Number(body.month);
    const year = Number(body.year);
    if (month < 1 || month > 12 || year < 2000 || year > 2100) {
      return jsonError("Tháng/năm không hợp lệ", 400);
    }
    if (await isAttendancePeriodLocked(year, month)) {
      return jsonError(
        `Kỳ chấm công tháng ${month}/${year} đã khóa. Quản trị viên có thể mở lại trong Cấu hình hệ thống.`,
        423
      );
    }

    const resolved = await resolveUnitId(user, body.unitId);
    if (!resolved.unitId) return jsonError(resolved.error || "Không xác định được đơn vị", 403);
    // Bàn giao và sheet chấm công luôn lưu ở đơn vị gốc; bộ phận chỉ là bộ lọc người.
    const selectedUnitId = resolved.unitId;
    const sheetUnitId = await getRootUnitId(selectedUnitId);
    const unitId = action === "handover" ? sheetUnitId : selectedUnitId;
    const scope = await getUnitScope(unitId);

    const isLeader = user.role === "UNIT_LEADER" || user.role === "DEPARTMENT_LEADER";

    // Gói 1C: Cán bộ tự xác nhận / phản hồi thắc mắc bảng công tháng của chính mình
    if (action === "confirm") {
      if (!user.personId) return jsonError("Tài khoản chưa gắn hồ sơ cán bộ", 400);
      const status = String(body.status || "CONFIRMED").toUpperCase();
      if (status !== "CONFIRMED" && status !== "DISPUTED") {
        return jsonError("Trạng thái xác nhận không hợp lệ", 400);
      }
      const note = body.note ? String(body.note).trim().slice(0, 500) : null;
      if (status === "DISPUTED" && (!note || note.length < 3)) {
        return jsonError("Vui lòng nêu rõ nội dung thắc mắc chấm công", 400);
      }
      const confirmSheet = await prisma.attendanceSheet.upsert({
        where: { unitId_month_year: { unitId: sheetUnitId, month, year } },
        update: {},
        create: { unitId: sheetUnitId, month, year, createdById: user.personId },
      });
      const rec = await prisma.attendanceConfirmation.upsert({
        where: { sheetId_personId: { sheetId: confirmSheet.id, personId: user.personId } },
        update: { status, note, confirmedAt: new Date() },
        create: { sheetId: confirmSheet.id, personId: user.personId, status, note, confirmedAt: new Date() },
      });
      await recordAuditEvent({
        actorId: user.id,
        action: status === "CONFIRMED" ? "ATTENDANCE_CONFIRM" : "ATTENDANCE_DISPUTE",
        resourceType: "AttendanceSheet",
        resourceId: confirmSheet.id,
        newData: { month, year, status, note },
      });
      if (status === "DISPUTED") {
        const leaders = await prisma.account.findMany({
          where: {
            status: "ACTIVE",
            personId: { not: user.personId },
            roleGrants: { some: { validTo: null, role: { code: { in: ["UNIT_LEADER", "DEPARTMENT_LEADER"] } } } },
          },
          select: { personId: true },
          take: 10,
        });
        for (const l of leaders) {
          try {
            await createNotification({
              recipientId: l.personId,
              category: "task",
              type: "ATTENDANCE_DISPUTED",
              title: `Thắc mắc chấm công tháng ${month}/${year} từ ${user.fullName}`,
              content: `${user.fullName} phản hồi bảng công tháng ${month}/${year}: ${note}`,
              tag: "CHẤM CÔNG",
              tagType: "warning",
              entityType: "ATTENDANCE",
              entityId: confirmSheet.id,
              actionUrl: "/attendance",
              actionLabel: "Kiểm tra bảng công",
              idempotencyKey: `ATT_DISPUTE_${confirmSheet.id}_${user.personId}_${rec.updatedAt.getTime()}`,
            });
          } catch {}
        }
      }
      return NextResponse.json({
        success: true,
        confirmation: rec,
        message:
          status === "CONFIRMED"
            ? `Đã xác nhận bảng chấm công tháng ${month}/${year}`
            : "Đã gửi phản hồi sai sót chấm công tới lãnh đạo",
      });
    }

    // Gói 1C: Khóa / Mở khóa bảng chấm công từng tháng (chỉ Lãnh đạo, có kiểm toán đầy đủ)
    if (action === "lock_sheet" || action === "unlock_sheet") {
      if (!isLeader) return jsonError("Chỉ lãnh đạo mới được khóa hoặc mở khóa bảng chấm công", 403);
      const nextStatus = action === "lock_sheet" ? "LOCKED" : "OPEN";
      const updatedSheet = await prisma.attendanceSheet.upsert({
        where: { unitId_month_year: { unitId: sheetUnitId, month, year } },
        update: { status: nextStatus },
        create: { unitId: sheetUnitId, month, year, status: nextStatus, createdById: user.personId },
      });
      await recordAuditEvent({
        actorId: user.id,
        action: action === "lock_sheet" ? "ATTENDANCE_SHEET_LOCK" : "ATTENDANCE_SHEET_UNLOCK",
        resourceType: "AttendanceSheet",
        resourceId: updatedSheet.id,
        newData: { month, year, status: nextStatus, by: user.fullName },
      });
      return NextResponse.json({
        success: true,
        sheet: updatedSheet,
        message:
          nextStatus === "LOCKED"
            ? `Đã khóa bảng chấm công tháng ${month}/${year}`
            : `Đã mở khóa bảng chấm công tháng ${month}/${year}`,
      });
    }

    // Sửa ký hiệu chấm công & bàn giao: chỉ lãnh đạo/trưởng bộ phận hoặc người đang trực hôm nay.
    // Xếp loại A/B/C: chỉ lãnh đạo/trưởng bộ phận (chống cán bộ tự xếp loại / leo thang quyền).
    const isDuty = (await getDutyUnitId(user.personId)) === sheetUnitId;
    if (!isLeader && !isDuty) {
      return jsonError("Chỉ lãnh đạo/trưởng bộ phận hoặc người đang trực hôm nay được thao tác chấm công", 403);
    }
    if (action === "grade" && !isLeader) {
      return jsonError("Chỉ lãnh đạo hoặc trưởng bộ phận mới được xếp loại chấm công A/B/C", 403);
    }

    const sheet = await prisma.attendanceSheet.upsert({
      where: { unitId_month_year: { unitId: sheetUnitId, month, year } },
      update: {},
      create: { unitId: sheetUnitId, month, year, createdById: user.personId },
    });
    if (sheet.status === "LOCKED") {
      return jsonError(`Bảng chấm công tháng ${month}/${year} đã được khóa. Lãnh đạo cần mở khóa trước khi chỉnh sửa.`, 423);
    }

    if (["mark_all", "copy_day", "apply_leaves", "clear_day"].includes(action)) {
      const dateStr = String(body.date || "");
      const date = new Date(`${dateStr}T00:00:00.000Z`);
      if (Number.isNaN(date.getTime())) return jsonError("Ngày không hợp lệ", 400);

      const peopleRows = await prisma.person.findMany({
        where: scope.isRoot
          ? { status: "ACTIVE" }
          : { status: "ACTIVE", assignments: { some: { unitId: { in: scope.ids } } } },
        select: { id: true },
      });
      const excludedIds = await getAttendanceExcludedPersonIds(peopleRows.map((person) => person.id));
      const personIds = peopleRows.map((person) => person.id).filter((id) => !excludedIds.has(id));

      if (action === "clear_day") {
        const result = await prisma.attendanceEntry.deleteMany({
          where: { sheetId: sheet.id, date, personId: { in: personIds } },
        });
        await recordAuditEvent({
          actorId: user.id,
          action: "ATTENDANCE_BULK_CLEAR_DAY",
          resourceType: "AttendanceSheet",
          resourceId: sheet.id,
          newData: { date: dateStr, unitId: sheetUnitId, month, year, count: result.count },
        });
        return NextResponse.json({ success: true, count: result.count });
      }

      if (action === "mark_all") {
        const symbol = String(body.symbol || "X");
        if (!SYMBOLS.has(symbol)) return jsonError("Ký hiệu chấm công không hợp lệ", 400);
        const existing = await prisma.attendanceEntry.findMany({
          where: { sheetId: sheet.id, date, personId: { in: personIds } },
          select: { personId: true },
        });
        const existingIds = new Set(existing.map((entry) => entry.personId));
        const targets = personIds.filter((personId) => !existingIds.has(personId));
        if (targets.length) {
          await prisma.attendanceEntry.createMany({
            data: targets.map((personId) => ({
              sheetId: sheet.id,
              personId,
              date,
              symbol,
              markedById: user.personId,
            })),
            skipDuplicates: true,
          });
        }
        await recordAuditEvent({
          actorId: user.id,
          action: "ATTENDANCE_BULK_MARK_ALL",
          resourceType: "AttendanceSheet",
          resourceId: sheet.id,
          newData: { date: dateStr, symbol, unitId: sheetUnitId, month, year, count: targets.length, skipped: existingIds.size },
        });
        return NextResponse.json({ success: true, count: targets.length, skipped: existingIds.size });
      }

      if (action === "copy_day") {
        const fromDate = new Date(date.getTime() - 86400000);
        const [source, existing] = await Promise.all([
          prisma.attendanceEntry.findMany({
            where: { sheetId: sheet.id, date: fromDate, personId: { in: personIds } },
            select: { personId: true, symbol: true, note: true },
          }),
          prisma.attendanceEntry.findMany({
            where: { sheetId: sheet.id, date, personId: { in: personIds } },
            select: { personId: true },
          }),
        ]);
        const existingIds = new Set(existing.map((entry) => entry.personId));
        const targets = source.filter((entry) => !existingIds.has(entry.personId));
        if (targets.length) {
          await prisma.attendanceEntry.createMany({
            data: targets.map((entry) => ({
              sheetId: sheet.id,
              personId: entry.personId,
              date,
              symbol: entry.symbol,
              note: entry.note,
              markedById: user.personId,
            })),
            skipDuplicates: true,
          });
        }
        await recordAuditEvent({
          actorId: user.id,
          action: "ATTENDANCE_BULK_COPY_DAY",
          resourceType: "AttendanceSheet",
          resourceId: sheet.id,
          newData: { date: dateStr, fromDate: isoDate(fromDate), unitId: sheetUnitId, month, year, count: targets.length, skipped: existingIds.size },
        });
        return NextResponse.json({ success: true, count: targets.length, skipped: existingIds.size });
      }

      if (action === "apply_leaves") {
        const leaves = await prisma.leaveRequest.findMany({
          where: {
            status: "APPROVED",
            personId: { in: personIds },
            startDate: { lte: date },
            endDate: { gte: date },
          },
          select: { personId: true, type: true },
        });
        const symbolByType: Record<string, string> = {
          NGHI_PHEP: "P",
          NGHI_BU: "P",
          CONG_TAC: "CT",
          NGHI_CUOI_TUAN: "OFF",
        };
        await prisma.$transaction(
          leaves.map((leave) =>
            prisma.attendanceEntry.upsert({
              where: { sheetId_personId_date: { sheetId: sheet.id, personId: leave.personId, date } },
              update: { symbol: symbolByType[leave.type] || "P", markedById: user.personId },
              create: {
                sheetId: sheet.id,
                personId: leave.personId,
                date,
                symbol: symbolByType[leave.type] || "P",
                markedById: user.personId,
              },
            }),
          ),
        );
        await recordAuditEvent({
          actorId: user.id,
          action: "ATTENDANCE_BULK_APPLY_LEAVES",
          resourceType: "AttendanceSheet",
          resourceId: sheet.id,
          newData: { date: dateStr, unitId: sheetUnitId, month, year, count: leaves.length },
        });
        return NextResponse.json({ success: true, count: leaves.length });
      }
    }

    if (action === "paint" || action === "range_fill") {
      const peopleRows = await prisma.person.findMany({
        where: scope.isRoot
          ? { status: "ACTIVE" }
          : { status: "ACTIVE", assignments: { some: { unitId: { in: scope.ids } } } },
        select: { id: true },
      });
      const excludedIds = await getAttendanceExcludedPersonIds(peopleRows.map((person) => person.id));
      const allowedIds = new Set(peopleRows.map((person) => person.id).filter((id) => !excludedIds.has(id)));

      if (action === "paint") {
        const rawCells: any[] = Array.isArray(body.cells) ? body.cells : [];
        if (!rawCells.length) return jsonError("Không có ô cần cập nhật", 400);
        if (rawCells.length > 2000) return jsonError("Một lần chỉ cập nhật tối đa 2000 ô", 400);

        const deletes: Array<{ personId: string; date: Date }> = [];
        const upserts: Array<{ personId: string; date: Date; symbol: string }> = [];
        for (const cell of rawCells) {
          const personId = String(cell?.personId || "");
          const date = new Date(`${String(cell?.date || "")}T00:00:00.000Z`);
          const rawSymbol = cell?.symbol;
          const symbol = rawSymbol === null || rawSymbol === undefined || rawSymbol === "" ? null : String(rawSymbol);
          if (!allowedIds.has(personId) || Number.isNaN(date.getTime())) continue;
          if (symbol !== null && !SYMBOLS.has(symbol)) continue;
          if (symbol === null) deletes.push({ personId, date });
          else upserts.push({ personId, date, symbol });
        }

        if (deletes.length) {
          await prisma.attendanceEntry.deleteMany({ where: { sheetId: sheet.id, OR: deletes } });
        }
        for (let index = 0; index < upserts.length; index += 100) {
          const chunk = upserts.slice(index, index + 100);
          await prisma.$transaction(
            chunk.map((cell) =>
              prisma.attendanceEntry.upsert({
                where: { sheetId_personId_date: { sheetId: sheet.id, personId: cell.personId, date: cell.date } },
                update: { symbol: cell.symbol, markedById: user.personId },
                create: {
                  sheetId: sheet.id,
                  personId: cell.personId,
                  date: cell.date,
                  symbol: cell.symbol,
                  markedById: user.personId,
                },
              }),
            ),
          );
        }
        await recordAuditEvent({
          actorId: user.id,
          action: "ATTENDANCE_BULK_PAINT",
          resourceType: "AttendanceSheet",
          resourceId: sheet.id,
          newData: { unitId: sheetUnitId, month, year, upserts: upserts.length, deletes: deletes.length },
        });
        return NextResponse.json({ success: true, count: upserts.length + deletes.length });
      }

      const from = new Date(`${String(body.fromDate || "")}T00:00:00.000Z`);
      const to = new Date(`${String(body.toDate || "")}T00:00:00.000Z`);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
        return jsonError("Khoảng ngày không hợp lệ", 400);
      }
      const dayCount = Math.floor((to.getTime() - from.getTime()) / 86400000) + 1;
      if (dayCount > 62) return jsonError("Một lần chỉ điền tối đa 62 ngày", 400);

      const rawSymbol = body.symbol;
      const symbol = rawSymbol === null || rawSymbol === undefined || rawSymbol === "" ? null : String(rawSymbol);
      if (symbol !== null && !SYMBOLS.has(symbol)) return jsonError("Ký hiệu chấm công không hợp lệ", 400);

      const personIds = Array.from(allowedIds);
      const dates = Array.from({ length: dayCount }, (_, index) => new Date(from.getTime() + index * 86400000));

      if (symbol === null) {
        const result = await prisma.attendanceEntry.deleteMany({
          where: { sheetId: sheet.id, personId: { in: personIds }, date: { in: dates } },
        });
        await recordAuditEvent({
          actorId: user.id,
          action: "ATTENDANCE_BULK_RANGE_FILL",
          resourceType: "AttendanceSheet",
          resourceId: sheet.id,
          newData: { fromDate: isoDate(from), toDate: isoDate(to), symbol: null, unitId: sheetUnitId, month, year, count: result.count },
        });
        return NextResponse.json({ success: true, count: result.count });
      }

      let targets = personIds;
      if (Array.isArray(body.personIds) && body.personIds.length) {
        const requested = new Set(body.personIds.map((id: any) => String(id)));
        targets = personIds.filter((id) => requested.has(id));
      }

      if (body.onlyBlank !== false) {
        const existing = await prisma.attendanceEntry.findMany({
          where: { sheetId: sheet.id, personId: { in: targets }, date: { in: dates } },
          select: { personId: true, date: true },
        });
        const existingKeys = new Set(existing.map((entry) => `${entry.personId}|${isoDate(entry.date)}`));
        const data = [];
        for (const personId of targets) {
          for (const date of dates) {
            if (existingKeys.has(`${personId}|${isoDate(date)}`)) continue;
            data.push({ sheetId: sheet.id, personId, date, symbol, markedById: user.personId });
          }
        }
        if (data.length) await prisma.attendanceEntry.createMany({ data, skipDuplicates: true });
        await recordAuditEvent({
          actorId: user.id,
          action: "ATTENDANCE_BULK_RANGE_FILL",
          resourceType: "AttendanceSheet",
          resourceId: sheet.id,
          newData: { fromDate: isoDate(from), toDate: isoDate(to), symbol, onlyBlank: true, unitId: sheetUnitId, month, year, count: data.length },
        });
        return NextResponse.json({ success: true, count: data.length });
      }

      const data: Array<{ personId: string; date: Date }> = [];
      for (const personId of targets) {
        for (const date of dates) data.push({ personId, date });
      }
      for (let index = 0; index < data.length; index += 100) {
        const chunk = data.slice(index, index + 100);
        await prisma.$transaction(
          chunk.map((cell) =>
            prisma.attendanceEntry.upsert({
              where: { sheetId_personId_date: { sheetId: sheet.id, personId: cell.personId, date: cell.date } },
              update: { symbol, markedById: user.personId },
              create: { sheetId: sheet.id, personId: cell.personId, date: cell.date, symbol, markedById: user.personId },
            }),
          ),
        );
      }
      await recordAuditEvent({
        actorId: user.id,
        action: "ATTENDANCE_BULK_RANGE_FILL",
        resourceType: "AttendanceSheet",
        resourceId: sheet.id,
        newData: { fromDate: isoDate(from), toDate: isoDate(to), symbol, onlyBlank: false, unitId: sheetUnitId, month, year, count: data.length },
      });
      return NextResponse.json({ success: true, count: data.length });
    }

    if (action === "mark") {
      const personId = String(body.personId || "");
      const dateStr = String(body.date || "");
      const symbol = String(body.symbol || "");
      if (!personId || !dateStr) return jsonError("Thiếu cán bộ hoặc ngày chấm công", 400);
      if (symbol && !SYMBOLS.has(symbol)) return jsonError("Ký hiệu chấm công không hợp lệ", 400);

      const person = await prisma.person.findFirst({
        where: scope.isRoot
          ? { id: personId, status: "ACTIVE" }
          : { id: personId, status: "ACTIVE", assignments: { some: { unitId: { in: scope.ids } } } },
        select: { id: true },
      });
      if (!person) return jsonError("Cán bộ không thuộc đơn vị chấm công", 403);

      const date = new Date(`${dateStr}T00:00:00.000Z`);
      if (Number.isNaN(date.getTime())) return jsonError("Ngày không hợp lệ", 400);
      if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month) {
        return jsonError("Ngày chấm công phải nằm trong tháng/năm đang chọn", 400);
      }

      if (!symbol) {
        await prisma.attendanceEntry.deleteMany({
          where: { sheetId: sheet.id, personId, date },
        });
        await recordAuditEvent({
          actorId: user.id,
          action: "ATTENDANCE_MARK_CLEAR",
          resourceType: "AttendanceSheet",
          resourceId: sheet.id,
          newData: { personId, date: dateStr, month, year },
        });
        return NextResponse.json({ success: true, deleted: true });
      }

      const entry = await prisma.attendanceEntry.upsert({
        where: { sheetId_personId_date: { sheetId: sheet.id, personId, date } },
        update: { symbol, note: body.note ? String(body.note) : null, markedById: user.personId },
        create: {
          sheetId: sheet.id,
          personId,
          date,
          symbol,
          note: body.note ? String(body.note) : null,
          markedById: user.personId,
        },
      });
      await recordAuditEvent({
        actorId: user.id,
        action: "ATTENDANCE_MARK",
        resourceType: "AttendanceSheet",
        resourceId: sheet.id,
        newData: { personId, date: dateStr, symbol, month, year },
      });
      return NextResponse.json({ success: true, entry: { ...entry, date: isoDate(entry.date) } });
    }

    if (action === "grade") {
      const personId = String(body.personId || "");
      const grade = String(body.grade || "");
      if (!personId || !["A", "B", "C", ""].includes(grade)) {
        return jsonError("Xếp loại không hợp lệ", 400);
      }
      if (personId === user.personId) {
        return jsonError("Không thể tự xếp loại chấm công cho chính mình", 403);
      }
      const person = await prisma.person.findFirst({
        where: scope.isRoot
          ? { id: personId, status: "ACTIVE" }
          : { id: personId, status: "ACTIVE", assignments: { some: { unitId: { in: scope.ids } } } },
        select: { id: true },
      });
      if (!person) return jsonError("Cán bộ không thuộc đơn vị chấm công", 403);
      if (!grade) {
        await prisma.attendanceGrade.deleteMany({ where: { sheetId: sheet.id, personId } });
        await recordAuditEvent({
          actorId: user.id,
          action: "ATTENDANCE_GRADE_CLEAR",
          resourceType: "AttendanceSheet",
          resourceId: sheet.id,
          newData: { personId, month, year },
        });
        return NextResponse.json({ success: true, deleted: true });
      }
      const row = await prisma.attendanceGrade.upsert({
        where: { sheetId_personId: { sheetId: sheet.id, personId } },
        update: { grade, reason: body.reason ? String(body.reason) : null, updatedById: user.personId },
        create: {
          sheetId: sheet.id,
          personId,
          grade,
          reason: body.reason ? String(body.reason) : null,
          updatedById: user.personId,
        },
      });
      await recordAuditEvent({
        actorId: user.id,
        action: "ATTENDANCE_GRADE",
        resourceType: "AttendanceSheet",
        resourceId: sheet.id,
        newData: { personId, grade, reason: body.reason ? String(body.reason) : null, month, year },
      });
      return NextResponse.json({ success: true, grade: row });
    }

    if (action === "handover") {
      const dateStr = String(body.date || "");
      const fromPersonId = String(body.fromPersonId || "");
      const toPersonId = String(body.toPersonId || "");
      if (!dateStr || !fromPersonId || !toPersonId) {
        return jsonError("Thiếu ngày hoặc người bàn giao/nhận bàn giao", 400);
      }
      if (!isLeader) {
        const todayStr = todayInVietnam();
        if (dateStr !== todayStr) {
          return jsonError("Người đang trực chỉ được bàn giao ca cho ngày hôm nay", 403);
        }
        if (fromPersonId !== user.personId) {
          return jsonError("Người đang trực chỉ được bàn giao từ chính mình sang người kế tiếp", 403);
        }
      }
      const date = new Date(`${dateStr}T00:00:00.000Z`);
      if (Number.isNaN(date.getTime())) return jsonError("Ngày không hợp lệ", 400);

      const people = await prisma.person.findMany({
        where: scope.isRoot
          ? { id: { in: [fromPersonId, toPersonId] }, status: "ACTIVE" }
          : { id: { in: [fromPersonId, toPersonId] }, status: "ACTIVE", assignments: { some: { unitId: { in: scope.ids } } } },
        select: { id: true, fullName: true },
      });
      if (people.length !== 2) return jsonError("Người bàn giao/nhận không thuộc đơn vị", 403);
      const nameById = new Map(people.map((person) => [person.id, person.fullName]));
      const displayDate = dateStr.split("-").reverse().join("/");

      const row = await prisma.attendanceHandover.upsert({
        where: { unitId_date: { unitId, date } },
        update: {
          fromPersonId,
          toPersonId,
          note: body.note ? String(body.note) : null,
          createdById: user.personId,
        },
        create: {
          unitId,
          date,
          fromPersonId,
          toPersonId,
          note: body.note ? String(body.note) : null,
          createdById: user.personId,
        },
      });
      await recordAuditEvent({
        actorId: user.id,
        action: "ATTENDANCE_HANDOVER",
        resourceType: "AttendanceHandover",
        resourceId: row.id,
        newData: { unitId, date: dateStr, fromPersonId, toPersonId, note: body.note ? String(body.note) : null },
      });

      if (toPersonId !== user.personId) {
        const noteText = body.note ? ` Ghi chú: ${String(body.note).slice(0, 200)}` : "";
        await createNotification({
          recipientId: toPersonId,
          category: "system",
          type: "ATTENDANCE_HANDOVER_ASSIGNED",
          title: "Bạn được phân công trực chấm công",
          content: `${user.fullName || "Đồng nghiệp"} đã bàn giao trực chấm công ngày ${displayDate} cho bạn.${noteText}`,
          tag: "CHẤM CÔNG",
          tagType: "primary",
          entityType: "ATTENDANCE",
          entityId: row.id,
          actionUrl: "/attendance",
          actionLabel: "Mở chấm công",
          idempotencyKey: `attendance-handover:${unitId}:${dateStr}:${toPersonId}`,
        });
      }

      if (fromPersonId !== user.personId && fromPersonId !== toPersonId) {
        await createNotification({
          recipientId: fromPersonId,
          category: "system",
          type: "ATTENDANCE_HANDOVER_ASSIGNED",
          title: "Bạn được ghi nhận trực chấm công",
          content: `${user.fullName || "Đồng nghiệp"} đã ghi nhận bạn trực chấm công ngày ${displayDate} và bàn giao cho ${nameById.get(toPersonId) || "đồng nghiệp"}.`,
          tag: "CHẤM CÔNG",
          tagType: "primary",
          entityType: "ATTENDANCE",
          entityId: row.id,
          actionUrl: "/attendance",
          actionLabel: "Mở chấm công",
          idempotencyKey: `attendance-handover-from:${unitId}:${dateStr}:${fromPersonId}:${toPersonId}`,
        });
      }

      return NextResponse.json({ success: true, handover: { ...row, date: isoDate(row.date) } });
    }

    return jsonError("Thao tác không hợp lệ", 400);
  } catch (error: any) {
    return jsonError("Lỗi khi lưu chấm công: " + error.message, 500);
  }
}
