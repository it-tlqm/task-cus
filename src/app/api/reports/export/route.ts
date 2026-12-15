import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/server/auth";
import { prisma } from "@/server/db";
import { checkPermission, getAuthorizedUnitIds } from "@/server/guard";
import { recordAuditEvent } from "@/server/audit";
import {
  generateLegacyReportWorkbook,
  generateDetailedReportWorkbook,
  appendScheduleSheet,
  LegacyReportGroupData,
  DetailedReportItem,
} from "@/lib/excel";
import { getReportSnapshotById } from "@/server/snapshots";
import { formatPeriodRangeFromDates } from "@/lib/period-helper";
import { UNIT_OFFICIAL_NAME } from "@/lib/unit-info";
import { formatVnDate, formatVnDateTimeParts } from "@/lib/datetime";
import { todayInVietnam } from "@/server/work-dates";

const VN_WEEKDAY_NAMES = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

/** Thứ trong tuần theo lịch Việt Nam (không phụ thuộc múi giờ máy chủ). */
function formatVnWeekday(value: Date | string): string {
  const datePart = formatVnDateTimeParts(value)?.date;
  if (!datePart) return "";
  const [y, m, d] = datePart.split("-").map(Number);
  return VN_WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export async function GET(req: NextRequest) {
  try {
    // 1. Kiểm tra xác thực phiên
    const user = await authenticateRequest(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role === "SYSTEM_ADMIN") {
      return NextResponse.json(
        { error: "Quản trị kỹ thuật không có quyền xuất dữ liệu nghiệp vụ đơn vị" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const templateType = searchParams.get("template") || "legacy"; // "legacy" (Mẫu A) hoặc "detailed" (Mẫu B)
    const planId = searchParams.get("planId");
    const periodId = searchParams.get("periodId");
    const requestedUnitId = searchParams.get("unitId");
    const exportScope = searchParams.get("scope");
    const requestedPersonId = searchParams.get("personId");

    const hasExportAllPermission = checkPermission(user, "reports.export") || user.role === "UNIT_LEADER" || user.role === "DEPARTMENT_LEADER";
    const isPersonalScope = exportScope === "personal" || user.role === "STAFF";

    // Chống IDOR: Cán bộ thường chỉ được xuất báo cáo cá nhân của chính mình.
    // Lãnh đạo hoặc tài khoản có quyền reports.export mới được xuất thay cho người khác.
    const targetPersonId = isPersonalScope
      ? (hasExportAllPermission && requestedPersonId ? requestedPersonId : user.personId)
      : requestedPersonId;

    let targetOfficer = null;
    if (targetPersonId) {
      targetOfficer = await prisma.person.findUnique({ where: { id: targetPersonId } });
    }

    const isOwnPersonalExport = isPersonalScope && targetPersonId === user.personId;

    // 2. Kiểm tra thẩm quyền xuất báo cáo: reports.export (Tiêu chí AT-17)
    if (!isOwnPersonalExport && !hasExportAllPermission) {
      await recordAuditEvent({
        actorId: user.id,
        action: "REPORT_EXPORT_BLOCKED",
        resourceType: "Report",
        newData: {
          reason: "Tài khoản thiếu quyền reports.export",
          role: user.role,
          username: user.username,
        },
      });

      return NextResponse.json(
        { error: "Bạn không có quyền xuất báo cáo Excel của người khác (Yêu cầu thẩm quyền reports.export)" },
        { status: 403 }
      );
    }

    // 3. Kiểm tra Scope Guard (Chống IDOR xuất trộm dữ liệu bộ phận khác)
    const authorizedUnits = await getAuthorizedUnitIds(user);
    if (requestedUnitId && authorizedUnits !== "ALL" && !authorizedUnits.includes(requestedUnitId)) {
      await recordAuditEvent({
        actorId: user.id,
        action: "IDOR_ATTEMPT_BLOCKED",
        resourceType: "Report",
        newData: {
          reason: "Cố tình xuất báo cáo của đơn vị ngoài phạm vi được phân công",
          requestedUnitId,
          authorizedUnits,
        },
      });

      return NextResponse.json(
        { error: "Bạn không có quyền xuất dữ liệu của đơn vị này (Phạm vi bảo vệ)" },
        { status: 403 }
      );
    }

    // Chống IDOR theo personId: cán bộ mục tiêu phải thuộc đơn vị trong phạm vi được phân công
    if (targetPersonId && targetPersonId !== user.personId && authorizedUnits !== "ALL") {
      const inScopePerson = await prisma.person.findFirst({
        where: {
          id: targetPersonId,
          assignments: { some: { unitId: { in: authorizedUnits } } },
        },
        select: { id: true },
      });
      if (!inScopePerson) {
        await recordAuditEvent({
          actorId: user.id,
          action: "IDOR_ATTEMPT_BLOCKED",
          resourceType: "Report",
          resourceId: targetPersonId,
          newData: {
            reason: "Cố tình xuất báo cáo cá nhân của cán bộ ngoài đơn vị được phân công",
            targetPersonId,
            authorizedUnits,
          },
        });
        return NextResponse.json(
          { error: "Bạn không có quyền xuất dữ liệu của cán bộ ngoài đơn vị phụ trách" },
          { status: 403 }
        );
      }
    }

    // Xác định bộ phận cần xuất
    let targetUnit = null;
    if (requestedUnitId) {
      targetUnit = await prisma.orgUnit.findUnique({ where: { id: requestedUnitId } });
    } else if (authorizedUnits !== "ALL" && authorizedUnits.length > 0) {
      targetUnit = await prisma.orgUnit.findUnique({ where: { id: authorizedUnits[0] } });
    }

    const unitName = UNIT_OFFICIAL_NAME;
    const departmentName = targetUnit ? targetUnit.name : "Toàn đơn vị";

    // 4. Nếu yêu cầu xuất từ Bản chụp số liệu (Snapshot), kết xuất từ dữ liệu bất biến đã chốt (Tiêu chí P1 FIX 05)
    const snapshotId = searchParams.get("snapshotId");
    if (snapshotId) {
      const snapshot = await getReportSnapshotById(snapshotId, user);
      if (!snapshot) {
        return NextResponse.json(
          { error: "Không tìm thấy bản chụp số liệu tương ứng để xuất báo cáo" },
          { status: 404 }
        );
      }

      const snapData = snapshot.snapshotData as any;
      const snapTasks = snapData.tasks || [];
      const periodTitle = `${snapshot.period?.title || snapshot.title} [BẢN CHỤP ĐÃ CHỐT: ${snapshot.code}]`;
      const snapDeptName = snapshot.scopeUnit?.name || departmentName;

      let workbook;
      let fileName = "";

      if (templateType === "detailed") {
        const detailedItems: DetailedReportItem[] = snapTasks.map((t: any) => ({
          id: t.id,
          code: t.code,
          title: t.title,
          groupName: "Nhiệm vụ công tác trọng tâm (Bản chụp đã chốt)",
          ownerName: t.ownerName,
          departmentName: t.unitName,
          collaborators: "Cán bộ phân công",
          priority: t.priority === "HIGH" || t.priority === "Cao" ? "Cao" : "Trung bình",
          deadlineText: t.currentDeadline ? formatVnDate(t.currentDeadline) : "Đúng hạn",
          progressPercent: t.status === "COMPLETED" || t.status === "DONE" ? 100 : t.hasIssue ? 40 : 75,
          status:
            t.status === "COMPLETED" || t.status === "DONE"
              ? "Hoàn thành"
              : t.status === "WAITING_REVIEW"
              ? "Chờ nghiệm thu"
              : t.hasIssue
              ? "Có vướng mắc"
              : "Đang thực hiện",
          issueNotes: t.hasIssue ? "Có vướng mắc trong ca trực" : undefined,
          actualResult: t.actualResultText || (t.status === "COMPLETED" ? "Đã nghiệm thu kết quả" : undefined),
        }));

        workbook = await generateDetailedReportWorkbook({
          periodTitle,
          unitName,
          departmentFilter: snapshot.scopeUnit?.name,
          items: detailedItems,
        });

        fileName = `BaoCao_Snapshot_${snapshot.code}_MauB.xlsx`;
      } else {
        const groupsData: LegacyReportGroupData[] = [
          {
            groupCode: "SNAPSHOT-TASKS",
            groupName: `Nhiệm vụ công tác đã chốt số liệu (${snapshot.code})`,
            sourceRow: 1,
            workItems: snapTasks.map((t: any) => ({
              title: t.title,
              ownerName: t.ownerName,
              priority: t.priority === "HIGH" || t.priority === "Cao" ? "Cao" : "Trung bình",
              expectedResult: "Theo kế hoạch đã chốt",
              actualResult: t.actualResultText || (t.status === "COMPLETED" ? "Đã nghiệm thu hoàn thành" : "Đang thực hiện"),
              status: t.status === "COMPLETED" ? "Hoàn thành" : "Đang thực hiện",
              dateText: t.currentDeadline ? formatVnDate(t.currentDeadline) : "Hàng ngày",
            })),
          },
        ];

        workbook = await generateLegacyReportWorkbook({
          periodTitle,
          unitName,
          departmentName: snapDeptName,
          groups: groupsData,
        });

        fileName = `BaoCao_Snapshot_${snapshot.code}_MauA.xlsx`;
      }

      await recordAuditEvent({
        actorId: user.id,
        action: "SNAPSHOT_REPORT_EXPORTED",
        resourceType: "ReportSnapshot",
        resourceId: snapshot.id,
        newData: {
          snapshotCode: snapshot.code,
          checksum: snapshot.checksum,
          templateType,
          fileName,
        },
      });

      const buffer = await workbook.xlsx.writeBuffer();
      return new NextResponse(Buffer.from(buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      });
    }

    // 5. Lấy thông tin Kỳ báo cáo (Dữ liệu động)
    let period = null;
    if (periodId) {
      period = await prisma.reportingPeriod.findUnique({ where: { id: periodId } });
    } else {
      period = await prisma.reportingPeriod.findFirst({
        where: { type: "WEEK" },
        orderBy: { startAt: "desc" },
      });
    }

    const rangeStr = period ? formatPeriodRangeFromDates(period.startAt, period.endAt) : "";
    const periodTitle = period
      ? (period.title.includes("(") ? period.title : `${period.title}${rangeStr ? ` (${rangeStr})` : ""}`)
      : "Kỳ báo cáo tuần";

    // 5. Truy vấn dữ liệu thực tế: 5 nhóm nghiệp vụ & Tasks
    const activityGroups = await prisma.activityGroup.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        templates: true,
      },
    });

    const unitFilter = requestedUnitId
      ? { unitId: requestedUnitId }
      : authorizedUnits === "ALL"
      ? {}
      : { unitId: { in: authorizedUnits } };

    let distinctTasks: any[] = [];
    let workItems: any[] = [];
    let selectedPlan: any = null;

    if (planId) {
      // TRƯỜNG HỢP 1: Xuất theo Plan cụ thể (Từ màn hình Kế hoạch /plans)
      // Phạm vi dữ liệu TUÂN THỦ 100% Kế hoạch đang chọn, không kéo Task/WorkItem ngoài kế hoạch
      selectedPlan = await prisma.plan.findUnique({
        where: { id: planId },
        include: {
          period: true,
          unit: true,
          items: {
            include: {
              group: true,
              workItems: {
                include: {
                  person: true,
                  group: true,
                  template: { include: { group: true } },
                },
                orderBy: { sortOrder: "asc" },
              },
              taskLinks: {
                include: {
                  task: {
                    include: {
                      owner: true,
                      unit: true,
                      assignees: { include: { person: true } },
                      planLinks: {
                        include: {
                          planItem: {
                            include: {
                              group: true,
                              plan: true,
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            orderBy: { sortOrder: "asc" },
          },
        },
      });

      if (!selectedPlan) {
        return NextResponse.json({ error: "Không tìm thấy kế hoạch được yêu cầu" }, { status: 404 });
      }

      if (authorizedUnits !== "ALL" && !authorizedUnits.includes(selectedPlan.unitId)) {
        return NextResponse.json({ error: "Bạn không có quyền truy cập kế hoạch của bộ phận này" }, { status: 403 });
      }

      if (selectedPlan.period) {
        period = selectedPlan.period;
      }
      if (selectedPlan.unit) {
        targetUnit = selectedPlan.unit;
      }

      let planWorkItems = selectedPlan.items.flatMap((pi: any) => pi.workItems);
      let planTasks: any[] = [];
      selectedPlan.items.forEach((pi: any) => {
        pi.taskLinks?.forEach((tl: any) => {
          if (tl.task) planTasks.push(tl.task);
        });
      });

      const distinctPlanTaskMap = new Map<string, any>();
      for (const t of planTasks) {
        if (!distinctPlanTaskMap.has(t.id)) {
          distinctPlanTaskMap.set(t.id, t);
        }
      }
      distinctTasks = Array.from(distinctPlanTaskMap.values());

      if (isPersonalScope && targetPersonId) {
        planWorkItems = planWorkItems.filter((w: any) => w.personId === targetPersonId);
        distinctTasks = distinctTasks.filter(
          (t: any) => t.ownerId === targetPersonId || t.assignees.some((a: any) => a.personId === targetPersonId)
        );
      }

      workItems = planWorkItems;
    } else {
      // TRƯỜNG HỢP 2: Xuất tổng hợp theo kỳ (Không chỉ định planId)
      // Task BẮT BUỘC phải liên kết với Kế hoạch thuộc kỳ này (Loại bỏ hoàn toàn lọc lỏng theo deadline)
      const taskPeriodWhere = period
        ? {
            planLinks: {
              some: {
                planItem: {
                  plan: {
                    periodId: period.id,
                  },
                },
              },
            },
          }
        : {};

      const taskPersonalWhere = isPersonalScope && targetPersonId
        ? {
            OR: [
              { ownerId: targetPersonId },
              { assignees: { some: { personId: targetPersonId } } },
            ],
          }
        : {};

      const tasks = await prisma.task.findMany({
        where: {
          ...unitFilter,
          ...taskPeriodWhere,
          ...taskPersonalWhere,
        },
        include: {
          owner: true,
          unit: true,
          assignees: {
            include: {
              person: true,
            },
          },
          planLinks: {
            include: {
              planItem: {
                include: {
                  group: true,
                  plan: true,
                },
              },
            },
          },
        },
      });

      const distinctTaskMap = new Map<string, typeof tasks[0]>();
      for (const t of tasks) {
        if (!distinctTaskMap.has(t.id)) {
          distinctTaskMap.set(t.id, t);
        }
      }
      distinctTasks = Array.from(distinctTaskMap.values());

      const scopedUnitIds = requestedUnitId
        ? [requestedUnitId]
        : authorizedUnits === "ALL"
          ? null
          : authorizedUnits;
      workItems = await prisma.personalWorkItem.findMany({
        where: {
          ...(period ? { periodId: period.id } : {}),
          ...(targetPersonId ? { personId: targetPersonId } : {}),
          ...(scopedUnitIds
            ? { person: { assignments: { some: { unitId: { in: scopedUnitIds } } } } }
            : {}),
        },
        include: {
          person: true,
          group: true,
          template: {
            include: {
              group: true,
            },
          },
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
    }

    const planRangeStr = selectedPlan?.period
      ? formatPeriodRangeFromDates(selectedPlan.period.startAt, selectedPlan.period.endAt)
      : "";
    const finalPeriodTitle = selectedPlan
      ? `${selectedPlan.period?.title || "Kế hoạch tuần"}${planRangeStr ? ` (${planRangeStr})` : ""} - ${selectedPlan.title}`
      : periodTitle;

    // Lịch công tác trong kỳ: việc đến hạn + nghỉ phép đã duyệt (xuất kèm sheet riêng).
    const scheduleRange = selectedPlan?.period
      ? { start: new Date(selectedPlan.period.startAt), end: new Date(selectedPlan.period.endAt) }
      : period
        ? { start: new Date(period.startAt), end: new Date(period.endAt) }
        : null;

    const scheduleTasks = scheduleRange
      ? await prisma.task.findMany({
          where: {
            status: { not: "CANCELED" },
            currentDeadline: { gte: scheduleRange.start, lte: scheduleRange.end },
            ...unitFilter,
            ...(isPersonalScope && targetPersonId
              ? {
                  OR: [
                    { ownerId: targetPersonId },
                    { assignees: { some: { personId: targetPersonId } } },
                  ],
                }
              : {}),
          },
          include: { owner: { select: { fullName: true } } },
          orderBy: { currentDeadline: "asc" },
          take: 200,
        })
      : [];

    const leaveScopedUnitIds = requestedUnitId
      ? [requestedUnitId]
      : authorizedUnits === "ALL"
        ? null
        : authorizedUnits;
    const scheduleLeaves = scheduleRange
      ? await prisma.leaveRequest.findMany({
          where: {
            status: "APPROVED",
            startDate: { lte: scheduleRange.end },
            endDate: { gte: scheduleRange.start },
            ...(isPersonalScope && targetPersonId ? { personId: targetPersonId } : {}),
            ...(leaveScopedUnitIds
              ? { person: { assignments: { some: { unitId: { in: leaveScopedUnitIds } } } } }
              : {}),
          },
          include: { person: { select: { fullName: true } } },
          orderBy: { startDate: "asc" },
          take: 200,
        })
      : [];

    let workbook;
    let fileName = "";

    if (templateType === "detailed") {
      // -------------------------------------------------------------
      // MẪU B: BÁO CÁO CHI TIẾT THEO ĐẦU VIỆC & NHIỆM VỤ
      // -------------------------------------------------------------
      const detailedItems: DetailedReportItem[] = [];

      // Đưa từng Task vào bảng chi tiết
      distinctTasks.forEach((t) => {
        const groupName =
          t.planLinks.length > 0 && t.planLinks[0].planItem.group
            ? t.planLinks[0].planItem.group.name
            : "Nhiệm vụ công tác trọng tâm";

        const collabs = t.assignees.map((a: any) => a.person.fullName).join(", ");
        const deadlineStr = t.currentDeadline
          ? formatVnDate(t.currentDeadline)
          : "Đúng hạn kỳ";

        detailedItems.push({
          id: t.id,
          code: t.code,
          title: t.title,
          groupName,
          ownerName: t.owner.fullName,
          departmentName: t.unit.name,
          collaborators: collabs,
          priority: t.priority === "HIGH" ? "Cao" : t.priority === "LOW" ? "Thấp" : "Trung bình",
          deadlineText: deadlineStr,
          progressPercent: t.status === "COMPLETED" ? 100 : t.hasIssue ? 40 : 75,
          status:
            t.status === "COMPLETED"
              ? "Hoàn thành"
              : t.status === "WAITING_REVIEW"
              ? "Chờ nghiệm thu"
              : t.hasIssue
              ? "Có vướng mắc"
              : "Đang thực hiện",
          issueNotes: t.issueNotes || undefined,
          actualResult: t.actualResultText || undefined,
        });
      });

      // Bổ sung đầu việc cá nhân nếu có
      workItems.forEach((w) => {
        const groupName = w.template?.group?.name || "Thủ tục hải quan thường xuyên";
        detailedItems.push({
          id: w.id,
          code: `CV-CN-${w.sortOrder || 1}`,
          title: w.title,
          groupName,
          ownerName: w.person.fullName,
          departmentName,
          priority: "Trung bình",
          deadlineText: "Theo ca trực",
          progressPercent: 100,
          status: "Hoàn thành",
          actualResult: "Đã hoàn thành kiểm tra đối chiếu",
        });
      });

      workbook = await generateDetailedReportWorkbook({
        periodTitle,
        unitName,
        departmentFilter: targetUnit?.name,
        items: detailedItems,
      });

      fileName = `BaoCao_ChiTiet_DauViec_MauB_HQTL_${todayInVietnam()}.xlsx`;
    } else {
      // -------------------------------------------------------------
      // MẪU A: BÁO CÁO TRUYỀN THỐNG (Biểu Kế Hoạch Tuần 8 Cột Gốc)
      // -------------------------------------------------------------
      const groupsData: LegacyReportGroupData[] = activityGroups.map((group) => {
        // Chỉ lấy các Task có liên kết rõ ràng với nhóm nghiệp vụ này (không tự ý gán Task chưa phân nhóm vào Nhóm I)
        const matchedTasks = distinctTasks.filter((t: any) =>
          t.planLinks.some((l: any) => l.planItem?.groupId === group.id)
        );

        // Chỉ lấy các đầu việc cá nhân thuộc đúng nhóm này
        const matchedWorkItems = workItems.filter(
          (w: any) => w.groupId === group.id || w.template?.groupId === group.id
        );

        const items: Array<{
          id?: string;
          title: string;
          ownerName: string;
          collaboratorName?: string;
          priority: string;
          expectedResult?: string;
          actualResult?: string;
          status: string;
          dateText?: string;
        }> = [];

        matchedTasks.forEach((t) => {
          const isOwner = t.ownerId === targetPersonId;
          const isPersonalReport = isPersonalScope && targetOfficer;

          let itemTitle = t.title;
          let ownerDisplay = t.owner.fullName;
          let collabDisplay = t.assignees.map((a: any) => a.person.fullName).join(", ") || t.unit.name;

          if (isPersonalScope && targetOfficer) {
            if (isOwner) {
              ownerDisplay = targetOfficer.fullName;
              const otherAssignees = t.assignees
                .filter((a: any) => a.personId !== targetPersonId)
                .map((a: any) => a.person.fullName);
              collabDisplay = otherAssignees.length > 0 ? otherAssignees.join(", ") : t.unit.name;
            } else {
              itemTitle = `[Phối hợp] ${t.title}`;
              ownerDisplay = `${t.owner.fullName} (Chủ trì)`;
              collabDisplay = `Phối hợp: ${targetOfficer.fullName}`;
            }
          }

          const deadlineStr = t.currentDeadline ? formatVnDate(t.currentDeadline) : "";
          const displayTitleWithDeadline = deadlineStr ? `${itemTitle} (Hạn: ${deadlineStr})` : itemTitle;
          const displayExpected = t.expectedResultText
            ? `${t.expectedResultText}${deadlineStr ? ` [Hạn chót: ${deadlineStr}]` : ""}`
            : deadlineStr
            ? `Hạn hoàn thành: ${deadlineStr}`
            : "Theo quy chế";

          items.push({
            id: t.id,
            title: displayTitleWithDeadline,
            ownerName: ownerDisplay,
            collaboratorName: collabDisplay,
            priority: t.priority === "HIGH" ? "Cao" : t.priority === "LOW" ? "Thấp" : "Trung bình",
            expectedResult: displayExpected,
            actualResult: t.actualResultText || (t.status === "COMPLETED" ? "Đã hoàn thành" : "Đang thực hiện"),
            status: t.status === "COMPLETED" ? "Đã hoàn thành" : "Đang thực hiện",
            dateText: "Trong tuần", // Phân biệt rõ ngày thực hiện trong tuần thay vì gán deadline
          });
        });

        matchedWorkItems.forEach((w) => {
          let dateStr = w.dateText;
          if (!dateStr && w.workDate) {
            dateStr = `${formatVnWeekday(w.workDate)} (${formatVnDate(w.workDate)})`;
          }
          if (!dateStr) dateStr = "Cả tuần";

          items.push({
            id: w.id,
            title: w.title,
            ownerName: w.person.fullName,
            collaboratorName: w.coordinationUnit || undefined,
            priority: w.priority || "Trung bình",
            expectedResult: w.expectedResult || "Hoàn thành đúng tiến độ nghiệp vụ",
            actualResult: w.status === "COMPLETED" ? "Đã hoàn thành" : "Đang thực hiện",
            status:
              w.status === "COMPLETED"
                ? "Đã hoàn thành"
                : w.status === "NOT_STARTED"
                ? "Chưa thực hiện"
                : "Đang thực hiện",
            dateText: dateStr,
          });
        });

        return {
          groupCode: group.code,
          groupName: group.name,
          sourceRow: group.sourceRow,
          workItems: items,
        };
      });

      // Thu thập các Task và WorkItem chưa phân nhóm nghiệp vụ (Không tự ý ép vào Nhóm I)
      const unassignedTasks = distinctTasks.filter(
        (t: any) => !t.planLinks.some((l: any) => activityGroups.some((g) => g.id === l.planItem?.groupId))
      );
      const unassignedWorkItems = workItems.filter(
        (w: any) => !activityGroups.some((g) => g.id === w.groupId || g.id === w.template?.groupId)
      );

      const unassignedItems: Array<{
        id?: string;
        title: string;
        ownerName: string;
        collaboratorName?: string;
        priority: string;
        expectedResult?: string;
        actualResult?: string;
        status: string;
        dateText?: string;
      }> = [];

      unassignedTasks.forEach((t: any) => {
        const isOwner = t.ownerId === targetPersonId;
        let itemTitle = t.title;
        let ownerDisplay = t.owner.fullName;
        let collabDisplay = t.assignees.map((a: any) => a.person.fullName).join(", ") || t.unit.name;

        if (isPersonalScope && targetOfficer) {
          if (isOwner) {
            ownerDisplay = targetOfficer.fullName;
            const otherAssignees = t.assignees
              .filter((a: any) => a.personId !== targetPersonId)
              .map((a: any) => a.person.fullName);
            collabDisplay = otherAssignees.length > 0 ? otherAssignees.join(", ") : t.unit.name;
          } else {
            itemTitle = `[Phối hợp] ${t.title}`;
            ownerDisplay = `${t.owner.fullName} (Chủ trì)`;
            collabDisplay = `Phối hợp: ${targetOfficer.fullName}`;
          }
        }

        const deadlineStr = t.currentDeadline ? formatVnDate(t.currentDeadline) : "";
        const displayTitleWithDeadline = deadlineStr ? `${itemTitle} (Hạn: ${deadlineStr})` : itemTitle;
        const displayExpected = t.expectedResultText
          ? `${t.expectedResultText}${deadlineStr ? ` [Hạn chót: ${deadlineStr}]` : ""}`
          : deadlineStr
          ? `Hạn hoàn thành: ${deadlineStr}`
          : "Theo quy chế";

        unassignedItems.push({
          id: t.id,
          title: displayTitleWithDeadline,
          ownerName: ownerDisplay,
          collaboratorName: collabDisplay,
          priority: t.priority === "HIGH" ? "Cao" : t.priority === "LOW" ? "Thấp" : "Trung bình",
          expectedResult: displayExpected,
          actualResult: t.actualResultText || (t.status === "COMPLETED" ? "Đã hoàn thành" : "Đang thực hiện"),
          status: t.status === "COMPLETED" ? "Đã hoàn thành" : "Đang thực hiện",
          dateText: "Trong tuần", // Phân biệt rõ ngày thực hiện trong tuần thay vì gán deadline
        });
      });

      unassignedWorkItems.forEach((w: any) => {
        let dateStr = w.dateText;
        if (!dateStr && w.workDate) {
          dateStr = `${formatVnWeekday(w.workDate)} (${formatVnDate(w.workDate)})`;
        }
        if (!dateStr) dateStr = "Cả tuần";

        unassignedItems.push({
          id: w.id,
          title: w.title,
          ownerName: w.person.fullName,
          collaboratorName: w.coordinationUnit || undefined,
          priority: w.priority || "Trung bình",
          expectedResult: w.expectedResult || "Hoàn thành đúng tiến độ nghiệp vụ",
          actualResult: w.status === "COMPLETED" ? "Đã hoàn thành" : "Đang thực hiện",
          status:
            w.status === "COMPLETED"
              ? "Đã hoàn thành"
              : w.status === "NOT_STARTED"
              ? "Chưa thực hiện"
              : "Đang thực hiện",
          dateText: dateStr,
        });
      });

      workbook = await generateLegacyReportWorkbook({
        periodTitle: finalPeriodTitle,
        unitName,
        departmentName: targetUnit?.name || selectedPlan?.unit?.name || departmentName,
        officerName: targetOfficer ? targetOfficer.fullName : undefined,
        groups: groupsData,
        unassignedItems: unassignedItems.length > 0 ? unassignedItems : undefined,
      });

      fileName = `BaoCao_KeHoachTuan_MauA_HQTL_${todayInVietnam()}.xlsx`;
    }

    // Sheet "Lịch công tác" dùng chung cho cả Mẫu A và Mẫu B.
    appendScheduleSheet(workbook, {
      periodTitle: finalPeriodTitle,
      unitName,
      departmentName,
      tasks: scheduleTasks.map((task: any) => ({
        title: task.title,
        ownerName: task.owner?.fullName || "",
        deadline: task.currentDeadline,
        status:
          task.status === "COMPLETED" || task.status === "DONE"
            ? "Hoàn thành"
            : task.status === "WAITING_REVIEW"
              ? "Chờ nghiệm thu"
              : task.status === "IN_PROGRESS"
                ? "Đang thực hiện"
                : "Chưa bắt đầu",
      })),
      leaves: scheduleLeaves.map((leave) => ({
        personName: leave.person.fullName,
        type: leave.type,
        startDate: leave.startDate,
        endDate: leave.endDate,
        reason: leave.reason,
      })),
    });

    // 6. Ghi Audit Log xuất file báo cáo
    await recordAuditEvent({
      actorId: user.id,
      action: "REPORT_EXPORTED",
      resourceType: "Report",
      newData: {
        templateType,
        fileName,
        periodTitle,
        unitId: targetUnit?.id || "ALL",
      },
    });

    // 7. Kết xuất buffer và trả về HTTP Streaming Response
    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err: any) {
    console.error("Error in GET /api/reports/export:", err);
    return NextResponse.json(
      { error: err.message || "Lỗi khi xuất file báo cáo Excel" },
      { status: 500 }
    );
  }
}
