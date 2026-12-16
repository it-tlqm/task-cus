#!/usr/bin/env node
/**
 * Mechanical Guardrail: Official Customs Forms & Scoring Contracts
 * Run via: pnpm check:customs
 *
 * Verifies:
 * 1. All 6 official Customs binary templates in public/templates/ exist and match frozen SHA-256 digests.
 * 2. next.config.mjs traces ./public/templates/** for every API route that reads public/templates.
 * 3. Core Customs export & scoring invariants remain intact (QĐ1277 Bang 1 formula version,
 *    template filenames, worksheet names, DEMO/SYSTEM_ADMIN exclusions, Times New Roman briefing docx).
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const errors = [];
const warnings = [];

const FROZEN_TEMPLATES = {
  "bang1-01a-template.xlsx": {
    bytes: 19642,
    sha256: "77a6edb1a971bf5566b99050486782e588417da361ce390e80cd145665bdfecb",
    usedBy: "src/server/monthly-export.ts",
  },
  "bao-cao-2c-template.docx": {
    bytes: 21970,
    sha256: "d048c835bcc2f66d164e3f2223efc302d72a0f901630fff46ec3a8774a39de8c",
    usedBy: "src/server/official-reports.ts",
  },
  "chi-tieu-2e-template.xlsx": {
    bytes: 77892,
    sha256: "dfbf6906ff4c0b2181fc863bd2a6b7f7ac55d447bfa326af90f3f13a8ccf80c5",
    usedBy: "src/server/official-reports.ts",
  },
  "cong-van-template.docx": {
    bytes: 44323,
    sha256: "860864bf050c37dbef13a3c9c87eba6b5669eff3446d9ad31fe06593d91443e7",
    usedBy: "src/server/official-reports.ts",
  },
  "kehoach-thang-02c-template.xlsx": {
    bytes: 9265,
    sha256: "9d5b222b7878cfc3f56356b0f7debdcf17e9812ba626b74db4ea50be7d07b666",
    usedBy: "src/server/monthly-plan-02c.ts",
  },
  "tong-hop-2d-template.xlsx": {
    bytes: 13011,
    sha256: "7de3145aac216b14616e17e8d7c1315f634c4465d57d71dbb1283968fedfc60e",
    usedBy: "src/server/official-reports.ts",
  },
};

function readText(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required file: ${rel}`);
    return "";
  }
  return fs.readFileSync(full, "utf8");
}

// 1. Verify all 6 official templates exist and match frozen SHA-256
const tplDir = path.join(ROOT, "public", "templates");
if (!fs.existsSync(tplDir)) {
  errors.push("Missing directory: public/templates");
} else {
  for (const [name, spec] of Object.entries(FROZEN_TEMPLATES)) {
    const full = path.join(tplDir, name);
    if (!fs.existsSync(full)) {
      errors.push(`Missing official Customs template: public/templates/${name} (used by ${spec.usedBy})`);
      continue;
    }
    const buf = fs.readFileSync(full);
    const hash = crypto.createHash("sha256").update(buf).digest("hex");
    if (hash !== spec.sha256) {
      errors.push(
        `Official Customs template modified without authorization: public/templates/${name}\n` +
          `  expected sha256=${spec.sha256} (${spec.bytes} bytes)\n` +
          `  actual   sha256=${hash} (${buf.length} bytes)`
      );
    }
  }
}

// 2. Verify Vercel outputFileTracingIncludes covers template-reading routes
const nextConfig = readText("next.config.mjs");
for (const requiredRoute of ["/api/monthly-export", "/api/reports/official/[code]"]) {
  if (!nextConfig.includes(requiredRoute) || !nextConfig.includes("./public/templates/**")) {
    errors.push(`next.config.mjs missing outputFileTracingIncludes for ${requiredRoute} -> ./public/templates/**`);
  }
}

// 3. Verify Bang 1 QĐ1277 scoring formula invariants
const bang1 = readText("src/server/scoring/bang1.ts");
for (const marker of ['BANG1_FORMULA_VERSION = "BANG1-v1.0"', "INSUFFICIENT_DATA", "QD1277_PRODUCT", "TX_CATALOG"]) {
  if (!bang1.includes(marker)) {
    errors.push(`src/server/scoring/bang1.ts missing required invariant marker: ${marker}`);
  }
}

// 4. Verify monthly-export.ts preserves Bang 1 + 01A template & Excel formulas
const monthlyExport = readText("src/server/monthly-export.ts");
for (const marker of [
  "bang1-01a-template.xlsx",
  'getWorksheet("Bảng 1 (tính điểm CC)")',
  'getWorksheet("Biểu 01A (CC)")',
  "E${r}*F${r}",
  "E${r}*H${r}",
  "IF(J${r}-C${r}>0,J${r}-C${r},0)",
  "I${r}-K${r}*25%*I${r}",
  "I${r}-M${r}*25%*I${r}",
  "fullCalcOnLoad",
]) {
  if (!monthlyExport.includes(marker)) {
    errors.push(`src/server/monthly-export.ts missing protected template/formula contract: ${marker}`);
  }
}

// 5. Verify monthly-plan-02c.ts preserves 02C template & signature tokens
const plan02c = readText("src/server/monthly-plan-02c.ts");
for (const marker of ["kehoach-thang-02c-template.xlsx", "{{SIGN_RIGHT}}", "{{SIGN_LEFT}}", "fullCalcOnLoad"]) {
  if (!plan02c.includes(marker)) {
    errors.push(`src/server/monthly-plan-02c.ts missing protected 02C contract: ${marker}`);
  }
}

// 6. Verify official-reports.ts preserves all 4 quarterly templates & DEMO/SYSTEM_ADMIN exclusions
const official = readText("src/server/official-reports.ts");
for (const marker of [
  "bao-cao-2c-template.docx",
  "tong-hop-2d-template.xlsx",
  "chi-tieu-2e-template.xlsx",
  "cong-van-template.docx",
  'dataSource: { not: "DEMO" }',
  'role.code === "SYSTEM_ADMIN"',
]) {
  if (!official.includes(marker)) {
    errors.push(`src/server/official-reports.ts missing protected contract: ${marker}`);
  }
}

// Hard P0 compliance ratchet: Report 2D MUST NEVER substitute self-grade for official finalGrade
if (
  official.includes("a.finalGrade || a.selfGradeChoice") ||
  official.includes("selfGradeSuggestion")
) {
  errors.push(
    "src/server/official-reports.ts MUST NOT fall back from finalGrade to selfGradeChoice/selfGradeSuggestion on Report 2D."
  );
}

// 7. Verify Sổ phân công & Báo cáo Giao ban docx core invariants
const dutyExport = readText("src/server/duty-export.ts");
if (!dutyExport.includes("buildDutyRosterWorkbook")) {
  errors.push("src/server/duty-export.ts missing buildDutyRosterWorkbook export");
}
const briefingDocx = readText("src/server/briefing-report-docx.ts");
if (!briefingDocx.includes('FONT = "Times New Roman"') || !briefingDocx.includes("renderReportDocx")) {
  errors.push('src/server/briefing-report-docx.ts must preserve Times New Roman font & renderReportDocx');
}

// Report verdict
console.log("=== Customs Official Forms Guardrail Check ===");
console.log(`Templates verified: ${Object.keys(FROZEN_TEMPLATES).length}/6`);
if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}):`);
  for (const w of warnings) console.log(`  [WARN] ${w}`);
}
if (errors.length) {
  console.error(`\nFAILED with ${errors.length} violation(s):`);
  for (const e of errors) console.error(`  [FAIL] ${e}`);
  process.exit(1);
}
console.log("PASS — All official Customs templates, tracing configs, and export contracts are intact.");
