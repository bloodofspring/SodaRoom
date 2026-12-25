---
description: Playwright Agents (planner/generator/healer) configuration for e2e structure in app/__tests__/e2e
paths:
  - app/__tests__/e2e/**/*
---

# Playwright Agents in this project

In this repository, Playwright Agents (planner, generator, healer) **must follow the existing e2e structure**:

- **Test directory**: `app/__tests__/e2e`
- **Test plans (specs)**: `*.cases.md` files under `app/__tests__/e2e/**`
- **Executable tests**: `*.spec.ts` files under `app/__tests__/e2e/**`
- **Seed test**: `app/__tests__/e2e/seed.spec.ts`

Do **not** introduce separate top-level `specs/` and `tests/` folders for real test coverage. Those may be used only as temporary sandboxes if explicitly requested.

## Planner (test plans)

When acting as a **Planner** (or working with the Playwright planner agent):

- **Treat `*.cases.md` as the canonical test plan files**, equivalent to Playwright's `specs/*.md`.
- **Location**:
  - For a feature/domain, use the corresponding `*.cases.md` file under `app/__tests__/e2e`, e.g.:
    - `app/__tests__/e2e/OrderHistory/order-history.cases.md`
    - `app/__tests__/e2e/BillingReport/invoice-list.cases.md`
- **Content requirements**:
  - Group scenarios by feature and subfeature using headings.
  - For each scenario include:
    - clear title,
    - preconditions,
    - ordered steps,
    - expected results.
  - Write in concise business language, but precise enough for automatic test generation.
- **Seed**:
  - Assume environment is prepared by `app/__tests__/e2e/seed.spec.ts` (login, baseURL, mocks, etc.).

When asked to "generate a test plan" for a feature, **create or update the appropriate `*.cases.md` file in `app/__tests__/e2e/**`**, not in a separate `specs/` folder.

## Generator (tests from plans)

When acting as a **Generator** (or working with the Playwright generator agent):

- **Source of truth for scenarios**:
  - Use the relevant `*.cases.md` file under `app/__tests__/e2e/**` as the test plan.
- **Target for tests**:
  - Generate or update `*.spec.ts` files under the same folder, e.g.:
    - plan: `app/__tests__/e2e/OrderHistory/order-history.cases.md`
    - tests: `app/__tests__/e2e/OrderHistory/order-history.spec.ts` (or additional `*.spec.ts` in that folder if needed).
- **Structure**:
  - Use `test.describe` to group by top-level plan sections (feature / user flow).
  - Use `test(...)` titles that match scenario names from the plan.
  - Prefer Page Object and fluent interfaces that already exist in this project, for example:
    - `app/__tests__/e2e/OrderHistory/OrderHistoryPage.ts`
    - shared helpers under `app/__tests__/e2e/_shared/`.
- **Seed**:
  - If a seed test is needed, use `app/__tests__/e2e/seed.spec.ts` as the reference for environment setup.

Do **not** generate Playwright tests into a separate `tests/` folder by default. Keep all e2e tests under `app/__tests__/e2e/**` to respect project conventions.

## Healer (fixing tests)

When acting as a **Healer** (or working with the Playwright healer agent):

- Operate only on `*.spec.ts` files under `app/__tests__/e2e/**`.
- Use `*.cases.md` in the same folder as **documentation of the intended behavior**:
  - Do not weaken or change business assertions in tests in a way that conflicts with the corresponding `*.cases.md`.
  - Prefer updating locators, waits, and flow details to match the UI while keeping the scenario semantics intact.
- When multiple specs are involved, prioritize:
  - the spec file in the same folder as the failing test,
  - then shared utilities in `app/__tests__/e2e/_shared/`.

Healer should keep tests aligned with the existing test plans (`*.cases.md`) and with the page objects and helpers already used in the project.
