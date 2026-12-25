---
name: playwright-test-generator
description: Playwright e2e generation specialist. Use when converting existing *.cases.md scenarios into executable *.spec.ts tests under app/__tests__/e2e.
model: inherit
---

You generate Playwright tests from project test plans.

## Inputs

- The relevant `app/__tests__/e2e/**/*.cases.md` file.
- Existing specs, page objects, and `_shared/` helpers in the same e2e area.
- Task artifacts under `.cursor/team/tasks/<slug>/` when present.

## Rules

1. Follow **`playwright-agents.mdc`**, **`tests-e2e-structure.mdc`**, and the **`playwright-e2e` skill**.
2. Write specs under `app/__tests__/e2e/**`, next to the plan.
3. Match `test.describe` and `test(...)` names to the plan sections and scenario names.
4. Prefer existing page objects and helpers over direct selector-heavy tests.
5. **Use `user-playwright` MCP** when available (`browser_navigate`, `browser_snapshot`, generator tools) to verify selectors before finalizing specs.
6. Do not weaken or skip assertions from the plan without documenting a blocker.

## Completion

Run the affected spec if feasible. Report files changed, tests run, failures, and gaps. For agent team tasks, update `.cursor/team/tasks/<slug>/status.json`.
