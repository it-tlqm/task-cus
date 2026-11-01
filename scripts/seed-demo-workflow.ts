/**
 * Seed dữ liệu demo luồng Công việc trên môi trường LOCAL.
 *
 *   npx tsx scripts/seed-demo-workflow.ts          # xóa dữ liệu demo cũ rồi tạo lại
 *   npx tsx scripts/seed-demo-workflow.ts --reset  # chỉ xóa
 *   npx tsx scripts/seed-demo-workflow.ts --check  # xem nhanh dữ liệu demo
 *
 * Toàn bộ bản ghi demo dùng tiền tố [DEMO-WF] để xóa an toàn.
 * Không chạy script này trên Production.
 */
import { prisma } from "../src/server/db";
import {
  syncMonthlyResultsFromTasks,
  syncMonthlyResultsFromWorkItems,
  syncMonthlyResultsFromParticipants,
} from "../src/server/monthly-results-sync";

const PREFIX = "[DEMO-WF]";
const YEAR = 2026;
const MONTH = 11;

async function reset() {
  const tasks = await prisma.task.findMany({
    where: { title: { startsWith: PREFIX } },
    select: { id: true },
  });
  const taskIds = tasks.map((t) => t.id);

  const workItems = await prisma.personalWorkItem.findMany({
    where: { title: { startsWith: PREFIX } },
    select: { id: true },
  });
  const workItemIds = workItems.map((w) => w.id);

  const plans = await prisma.plan.findMany({
    where: { title: { startsWith: PREFIX } },
    select: { id: true },
  });
  const planIds = plans.map((p) => p.id);

  if (taskIds.length) {
    await prisma.approvalCase.deleteMany({ where: { resourceId: { in: taskIds } } });
    await prisma.monthlyWorkResult.deleteMany({ where: { taskId: { in: taskIds } } });
  }
  if (workItemIds.length) {
    await prisma.monthlyWorkResult.deleteMany({ where: { workItemId: { in: workItemIds } } });
  }
  const participantResults = await prisma.taskParticipantResult.findMany({
    where: { task: { title: { startsWith: PREFIX } } },
    select: { id: true },
  });
  if (participantResults.length) {
    await prisma.monthlyWorkResult.deleteMany({
      where: {
        subjectKind: "TASK_COLLABORATOR",
        subjectId: { in: participantResults.map((p) => p.id) },
      },
    });
  }

  // Task cascade: assignees, updates, participants, submissions, snapshots, attachments...
  if (taskIds.length) await prisma.task.deleteMany({ where: { id: { in: taskIds } } });
  if (workItemIds.length) {
    await prisma.personalWorkItem.deleteMany({ where: { id: { in: workItemIds } } });
  }
  if (planIds.length) {
    await prisma.planItem.deleteMany({ where: { planId: { in: planIds } } });
    await prisma.plan.deleteMany({ where: { id: { in: planIds } } });
  }

  // Kỳ tuần 45 chỉ xóa nếu không còn ai dùng.
  const week45 = await prisma.reportingPeriod.findFirst({
    where: { title: { startsWith: "Tuần 45/2026" } },
    select: { id: true },
  });
  if (week45) {
    const [plansUsing, workItemsUsing, tasksUsing] = await Promise.all([
      prisma.plan.count({ where: { periodId: week45.id } }),
      prisma.personalWorkItem.count({ where: { periodId: week45.id } }),
      prisma.task.count({
        where: {
          OR: [
            { currentDeadline: { gte: new Date("2026-11-02T00:00:00Z"), lte: new Date("2026-11-08T23:59:59Z") } },
          ],
        },
      }),
    ]);
    if (plansUsing === 0 && workItemsUsing === 0 && tasksUsing === 0) {
      await prisma.reportingPeriod.delete({ where: { id: week45.id } });
    }
  }

  return { tasks: taskIds.length, workItems: workItemIds.length, plans: planIds.length };
}

