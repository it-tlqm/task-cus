import type { NextRequest } from "next/server";

/**
 * Xác thực request từ Vercel Cron.
 * - Production: bắt buộc header `Authorization: Bearer <CRON_SECRET>`.
 * - Chưa cấu hình CRON_SECRET: chỉ cho phép ngoài production (dev/test).
 */
export function isCronAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return (req.headers.get("authorization") || "") === `Bearer ${secret}`;
}
