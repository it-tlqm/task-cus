# Claude & Multi-Agent Project Instructions — `task-cus`

Read [`CONSTRAINTS.md`](./CONSTRAINTS.md) and [`AGENTS.md`](./AGENTS.md) before writing any code. Do not weaken `CONSTRAINTS.md` to make a change pass.

Mandatory project skills in `.agents/skills/`:
1. **Official Customs Forms & Scoring Guard:** `.agents/skills/customs-official-forms-guard/SKILL.md` — MUST be read before touching any template, export, scoring (`bang1`), attendance/roster/briefing report, evaluation report, or `next.config.mjs`. Verify with `pnpm check:customs`.
2. **V5 Vietnam Customs Design System:** `.agents/skills/talung-v5-design-system/SKILL.md` — MUST be read before creating or modifying any UI page, shell, component, modal, drawer, or stylesheet. Verify with `pnpm check:design`.

Mandatory pre-completion gate for every task / `/goal` milestone:
```bash
pnpm check:goal
```
Before pushing or deploying to Production, `pnpm build` MUST also pass with 0 errors and all 6 official templates traced in `.next`.
