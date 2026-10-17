/**
 * UAT DEMO DATA — nạp (bổ sung) dữ liệu MÔ PHỎNG cho UAT theo kiểu IDEMPOTENT, KHÔNG XOÁ.
 *
 * Dùng chung cho:
 *   - scripts/uat-bootstrap.ts (khởi tạo lần đầu, sau seed nền DEMO)
 *   - scripts/uat-seed.ts      (bổ sung định kỳ, chạy lại nhiều lần)
 *
 * Nguyên tắc bất di bất dịch:
 *   - Chỉ TẠO KHI THIẾU (create-if-missing / skipDuplicates theo khoá duy nhất).
 *   - KHÔNG sửa, KHÔNG xoá dữ liệu UAT đang có; KHÔNG bao giờ tự reset.
 *   - Chạy lần hai không tạo trùng (cùng ngày/kỳ).
 *   - Mọi bản ghi ghi chú "UAT DEMO"; không dùng tên cán bộ/số liệu thật.
 */
import type { PrismaClient } from "@prisma/client";
import { computeMetricSummary } from "@/server/metrics";
import { saveReportVersion } from "@/server/briefing-report";
import { createVnDate, getCurrentPeriodLabels, getVnDateParts } from "@/lib/period-helper";

export interface UatAnchors {
  year: number;
  weekNumber: number;
  month: number;
  quarter: number;
}

export interface DemoCounts {
  created: number;
  skipped: number;
}

export interface DemoDataSummary {
  dutyRoster: DemoCounts;
  metricDailyEntry: DemoCounts;
  metricBaseline: DemoCounts;
  metricPlanTarget: DemoCounts;
  metricEntryAssignment: DemoCounts;
  briefingNarrative: DemoCounts;
  briefingReportVersion: DemoCounts;
  productCatalogItems: DemoCounts;
  monthlyWorkResult: DemoCounts;
}

const newCounts = (): DemoCounts => ({ created: 0, skipped: 0 });

/** Mốc thời gian hiện tại (năm/tuần/tháng/quý) + khoá tuần — dùng thống nhất giữa các script. */
export function getUatAnchors(): {
  labels: ReturnType<typeof getCurrentPeriodLabels>;
  anchors: UatAnchors;
  weekKey: string;
} {
  const labels = getCurrentPeriodLabels();
  const anchors: UatAnchors = {
    year: labels.year,
    weekNumber: labels.weekNumber,
    month: labels.month,
    quarter: Math.ceil(labels.month / 3),
  };
  const weekKey = `${labels.year}-W${String(labels.weekNumber).padStart(2, "0")}`;
  return { labels, anchors, weekKey };
}

/** Ngày (theo giờ VN) cách hôm nay `offsetDays` ngày. */
function dateAtOffset(offsetDays: number): Date {
  const now = new Date();
  const d = new Date(now.getTime() - offsetDays * 86400000);
  const vn = getVnDateParts(d);
  return createVnDate(vn.year, vn.month, vn.day);
}

/**
 * Bổ sung mọi dữ liệu mô phỏng còn thiếu. Trả về thống kê tạo mới/bỏ qua để in báo cáo.
 * Ném lỗi (KHÔNG tự reset) nếu DB thiếu nền DEMO — khi đó phải chạy uat:bootstrap trên DB trắng.
 */
