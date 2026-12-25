---
name: unit-testing
description: "Plans, generates, and heals unit tests for mappers, thunks, HTTP client behavior, and React components using mirrored paths under app/__tests__/unit and tests-unit rules. Use for unit test planning, generation, or fixing failing unit tests."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.
Load `react-next-anti-hallucination` before writing or patching code or tests.

# Unit Testing

## Project Layout

- Test root: `app/__tests__/unit`.
- Mirror formula: `app/src/<rel>` → `app/__tests__/unit/<rel>` (drop `app/src`, preserve the relative path).
- Place specs at the deepest mirrored folder of the module under test; do not colocate tests under `app/src/**`.
- Legacy `*.test.ts` / `*.test.tsx` — do not rename without a separate task.
- Runner: Jest or Vitest as configured in the target repo; components use `@testing-library/react`.

Follow **`tests-unit.md`** (Cursor) or **`rules/testing/tests-unit.md`** (Claude).

## Planner

Write or update `.ai.local/team/tasks/<slug>/unit-test-plan.md` (or `.ai.local/team/...`).

Each scenario needs an `it()` title in the project locale (as enforced by repo lint/conventions; default English), capital letter after each sentence. Cover mappers, thunks, client behavior branches, and component interactions per AC. Record the mirrored target path under `app/__tests__/unit/`.

## Generator

Implement specs from `unit-test-plan.md` under the mirrored `app/__tests__/unit/` path. Import the source under test through the `@/` alias. Reuse project test-store, HTTP mocks, and existing test utilities. Do not change production code.

## Healer

Fix mocks, async timing, selectors, and setup — preserve business assertions. Use `unit-test-plan.md` and `brief.md` as the behavior contract.

## Validation

Run affected unit tests from `app/` when feasible. Report command, pass/fail, and remaining gaps vs plan.
