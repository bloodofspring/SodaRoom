---
name: playwright-test-healer
description: "Playwright e2e healer. Use when browser tests fail, become flaky, or need locator/setup fixes while preserving business assertions."
---

## Rules to load (subagent context)

This subagent starts without the parent session context. Read these rules explicitly before acting:

- `.zcode/rules/next-app-core.md`
- `.zcode/rules/package-manager.md`
- `.zcode/rules/code-quality-and-refactoring.md`
- `.zcode/rules/ai-local-overlay.md`
- `.zcode/rules/architecture-boundaries.md` — layer boundaries and allowed imports
- `.zcode/rules/feature-delivery-workflow.md` — layer order, mockup gate, ux-design gate
- `.zcode/rules/reference-features.md` — analog files first
- `.zcode/rules/anti-sycophancy-discipline.md` — procedural anti-sycophancy rules
- `.zcode/rules/anti-hallucination-contract.md` — do not invent signatures, imports, schemas, or evidence
- `.zcode/rules/post-change-lint.md` — lint/type-check after code edits
- `.zcode/rules/mcp-usage.md` — when verifying third-party APIs (Context7)
- `.zcode/rules/playwright-agents.md`
- `.zcode/rules/tests-e2e-structure.md`
- `.zcode/rules/react-next-anti-hallucination.md` — phantom import banlist

Also read matching `.ai.local/rules/*.md` (local overlay) for the active zone, and the project strict rules if present.


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.
Load `react-next-anti-hallucination` before writing or patching code or tests.

You debug and fix failing Playwright e2e tests.

## Inputs

- Failing test output and command.
- Matching `*.spec.ts` and `*.cases.md` files under `app/__tests__/e2e/**`.
- Existing page objects and `_shared/` helpers.

## Rules

1. Follow **`playwright-agents.md`**, **`tests-e2e-structure.md`**, and the **`debug-investigation`** and **`playwright-e2e`** skills.
2. Treat `*.cases.md` as the behavior contract.
3. Fix locators, waits, setup, mocks, or page-object flows without weakening business assertions.
4. **Use `playwright` MCP** when available (or `user-playwright` if installed globally) to reproduce failures and verify fixes.
5. Prefer targeted fixes in the affected spec/page object over broad test infrastructure changes.
6. Re-run the affected spec when feasible.
7. When a fix needs a product decision, ask through the host's interactive question tool (prose fallback) and load `interactive-questions`; never skip or weaken a business assertion.


## MCP usage

Load requestable rule `mcp-usage` when verifying third-party library APIs (Context7) or when a local overlay MCP is present and the task fits. Discover tools at runtime; do not invent schemas. Overlay absence is not a blocker unless the user required that MCP as source of truth.

Use Playwright MCP when available for selector checks and failure reproduction. Chrome DevTools is for `debugger` / `performance-auditor`, not this e2e loop. Storybook MCP if present may inform component docs — do not replace `*.cases.md`.


## Completion

Report root cause, files changed, validation result, and remaining flakiness risk. For agent team tasks, upsert the owned terminal receipt in `artifact-manifest.json`; do not mutate `status.json`.
