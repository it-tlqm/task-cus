import ExcelJS from "exceljs";
import { formatVnDate } from "@/lib/datetime";

const LEAVE_TYPE_LABEL: Record<string, string> = {
  NGHI_PHEP: "Nghỉ phép",
  NGHI_BU: "Nghỉ bù",
  CONG_TAC: "Công tác",
  NGHI_CUOI_TUAN: "Nghỉ cuối tuần",
};

export interface ScheduleTaskRow {
  title: string;
  ownerName: string;
  deadline: Date | string | null;
  status: string;
}

export interface ScheduleLeaveRow {
  personName: string;
  type: string;
  startDate: Date | string;
  endDate: Date | string;
  reason: string;
}

export interface ScheduleSheetOptions {
  periodTitle: string;
  unitName: string;
  departmentName?: string;
  tasks: ScheduleTaskRow[];
  leaves: ScheduleLeaveRow[];
}

const FONT = { name: "Times New Roman", size: 11 } as const;
const BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FF94A3B8" } },
  left: { style: "thin", color: { argb: "FF94A3B8" } },
  bottom: { style: "thin", color: { argb: "FF94A3B8" } },
  right: { style: "thin", color: { argb: "FF94A3B8" } },
};

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { ...FONT, bold: true };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF7" } };
    cell.border = BORDER;
  });
}

function styleBodyRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { ...FONT };
    cell.alignment = { vertical: "top", wrapText: true };
    cell.border = BORDER;
  });
}

function sectionTitle(sheet: ExcelJS.Worksheet, text: string) {
  const row = sheet.addRow([text]);
  sheet.mergeCells(`A${row.number}:F${row.number}`);
  const cell = sheet.getCell(`A${row.number}`);
  cell.font = { ...FONT, bold: true, size: 12 };
  cell.alignment = { vertical: "middle" };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
  row.height = 22;
  return row;
}

/**
 * Thêm sheet "Lịch công tác" vào workbook báo cáo:
 * việc đến hạn trong kỳ + nghỉ phép đã duyệt.
 */
export function appendScheduleSheet(workbook: ExcelJS.Workbook, options: ScheduleSheetOptions) {
  const sheet = workbook.addWorksheet("Lịch công tác", {
    pageSetup: {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
    views: [{ showGridLines: true }],
  });

  sheet.columns = [
    { width: 6 },
    { width: 16 },
    { width: 26 },
    { width: 34 },
    { width: 18 },
    { width: 30 },
  ];

  const titleRow = sheet.addRow(["LỊCH CÔNG TÁC TRONG KỲ"]);
  sheet.mergeCells(`A${titleRow.number}:F${titleRow.number}`);
  titleRow.height = 28;
  const titleCell = sheet.getCell(`A${titleRow.number}`);
  titleCell.font = { ...FONT, bold: true, size: 15, color: { argb: "FF001D36" } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };

  const infoRow = sheet.addRow([
    `Đơn vị: ${options.unitName}${options.departmentName ? ` — ${options.departmentName}` : ""}`,
  ]);
  sheet.mergeCells(`A${infoRow.number}:F${infoRow.number}`);
  infoRow.font = { ...FONT, italic: true };
  infoRow.getCell(1).alignment = { horizontal: "center" };

  const periodRow = sheet.addRow([`Kỳ: ${options.periodTitle}`]);
  sheet.mergeCells(`A${periodRow.number}:F${periodRow.number}`);
  periodRow.font = { ...FONT, italic: true };
  periodRow.getCell(1).alignment = { horizontal: "center" };

  sheet.addRow([]);

  // I. Việc đến hạn
  sectionTitle(sheet, `I. VIỆC ĐẾN HẠN TRONG KỲ (${options.tasks.length})`);
  const taskHeader = sheet.addRow([
    "STT",
    "Ngày hạn",
    "Nhiệm vụ",
    "Phụ trách",
    "Trạng thái",
    "Ghi chú",
  ]);
  styleHeaderRow(taskHeader);

  if (options.tasks.length === 0) {
    const empty = sheet.addRow(["", "", "Không có việc đến hạn trong kỳ.", "", "", ""]);
    sheet.mergeCells(`C${empty.number}:F${empty.number}`);
    empty.font = { ...FONT, italic: true };
    empty.getCell(3).alignment = { horizontal: "center" };
  } else {
    options.tasks.forEach((task, index) => {
      const row = sheet.addRow([
        index + 1,
        task.deadline ? formatVnDate(task.deadline) : "—",
        task.title,
        task.ownerName || "—",
        task.status || "—",
        "",
      ]);
      styleBodyRow(row);
      row.getCell(1).alignment = { horizontal: "center", vertical: "top" };
      row.getCell(2).alignment = { horizontal: "center", vertical: "top" };
    });
  }

  sheet.addRow([]);

  // II. Nghỉ phép
  sectionTitle(sheet, `II. NGHỈ PHÉP ĐÃ DUYỆT TRONG KỲ (${options.leaves.length})`);
  const leaveHeader = sheet.addRow([
    "STT",
    "Từ ngày",
    "Đến ngày",
    "Cán bộ",
    "Loại",
    "Lý do",
  ]);
  styleHeaderRow(leaveHeader);

  if (options.leaves.length === 0) {
    const empty = sheet.addRow(["", "", "Không có nghỉ phép trong kỳ.", "", "", ""]);
    sheet.mergeCells(`C${empty.number}:F${empty.number}`);
    empty.font = { ...FONT, italic: true };
    empty.getCell(3).alignment = { horizontal: "center" };
  } else {
    options.leaves.forEach((leave, index) => {
      const row = sheet.addRow([
        index + 1,
        formatVnDate(leave.startDate),
        formatVnDate(leave.endDate),
        leave.personName || "—",
        LEAVE_TYPE_LABEL[leave.type] || leave.type,
        leave.reason || "",
      ]);
      styleBodyRow(row);
      row.getCell(1).alignment = { horizontal: "center", vertical: "top" };
      row.getCell(2).alignment = { horizontal: "center", vertical: "top" };
      row.getCell(3).alignment = { horizontal: "center", vertical: "top" };
    });
  }

  const footer = sheet.addRow([
    "",
    "",
    "",
    "",
    "",
    `Lập ngày ${formatVnDate(new Date())}`,
  ]);
  footer.font = { ...FONT, italic: true };
  footer.getCell(6).alignment = { horizontal: "right" };

  return sheet;
}
