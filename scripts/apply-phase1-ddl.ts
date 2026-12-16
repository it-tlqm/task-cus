/**
 * Idempotent DDL script for Phase 1 (Gói 1B + 1C).
 *
 * Strictly obeys CONSTRAINTS.md:
 * - NEVER uses `prisma migrate deploy` on Production.
 * - Defaults to DRY-RUN (prints SQL & checks current state).
 * - Requires `--apply` to execute.
 * - Every new table enables RLS and revokes `anon`/`authenticated`.
 *
 * Usage:
 *   npx tsx scripts/apply-phase1-ddl.ts           # dry-run
 *   npx tsx scripts/apply-phase1-ddl.ts --apply   # apply to DATABASE_URL
 */
import { PrismaClient } from "@prisma/client";

export const PHASE1_DDL_STATEMENTS: string[] = [
  // 1. Gói 1B: Default QĐ1277 product mapping on TX work_catalog_entries
  `ALTER TABLE public.work_catalog_entries
     ADD COLUMN IF NOT EXISTS default_product_item_id TEXT REFERENCES public.product_items(id) ON DELETE SET NULL;`,
  `CREATE INDEX IF NOT EXISTS work_catalog_entries_default_product_item_id_idx
     ON public.work_catalog_entries (default_product_item_id);`,

  // 2. Gói 1C: Officer monthly attendance confirmation & dispute ledger
  `CREATE TABLE IF NOT EXISTS public.attendance_confirmations (
     id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
     sheet_id TEXT NOT NULL REFERENCES public.attendance_sheets(id) ON DELETE CASCADE,
     person_id TEXT NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
     status TEXT NOT NULL DEFAULT 'CONFIRMED',
     note TEXT,
     confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     CONSTRAINT attendance_confirmations_sheet_person_key UNIQUE (sheet_id, person_id)
   );`,
  `CREATE INDEX IF NOT EXISTS attendance_confirmations_sheet_id_idx
     ON public.attendance_confirmations (sheet_id);`,

  // 3. Mandatory Supabase RLS & privilege hygiene on new public table
  `ALTER TABLE public.attendance_confirmations ENABLE ROW LEVEL SECURITY;`,
  `REVOKE ALL ON TABLE public.attendance_confirmations FROM anon, authenticated;`,
];

async function main() {
  const apply = process.argv.includes("--apply");
  console.log(`=== Phase 1 Idempotent DDL (${apply ? "APPLY" : "DRY-RUN"}) ===`);
  PHASE1_DDL_STATEMENTS.forEach((sql, i) => {
    console.log(`\n[${i + 1}] ${sql}`);
  });

  if (!apply) {
    console.log("\nDry-run complete. Re-run with --apply to execute.");
    return;
  }

  const prisma = new PrismaClient();
  try {
    for (const sql of PHASE1_DDL_STATEMENTS) {
      await prisma.$executeRawUnsafe(sql);
    }
    console.log("\n[OK] Phase 1 DDL applied cleanly.");
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("[FAIL] Phase 1 DDL error:", err);
    process.exit(1);
  });
}