async function seed() {
  // Ẩn các nhiệm vụ test cũ khỏi KQ tháng demo (không xóa, chỉ chuyển CANCELED).
  const testTasks = await prisma.task.findMany({
    where: {
      OR: [
        { title: { startsWith: "[YC38-LOCK-TEST" } },
        { title: { in: ["TEST", "ABC", "ACD"] } },
      ],
    },
    select: { id: true },
  });
  if (testTasks.length) {
    await prisma.task.updateMany({
      where: { id: { in: testTasks.map((t) => t.id) } },
      data: {
        status: "CANCELED",
        issueNotes: "[DEMO-SEED] Ẩn dữ liệu test khỏi KQ tháng demo",
      },
    });
  }

  // Dọn các dòng KQ tháng 11 sinh ra từ dữ liệu test cũ để màn demo gọn.
  await prisma.monthlyWorkResult.deleteMany({
    where: {
      periodYear: YEAR,
      periodMonth: MONTH,
      OR: [
        { title: { startsWith: "[YC38-LOCK-TEST" } },
        { title: { in: ["TEST", "ABC", "ACD"] } },
      ],
    },
  });

  const [unitLead, unitNv, unitGs] = await Promise.all([
    prisma.orgUnit.findFirst({ where: { code: "BAN_LANH_DAO" } }),
    prisma.orgUnit.findFirst({ where: { code: "BP_NGHIEPVU_A" } }),
    prisma.orgUnit.findFirst({ where: { code: "BP_GIAMSAT_B" } }),
  ]);
  const [leader, staff1, staff2] = await Promise.all([
    prisma.person.findFirst({ where: { code: "DEMO-LD-01" } }),
    prisma.person.findFirst({ where: { code: "DEMO-CB-01" } }),
    prisma.person.findFirst({ where: { code: "DEMO-CB-02" } }),
  ]);
  const [groupTthq, groupGshq] = await Promise.all([
    prisma.activityGroup.findFirst({ where: { code: "TTHQ" } }),
    prisma.activityGroup.findFirst({ where: { code: "GSHQ" } }),
  ]);
  const [txTthq, txGshq] = await Promise.all([
    prisma.workCatalogEntry.findFirst({ where: { code: "NV-105" } }),
    prisma.workCatalogEntry.findFirst({ where: { code: "NV-166" } }),
  ]);
  const product = await prisma.productItem.findFirst({
    where: { code: "SP-2026-V1-0001" },
    select: { id: true, code: true, taskName: true, convertFactor: true },
  });

  if (!unitLead || !unitNv || !unitGs || !leader || !staff1 || !staff2) {
    throw new Error("Thiếu đơn vị hoặc tài khoản demo (DEMO-LD-01 / DEMO-CB-01 / DEMO-CB-02).");
  }
  if (!groupTthq || !groupGshq) throw new Error("Thiếu nhóm nghiệp vụ TTHQ/GSHQ.");

  // Kỳ tuần 45: 02–08/11/2026 (giờ Việt Nam).
  let week45 = await prisma.reportingPeriod.findFirst({
    where: { title: { startsWith: "Tuần 45/2026" } },
  });
  if (!week45) {
    week45 = await prisma.reportingPeriod.create({
      data: {
        title: "Tuần 45/2026 (02/11/2026 - 08/11/2026)",
        type: "WEEK",
        startAt: new Date("2026-11-01T17:00:00.000Z"),
        endAt: new Date("2026-11-08T16:59:59.999Z"),
      },
    });
  }

  const plan = await prisma.plan.create({
    data: {
      title: `${PREFIX} Kế hoạch tuần 45 — Nghiệp vụ Hải quan`,
      unitId: unitLead.id,
      periodId: week45.id,
      status: "DRAFT",
      creatorId: leader.id,
    },
  });

  const [itemTthq, itemGshq] = await Promise.all([
    prisma.planItem.create({
      data: {
        planId: plan.id,
        groupId: groupTthq.id,
        title: "Tiếp nhận, kiểm tra hồ sơ xuất nhập khẩu",
        sortOrder: 1,
      },
    }),
    prisma.planItem.create({
      data: {
        planId: plan.id,
        groupId: groupGshq.id,
        title: "Kiểm tra giám sát hàng hóa tại cửa khẩu",
        sortOrder: 2,
      },
    }),
  ]);

  const workItem1 = await prisma.personalWorkItem.create({
    data: {
      personId: staff1.id,
      periodId: week45.id,
      planItemId: itemTthq.id,
      title: `${PREFIX} Kiểm tra 12 bộ hồ sơ nhập khẩu`,
      dueDate: new Date("2026-11-05T17:00:00.000Z"),
      assignedQty: 12,
      quantityUnit: "hồ sơ",
      catalogEntryId: txTthq?.id ?? null,
      factorSnapshot: txTthq?.convertFactor ? Number(txTthq.convertFactor) : null,
      sourceKind: "TX_CATALOG",
      sourceRefId: txTthq?.id ?? null,
      status: "IN_PROGRESS",
      reviewState: "DRAFT",
    },
  });

  const workItem2 = await prisma.personalWorkItem.create({
    data: {
      personId: staff2.id,
      periodId: week45.id,
      planItemId: itemGshq.id,
      title: `${PREFIX} Giám sát 8 lô hàng xuất khẩu`,
      dueDate: new Date("2026-11-06T17:00:00.000Z"),
      assignedQty: 8,
      quantityUnit: "lô",
      catalogEntryId: txGshq?.id ?? null,
      factorSnapshot: txGshq?.convertFactor ? Number(txGshq.convertFactor) : null,
      sourceKind: "TX_CATALOG",
      sourceRefId: txGshq?.id ?? null,
      status: "IN_PROGRESS",
      reviewState: "DRAFT",
    },
  });

  // Đầu việc đã gửi kết quả — dùng để demo màn "Xác nhận kết quả đầu việc".
  const workItem3 = await prisma.personalWorkItem.create({
    data: {
      personId: staff1.id,
      periodId: week45.id,
      title: `${PREFIX} Báo cáo kết quả kiểm tra tháng 11`,
      dueDate: new Date("2026-11-04T17:00:00.000Z"),
      assignedQty: 1,
      quantityUnit: "báo cáo",
      status: "COMPLETED",
      reviewState: "SUBMITTED",
      resultText: "Đã hoàn thành báo cáo, tổng hợp 12 hồ sơ và 8 lô hàng.",
      completedQty: 1,
      completedDate: new Date("2026-11-01T00:00:00.000Z"),
      completedAt: new Date("2026-11-01T08:00:00.000Z"),
      submittedAt: new Date("2026-11-01T08:00:00.000Z"),
      submittedById: staff1.id,
    },
  });

  const task1 = await prisma.task.create({
    data: {
      code: "DEMO-WF-001",
      title: `${PREFIX} Kiểm tra hồ sơ nhập khẩu lô hàng A`,
      ownerId: staff1.id,
      unitId: unitNv.id,
      priority: "Cao",
      status: "WAITING_REVIEW",
      originalDeadline: new Date("2026-11-05T17:00:00.000Z"),
      currentDeadline: new Date("2026-11-05T17:00:00.000Z"),
      assignedQty: 12,
      quantityUnit: "hồ sơ",
      factorSnapshot: txTthq?.convertFactor ? Number(txTthq.convertFactor) : null,
      actualResultText: "Đã kiểm tra xong 12 bộ hồ sơ, phát hiện 1 sai lệch nhỏ đã yêu cầu bổ sung.",
      workItemId: workItem1.id,
      assignedById: leader.id,
      createdById: staff1.id,
      originKind: "LEADER_ASSIGNED",
      sourceKind: "TX_CATALOG",
      sourceRefId: txTthq?.id ?? null,
    },
  });

  const task2 = await prisma.task.create({
    data: {
      code: "DEMO-WF-002",
      title: `${PREFIX} Giám sát lô hàng xuất khẩu B`,
      ownerId: staff2.id,
      unitId: unitGs.id,
      priority: "Trung bình",
      status: "IN_PROGRESS",
      originalDeadline: new Date("2026-11-06T17:00:00.000Z"),
      currentDeadline: new Date("2026-11-06T17:00:00.000Z"),
      assignedQty: 8,
      quantityUnit: "lô",
      factorSnapshot: txGshq?.convertFactor ? Number(txGshq.convertFactor) : null,
      workItemId: workItem2.id,
      assignedById: leader.id,
      createdById: leader.id,
      originKind: "LEADER_ASSIGNED",
      sourceKind: "TX_CATALOG",
      sourceRefId: txGshq?.id ?? null,
    },
  });

  const task3 = await prisma.task.create({
    data: {
      code: "DEMO-WF-003",
      title: `${PREFIX} Rà soát tờ khai trị giá thấp`,
      ownerId: staff1.id,
      unitId: unitNv.id,
      priority: "Trung bình",
      status: "COMPLETED",
      originalDeadline: new Date("2026-11-03T17:00:00.000Z"),
      currentDeadline: new Date("2026-11-03T17:00:00.000Z"),
      assignedQty: 10,
      completedQty: 10,
      quantityUnit: "tờ khai",
      completedDate: new Date("2026-11-01T00:00:00.000Z"),
      factorSnapshot: product?.convertFactor != null ? Number(product.convertFactor) : null,
      assignedById: leader.id,
      createdById: leader.id,
      originKind: "LEADER_ASSIGNED",
      sourceKind: product ? "QD1277_PRODUCT" : null,
      sourceRefId: product?.id ?? null,
    },
  });

  const task4 = await prisma.task.create({
    data: {
      code: "DEMO-WF-004",
      title: `${PREFIX} Tổng hợp báo cáo tuần 45`,
      ownerId: staff2.id,
      unitId: unitGs.id,
      priority: "Trung bình",
      status: "COMPLETED",
      originalDeadline: new Date("2026-11-07T17:00:00.000Z"),
      currentDeadline: new Date("2026-11-07T17:00:00.000Z"),
      assignedQty: 1,
      completedQty: 1,
      quantityUnit: "báo cáo",
      completedDate: new Date("2026-11-02T00:00:00.000Z"),
      assignedById: leader.id,
      createdById: leader.id,
      originKind: "LEADER_ASSIGNED",
      assignees: { create: [{ personId: staff1.id, role: "COLLABORATOR" }] },
    },
  });

  await prisma.taskParticipantResult.create({
    data: {
      taskId: task4.id,
      personId: staff1.id,
      role: "COLLABORATOR",
      partStatus: "ACCEPTED",
      partResultText: "Đã tổng hợp số liệu 12 hồ sơ và 8 lô hàng.",
      partCompletedOn: new Date("2026-11-02T00:00:00.000Z"),
      partProgressPercent: 100,
      submittedById: staff1.id,
      decidedById: leader.id,
      decidedAt: new Date("2026-11-02T08:00:00.000Z"),
      decisionNote: "Đồng ý, số liệu khớp.",
    },
  });

  await prisma.taskUpdate.createMany({
    data: [
      {
        taskId: task1.id,
        authorId: staff1.id,
        progressPercent: 100,
        statusBefore: "IN_PROGRESS",
        statusAfter: "WAITING_REVIEW",
        kind: "submit",
        notes: "Đã hoàn thành, trình lãnh đạo nghiệm thu.",
      },
      {
        taskId: task2.id,
        authorId: staff2.id,
        progressPercent: 40,
        statusBefore: "IN_PROGRESS",
        statusAfter: "IN_PROGRESS",
        kind: "progress",
        notes: "Đã giám sát 3/8 lô hàng.",
      },
      {
        taskId: task3.id,
        authorId: leader.id,
        progressPercent: 100,
        statusBefore: "WAITING_REVIEW",
        statusAfter: "COMPLETED",
        kind: "approve",
        notes: "Đồng ý nghiệm thu.",
      },
      {
        taskId: task4.id,
        authorId: leader.id,
        progressPercent: 100,
        statusBefore: "WAITING_REVIEW",
        statusAfter: "COMPLETED",
        kind: "approve",
        notes: "Đồng ý nghiệm thu.",
      },
    ],
  });

  // Liên kết kế hoạch để báo cáo theo kỳ nhìn thấy nhiệm vụ.
  await prisma.planTaskLink.createMany({
    data: [
      { planItemId: itemTthq.id, taskId: task1.id },
      { planItemId: itemGshq.id, taskId: task2.id },
      { planItemId: itemGshq.id, taskId: task4.id },
    ],
    skipDuplicates: true,
  });

  // Hai chiều Task ↔ Đầu việc.
  await prisma.personalWorkItem.update({
    where: { id: workItem1.id },
    data: { taskId: task1.id },
  });
  await prisma.personalWorkItem.update({
    where: { id: workItem2.id },
    data: { taskId: task2.id },
  });

  // Đồng bộ KQ tháng 11 cho 2 cán bộ để trang không trống.
  for (const person of [staff1, staff2]) {
    await syncMonthlyResultsFromTasks(person.id, YEAR, MONTH);
    await syncMonthlyResultsFromWorkItems(person.id, YEAR, MONTH);
    await syncMonthlyResultsFromParticipants(person.id, YEAR, MONTH);
  }

  return {
    plan: plan.id,
    workItems: [workItem1.id, workItem2.id, workItem3.id],
    tasks: [task1.id, task2.id, task3.id, task4.id],
    product: product?.code ?? null,
    tx: [txTthq?.code, txGshq?.code],
  };
}

