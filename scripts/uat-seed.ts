/**
 * UAT SEED — nạp dữ liệu DEMO/UAT đầy đủ, idempotent (chạy lại = làm trắng rồi nạp lại y hệt).
 *
 * Nội dung nạp:
 *   1. Xoá sạch dữ liệu nghiệp vụ/demo cũ (thứ tự an toàn khoá ngoại — xem uat-guard.ts).
 *   2. Nạp nền: cơ cấu tổ chức DEMO + người/tài khoản DEMO (tiểu thuyết, mã CB-00x) +
 *      5 nhóm nghiệp vụ + 48 hoạt động mẫu + biểu mẫu + kế hoạch/nhiệm vụ mẫu (prisma/seed.ts).
 *   3. Nạp định nghĩa số liệu giao ban: nhóm + 49 chỉ tiêu + mục nhận xét + khối báo cáo
 *      (scripts/seed-giao-ban-metrics.ts — KHÔNG nạp số liệu chính thức).
 *   4. Tạo dấu nhận diện UAT ở tầng DB (bảng uat_marker).
 *   5. Nạp dữ liệu MÔ PHỎNG: lịch trực, số liệu giao ban theo ngày, mốc lũy kế (1 CONFIRMED +
 *      1 PROPOSED), chỉ tiêu giao, phân công nhập liệu, nhận xét, 1 phiên bản báo cáo,
 *      danh mục sản phẩm DEMO, kết quả tháng DEMO — mọi bản ghi ghi chú "UAT DEMO".
 *   6. In giá trị lũy kế kỳ vọng (tính bằng chính computeMetricSummary) để đối chiếu UI.
 *
 * KHÔNG lấy tên cán bộ / điểm đánh giá / số liệu thuế thật từ workbook làm dữ liệu DEMO.
 * Chạy:  npm run uat:seed        (script tự nạp .env.uat qua package.json)
 */
import { spawnSync } from "node:child_process";
import { prisma } from "@/server/db";
import { computeMetricSummary } from "@/server/metrics";
import { saveReportVersion } from "@/server/briefing-report";
import { createVnDate, getCurrentPeriodLabels, getVnDateParts } from "@/lib/period-helper";
import {
  clearAllDemoTables,
  countAccounts,
  ensureUatMarker,
  guardOrExit,
  readUatMarker,
} from "./uat-guard";

