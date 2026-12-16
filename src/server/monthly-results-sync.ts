import { prisma } from "./db";

const DAY_MS = 86_400_000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Ranh giới đầu/cuối tháng chính xác theo giờ Việt Nam (UTC+7), độc lập với TZ máy chủ. */
function vietnamMonthBounds(year: number, month: number): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(year, month - 1, 1, -7, 0, 0, 0)),
    end: new Date(Date.UTC(year, month, 0, 16, 59, 59, 999)),
  };
}

/** Xác định (năm, tháng) theo giờ Việt Nam của một mốc thời gian. */
function vietnamYearMonth(value: Date | string): { year: number; month: number } {
  const shifted = new Date(new Date(value).getTime() + VN_OFFSET_MS);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 };
}

/** Tải tập ID dòng KQ tháng đã được sửa tay qua PATCH để đồng bộ không ghi đè. */
async function loadManuallyEditedResultIds(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await prisma.auditEvent.findMany({
    where: {
      action: "MONTHLY_RESULT_UPDATE",
      resourceType: "MonthlyWorkResult",
      resourceId: { in: ids },
    },
    select: { resourceId: true },
    distinct: ["resourceId"],
  });
  return new Set(rows.map((r) => r.resourceId).filter((id): id is string => Boolean(id)));
}

/**
 * Đồng bộ nhiệm vụ trong tháng vào KQ tháng.
 * - Lấy cả việc được giao và việc tự tạo (mọi nhiệm vụ của người dùng trong tháng).
 * - Quy tắc #14: nhiệm vụ có hạn tháng nào gắn về tháng hạn đó để tránh đếm trùng khi xong sang tháng sau.
 * - Bảo toàn dòng đã chỉnh sửa thủ công (MONTHLY_RESULT_UPDATE) và các dòng thủ công không gắn nhiệm vụ.
 * - Chạy lại nhiều lần vẫn idempotent.
 */