export async function ensureDemoData(prisma: PrismaClient): Promise<{
  summary: DemoDataSummary;
  labels: ReturnType<typeof getCurrentPeriodLabels>;
  anchors: UatAnchors;
  weekKey: string;
}> {
  const { labels, anchors, weekKey } = getUatAnchors();
  const summary: DemoDataSummary = {
    dutyRoster: newCounts(),
    metricDailyEntry: newCounts(),
    metricBaseline: newCounts(),
    metricPlanTarget: newCounts(),
    metricEntryAssignment: newCounts(),
    briefingNarrative: newCounts(),
    briefingReportVersion: newCounts(),
    productCatalogItems: newCounts(),
    monthlyWorkResult: newCounts(),
  };
  const now = new Date();

  // 0. Người DEMO nền (do prisma/seed.ts tạo khi bootstrap)
  const people = await prisma.person.findMany({ include: { account: true } });
  const personByCode = new Map(people.map((p) => [p.code, p]));
  const leader = personByCode.get("CB-001");
  const deptLeader = personByCode.get("CB-002");
  const officerA = personByCode.get("CB-003");
  const officerB = personByCode.get("CB-004");
  const officerC = personByCode.get("CB-005");
  if (!leader || !deptLeader || !officerA || !officerB || !officerC) {
    throw new Error(
      "Thiếu người DEMO nền (CB-001..CB-005) — DB chưa được bootstrap đúng. Chạy `npm run uat:bootstrap` trên DB trắng."
    );
  }

  const units = await prisma.orgUnit.findMany();
  const unitByCode = new Map(units.map((u) => [u.code, u]));
  const unitA = unitByCode.get("BP_NGHIEPVU_A");
  const unitB = unitByCode.get("BP_GIAMSAT_B");
  const unitDH = unitByCode.get("BP_TONGHOP_D");

  // 1. Lịch trực DEMO — 6 ngày gần nhất (đối chiếu theo người/ngày/ca/vị trí)
  const rosterRows = [];
  for (let offset = 0; offset < 6; offset++) {
    const date = dateAtOffset(offset);
    rosterRows.push(
      { date, shift: "CA_NGAY", post: "Quầy thủ tục", personId: officerA.id, unitId: unitA?.id ?? null, notes: "UAT DEMO — lịch trực mô phỏng", createdById: deptLeader.id },
      { date, shift: "SANG", post: "Barie cửa khẩu", personId: officerB.id, unitId: unitB?.id ?? null, notes: "UAT DEMO — lịch trực mô phỏng", createdById: deptLeader.id },
      { date, shift: "CHIEU", post: "Kho bãi", personId: officerC.id, unitId: unitDH?.id ?? null, notes: "UAT DEMO — lịch trực mô phỏng", createdById: deptLeader.id }
    );
  }
  const oldestRosterDate = dateAtOffset(5);
  const existingRosters = await prisma.dutyRoster.findMany({
    where: {
      personId: { in: [officerA.id, officerB.id, officerC.id] },
      date: { gte: oldestRosterDate },
    },
    select: { personId: true, date: true, shift: true, post: true },
  });
  const rosterKey = (r: { personId: string; date: Date; shift: string; post: string | null }): string =>
    `${r.personId}|${r.date.toISOString().slice(0, 10)}|${r.shift}|${r.post ?? ""}`;
  const existingRosterKeys = new Set(existingRosters.map(rosterKey));
  const missingRosters = rosterRows.filter((r) => !existingRosterKeys.has(rosterKey(r)));
  if (missingRosters.length > 0) {
    await prisma.dutyRoster.createMany({ data: missingRosters });
  }
  summary.dutyRoster = { created: missingRosters.length, skipped: rosterRows.length - missingRosters.length };

  // 2. Số liệu giao ban theo ngày — khoá duy nhất (metricId, classificationId, entryDate)
  const metricByCode = new Map((await prisma.metricDefinition.findMany()).map((m) => [m.code, m]));
  const entryPlan: Array<{ code: string; by: "A" | "B"; daily: number[] }> = [
    { code: "THU_NSNN", by: "A", daily: [1_250_000_000, 980_000_000, 1_100_000_000, 860_000_000, 1_320_000_000, 910_000_000, 1_050_000_000] },
    { code: "XNK_TK", by: "A", daily: [12, 9, 14, 11, 8, 13, 10] },
    { code: "XNK_USD", by: "A", daily: [4_250_000, 3_180_000, 5_020_000, 3_940_000, 2_870_000, 4_610_000, 3_550_000] },
    { code: "DN_PS", by: "A", daily: [7, 5, 9, 6, 4, 8, 6] },
    { code: "TV_TK", by: "A", daily: [2, 1, 3, 2, 1, 2, 2] },
    { code: "KS_BG", by: "B", daily: [1, 0, 2, 1, 0, 1, 1] },
    { code: "KS_VPHC", by: "B", daily: [1, 0, 1, 1, 0, 0, 1] },
    { code: "KS_TUAN", by: "B", daily: [3, 2, 4, 3, 2, 3, 3] },
    { code: "KT_CUOC", by: "B", daily: [1, 0, 1, 0, 1, 1, 0] },
    { code: "RR_KH", by: "B", daily: [3, 2, 4, 2, 3, 2, 3] },
    { code: "RR_NGOAI", by: "B", daily: [2, 1, 3, 2, 1, 2, 2] },
  ];
  const entryRows = [];
  for (const plan of entryPlan) {
    const metric = metricByCode.get(plan.code);
    if (!metric) {
      console.warn(`   !! bỏ qua chỉ tiêu không tồn tại: ${plan.code}`);
      continue;
    }
    const enteredById = plan.by === "A" ? officerA.id : officerB.id;
    for (let i = 0; i < plan.daily.length; i++) {
      entryRows.push({
        metricId: metric.id,
        classificationId: "",
        entryDate: dateAtOffset(i),
        valueNumeric: plan.daily[i],
        status: "RECORDED",
        note: "UAT DEMO — số liệu mô phỏng",
        enteredById,
      });
    }
  }
  if (entryRows.length > 0) {
    const entryRes = await prisma.metricDailyEntry.createMany({ data: entryRows, skipDuplicates: true });
    summary.metricDailyEntry = { created: entryRes.count, skipped: entryRows.length - entryRes.count };
  }

  // 3. Mốc lũy kế: 1 CONFIRMED (được tính) + 1 PROPOSED (KHÔNG được tính — để kiểm thử)
  const baselineRows = [];
  const asOfDate = createVnDate(labels.year, labels.month, 1);
  const baselinePlan = [
    {
      code: "XNK_TK",
      cumKind: "MONTH",
      value: 100,
      status: "CONFIRMED",
      sourceNote: "UAT DEMO — mốc đầu kỳ mô phỏng (đã xác nhận)",
    },
    {
      code: "THU_NSNN",
      cumKind: "MONTH",
      value: 5_000_000_000,
      status: "PROPOSED",
      sourceNote: "UAT DEMO — mốc đang chờ xác nhận (kiểm thử: PROPOSED không được tính lũy kế)",
    },
  ];
  for (const b of baselinePlan) {
    const metric = metricByCode.get(b.code);
    if (!metric) continue;
    baselineRows.push({
      metricId: metric.id,
      classificationId: "",
      cumKind: b.cumKind,
      asOfDate,
      valueNumeric: b.value,
      sourceNote: b.sourceNote,
      status: b.status,
      proposedById: deptLeader.id,
      confirmedById: b.status === "CONFIRMED" ? leader.id : null,
      confirmedAt: b.status === "CONFIRMED" ? now : null,
    });
  }
  if (baselineRows.length > 0) {
    const res = await prisma.metricBaseline.createMany({ data: baselineRows, skipDuplicates: true });
    summary.metricBaseline = { created: res.count, skipped: baselineRows.length - res.count };
  }

  // 4. Chỉ tiêu giao DEMO — khoá duy nhất (metricId, classificationId, label, periodType, year, periodNo)
  const targetRows = [];
  const targetPlan = [
    { code: "XNK_TK", label: "Chỉ tiêu năm (UAT DEMO)", periodType: "YEAR", periodNo: null, value: 1200 },
    { code: "THU_NSNN", label: "KH tháng (UAT DEMO)", periodType: "MONTH", periodNo: labels.month, value: 30_000_000_000 },
  ];
  for (const t of targetPlan) {
    const metric = metricByCode.get(t.code);
    if (!metric) continue;
    targetRows.push({
      metricId: metric.id,
      classificationId: "",
      label: t.label,
      periodType: t.periodType,
      year: labels.year,
      periodNo: t.periodNo,
      valueNumeric: t.value,
      note: "UAT DEMO",
      updatedById: deptLeader.id,
    });
  }
  if (targetRows.length > 0) {
    const res = await prisma.metricPlanTarget.createMany({ data: targetRows, skipDuplicates: true });
    summary.metricPlanTarget = { created: res.count, skipped: targetRows.length - res.count };
  }

  // 5. Phân công nhập liệu — không có unique: đối chiếu theo (personId, groupId)
  const metricGroups = await prisma.metricGroup.findMany();
  const groupByCode = new Map(metricGroups.map((g) => [g.code, g]));
  const assignmentRows = [
    { personId: officerA.id, groupId: groupByCode.get("KIM_NGACH")?.id, canEnter: true, canConfirm: false, allowBackdateDays: null },
    { personId: officerB.id, groupId: groupByCode.get("KSBL")?.id, canEnter: true, canConfirm: false, allowBackdateDays: null },
    { personId: deptLeader.id, groupId: groupByCode.get("THUE")?.id, canEnter: true, canConfirm: true, allowBackdateDays: 3 },
  ].filter((a) => Boolean(a.groupId));
  const existingAssignments = await prisma.metricEntryAssignment.findMany({
    where: { personId: { in: [officerA.id, officerB.id, deptLeader.id] } },
    select: { personId: true, groupId: true },
  });
  const assignmentKey = (a: { personId: string; groupId: string }): string => `${a.personId}|${a.groupId}`;
  const existingAssignmentKeys = new Set(existingAssignments.map((a) => assignmentKey(a)));
  const missingAssignments = assignmentRows.filter(
    (a) => !existingAssignmentKeys.has(assignmentKey({ personId: a.personId, groupId: a.groupId as string }))
  );
  if (missingAssignments.length > 0) {
    await prisma.metricEntryAssignment.createMany({
      data: missingAssignments.map((a) => ({
        personId: a.personId,
        groupId: a.groupId as string,
        canEnter: a.canEnter,
        canConfirm: a.canConfirm,
        allowBackdateDays: a.allowBackdateDays,
        createdById: leader.id,
      })),
    });
  }
  summary.metricEntryAssignment = {
    created: missingAssignments.length,
    skipped: assignmentRows.length - missingAssignments.length,
  };

  // 6. Nhận xét giao ban theo kỳ (tuần hiện tại) — unique (sectionId, periodType, periodKey)
  const sections = await prisma.narrativeSection.findMany();
  const sectionByCode = new Map(sections.map((s) => [s.code, s]));
  const narrativePlan = [
    { code: "VP_III2", content: "UAT DEMO — Công tác văn phòng: hoàn thành các báo cáo định kỳ, không có vướng mắc." },
    { code: "PS_III4", content: "UAT DEMO — Công tác phát sinh: 01 cuộc làm việc với doanh nghiệp về thủ tục xuất khẩu nông sản." },
    { code: "DANG_IV", content: "UAT DEMO — Công tác Đảng – Đoàn thể: sinh hoạt chi bộ định kỳ theo kế hoạch." },
  ];
  const narrativeRows = [];
  for (const n of narrativePlan) {
    const section = sectionByCode.get(n.code);
    if (!section) continue;
    narrativeRows.push({
      sectionId: section.id,
      periodType: "WEEK",
      periodKey: weekKey,
      content: n.content,
      updatedById: leader.id,
    });
  }
  if (narrativeRows.length > 0) {
    const res = await prisma.briefingNarrative.createMany({ data: narrativeRows, skipDuplicates: true });
    summary.briefingNarrative = { created: res.count, skipped: narrativeRows.length - res.count };
  }

  // 7. Phiên bản báo cáo DEMO — chỉ tạo khi kỳ CHƯA có phiên bản nào (tránh tạo trùng snapshot)
  const existingVersion = await prisma.briefingReportVersion.findFirst({
    where: { periodType: "WEEK", periodKey: weekKey },
    select: { id: true },
  });
  if (existingVersion) {
    summary.briefingReportVersion = { created: 0, skipped: 1 };
  } else {
    await saveReportVersion({
      periodType: "WEEK",
      anchors,
      title: `[UAT DEMO] Báo cáo giao ban Tuần ${labels.weekNumber}/${labels.year}`,
      subtitle: "Dữ liệu mô phỏng phục vụ kiểm thử — không phải số liệu thật",
      meetingStart: "14:00",
      meetingEnd: "15:30",
      createdById: leader.id,
    });
    summary.briefingReportVersion = { created: 1, skipped: 0 };
  }

  // 8. Danh mục sản phẩm DEMO — version theo code (unique), nhóm theo (versionId, code), item theo code (unique)
  let catalog = await prisma.productCatalogVersion.findUnique({
    where: { code: "DM-SP-UAT-DEMO-V1" },
  });
  if (!catalog) {
    catalog = await prisma.productCatalogVersion.create({
      data: {
        code: "DM-SP-UAT-DEMO-V1",
        title: "[UAT DEMO] Danh mục sản phẩm mô phỏng",
        sourceFile: "(seed UAT — không phải danh mục chính thức QĐ1277)",
        sourceSheet: "DEMO",
        qdRef: null,
        status: "ACTIVE",
      },
    });
  }
  const existingGroups = await prisma.productGroup.findMany({
    where: { versionId: catalog.id },
    select: { id: true, code: true, title: true },
  });
  const groupByGroupCode = new Map(existingGroups.map((g) => [g.code, g]));
  let pg1 = groupByGroupCode.get("I");
  if (!pg1) {
    const created = await prisma.productGroup.create({
      data: { versionId: catalog.id, code: "I", title: "Phần I — Nghiệp vụ thủ tục", sortOrder: 1 },
    });
    pg1 = { id: created.id, code: created.code, title: created.title };
  }
  let pg2 = groupByGroupCode.get("II");
  if (!pg2) {
    const created = await prisma.productGroup.create({
      data: { versionId: catalog.id, code: "II", title: "Phần II — Kiểm tra giám sát & tổng hợp", sortOrder: 2 },
    });
    pg2 = { id: created.id, code: created.code, title: created.title };
  }
  const itemDefs: Array<{
    group: "I" | "II";
    taskName: string;
    detailWork: string;
    outputProduct: string;
    maxScore: number;
    pointValue: number;
    convertFactor: number;
  }> = [
    { group: "I", taskName: "Tiếp nhận hồ sơ", detailWork: "Kiểm tra tính hợp lệ của tờ khai và chứng từ", outputProduct: "Tờ khai được phân luồng", maxScore: 20, pointValue: 2, convertFactor: 1 },
    { group: "I", taskName: "Kiểm tra C/O", detailWork: "Đối chiếu chứng từ xuất xứ", outputProduct: "Kết quả kiểm tra C/O", maxScore: 15, pointValue: 1.5, convertFactor: 1 },
    { group: "I", taskName: "Phúc tập hồ sơ XNK", detailWork: "Rà soát hồ sơ theo định kỳ", outputProduct: "Biên bản phúc tập", maxScore: 15, pointValue: 1.5, convertFactor: 1.5 },
    { group: "I", taskName: "Tham vấn trị giá", detailWork: "Thực hiện tham vấn theo đúng trình tự", outputProduct: "Biên bản tham vấn", maxScore: 20, pointValue: 2, convertFactor: 2 },
    { group: "II", taskName: "Giám sát kho bãi", detailWork: "Kiểm tra hàng hóa đưa về bảo quản", outputProduct: "Ghi nhận giám sát", maxScore: 10, pointValue: 1, convertFactor: 1 },
    { group: "II", taskName: "Tuần tra, kiểm soát", detailWork: "Phối hợp tuần tra địa bàn", outputProduct: "Nhật ký tuần tra", maxScore: 10, pointValue: 1, convertFactor: 1 },
    { group: "II", taskName: "Kiểm tra sau thông quan", detailWork: "Thực hiện theo quyết định", outputProduct: "Báo cáo KTSTQ", maxScore: 30, pointValue: 3, convertFactor: 2 },
    { group: "II", taskName: "Tổng hợp, báo cáo", detailWork: "Lập báo cáo định kỳ", outputProduct: "Báo cáo tuần/tháng", maxScore: 10, pointValue: 1, convertFactor: 1 },
  ];
  const existingItemCodes = new Set(
    (
      await prisma.productItem.findMany({
        where: { versionId: catalog.id },
        select: { code: true },
      })
    ).map((i) => i.code)
  );
  const itemData = itemDefs
    .map((it, idx) => {
      const seq = idx + 1;
      const group = it.group === "I" ? pg1 : pg2;
      return {
        versionId: catalog.id,
        groupId: group.id,
        code: `SP-UAT-${String(seq).padStart(4, "0")}`,
        sourceRow: seq,
        sourceStt: String(seq),
        taskName: it.taskName,
        detailWork: it.detailWork,
        outputProduct: it.outputProduct,
        groupName: group.title,
        maxScore: it.maxScore,
        pointValue: it.pointValue,
        convertFactor: it.convertFactor,
        notes: "UAT DEMO",
      };
    })
    .filter((it) => !existingItemCodes.has(it.code));
  if (itemData.length > 0) {
    await prisma.productItem.createMany({ data: itemData, skipDuplicates: true });
  }
  summary.productCatalogItems = {
    created: itemData.length,
    skipped: itemDefs.length - itemData.length,
  };

  // 9. Kết quả tháng DEMO — đối chiếu theo (personId, periodYear, periodMonth, title, productItemId)
  const demoItems = await prisma.productItem.findMany({
    where: { versionId: catalog.id },
    orderBy: { code: "asc" },
  });
  const resultRows = [
    { personId: officerA.id, productItemId: demoItems[0]?.id ?? null, title: "Tiếp nhận hồ sơ", outputText: "Hoàn thành đúng hạn", assignedQty: 20, completedQty: 20, completedDate: dateAtOffset(1), evidenceRef: "UAT-DEMO-001", factorSnapshot: demoItems[0]?.convertFactor ?? null, needsReview: false },
    { personId: officerA.id, productItemId: demoItems[3]?.id ?? null, title: "Tham vấn trị giá", outputText: "Hoàn thành", assignedQty: 5, completedQty: 4, completedDate: dateAtOffset(2), evidenceRef: "UAT-DEMO-002", factorSnapshot: demoItems[3]?.convertFactor ?? null, needsReview: false },
    { personId: officerB.id, productItemId: demoItems[6]?.id ?? null, title: "Kiểm tra sau thông quan", outputText: "Đang thực hiện", assignedQty: 1, completedQty: 0, completedDate: null, evidenceRef: "UAT-DEMO-003", factorSnapshot: demoItems[6]?.convertFactor ?? null, needsReview: false },
    { personId: officerB.id, productItemId: null, title: "Việc chưa đối chiếu được danh mục (mô phỏng)", outputText: null, assignedQty: null, completedQty: null, completedDate: null, evidenceRef: null, factorSnapshot: null, needsReview: true },
  ];
  const existingResults = await prisma.monthlyWorkResult.findMany({
    where: {
      periodYear: labels.year,
      periodMonth: labels.month,
      personId: { in: [officerA.id, officerB.id] },
    },
    select: { personId: true, title: true, productItemId: true },
  });
  const resultKey = (r: { personId: string; title: string; productItemId: string | null }): string =>
    `${r.personId}|${r.title}|${r.productItemId ?? ""}`;
  const existingResultKeys = new Set(existingResults.map((r) => resultKey(r as { personId: string; title: string; productItemId: string | null })));
  const missingResults = resultRows.filter((r) => !existingResultKeys.has(resultKey(r)));
  for (const r of missingResults) {
    await prisma.monthlyWorkResult.create({
      data: {
        personId: r.personId,
        periodYear: labels.year,
        periodMonth: labels.month,
        productItemId: r.productItemId,
        needsReview: r.needsReview,
        title: r.title,
        outputText: r.outputText,
        assignedQty: r.assignedQty,
        completedQty: r.completedQty,
        completedDate: r.completedDate,
        evidenceRef: r.evidenceRef,
        factorSnapshot: r.factorSnapshot,
        notes: "UAT DEMO",
        createdById: deptLeader.id,
      },
    });
  }
  summary.monthlyWorkResult = {
    created: missingResults.length,
    skipped: resultRows.length - missingResults.length,
  };

  return { summary, labels, anchors, weekKey };
}

