import { PrismaClient } from "@prisma/client";
import { assertPreviewIsolation } from "./uat-safety";

// Chốt chặn tách môi trường UAT/Production khi chạy trên Vercel Preview (fail-closed).
// Không ảnh hưởng Production (VERCEL_ENV="production") và máy local (không có VERCEL_ENV).
// Xem: docs/UAT_GIAI_DOAN_A_BAN_GIAO.md
assertPreviewIsolation();

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
