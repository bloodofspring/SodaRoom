---
name: unit-testing
description: Plans, generates, and heals unit tests for mappers, thunks, HTTP client behavior, and React components using colocated *.spec.ts files and tests-unit rules. Use for unit test planning, generation, or fixing failing unit tests.
---

# Unit Testing

## Project Layout

- Specs colocated with source: `*.spec.ts` / `*.spec.tsx` next to the module under test.
- Legacy `*.test.ts` / `*.test.tsx` — do not rename without a separate task.
- Runner: Jest or Vitest as configured in the target repo; components use `@testing-library/react`.

Follow **`tests-unit.mdc`** (Cursor) or **`rules/testing/tests-unit.md`** (Claude).

## Planner

Write or update `.cursor/team/tasks/<slug>/unit-test-plan.md` (or `.claude/team/...`).

Each scenario needs a Russian `it()` title (capital letter after each sentence). Cover mappers, thunks, client behavior branches, and component interactions per AC.

## Generator

Implement specs from `unit-test-plan.md`. Reuse project test-store, HTTP mocks, and existing test utilities. Do not change production code.

## Healer

Fix mocks, async timing, selectors, and setup — preserve business assertions. Use `unit-test-plan.md` and `brief.md` as the behavior contract.

## Validation

Run affected unit tests from `app/` when feasible. Report command, pass/fail, and remaining gaps vs plan.
