#!/usr/bin/env node
/**
 * Mechanical Guardrail: V5 Vietnam Customs Design System
 * Run via: pnpm check:design
 *
 * Verifies:
 * 1. Core --v5-* CSS variables in src/app/globals.css match the locked Vietnam Customs white-dominant palette.
 * 2. Core v5-* Tailwind color tokens & light sidebar token in tailwind.config.ts are intact.
 * 3. Core V5 UI primitives exist in src/components/v5/ui/.
 * 4. No off-brand legacy Stitch v2 teal (#006A62 / #17324D) or neon/purple slop leaks into src/components/v5/.
 */
import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const errors = [];
const warnings = [];

function readText(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required file: ${rel}`);
    return "";
  }
  return fs.readFileSync(full, "utf8");
}

// 1. Verify locked CSS variables in src/app/globals.css
const globalsCss = readText("src/app/globals.css");
const REQUIRED_CSS_VARS = [
  "--v5-bg: #F7F8FA;",
  "--v5-surface: #FFFFFF;",
  "--v5-ink: #111827;",
  "--v5-muted: #64748B;",
  "--v5-line: #E5E7EB;",
  "--v5-accent: #1B3461;",
  "--v5-accent-soft: #EEF2F8;",
  "--v5-gold: #F2C41D;",
  "--v5-gold-soft: #FFF8DC;",
  "--v5-gold-ink: #6B4E00;",
  "--v5-danger: #C62222;",
  "--v5-danger-soft: #FDECEC;",
  "--v5-success: #0E7A4D;",
  "--v5-success-soft: #ECFDF3;",
  "font-variant-numeric: tabular-nums;",
  ".v5-shell",
];
for (const token of REQUIRED_CSS_VARS) {
  if (!globalsCss.includes(token)) {
    errors.push(`src/app/globals.css missing locked V5 token/rule: ${token}`);
  }
}

// 2. Verify locked Tailwind V5 palette & light sidebar in tailwind.config.ts
const twConfig = readText("tailwind.config.ts");
const REQUIRED_TW_TOKENS = [
  '"v5-bg": "#F7F8FA"',
  '"v5-surface": "#FFFFFF"',
  '"v5-ink": "#111827"',
  '"v5-muted": "#64748B"',
  '"v5-line": "#E5E7EB"',
  '"v5-accent": "#1B3461"',
  '"v5-sidebar": "#FFFFFF"',
  '"v5-sidebar-text": "#111827"',
  '"v5-navy": "#1B3461"',
  '"v5-red": "#C62222"',
  '"v5-gold": "#F2C41D"',
  '"v5-success": "#0E7A4D"',
];
for (const token of REQUIRED_TW_TOKENS) {
  if (!twConfig.includes(token)) {
    errors.push(`tailwind.config.ts missing locked V5 color token: ${token}`);
  }
}

// 3. Verify V5 UI primitive library completeness
const REQUIRED_V5_PRIMITIVES = [
  "src/components/v5/V5Shell.tsx",
  "src/components/v5/ui/badge.tsx",
  "src/components/v5/ui/button.tsx",
  "src/components/v5/ui/card.tsx",
  "src/components/v5/ui/data-table.tsx",
  "src/components/v5/ui/empty-state.tsx",
  "src/components/v5/ui/filter-bar.tsx",
  "src/components/v5/ui/page-header.tsx",
  "src/components/v5/ui/progress.tsx",
  "src/components/v5/ui/stat-card.tsx",
];
for (const rel of REQUIRED_V5_PRIMITIVES) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    errors.push(`Missing V5 Design System primitive: ${rel}`);
  }
}

// 4. Scan src/components/v5/ for banned off-brand regressions (old Stitch v2 teal/dark sidebar, Material font, or purple SaaS slop)
const FORBIDDEN_PATTERNS = [
  { re: /#006A62|#0B766D|#98EFE4|#9BF2E7/i, label: "Legacy Stitch v2 teal color (superseded by V5 Navy #1B3461)" },
  { re: /#17324D|#001D36/i, label: "Legacy Stitch v2 dark-navy container (superseded by V5 #1B3461 / light sidebar #FFFFFF)" },
  { re: /\bmaterial-symbols-outlined\b/, label: "Removed Material Symbols class (use lucide-react or V5Icon per docs/V5_UI_COMPONENTS.md)" },
  { re: /\b(?:bg|text|from|to)-(?:purple|violet|fuchsia|pink)-(?:400|500|600|700)\b/, label: "Off-brand neon/purple utility class" },
];

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (/\.(tsx|ts|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const v5Files = walkFiles(path.join(ROOT, "src", "components", "v5"));
for (const full of v5Files) {
  const rel = path.relative(ROOT, full).replace(/\\/g, "/");
  const content = fs.readFileSync(full, "utf8");
  for (const pat of FORBIDDEN_PATTERNS) {
    if (pat.re.test(content)) {
      errors.push(`${rel}: forbidden off-brand style detected (${pat.label})`);
    }
  }
}

// 5. Advisory check: warn if dark: classes are introduced in V5 components (V5 is strictly light/white-dominant)
for (const full of v5Files) {
  const rel = path.relative(ROOT, full).replace(/\\/g, "/");
  const content = fs.readFileSync(full, "utf8");
  if (/\bdark:/.test(content)) {
    warnings.push(`${rel}: contains dark: Tailwind utility; V5 is white-dominant light-only.`);
  }
}

console.log("=== V5 Vietnam Customs Design System Check ===");
console.log(`V5 files scanned: ${v5Files.length} | Primitives verified: ${REQUIRED_V5_PRIMITIVES.length}`);
if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}):`);
  for (const w of warnings) console.log(`  [WARN] ${w}`);
}
if (errors.length) {
  console.error(`\nFAILED with ${errors.length} violation(s):`);
  for (const e of errors) console.error(`  [FAIL] ${e}`);
  process.exit(1);
}
console.log("PASS — V5 Design System tokens, light sidebar, primitives, and brand constraints are intact.");