export async function syncMonthlyResultsFromTasks(
  personId: string,
  year: number,
  month: number
): Promise<{ processed: number }> {
  const { start, end } = vietnamMonthBounds(year, month);

  const tasks = await prisma.task.findMany({
    where: {
      ownerId: personId,
      status: { not: "CANCELED" },
      OR: [
        { currentDeadline: { gte: start, lte: end } },
        { completedDate: { gte: start, lte: end } },
      ],
    },
    select: {
      id: true,
      title: true,
      status: true,
      expectedResultText: true,
      actualResultText: true,
      assignedQty: true,
      completedQty: true,
      quantityUnit: true,
      factorSnapshot: true,
      currentDeadline: true,
      completedDate: true,
      workItemId: true,
      workItem: {
        select: {
          assignedQty: true,
          quantityUnit: true,
          factorSnapshot: true,
          productItemId: true,
          catalogEntry: {
            select: {
              convertFactor: true,
              defaultProductItemId: true,
              defaultProduct: {
                select: {
                  id: true,
                  convertFactor: true,
                  status: true,
                  version: { select: { status: true } },
                },
              },
            },
          },
          linkedProducts: {
            select: {
              productItemId: true,
              factorSnapshot: true,
              reviewState: true,
              productItem: { select: { convertFactor: true } },
            },
          },
        },
      },
      sourceKind: true,
      sourceRefId: true,
      assignedById: true,
      ownerId: true,
    },
  });

  // Đếm số lần trả lại/mở lại một lần cho cả tháng (tránh N+1 query theo từng nhiệm vụ).
  const reworkGroups = tasks.length
    ? await prisma.taskUpdate.groupBy({
        by: ["taskId"],
        where: {
          taskId: { in: tasks.map((task) => task.id) },
          kind: { in: ["return", "reopen"] },
        },
        _count: { _all: true },
      })
    : [];
  const reworkByTask = new Map(
    reworkGroups.map((row) => [row.taskId, row._count._all])
  );

  // Kiểm tra trước các dòng hiện có của cán bộ để tránh ghi đè chỉnh sửa thủ công.
  const existingTaskRows = tasks.length
    ? await prisma.monthlyWorkResult.findMany({
        where: { personId, periodYear: { in: [year - 1, year, year + 1] } },
        select: { id: true },
      })
    : [];
  const manualTaskIds = await loadManuallyEditedResultIds(existingTaskRows.map((r) => r.id));

  for (const task of tasks) {
    // Quy tắc #14 (tất định): nếu có hạn xử lý, nhiệm vụ thuộc tháng của hạn (không phụ thuộc tháng nào được xem trước).
    if (task.currentDeadline) {
      const dueYm = vietnamYearMonth(task.currentDeadline);
      if (dueYm.year !== year || dueYm.month !== month) {
        continue;
      }
    }
    // Nguồn sản phẩm: ưu tiên QĐ1277 trực tiếp trên nhiệm vụ, sau đó đến
    // đầu việc kế hoạch / liên kết sản phẩm (trường hợp nhiệm vụ có cả TX và QĐ1277).
    const linkedProduct =
      task.workItem?.linkedProducts.find((p) => p.reviewState === "CONFIRMED") ||
      task.workItem?.linkedProducts[0] ||
      null;
    // Ánh xạ mặc định từ Danh mục TX -> Sản phẩm QĐ1277 (chỉ dùng khi đã cấu hình & sản phẩm đang ACTIVE).
    let txDefaultProduct: { id: string; convertFactor: number | null } | null = null;
    const wiDefault = task.workItem?.catalogEntry?.defaultProduct;
    if (wiDefault && wiDefault.status === "ACTIVE" && wiDefault.version?.status === "ACTIVE") {
      txDefaultProduct = { id: wiDefault.id, convertFactor: wiDefault.convertFactor ?? null };
    } else if (task.sourceKind === "TX_CATALOG" && task.sourceRefId) {
      const txEntry = await prisma.workCatalogEntry.findUnique({
        where: { id: task.sourceRefId },
        select: {
          defaultProduct: {
            select: {
              id: true,
              convertFactor: true,
              status: true,
              version: { select: { status: true } },
            },
          },
        },
      });
      if (
        txEntry?.defaultProduct &&
        txEntry.defaultProduct.status === "ACTIVE" &&
        txEntry.defaultProduct.version?.status === "ACTIVE"
      ) {
        txDefaultProduct = {
          id: txEntry.defaultProduct.id,
          convertFactor: txEntry.defaultProduct.convertFactor ?? null,
        };
      }
    }

    const productItemId =
      (task.sourceKind === "QD1277_PRODUCT" && task.sourceRefId
        ? task.sourceRefId
        : null) ||
      task.workItem?.productItemId ||
      linkedProduct?.productItemId ||
      txDefaultProduct?.id ||
      null;

    let factor =
      task.factorSnapshot ??
      task.workItem?.factorSnapshot ??
      linkedProduct?.factorSnapshot ??
      linkedProduct?.productItem?.convertFactor ??
      txDefaultProduct?.convertFactor ??
      null;
    if (factor === null || factor === undefined) {
      if (productItemId) {
        const product = await prisma.productItem.findUnique({
          where: { id: productItemId },
          select: { convertFactor: true },
        });
        factor = product?.convertFactor ?? null;
      } else if (task.sourceKind === "TX_CATALOG" && task.sourceRefId) {
        const entry = await prisma.workCatalogEntry.findUnique({
          where: { id: task.sourceRefId },
          select: { convertFactor: true },
        });
        factor = entry?.convertFactor == null ? null : Number(entry.convertFactor);
      }
    }

    const lateDays =
      task.completedDate && task.currentDeadline
        ? Math.max(
            0,
            Math.floor(
              (new Date(task.completedDate).getTime() - new Date(task.currentDeadline).getTime()) /
                DAY_MS
            )
          )
        : 0;

    const reworkCount = reworkByTask.get(task.id) ?? 0;

    const idempotencyKey = `task:${task.id}:${year}-${month}`;
    // Ràng buộc unique của MonthlyWorkResult là (personId, workItemId) toàn cục,
    // không theo tháng. Phải tìm bản ghi cũ trên mọi kỳ; nếu chỉ lọc theo tháng
    // hiện tại sẽ bỏ sót kết quả tháng trước và create() bị P2002.
    const existing = await prisma.monthlyWorkResult.findFirst({
      where: {
        personId,
        OR: [
          { taskId: task.id },
          { idempotencyKey },
          ...(task.workItemId ? [{ workItemId: task.workItemId }] : []),
        ],
      },
      select: { id: true, productItemId: true, factorSnapshot: true },
    });

    // KHÔNG bịa số lượng giao = 1 khi nhiệm vụ chưa khai báo số lượng (tuân thủ nguyên tắc QĐ1277: thiếu dữ liệu phải hiện rõ để bổ sung).
    const assignedQty = task.assignedQty ?? task.workItem?.assignedQty ?? null;
    const completedQty =
      task.completedQty ??
      (assignedQty !== null && (task.status === "COMPLETED" || task.status === "DONE")
        ? assignedQty
        : null);

    const effectiveProductId = productItemId ?? existing?.productItemId ?? null;
    const effectiveFactor = factor ?? existing?.factorSnapshot ?? null;

    const data = {
      taskId: task.id,
      title: task.title,
      outputText: task.expectedResultText || task.actualResultText || task.title,
      assignedQty,
      completedQty,
      dueDate: task.currentDeadline,
      completedDate: task.completedDate,
      factorSnapshot: effectiveFactor,
      lateCount: lateDays,
      reworkCount,
      productItemId: effectiveProductId,
      workItemId: task.workItemId,
      needsReview: effectiveProductId ? false : true,
      subjectKind: "TASK",
      subjectId: task.id,
      createdById: task.assignedById || task.ownerId,
    };

    if (existing) {
      if (manualTaskIds.has(existing.id)) continue;
      await prisma.monthlyWorkResult.update({
        where: { id: existing.id },
        data,
      });
    } else {
      try {
        await prisma.monthlyWorkResult.create({
          data: {
            ...data,
            personId,
            periodYear: year,
            periodMonth: month,
            idempotencyKey,
          },
        });
      } catch (err: any) {
        // Hai tiến trình đồng bộ chạy đồng thời: unique index chặn ở tầng DB.
        // Tìm lại bản ghi vừa được tiến trình kia tạo và cập nhật thay vì báo lỗi.
        if (err?.code !== "P2002") throw err;
        const raced = await prisma.monthlyWorkResult.findFirst({
          where: {
            personId,
            OR: [
              { taskId: task.id },
              { idempotencyKey },
              ...(task.workItemId ? [{ workItemId: task.workItemId }] : []),
            ],
          },
          select: { id: true },
        });
        if (!raced) throw err;
        await prisma.monthlyWorkResult.update({ where: { id: raced.id }, data });
      }
    }
  }
  return { processed: tasks.length };
}

