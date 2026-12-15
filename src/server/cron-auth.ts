import type { NextRequest } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";

function safeDigestEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Xác thực request từ Vercel Cron (timing-safe).
 * - Production: bắt buộc header `Authorization: Bearer <CRON_SECRET>`.
 * - Chưa cấu hình CRON_SECRET: chỉ cho phép ngoài production (dev/test).
 */
export function isCronAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const auth = req.headers.get("authorization") || "";
  return safeDigestEqual(auth, `Bearer ${secret}`);
}
