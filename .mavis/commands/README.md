# Mavis commands (next preset)

Procedure files are copied to `.mavis/commands/` on `ai-rules init mavis --preset next`. Invoke via `mcode exec --file .mavis/commands/<name>.md` or natural-language procedures in the MiniMax UI.

## Agent commands

| Command | Purpose |
|---------|------------|
| **`/task <description>`** | **Main entry point:** router → pipeline.json → required roles in order |
| **`/task-evil <description>`** | **Autonomous pipeline:** no plan confirmation, no human gates, no questions; chooses recommended options and records assumptions in `decisions.md`; stops only on a hard blocker. Quality gates and commit/push deny stay. |
| `/task-continue <slug>` | After human gate or pause |
| `/technical-retro [slug]` | Retro; with slug — “Agent work” section |
| `/update` | Reinstall each installed tool with the preset recorded at init |
| `/migrate-tasks` | Create or reconcile `.ai.local/team/team.db`; writes only the delta |

`/task-evil` is intentionally autonomous. Use it when you will review the diff and `decisions.md` after the run; use `/task` when the plan or a product decision needs a human gate.

On OpenCode, `/task-evil` runs as the `task-evil` primary agent: the `question` tool is denied, shell commands are allowed except `git commit`/`git push` (and `npx jest*`), and edits are limited to `.ai.local/team/**`. Other hosts keep their native permission model.

## `/task` examples

```
/task Добавить фильтр по дате в Order History (Add date filter to Order History) <!-- i18n-keep: E4 -->
→ analyst → developer → reviewer → QA

/task Order History падает при пустом списке (Order History crashes on empty list) <!-- i18n-keep: E4 -->
→ debugger → developer → reviewer → QA (regression)

/task CI упал на lint в PR #142 (CI failed on lint in PR #142) <!-- i18n-keep: E4 -->
→ ci-investigator → developer → reviewer

/task Миграция на Next.js 15 (Migrate to Next.js 15) <!-- i18n-keep: E4 -->
→ analyst → migration-specialist → developer → reviewer → QA

/task Проверь доступность модалки оплаты (Check payment modal accessibility) <!-- i18n-keep: E4 -->
→ analyst → developer → a11y-reviewer → code-reviewer

/task Покрой unit-тестами mapper orders (Cover orders mapper with unit tests) <!-- i18n-keep: E4 -->
→ unit-planner → unit-generator

/task Напиши README для новой фичи фильтров (Write README for new filters feature) <!-- i18n-keep: E4 -->
→ analyst → tech-writer

/task Сделай ревью изменений в store/orders (Review changes in store/orders) <!-- i18n-keep: E4 -->
→ reviewer only
```

## Related files

- Subagents: `../agents/` (**24** roles, including `task-router.md`, `codebase-analyzer.md`)
- Orchestrator: `../rules/agent-team-orchestrator.md`
- Skills: `../skills/` (`feature-delivery`, `code-review`, `debug-investigation`, `ci-investigation`, `unit-testing`, `playwright-e2e`, `technical-retro`)
- Artifacts: `.ai.local/team/README.md` (`pipeline.json`, `status.json`)
- Hooks: `../hooks/chain-team-phases.sh` only (semi-auto runner; no `hooks.json` in mavis)

Edit procedure files in this preset folder or in the installed `.mavis/commands/` copy after `init`.