/**
 * Đồng bộ đầu việc kế hoạch (Việc của tôi) đã hoàn thành vào KQ tháng.
 * Chỉ lấy đầu việc KHÔNG có nhiệm vụ liên kết — đầu việc có nhiệm vụ đã được
 * đồng bộ theo nhiệm vụ để tránh ghi trùng.
 */
export async function syncMonthlyResultsFromWorkItems(
  personId: string,
  year: number,
  month: number
): Promise<{ processed: number }> {
  const { start, end } = vietnamMonthBounds(year, month);

  const items = await prisma.personalWorkItem.findMany({
    where: {
      personId,
      taskId: null,
      status: { not: "DISCONTINUED" },
      OR: [
        { dueDate: { gte: start, lte: end } },
        { completedDate: { gte: start, lte: end } },
      ],
    },
    select: {
      id: true,
      title: true,
      status: true,
      assignedQty: true,
      completedQty: true,
      factorSnapshot: true,
      dueDate: true,
      completedDate: true,
      reviewState: true,
      resultText: true,
      productItemId: true,
      catalogEntryId: true,
      product: { select: { convertFactor: true } },
      catalogEntry: {
        select: {
          convertFactor: true,
          defaultProduct: {
            select: {
              id: true,
              convertFactor: true,
              status: true,
              version: { select: { status: true } },
            },
          },
        },
      },
    },
  });

  const existingWiRows = items.length
    ? await prisma.monthlyWorkResult.findMany({
        where: { personId, periodYear: { in: [year - 1, year, year + 1] } },
        select: { id: true },
      })
    : [];
  const manualWiIds = await loadManuallyEditedResultIds(existingWiRows.map((r) => r.id));

  for (const item of items) {
    if (item.dueDate) {
      const dueYm = vietnamYearMonth(item.dueDate);
      if (dueYm.year !== year || dueYm.month !== month) continue;
    }
    const defaultMappedProduct =
      item.catalogEntry?.defaultProduct &&
      item.catalogEntry.defaultProduct.status === "ACTIVE" &&
      item.catalogEntry.defaultProduct.version?.status === "ACTIVE"
        ? item.catalogEntry.defaultProduct
        : null;
    const catalogFactor =
      item.catalogEntry?.convertFactor == null
        ? null
        : Number(item.catalogEntry.convertFactor);
    const resolvedProductId = item.productItemId ?? defaultMappedProduct?.id ?? null;
    const factor =
      item.factorSnapshot ??
      item.product?.convertFactor ??
      defaultMappedProduct?.convertFactor ??
      catalogFactor ??
      null;

    // KHÔNG bịa số lượng giao = 1 khi đầu việc chưa khai báo số lượng.
    const assignedQty = item.assignedQty ?? null;
    const completedQty =
      item.completedQty ?? (assignedQty !== null && item.completedDate ? assignedQty : null);
    const lateDays =
      item.completedDate && item.dueDate
        ? Math.max(
            0,
            Math.floor(
              (new Date(item.completedDate).getTime() - new Date(item.dueDate).getTime()) /
                DAY_MS
            )
          )
        : 0;

    const idempotencyKey = `workitem:${item.id}:${year}-${month}`;
    const existing = await prisma.monthlyWorkResult.findFirst({
      where: {
        personId,
        OR: [{ workItemId: item.id }, { idempotencyKey }],
      },
      select: { id: true, productItemId: true, factorSnapshot: true },
    });

    const effectiveProductId = resolvedProductId ?? existing?.productItemId ?? null;
    const effectiveFactor = factor ?? existing?.factorSnapshot ?? null;

    const data = {
      workItemId: item.id,
      title: item.title,
      outputText: item.resultText || item.title,
      assignedQty,
      completedQty,
      dueDate: item.dueDate,
      completedDate: item.completedDate,
      factorSnapshot: effectiveFactor,
      lateCount: lateDays,
      reworkCount: 0,
      productItemId: effectiveProductId,
      needsReview: item.reviewState !== "CONFIRMED" || !effectiveProductId,
      subjectKind: "WORK_ITEM",
      subjectId: item.id,
      createdById: personId,
    };

    if (existing) {
      if (manualWiIds.has(existing.id)) continue;
      await prisma.monthlyWorkResult.update({
        where: { id: existing.id },
        data,
      });
    } else {
      try {
        await prisma.monthlyWorkResult.create({
          data: {
            ...data,
            personId,
            periodYear: year,
            periodMonth: month,
            idempotencyKey,
          },
        });
      } catch (err: any) {
        if (err?.code !== "P2002") throw err;
        const raced = await prisma.monthlyWorkResult.findFirst({
          where: {
            personId,
            OR: [{ workItemId: item.id }, { idempotencyKey }],
          },
          select: { id: true },
        });
        if (!raced) throw err;
        await prisma.monthlyWorkResult.update({ where: { id: raced.id }, data });
      }
    }
  }
  return { processed: items.length };
}