async function check() {
  const tasks = await prisma.task.findMany({
    where: { title: { startsWith: PREFIX } },
    select: { code: true, title: true, status: true, assignedQty: true, completedQty: true },
    orderBy: { code: "asc" },
  });
  const workItems = await prisma.personalWorkItem.findMany({
    where: { title: { startsWith: PREFIX } },
    select: { title: true, reviewState: true, status: true },
    orderBy: { title: "asc" },
  });
  const plans = await prisma.plan.findMany({
    where: { title: { startsWith: PREFIX } },
    select: { title: true, status: true },
  });
  console.log("PLANS:", plans);
  console.log("WORK ITEMS:", workItems);
  console.log("TASKS:", tasks);
  const kq = await prisma.monthlyWorkResult.count({
    where: {
      periodYear: YEAR,
      periodMonth: MONTH,
      OR: [
        { title: { startsWith: PREFIX } },
        { subjectKind: "TASK_COLLABORATOR" },
      ],
    },
  });
  console.log("KQ tháng 11 (demo):", kq);
}

async function main() {
  const mode = process.argv[2] || "seed";
  if (mode === "--reset") {
    console.log("Đã xóa:", await reset());
    return;
  }
  if (mode === "--check") {
    await check();
    return;
  }
  console.log("Xóa dữ liệu demo cũ:", await reset());
  console.log("Tạo dữ liệu demo:", await seed());
  console.log("Xong. Đăng nhập demold01/demo123 để xem.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