function runTsx(scriptPath: string): void {
  console.log(`   -> chạy: npx tsx ${scriptPath}`);
  const child = spawnSync("npx", ["tsx", scriptPath], {
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  if (child.status !== 0) {
    console.error(`THẤT BẠI: ${scriptPath} (exit ${child.status ?? "?"})`);
    process.exit(child.status ?? 1);
  }
}

async function main(): Promise<void> {
  const guard = guardOrExit();
  console.log(`Đích seed — DATABASE_URL (đã che): ${guard.maskedDatabaseUrl}`);
  console.log(`Project ref UAT: ${guard.projectRef}\n`);

  // --- 0. Kiểm tra trạng thái DB (bảo vệ kép lần đầu) ---
  const marker = await readUatMarker(prisma);
  const accountsBefore = await countAccounts(prisma);
  if (marker.tableExists && marker.value !== "uat") {
    console.error(`TỪ CHỐI: dấu uat_marker sai giá trị (${marker.value ?? "NULL"}).`);
    process.exit(1);
  }
  if (!marker.tableExists && accountsBefore > 0) {
    console.error(
      `TỪ CHỐI: DB chưa có dấu UAT nhưng đã có ${accountsBefore} tài khoản — nghi ngờ không phải DB UAT trắng (không tự xoá).`
    );
    process.exit(1);
  }
  console.log(
    marker.tableExists
      ? "Dấu uat_marker: hợp lệ (seed lại)."
      : "DB UAT trắng (chưa có dấu) — seed lần đầu."
  );

  // --- 1. Làm trắng dữ liệu cũ ---
  console.log("\n1) Xoá toàn bộ dữ liệu nghiệp vụ/demo hiện có (idempotent)...");
  await clearAllDemoTables(prisma);
  console.log("   -> đã làm trắng.");

  // --- 2 & 3. Nạp nền bằng các script đã có (dữ liệu DEMO tiểu thuyết) ---
  console.log("\n2) Nạp nền cơ cấu tổ chức + người/tài khoản DEMO + danh mục 48 hoạt động...");
  runTsx("prisma/seed.ts");
  console.log("\n3) Nạp định nghĩa số liệu giao ban (nhóm/chỉ tiêu/mục nhận xét/khối báo cáo)...");
  runTsx("scripts/seed-giao-ban-metrics.ts");

  // --- 4. Dấu UAT ở tầng DB ---
  console.log("\n4) Tạo dấu nhận diện UAT ở tầng DB (uat_marker)...");
  await ensureUatMarker(prisma);
  console.log("   -> uat_marker = 'uat'.");

  // --- 5. Dữ liệu mô phỏng ---
  console.log("\n5) Nạp dữ liệu MÔ PHỎNG (lịch trực, số liệu giao ban, mốc, chỉ tiêu, báo cáo, danh mục SP)...");

  const people = await prisma.person.findMany({ include: { account: true } });
  const personByCode = new Map(people.map((p) => [p.code, p]));
  const leader = personByCode.get("CB-001");
  const deptLeader = personByCode.get("CB-002");
  const officerA = personByCode.get("CB-003");
  const officerB = personByCode.get("CB-004");
  const officerC = personByCode.get("CB-005");
  const adminPerson = personByCode.get("CB-006");
  if (!leader || !deptLeader || !officerA || !officerB || !officerC || !adminPerson) {
    console.error("THẤT BẠI: seed nền thiếu người DEMO (CB-001..CB-006) — không tiếp tục.");
    process.exit(1);
  }

  const units = await prisma.orgUnit.findMany();
  const unitByCode = new Map(units.map((u) => [u.code, u]));
  const unitA = unitByCode.get("BP_NGHIEPVU_A");
  const unitB = unitByCode.get("BP_GIAMSAT_B");
  const unitDH = unitByCode.get("BP_TONGHOP_D");

  const now = new Date();
  const labels = getCurrentPeriodLabels();
  const anchors = {
    year: labels.year,
    weekNumber: labels.weekNumber,
    month: labels.month,
    quarter: Math.ceil(labels.month / 3),
  };
  const weekKey = `${labels.year}-W${String(labels.weekNumber).padStart(2, "0")}`;
  const dateAtOffset = (offsetDays: number): Date => {
    const d = new Date(now.getTime() - offsetDays * 86400000);
    const vn = getVnDateParts(d);
    return createVnDate(vn.year, vn.month, vn.day);
  };

  // 5a. Lịch trực DEMO — 6 ngày gần nhất
  const rosterRows = [];
  for (let offset = 0; offset < 6; offset++) {
    const date = dateAtOffset(offset);
    rosterRows.push(
      { date, shift: "CA_NGAY", post: "Quầy thủ tục", personId: officerA.id, unitId: unitA?.id ?? null, notes: "UAT DEMO — lịch trực mô phỏng", createdById: deptLeader.id },
      { date, shift: "SANG", post: "Barie cửa khẩu", personId: officerB.id, unitId: unitB?.id ?? null, notes: "UAT DEMO — lịch trực mô phỏng", createdById: deptLeader.id },
      { date, shift: "CHIEU", post: "Kho bãi", personId: officerC.id, unitId: unitDH?.id ?? null, notes: "UAT DEMO — lịch trực mô phỏng", createdById: deptLeader.id }
    );
  }
  await prisma.dutyRoster.createMany({ data: rosterRows });
  console.log(`   -> lịch trực: ${rosterRows.length} bản ghi (6 ngày gần nhất).`);

  // 5b. Số liệu giao ban theo ngày (7 ngày gần nhất; idx 0 = hôm nay)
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
  await prisma.metricDailyEntry.createMany({ data: entryRows });
  console.log(`   -> số liệu giao ban: ${entryRows.length} bản ghi (${entryPlan.length} chỉ tiêu × 7 ngày).`);

  // 5c. Mốc lũy kế: 1 CONFIRMED (được tính) + 1 PROPOSED (KHÔNG được tính — để kiểm thử)
  const baselineRows = [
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
  for (const b of baselineRows) {
    const metric = metricByCode.get(b.code);
    if (!metric) continue;
    await prisma.metricBaseline.create({
      data: {
        metricId: metric.id,
        classificationId: "",
        cumKind: b.cumKind,
        asOfDate: createVnDate(labels.year, labels.month, 1),
        valueNumeric: b.value,
        sourceNote: b.sourceNote,
        status: b.status,
        proposedById: deptLeader.id,
        confirmedById: b.status === "CONFIRMED" ? leader.id : null,
        confirmedAt: b.status === "CONFIRMED" ? now : null,
      },
    });
  }
  console.log("   -> mốc lũy kế: 2 bản ghi (1 CONFIRMED, 1 PROPOSED).");

  // 5d. Chỉ tiêu giao DEMO
  const targetRows = [
    { code: "XNK_TK", label: "Chỉ tiêu năm (UAT DEMO)", periodType: "YEAR", periodNo: null, value: 1200 },
    { code: "THU_NSNN", label: "KH tháng (UAT DEMO)", periodType: "MONTH", periodNo: labels.month, value: 30_000_000_000 },
  ];
  for (const t of targetRows) {
    const metric = metricByCode.get(t.code);
    if (!metric) continue;
    await prisma.metricPlanTarget.create({
      data: {
        metricId: metric.id,
        classificationId: "",
        label: t.label,
        periodType: t.periodType,
        year: labels.year,
        periodNo: t.periodNo,
        valueNumeric: t.value,
        note: "UAT DEMO",
        updatedById: deptLeader.id,
      },
    });
  }
  console.log("   -> chỉ tiêu giao: 2 bản ghi.");

  // 5e. Phân công nhập liệu (kiểm thử quyền theo vai trò)
  const metricGroups = await prisma.metricGroup.findMany();
  const groupByCode = new Map(metricGroups.map((g) => [g.code, g]));
  const assignmentRows = [
    { personId: officerA.id, groupId: groupByCode.get("KIM_NGACH")?.id, canEnter: true, canConfirm: false, allowBackdateDays: null },
    { personId: officerB.id, groupId: groupByCode.get("KSBL")?.id, canEnter: true, canConfirm: false, allowBackdateDays: null },
    { personId: deptLeader.id, groupId: groupByCode.get("THUE")?.id, canEnter: true, canConfirm: true, allowBackdateDays: 3 },
  ].filter((a) => a.groupId);
  for (const a of assignmentRows) {
    await prisma.metricEntryAssignment.create({ data: { ...a, createdById: leader.id } });
  }
  console.log(`   -> phân công nhập liệu: ${assignmentRows.length} bản ghi.`);

  // 5f. Nhận xét giao ban theo kỳ (tuần hiện tại)
  const sections = await prisma.narrativeSection.findMany();
  const sectionByCode = new Map(sections.map((s) => [s.code, s]));
  const narrativeRows = [
    { code: "VP_III2", content: "UAT DEMO — Công tác văn phòng: hoàn thành các báo cáo định kỳ, không có vướng mắc." },
    { code: "PS_III4", content: "UAT DEMO — Công tác phát sinh: 01 cuộc làm việc với doanh nghiệp về thủ tục xuất khẩu nông sản." },
    { code: "DANG_IV", content: "UAT DEMO — Công tác Đảng – Đoàn thể: sinh hoạt chi bộ định kỳ theo kế hoạch." },
  ];
  let narrativeCount = 0;
  for (const n of narrativeRows) {
    const section = sectionByCode.get(n.code);
    if (!section) continue;
    await prisma.briefingNarrative.create({
      data: { sectionId: section.id, periodType: "WEEK", periodKey: weekKey, content: n.content, updatedById: leader.id },
    });
    narrativeCount++;
  }
  console.log(`   -> nhận xét giao ban: ${narrativeCount} mục (kỳ ${weekKey}).`);

  // 5g. Phiên bản báo cáo DEMO (chụp bằng chính logic server — đúng định dạng)
  const version = await saveReportVersion({
    periodType: "WEEK",
    anchors,
    title: `[UAT DEMO] Báo cáo giao ban Tuần ${labels.weekNumber}/${labels.year}`,
    subtitle: "Dữ liệu mô phỏng phục vụ kiểm thử — không phải số liệu thật",
    meetingStart: "14:00",
    meetingEnd: "15:30",
    createdById: leader.id,
  });
  console.log(`   -> phiên bản báo cáo: v${version.versionNo} (kỳ ${weekKey}) — kiểm thử snapshot không đổi khi sửa số liệu.`);

  // 5h. Danh mục sản phẩm DEMO (rõ nguồn gốc "UAT DEMO", KHÔNG phải danh mục chính thức)
  const catalogVersion = await prisma.productCatalogVersion.create({
    data: {
      code: "DM-SP-UAT-DEMO-V1",
      title: "[UAT DEMO] Danh mục sản phẩm mô phỏng",
      sourceFile: "(seed UAT — không phải danh mục chính thức QĐ1277)",
      sourceSheet: "DEMO",
      qdRef: null,
      status: "ACTIVE",
    },
  });
  const pg1 = await prisma.productGroup.create({
    data: { versionId: catalogVersion.id, code: "I", title: "Phần I — Nghiệp vụ thủ tục", sortOrder: 1 },
  });
  const pg2 = await prisma.productGroup.create({
    data: { versionId: catalogVersion.id, code: "II", title: "Phần II — Kiểm tra giám sát & tổng hợp", sortOrder: 2 },
  });
  const itemDefs = [
    { groupId: pg1.id, taskName: "Tiếp nhận hồ sơ", detailWork: "Kiểm tra tính hợp lệ của tờ khai và chứng từ", outputProduct: "Tờ khai được phân luồng", maxScore: 20, pointValue: 2, convertFactor: 1 },
    { groupId: pg1.id, taskName: "Kiểm tra C/O", detailWork: "Đối chiếu chứng từ xuất xứ", outputProduct: "Kết quả kiểm tra C/O", maxScore: 15, pointValue: 1.5, convertFactor: 1 },
    { groupId: pg1.id, taskName: "Phúc tập hồ sơ XNK", detailWork: "Rà soát hồ sơ theo định kỳ", outputProduct: "Biên bản phúc tập", maxScore: 15, pointValue: 1.5, convertFactor: 1.5 },
    { groupId: pg1.id, taskName: "Tham vấn trị giá", detailWork: "Thực hiện tham vấn theo đúng trình tự", outputProduct: "Biên bản tham vấn", maxScore: 20, pointValue: 2, convertFactor: 2 },
    { groupId: pg2.id, taskName: "Giám sát kho bãi", detailWork: "Kiểm tra hàng hóa đưa về bảo quản", outputProduct: "Ghi nhận giám sát", maxScore: 10, pointValue: 1, convertFactor: 1 },
    { groupId: pg2.id, taskName: "Tuần tra, kiểm soát", detailWork: "Phối hợp tuần tra địa bàn", outputProduct: "Nhật ký tuần tra", maxScore: 10, pointValue: 1, convertFactor: 1 },
    { groupId: pg2.id, taskName: "Kiểm tra sau thông quan", detailWork: "Thực hiện theo quyết định", outputProduct: "Báo cáo KTSTQ", maxScore: 30, pointValue: 3, convertFactor: 2 },
    { groupId: pg2.id, taskName: "Tổng hợp, báo cáo", detailWork: "Lập báo cáo định kỳ", outputProduct: "Báo cáo tuần/tháng", maxScore: 10, pointValue: 1, convertFactor: 1 },
  ];
  let seq = 0;
  for (const it of itemDefs) {
    seq++;
    await prisma.productItem.create({
      data: {
        versionId: catalogVersion.id,
        groupId: it.groupId,
        code: `SP-UAT-${String(seq).padStart(4, "0")}`,
        sourceRow: seq,
        sourceStt: String(seq),
        taskName: it.taskName,
        detailWork: it.detailWork,
        outputProduct: it.outputProduct,
        groupName: it.groupId === pg1.id ? pg1.title : pg2.title,
        maxScore: it.maxScore,
        pointValue: it.pointValue,
        convertFactor: it.convertFactor,
        notes: "UAT DEMO",
      },
    });
  }
  console.log(`   -> danh mục sản phẩm DEMO: ${itemDefs.length} sản phẩm (mã DM-SP-UAT-DEMO-V1).`);

  // 5i. Kết quả tháng DEMO
  const demoItems = await prisma.productItem.findMany({
    where: { versionId: catalogVersion.id },
    orderBy: { code: "asc" },
  });
  const resultRows = [
    { personId: officerA.id, productItemId: demoItems[0]?.id ?? null, title: "Tiếp nhận hồ sơ", outputText: "Hoàn thành đúng hạn", assignedQty: 20, completedQty: 20, completedDate: dateAtOffset(1), evidenceRef: "UAT-DEMO-001", factorSnapshot: demoItems[0]?.convertFactor ?? null },
    { personId: officerA.id, productItemId: demoItems[3]?.id ?? null, title: "Tham vấn trị giá", outputText: "Hoàn thành", assignedQty: 5, completedQty: 4, completedDate: dateAtOffset(2), evidenceRef: "UAT-DEMO-002", factorSnapshot: demoItems[3]?.convertFactor ?? null },
    { personId: officerB.id, productItemId: demoItems[6]?.id ?? null, title: "Kiểm tra sau thông quan", outputText: "Đang thực hiện", assignedQty: 1, completedQty: 0, completedDate: null, evidenceRef: "UAT-DEMO-003", factorSnapshot: demoItems[6]?.convertFactor ?? null },
    { personId: officerB.id, productItemId: null, needsReview: true, title: "Việc chưa đối chiếu được danh mục (mô phỏng)", outputText: null, assignedQty: null, completedQty: null, completedDate: null, evidenceRef: null, factorSnapshot: null },
  ];
  for (const r of resultRows) {
    await prisma.monthlyWorkResult.create({
      data: {
        personId: r.personId,
        periodYear: labels.year,
        periodMonth: labels.month,
        productItemId: r.productItemId,
        needsReview: (r as { needsReview?: boolean }).needsReview ?? false,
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
  console.log(`   -> kết quả tháng DEMO: ${resultRows.length} bản ghi.`);

  // --- 6. In giá trị lũy kế kỳ vọng để đối chiếu UI ---
  const summary = await computeMetricSummary(anchors);
  const wanted = ["THU_NSNN", "XNK_TK", "XNK_USD", "KS_BG", "KT_CUOC", "RR_KH", "RR_NGOAI", "RR_TONG"];
  const fmt = (v: number | null): string => (v === null ? "chưa có" : String(v));
  console.log("\n=== GIÁ TRỊ MÔ PHỎNG ĐỂ ĐỐI CHIẾU UI (giá trị gốc, tính bằng chính server) ===");
  for (const g of summary.groups) {
    for (const row of g.metrics) {
      if (!wanted.includes(row.code)) continue;
      console.log(
        ` - ${row.code} (${row.name}) | Tuần ${weekKey}: ${fmt(row.cols.week)} | Tháng ${labels.month}/${labels.year}: ${fmt(row.cols.month)} | Quý: ${fmt(row.cols.quarter)} | Năm: ${fmt(row.cols.year)}`
      );
    }
  }

  console.log("\n=== TÀI KHOẢN DEMO (chỉ dùng trong UAT) ===");
  for (const p of people) {
    if (p.account) console.log(` - ${p.account.username} — ${p.fullName} (mã ${p.code})`);
  }
  console.log(" Mật khẩu DEMO: theo prisma/seed.ts. KHÔNG hiển thị trên trang đăng nhập công khai.");

  console.log("\n=> SEED UAT HOÀN TẤT. Tiếp theo: mở Preview UAT và chạy checklist nghiệm thu");
  console.log("   (mục 8 tài liệu docs/UAT_GIAI_DOAN_A_BAN_GIAO.md).");
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error("Lỗi uat-seed:", (e as Error)?.message ?? e);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