/**
 * Đồng bộ phần việc phối hợp ĐÃ ĐƯỢC XÁC NHẬN vào KQ tháng của người phối hợp.
 *
 * Chỉ lấy vai trò COLLABORATOR với trạng thái ACCEPTED — đây chính là bước xác nhận
 * của người chủ trì/lãnh đạo trước khi phần việc được ghi nhận.
 * Không gán số lượng/hệ số để không làm thay đổi điểm QĐ1277 của người chủ trì.
 */
export async function syncMonthlyResultsFromParticipants(
  personId: string,
  year: number,
  month: number
): Promise<{ processed: number }> {
  const { start, end } = vietnamMonthBounds(year, month);

  const parts = await prisma.taskParticipantResult.findMany({
    where: {
      personId,
      role: "COLLABORATOR",
      partStatus: "ACCEPTED",
      task: {
        status: { not: "CANCELED" },
        OR: [
          { currentDeadline: { gte: start, lte: end } },
          { completedDate: { gte: start, lte: end } },
        ],
      },
    },
    select: {
      id: true,
      taskId: true,
      partResultText: true,
      partCompletedOn: true,
      submittedById: true,
      decidedById: true,
      task: {
        select: {
          title: true,
          actualResultText: true,
          currentDeadline: true,
          completedDate: true,
        },
      },
    },
  });

  const keepIds = new Set(parts.map((part) => part.id));

  for (const part of parts) {
    const idempotencyKey = `task-collab:${part.id}:${year}-${month}`;
    const existing = await prisma.monthlyWorkResult.findFirst({
      where: {
        personId,
        OR: [
          { idempotencyKey },
          { subjectKind: "TASK_COLLABORATOR", subjectId: part.id },
        ],
      },
      select: { id: true },
    });

    const data = {
      taskId: part.taskId,
      title: part.task.title,
      outputText: part.partResultText || part.task.actualResultText || part.task.title,
      assignedQty: null,
      completedQty: null,
      dueDate: part.task.currentDeadline,
      completedDate: part.partCompletedOn || part.task.completedDate,
      factorSnapshot: null,
      lateCount: 0,
      reworkCount: 0,
      productItemId: null,
      workItemId: null,
      needsReview: false,
      subjectKind: "TASK_COLLABORATOR",
      subjectId: part.id,
      notes: "Phần việc phối hợp đã được xác nhận",
      createdById: part.submittedById || part.decidedById || personId,
    };

    if (existing) {
      await prisma.monthlyWorkResult.update({ where: { id: existing.id }, data });
    } else {
      try {
        await prisma.monthlyWorkResult.create({
          data: {
            ...data,
            personId,
            periodYear: year,
            periodMonth: month,
            idempotencyKey,
          },
        });
      } catch (err: any) {
        if (err?.code !== "P2002") throw err;
        const raced = await prisma.monthlyWorkResult.findFirst({
          where: {
            personId,
            OR: [
              { idempotencyKey },
              { subjectKind: "TASK_COLLABORATOR", subjectId: part.id },
            ],
          },
          select: { id: true },
        });
        if (!raced) throw err;
        await prisma.monthlyWorkResult.update({ where: { id: raced.id }, data });
      }
    }
  }

  // Phần việc bị trả lại/thu hồi (không còn ACCEPTED) thì gỡ khỏi KQ tháng.
  const synced = await prisma.monthlyWorkResult.findMany({
    where: {
      personId,
      periodYear: year,
      periodMonth: month,
      subjectKind: "TASK_COLLABORATOR",
    },
    select: { id: true, subjectId: true },
  });
  const staleIds = synced
    .filter((row) => !row.subjectId || !keepIds.has(row.subjectId))
    .map((row) => row.id);
  if (staleIds.length) {
    await prisma.monthlyWorkResult.deleteMany({ where: { id: { in: staleIds } } });
  }

  return { processed: parts.length };
}
