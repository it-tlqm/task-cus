import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/server/db";
import type { SessionUser } from "../src/server/auth";
import {
  BUSINESS_CONFIG_DEFAULTS,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_UI_LABELS,
  getDefaultBusinessConfig,
} from "../src/config/business-config";
import {
  exportBusinessConfig,
  getBusinessConfig,
  getDraftConfig,
  importBusinessConfig,
  publishConfig,
  resetConfig,
  sanitizeBusinessConfig,
  saveDraftConfig,
} from "../src/server/business-config";
import { defaultReportMeta, reportColumns } from "../src/server/briefing-report";
import { assertTaskStatusTransition, loadWorkflowPolicy } from "../src/server/task-transitions";
import { gradeForScore } from "../src/server/evaluation/evaluation-config";
import { computeScorePreview } from "../src/server/monthly-score";

let pass = 0;
let fail = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "[PASS]" : "[FAIL]"} ${label}${ok || detail === undefined ? "" : ` — ${JSON.stringify(detail)}`}`);
  if (ok) pass++;
  else fail++;
}
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

async function main() {
  console.log("=== Mặc định & chuẩn hóa ===");
  check("Có đủ 10 domain", Object.keys(BUSINESS_CONFIG_DEFAULTS).length === 10);
  check("Nhãn mặc định có My Work", DEFAULT_UI_LABELS.labels["my_work.title"] === "Công việc của tôi");
  check("Thông báo mặc định có quá hạn", DEFAULT_NOTIFICATIONS.events.taskOverdue?.enabled === true);
  const labels = sanitizeBusinessConfig("uiLabels", {
    labels: { "my_work.title": "Việc của tôi", "": "bỏ", x: "a".repeat(1000) },
  }) as any;
  check("Chuẩn hóa nhãn", labels.labels["my_work.title"] === "Việc của tôi" && !labels.labels[""]);
  check("Cắt nhãn quá dài", labels.labels.x.length === 500);

  const notifications = sanitizeBusinessConfig("notifications", {
    dueSoonHours: 999,
    maxWarningItems: 0,
    events: { taskOverdue: { enabled: true, title: "A", content: "B", actionLabel: "C", tagType: "danger" } },
  }) as any;
  check("Chặn giờ nhắc quá lớn", notifications.dueSoonHours === 168);
  check("Chặn số cảnh báo <= 0", notifications.maxWarningItems === 1);
  check("Giữ mẫu thông báo", notifications.events.taskOverdue.title === "A");

  const evaluation = sanitizeBusinessConfig("evaluation", {
    commonCriteriaMax: 200,
    taskResultMax: 70,
    latePenaltyPerDay: 1,
    reworkPenaltyPerItem: 0.2,
    selfGrades: ["A", "B"],
    grades: [{ code: "A", label: "Mức A", minScore: 90, maxScore: null }],
    autoApplyGrade: true,
  }) as any;
  check("Chặn điểm tiêu chí chung", evaluation.commonCriteriaMax === 100);
  check("Giữ cấu hình đánh giá", evaluation.selfGrades.length === 2 && evaluation.autoApplyGrade === true);

  const workflow = sanitizeBusinessConfig("workflow", {
    statuses: { IN_PROGRESS: { label: "Đang làm", color: "navy", terminal: false } },
    transitions: [{ from: "IN_PROGRESS", to: "WAITING_REVIEW", roles: ["STAFF"] }],
    rules: { allowSelfApprove: true, allowDeadlineChangeOnlyLeader: true, allowCancelOnlyLeader: true, blockResubmitWaiting: true },
  }) as any;
  check("Giữ chuyển trạng thái", workflow.transitions[0].to === "WAITING_REVIEW");
  check("Giữ quy tắc workflow", workflow.rules.allowSelfApprove === true);

  console.log("\n=== Áp dụng vào nghiệp vụ ===");
  const reportConfig = {
    title: "BÁO CÁO THỬ",
    subtitleTemplate: "Kỳ {{period}} từ {{start}} đến {{end}}",
    columns: {
      week: "Tuần {{week}}",
      month: "Lũy kế Tháng {{month}}",
      quarter: "Lũy kế Quý {{quarter}}",
      year: "Lũy kế Năm {{year}}",
    },
    fontFamily: "Times New Roman",
    fontSize: 13,
    watermark: "",
  };
  const anchors = { year: 2026, weekNumber: 44, month: 10, quarter: 4 };
  const meta = defaultReportMeta("MONTH", anchors, reportConfig);
  check("Tiêu đề báo cáo theo cấu hình", meta.title === "BÁO CÁO THỬ");
  check("Phụ đề báo cáo theo mẫu", meta.subtitle.includes("tháng 10/2026") && meta.subtitle.includes("01/10/2026"));
  const monthCols = reportColumns("MONTH", anchors, reportConfig);
  check("Tên cột tháng theo cấu hình", monthCols[0]?.label === "Tháng 10", monthCols[0]?.label);

  const grade = gradeForScore(85, getDefaultBusinessConfig<any>("evaluation"));
  check("Gợi ý xếp loại theo ngưỡng", grade?.label === "Hoàn thành tốt", grade);
  const score = computeScorePreview(
    [{ factor: 1, assignedQty: 10, completedQty: 8, lateDays: 2, reworkCount: 1 }],
    { latePenaltyPerDay: 0.25, reworkPenaltyPerItem: 0.25, taskResultMax: 70 }
  );
  check("Công thức điểm theo cấu hình", score.averageD === 60 && score.score70 === 42, score);

  const workflowPolicy = await loadWorkflowPolicy();
  let allowed = true;
  try {
    assertTaskStatusTransition({
      currentStatus: "WAITING_REVIEW",
      targetStatus: "COMPLETED",
      deadlineChanged: false,
      isLeader: true,
      isOwner: false,
      role: "UNIT_LEADER",
      policy: workflowPolicy,
    });
  } catch {
    allowed = false;
  }
  check("Cho phép chuyển trạng thái hợp lệ", allowed);

  let blocked = false;
  try {
    assertTaskStatusTransition({
      currentStatus: "IN_PROGRESS",
      targetStatus: "COMPLETED",
      deadlineChanged: false,
      isLeader: true,
      isOwner: false,
      role: "UNIT_LEADER",
      policy: workflowPolicy,
    });
  } catch {
    blocked = true;
  }
  check("Chặn chuyển trạng thái ngoài state machine", blocked);

  console.log("\n=== Lưu / phát hành / phạm vi (CSDL local) ===");
  const account = await prisma.account.findFirst({
    where: { status: "ACTIVE", person: { status: "ACTIVE" } },
    include: { person: true },
    orderBy: { username: "asc" },
  });
  const unit = await prisma.orgUnit.findFirst({ orderBy: { sortOrder: "asc" } });
  const role = await prisma.role.findFirst({ orderBy: { code: "asc" } });
  if (!account || !unit || !role) {
    console.log("[SKIP] CSDL local thiếu tài khoản/đơn vị/vai trò");
  } else {
    const user: SessionUser = {
      id: account.id,
      personId: account.personId,
      username: account.username,
      fullName: account.person.fullName,
      unitId: unit.id,
      role: "UNIT_LEADER",
      scopeType: "ORGANIZATION",
      scopeUnitId: null,
      permissions: ["system.config"],
    };

    const backup = await prisma.systemConfig.findMany({ where: { key: { startsWith: "cfg." } } });
    try {
      await prisma.systemConfig.deleteMany({ where: { key: { startsWith: "cfg." } } });

      await saveDraftConfig("uiLabels", { type: "GLOBAL" }, { labels: { "my_work.title": "Việc của tôi (global)" } }, user);
      await publishConfig("uiLabels", { type: "GLOBAL" }, user);
      const global = await getBusinessConfig<any>("uiLabels");
      check("Đọc cấu hình toàn hệ thống", global.labels["my_work.title"] === "Việc của tôi (global)");
      check("Giữ nhãn mặc định khác", global.labels["my_work.actions.add"] === "Thêm việc");

      await saveDraftConfig("notifications", { type: "UNIT", unitId: unit.id }, { dueSoonHours: 48 }, user);
      await publishConfig("notifications", { type: "UNIT", unitId: unit.id }, user);
      const withUnit = await getBusinessConfig<any>("notifications", { unitId: unit.id });
      const withoutUnit = await getBusinessConfig<any>("notifications");
      check("Đơn vị ghi đè giờ nhắc", withUnit.dueSoonHours === 48);
      check("Ngoài đơn vị giữ mặc định", withoutUnit.dueSoonHours === 24);

      await saveDraftConfig("uiLabels", { type: "ROLE", role: role.code }, { labels: { "my_work.title": "Việc của vai trò" } }, user);
      await publishConfig("uiLabels", { type: "ROLE", role: role.code }, user);
      const withRole = await getBusinessConfig<any>("uiLabels", { role: role.code });
      check("Vai trò ghi đè nhãn", withRole.labels["my_work.title"] === "Việc của vai trò");

      const draft = await getDraftConfig("uiLabels", { type: "ROLE", role: role.code });
      check("Đọc được bản nháp", !!draft);

      const exported = await exportBusinessConfig("uiLabels");
      check("Xuất cấu hình có dữ liệu", (exported.domains.uiLabels || []).length >= 2);

      const imported = await importBusinessConfig(
        { domains: { uiLabels: [{ scope: "GLOBAL", value: { labels: { "my_work.title": "Nhập từ file" } } }] } },
        user,
        { publish: true }
      );
      check("Nhập cấu hình", imported.imported === 1);
      const afterImport = await getBusinessConfig<any>("uiLabels");
      check("Nhập xong đọc được", afterImport.labels["my_work.title"] === "Nhập từ file");

      await resetConfig("uiLabels", { type: "GLOBAL" }, user);
      const afterReset = await getBusinessConfig<any>("uiLabels");
      check("Khôi phục mặc định", afterReset.labels["my_work.title"] === "Công việc của tôi");
    } finally {
      await prisma.systemConfig.deleteMany({ where: { key: { startsWith: "cfg." } } });
      for (const row of backup) {
        await prisma.systemConfig.upsert({ where: { key: row.key }, create: row, update: { value: row.value } });
      }
      await prisma.auditEvent.deleteMany({
        where: {
          action: {
            in: [
              "BUSINESS_CONFIG_DRAFT_SAVED",
              "BUSINESS_CONFIG_PUBLISHED",
              "BUSINESS_CONFIG_RESET",
              "BUSINESS_CONFIG_IMPORTED",
            ],
          },
        },
      });
    }
  }

  console.log("\n=== Gắn vào giao diện ===");
  const configPage = read("src/app/admin/config/page.tsx");
  check("Có trang Cấu hình nghiệp vụ", configPage.includes("Cấu hình nghiệp vụ"));
  check("Có lưu nháp / phát hành", configPage.includes("Lưu nháp") && configPage.includes("Phát hành"));
  check("Có phạm vi đơn vị/vai trò", configPage.includes("Theo đơn vị") && configPage.includes("Theo vai trò"));
  const shell = read("src/components/v5/V5Shell.tsx");
  check("Shell dùng formsRoutine config", shell.includes("formsRoutine"));
  const notificationsSrc = read("src/server/notifications.ts");
  check("Thông báo dùng template config", notificationsSrc.includes("renderTemplate"));
  const evaluationSrc = read("src/server/evaluation/assessment.ts");
  check("Đánh giá dùng config", evaluationSrc.includes("evaluationConfig.commonCriteriaMax"));
  const briefing = read("src/server/briefing-report.ts");
  check("Báo cáo dùng config", briefing.includes("reportConfig"));
  const workflowSrc = read("src/server/task-transitions.ts");
  check("Workflow dùng policy", workflowSrc.includes("policy.transitions.some"));
  const approval = read("src/server/approval-route.ts");
  check("Phê duyệt dùng maxDepth config", approval.includes("approvalConfig.maxDepth"));
  const metricsSrc = read("src/server/metrics.ts");
  check("Chất lượng dữ liệu dùng config", metricsSrc.includes("dataQuality.suspiciousLookbackDays"));
  const importSrc = read("src/lib/metric-excel-import.ts");
  check("Nhập Excel dùng profile", importSrc.includes("MetricImportProfile"));
  const templatePage = read("src/app/admin/report-templates/page.tsx");
  check("Có kho mẫu báo cáo", templatePage.includes("Mẫu Word / Excel"));

  console.log(`\nKẾT QUẢ: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
