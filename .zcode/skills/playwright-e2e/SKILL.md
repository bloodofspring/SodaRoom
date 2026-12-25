---
name: playwright-e2e
description: "Plans, generates, and heals Playwright e2e tests using this preset's app/__tests__/e2e layout, *.cases.md plans, page objects, and shared helpers. Use for e2e planning, test generation, or fixing failing browser tests."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.
Load `react-next-anti-hallucination` before writing or patching code or tests.

# Playwright E2E

## Project Layout

- Test root: `app/__tests__/e2e`.
- Mirror formula: `app/src/<rel>` → `app/__tests__/e2e/<rel>` (drop `app/src`, preserve the relative path).
- Place artifacts at the deepest mirrored folder of the source under test; page-wide scenarios use the page folder.
- Test plans: `*.cases.md` files in the mirrored folder.
- Executable specs: `*.spec.ts` files in the same folder.
- Seed/setup reference: `app/__tests__/e2e/seed.spec.ts`. Root exceptions: `_shared/`, `smoke.spec.ts`, and `seed.spec.ts`.

Do not introduce top-level `specs/`, `tests/`, or feature-named folders for real coverage unless the user explicitly asks for a sandbox.

## Planner

Create or update the relevant `*.cases.md` file. Each scenario should include title, preconditions, steps, and expected result. Cover happy path, important edge cases, validation, and error states.

## Generator

Generate specs from `*.cases.md` into the same folder. Reuse existing page objects and `_shared/` helpers. Keep test names aligned with scenario names.

## Healer

Fix selectors, waits, setup, or page-object details without weakening business assertions. Use the matching `*.cases.md` file as the behavior contract.

## Validation

Run the affected spec when feasible. If the environment blocks execution, report the command that should be run and the blocker.