/** In thống kê tạo mới/bỏ qua của ensureDemoData (không chứa thông tin bí mật). */
export function printDemoSummary(summary: DemoDataSummary): void {
  const rows: Array<[string, DemoCounts]> = [
    ["Lịch trực", summary.dutyRoster],
    ["Số liệu giao ban theo ngày", summary.metricDailyEntry],
    ["Mốc lũy kế", summary.metricBaseline],
    ["Chỉ tiêu giao", summary.metricPlanTarget],
    ["Phân công nhập liệu", summary.metricEntryAssignment],
    ["Nhận xét giao ban", summary.briefingNarrative],
    ["Phiên bản báo cáo", summary.briefingReportVersion],
    ["Danh mục sản phẩm DEMO (item)", summary.productCatalogItems],
    ["Kết quả tháng", summary.monthlyWorkResult],
  ];
  console.log("   -> kết quả (tạo mới / bỏ qua vì đã có):");
  for (const [label, c] of rows) {
    console.log(`      - ${label}: tạo ${c.created}, bỏ qua ${c.skipped}`);
  }
}

/** In giá trị lũy kế kỳ vọng (tính bằng chính computeMetricSummary của server) để đối chiếu UI. */
export async function printExpectedMetrics(anchors: UatAnchors): Promise<void> {
  const summary = await computeMetricSummary(anchors);
  const weekKey = `${anchors.year}-W${String(anchors.weekNumber).padStart(2, "0")}`;
  const wanted = ["THU_NSNN", "XNK_TK", "XNK_USD", "KS_BG", "KT_CUOC", "RR_KH", "RR_NGOAI", "RR_TONG"];
  const fmt = (v: number | null): string => (v === null ? "chưa có" : String(v));
  console.log("\n=== GIÁ TRỊ MÔ PHỎNG ĐỂ ĐỐI CHIẾU UI (giá trị gốc, tính bằng chính server) ===");
  for (const g of summary.groups) {
    for (const row of g.metrics) {
      if (!wanted.includes(row.code)) continue;
      console.log(
        ` - ${row.code} (${row.name}) | Tuần ${weekKey}: ${fmt(row.cols.week)} | Tháng ${anchors.month}/${anchors.year}: ${fmt(row.cols.month)} | Quý: ${fmt(row.cols.quarter)} | Năm: ${fmt(row.cols.year)}`
      );
    }
  }
}
