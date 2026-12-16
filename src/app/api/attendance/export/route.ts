import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/server/db";
import { authenticateRequest } from "@/server/auth";
import { getAuthorizedUnitIds, jsonError } from "@/server/guard";
import { getAttendanceExcludedPersonIds } from "@/server/attendance-scope";
import { todayInVietnam } from "@/server/work-dates";

export const maxDuration = 60;

function isoDate(value: Date | string) {
  return new Date(value).toISOString().slice(0, 10);
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function dayLabel(year: number, month: number, day: number) {
  const d = new Date(year, month - 1, day);
  return ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][d.getDay()];
}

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
  const todayHandover = handovers.find((h) => h.date.getTime() === today.getTime());
  const unitId = todayHandover?.unitId || handovers[0]?.unitId || null;
  return unitId ? getRootUnitId(unitId) : null;
}

async function resolveUnitId(user: any, requested?: string | null) {
  const authorized = await getAuthorizedUnitIds(user);
  if (user.role === "STAFF") {
    const dutyUnitId = await getDutyUnitId(user.personId);
    if (dutyUnitId) return dutyUnitId;
  }
  let rootId: string | null = null;
  if (user.role === "DEPARTMENT_LEADER") {
    const root = await prisma.orgUnit.findFirst({ where: { parentId: null }, select: { id: true } });
    rootId = root?.id || null;
  }
  const unitId = requested || rootId || user.unitId || (authorized === "ALL" ? "" : authorized[0]);
  if (!unitId) return null;
  if (rootId && unitId === rootId) return unitId;
  if (authorized !== "ALL" && !authorized.includes(unitId)) return null;
  return unitId;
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

    const unitId = await resolveUnitId(user, searchParams.get("unitId"));
    if (!unitId) return jsonError("Không xác định được đơn vị hoặc không có quyền", 403);

    const scope = await getUnitScope(unitId);
    const rootUnitId = await getRootUnitId(unitId);
    const rootScope = await getUnitScope(rootUnitId);
    const [unit, peopleRaw, sheets] = await Promise.all([
      prisma.orgUnit.findUnique({ where: { id: unitId }, select: { name: true } }),
      prisma.person.findMany({
        where: scope.isRoot
          ? { status: "ACTIVE" }
          : { status: "ACTIVE", assignments: { some: { unitId: { in: scope.ids } } } },
        select: {
          id: true,
          code: true,
          fullName: true,
          assignments: {
            where: { unitId: { in: scope.ids } },
            select: { position: { select: { title: true } } },
          },
        },
        orderBy: { fullName: "asc" },
      }),
      prisma.attendanceSheet.findMany({
        where: { unitId: { in: rootScope.ids }, month, year },
        select: { id: true },
      }),
    ]);

    const excludedIds = await getAttendanceExcludedPersonIds(peopleRaw.map((person) => person.id));
    const isLeader = (person: (typeof peopleRaw)[number]) =>
      person.assignments.some((assignment) => /lãnh đạo|trưởng|phó/i.test(assignment.position?.title || ""));
    const people = peopleRaw
      .filter((person) => !excludedIds.has(person.id))
      .sort((a, b) => {
        if (isLeader(a) !== isLeader(b)) return isLeader(a) ? -1 : 1;
        return a.fullName.localeCompare(b.fullName, "vi");
      });

    const sheetIds = sheets.map((s) => s.id);
    const [rawEntries, rawGrades] = sheetIds.length
      ? await Promise.all([
          prisma.attendanceEntry.findMany({
            where: { sheetId: { in: sheetIds } },
            select: { personId: true, date: true, symbol: true, updatedAt: true },
          }),
          prisma.attendanceGrade.findMany({
            where: { sheetId: { in: sheetIds } },
            select: { personId: true, grade: true, reason: true, updatedAt: true },
          }),
        ])
      : [[], []];

    const entryLatest = new Map<string, (typeof rawEntries)[number]>();
    for (const entry of rawEntries) {
      const k = `${entry.personId}|${isoDate(entry.date)}`;
      const cur = entryLatest.get(k);
      if (!cur || entry.updatedAt > cur.updatedAt) entryLatest.set(k, entry);
    }
    const entryMap = new Map(Array.from(entryLatest.entries()).map(([k, v]) => [k, v.symbol]));

    const gradeMap = new Map<string, (typeof rawGrades)[number]>();
    for (const grade of rawGrades) {
      const cur = gradeMap.get(grade.personId);
      if (!cur || grade.updatedAt > cur.updatedAt) gradeMap.set(grade.personId, grade);
    }

    const days = daysInMonth(year, month);
    const lastCol = 5 + days;
    const wb = new ExcelJS.Workbook();
    wb.creator = "Hải quan Tà Lùng";
    const ws = wb.addWorksheet("Cham cong", {
      views: [{ state: "frozen", xSplit: 2, ySplit: 4 }],
    });

    ws.mergeCells(1, 1, 1, lastCol);
    ws.getCell(1, 1).value = `BẢNG CHẤM CÔNG THÁNG ${month}/${year}`;
    ws.getCell(1, 1).font = { bold: true, size: 15, color: { argb: "FF111827" } };
    ws.getCell(1, 1).alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(1).height = 26;

    ws.mergeCells(2, 1, 2, lastCol);
    ws.getCell(2, 1).value = unit?.name || "Đơn vị";
    ws.getCell(2, 1).font = { bold: true, size: 11, color: { argb: "FF1B3461" } };
    ws.getCell(2, 1).alignment = { horizontal: "center", vertical: "middle" };

    const headerFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1B3461" } } as const;
    const weekendFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF8DC" } } as const;
    const thin = { style: "thin", color: { argb: "FFE5E7EB" } } as const;

    ws.getCell(3, 1).value = "STT";
    ws.mergeCells(3, 1, 4, 1);
    ws.getCell(3, 2).value = "Họ và tên";
    ws.mergeCells(3, 2, 4, 2);
    for (let day = 1; day <= days; day++) {
      const col = 2 + day;
      ws.getCell(3, col).value = dayLabel(year, month, day);
      ws.getCell(4, col).value = day;
      const weekend = ["CN", "T7"].includes(dayLabel(year, month, day));
      for (const row of [3, 4]) {
        const cell = ws.getCell(row, col);
        cell.fill = weekend ? weekendFill : headerFill;
        cell.font = { bold: true, color: { argb: weekend ? "FF6B4E00" : "FFFFFFFF" }, size: 9 };
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      }
    }
    const totalCol = 3 + days;
    const gradeCol = 4 + days;
    const reasonCol = 5 + days;
    ws.getCell(3, totalCol).value = "TS công";
    ws.mergeCells(3, totalCol, 4, totalCol);
    ws.getCell(3, gradeCol).value = "Xếp loại";
    ws.mergeCells(3, gradeCol, 4, gradeCol);
    ws.getCell(3, reasonCol).value = "Lý do";
    ws.mergeCells(3, reasonCol, 4, reasonCol);
    for (const col of [1, 2, totalCol, gradeCol, reasonCol]) {
      for (const row of [3, 4]) {
        const cell = ws.getCell(row, col);
        cell.fill = headerFill;
        cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      }
    }

    ws.columns = [
      { width: 5 },
      { width: 28 },
      ...Array.from({ length: days }, () => ({ width: 4.2 })),
      { width: 8 },
      { width: 8 },
      { width: 28 },
    ];

    people.forEach((person, index) => {
      const rowIndex = 5 + index;
      let total = 0;
      ws.getCell(rowIndex, 1).value = index + 1;
      ws.getCell(rowIndex, 2).value = person.fullName;
      for (let day = 1; day <= days; day++) {
        const col = 2 + day;
        const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const symbol = entryMap.get(`${person.id}|${date}`) || "";
        ws.getCell(rowIndex, col).value = symbol;
        if (symbol === "X") total += 1;
        if (symbol === "1/2") total += 0.5;
        const cell = ws.getCell(rowIndex, col);
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = { top: thin, left: thin, bottom: thin, right: thin };
        if (symbol === "X") cell.font = { bold: true, color: { argb: "FF0E7A4D" } };
        else if (symbol === "P" || symbol === "CT") cell.font = { bold: true, color: { argb: "FF1B3461" } };
        else if (symbol === "KP") cell.font = { bold: true, color: { argb: "FFC62222" } };
        if (["CN", "T7"].includes(dayLabel(year, month, day))) cell.fill = weekendFill;
      }
      ws.getCell(rowIndex, totalCol).value = total;
      ws.getCell(rowIndex, totalCol).font = { bold: true };
      ws.getCell(rowIndex, totalCol).alignment = { horizontal: "center" };
      const grade = gradeMap.get(person.id);
      const gradeCell = ws.getCell(rowIndex, gradeCol);
      gradeCell.value = grade?.grade || "";
      gradeCell.alignment = { horizontal: "center", vertical: "middle" };
      gradeCell.font = { bold: true };
      if (grade?.grade === "A") {
        gradeCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE6F6EE" } };
        gradeCell.font = { bold: true, color: { argb: "FF0E7A4D" } };
      } else if (grade?.grade === "B") {
        gradeCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF4D6" } };
        gradeCell.font = { bold: true, color: { argb: "FF8A5A00" } };
      } else if (grade?.grade === "C") {
        gradeCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFDE7E7" } };
        gradeCell.font = { bold: true, color: { argb: "FFC62222" } };
      }
      ws.getCell(rowIndex, reasonCol).value = grade?.reason || "";
      ws.getCell(rowIndex, reasonCol).alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      for (const col of [1, 2, totalCol, gradeCol, reasonCol]) {
        const cell = ws.getCell(rowIndex, col);
        cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      }
      ws.getRow(rowIndex).height = 20;
    });

    const summaryRow = 5 + people.length;
    ws.getCell(summaryRow, 1).value = "";
    ws.getCell(summaryRow, 2).value = `Tổng cộng: ${people.length} cán bộ`;
    let grandTotal = 0;
    for (let day = 1; day <= days; day++) {
      const col = 2 + day;
      const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      let dayTotal = 0;
      for (const person of people) {
        const symbol = entryMap.get(`${person.id}|${date}`) || "";
        if (symbol === "X") dayTotal += 1;
        else if (symbol === "1/2") dayTotal += 0.5;
      }
      grandTotal += dayTotal;
      ws.getCell(summaryRow, col).value = dayTotal || "";
    }
    ws.getCell(summaryRow, totalCol).value = grandTotal;
    for (let col = 1; col <= lastCol; col++) {
      const cell = ws.getCell(summaryRow, col);
      cell.font = { bold: true, color: { argb: "FF1B3461" } };
      cell.alignment = { horizontal: col === 2 ? "left" : "center", vertical: "middle" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
      cell.border = { top: { style: "double", color: { argb: "FF1B3461" } }, left: thin, bottom: thin, right: thin };
    }

    ws.pageSetup = {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
      printTitlesRow: "3:4",
    };
    ws.headerFooter.oddFooter = "&LChấm công tháng " + month + "/" + year + "&C&RTrang &P/&N";

    const buffer = await wb.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="cham-cong-${month}-${year}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: any) {
    return jsonError("Lỗi khi xuất Excel chấm công: " + error.message, 500);
  }
}
