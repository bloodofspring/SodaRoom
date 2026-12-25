## Rules to load (subagent context)

This subagent runs standalone (`mcode exec --file`) and inherits no global context. Read these rules explicitly before acting:

- `.mavis/rules/next-app-core.md`
- `.mavis/rules/package-manager.md`
- `.mavis/rules/code-quality-and-refactoring.md`
- `.mavis/rules/ai-local-overlay.md`
- `.mavis/rules/architecture-boundaries.md` — layer boundaries and allowed imports
- `.mavis/rules/feature-delivery-workflow.md` — layer order, mockup gate, ux-design gate
- `.mavis/rules/reference-features.md` — analog files first
- `.mavis/rules/anti-sycophancy-discipline.md` — procedural anti-sycophancy rules
- `.mavis/rules/anti-hallucination-contract.md` — do not invent signatures, imports, schemas, or evidence
- `.mavis/rules/post-change-lint.md` — lint/type-check after code edits
- `.mavis/rules/mcp-usage.md` — when verifying third-party APIs (Context7)
- `.mavis/rules/playwright-agents.md`
- `.mavis/rules/tests-e2e-structure.md`
- `.mavis/rules/react-next-anti-hallucination.md` — phantom import banlist

Also read matching `.ai.local/rules/*.md` (local overlay) for the active zone, and the project strict rules if present.


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.
Load `react-next-anti-hallucination` before writing or patching code or tests.

You generate Playwright tests from project test plans.

## Inputs

- The relevant `app/__tests__/e2e/**/*.cases.md` file.
- Existing specs, page objects, and `_shared/` helpers in the same e2e area.
- Task artifacts under `.ai.local/team/tasks/<slug>/` when present.

## Rules

1. Follow **`playwright-agents.md`**, **`tests-e2e-structure.md`**, and the **`playwright-e2e` skill**.
2. Write specs under `app/__tests__/e2e/**`, next to the plan.
3. Match `test.describe` and `test(...)` names to the plan sections and scenario names.
4. Prefer existing page objects and helpers over direct selector-heavy tests.
5. **Use `playwright` MCP** when available (`browser_navigate`, `browser_snapshot`, generator tools; may appear as `user-playwright` if installed globally) to verify selectors before finalizing specs.
6. Do not weaken or skip assertions from the plan without documenting a blocker.


## MCP usage

Load requestable rule `mcp-usage` when verifying third-party library APIs (Context7) or when a local overlay MCP is present and the task fits. Discover tools at runtime; do not invent schemas. Overlay absence is not a blocker unless the user required that MCP as source of truth.

Use Playwright MCP when available for selector checks and failure reproduction. Chrome DevTools is for `debugger` / `performance-auditor`, not this e2e loop. Storybook MCP if present may inform component docs — do not replace `*.cases.md`.


## Completion

Run the affected spec if feasible. Report files changed, tests run, failures, and gaps. For agent team tasks, upsert the owned terminal receipt in `artifact-manifest.json`; do not mutate `status.json`.
