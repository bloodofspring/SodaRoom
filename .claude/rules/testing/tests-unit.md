---
description: Unit and integration tests (Testing Library and project runner)
paths:
  - app/__tests__/unit/**/*.spec.{ts,tsx}
  - app/__tests__/unit/**/*.test.{ts,tsx}
impact: HIGH
---

<!-- shared-core: testing/testing-principles.md -->

# Testing principles

Stack-agnostic; concrete paths, runners, and selectors live in the stack adapter (`## Stack notes`).

## Behavior vs. implementation

- Verify **behavior and business rules**, not implementation or internal details.

## File naming

- For **new** tests use `*.spec.ts` / `*.spec.tsx`. Do not rename existing `*.test.ts` / `*.test.tsx` without a separate task (legacy).

## Runner and matchers

- Use the project's runner (Jest or Vitest are common); components — the project's Testing Library integration. Reuse existing matchers — no new micro-framework.

## Test title locale

- Consumer apps **may use the project locale** (often Russian) — clear business phrases stating what is checked and the expected outcome.
- When ESLint enforces the locale (e.g. `jest/valid-title`): each sentence must start with a **capital letter** (including after `.`, `!`, `?`); a space after `.` followed by a lowercase letter is forbidden ("capital after period" violation).

Good (Russian locale in consumer app):

- `it('Возвращает пустой список. Пользователь не авторизован', () => {})` <!-- i18n-keep: E5 --> (Returns empty list. User is not authorized)

Bad (no capital after period; or wrong locale for configured ESLint):

- `it('Возвращает пустой список. пользователь не авторизован', () => {})` <!-- i18n-keep: E5 -->
- `it('Returns empty list when user is guest', () => {})` (wrong locale if ESLint enforces Russian)

## Isolation and mocks

- Mock at the **public-contract boundary**; use the project's accepted HTTP/API/store mock approach. Do not mock what is part of the feature's public contract if that breaks the test's meaning.

## Coverage of cross-cutting modules

- When changing a **shared cross-cutting module** (e.g. HTTP client body parsing, headers, error / auth handling) — **update or add behavior tests** covering success, error, and edge branches relevant to the module under change.

## Data transformation coverage

- Data transformation functions with computed fields and branches must have unit tests covering edge cases (boundary values, missing fields, unexpected value combinations).

## Reuse fixtures over ad-hoc random data

- Prefer shared fixtures / handlers from the project's accepted mocks module; do not duplicate interfaces in tests. Use the API response types (DTO types) and the **target domain types** from the project's public type surface.

## E2E: one canonical scenario plan per feature

- For each feature keep a **single canonical scenario plan** (distinct from implementation specs; the stack adapter names the file — typically `*.cases.md`).

## E2E: scenario ↔ test traceability

- Every scenario has a corresponding test. **Do not weaken** assertions to match an outdated implementation — tests must reflect business expectations from the plan. Colocate plan and executable tests in the same directory.

## E2E: page objects / shared helpers

- Prefer page objects and shared helpers over scattered selectors and per-test setup duplication.

## E2E: stable identifiers (PREFIX-XXX)

- When scenarios need stable IDs, prefix the title with `PREFIX-XXX`: `PREFIX` = first letters of words in the entity under test (Latin uppercase); `XXX` = sequential number with three digits and leading zeros. Within one `PREFIX`, numbers must form a consistent sequence with no duplicates.
- Example: `test('OH-001 Отображается список заказов', async ({ page }) => { ... })` <!-- i18n-keep: E5 --> (Order list is displayed)

## E2E: selector priority

- Prefer role/label selectors for accessibility and forms; fall back to `data-testid` for stable elements. Use a **hierarchical naming convention** on page roots and key interactive elements (stack adapter defines the scheme — typically `{parent}__{element}`).

## E2E: keep plans and selectors in sync with UI

- When changing UI: update selectors in page objects and cross-check with the scenario plan. When adding/changing tests: read the matching plan and sync scenario titles first.

## Stack notes

- `render` from `@testing-library/react` for component tests.
- `userEvent` from `@testing-library/user-event` for interactions.
- DOM matchers as wired in the project (`toBeInTheDocument`, `toHaveTextContent`, …).
- `jest/valid-title` ESLint rule in `app/eslint.config.mjs` enforces the Russian capital-after-period rule (when configured).
- `@/types` and `@/api` imports — types come from the public API surface, never duplicated in tests.
- `app/src/mocks/**` — shared fixtures and MSW handlers live here (or repo equivalent).
- Unit-test placement mirrors source paths: `app/src/<rel>` → `app/__tests__/unit/<rel>`. Do not colocate `*.spec.ts(x)` or `*.test.ts(x)` under `app/src/**`.
- HTTP-client behavior tests live under the mirrored `app/__tests__/unit/lib/clients/**` path (prefer `*.spec.ts`).
- Prefer the package script over a bare runner (`yarn test`, not `npx jest`): scripts carry env (`TZ`), coverage, and reporters that CI depends on.
- UI tests live under the mirrored `app/__tests__/unit/ui/**` path. Import the source under test through the `@/` alias.

## Incorrect

Title violates capital-after-period rule (Russian locale). The rule's enforcement (`jest/valid-title`) will reject this in CI.

```ts
it('возвращает пустой список. пользователь не авторизован', () => { <!-- i18n-keep: E5 -->
  expect(result).toEqual([]);
});
```

## Correct

Title respects capital-after-period rule.

```ts
it('Возвращает пустой список. Пользователь не авторизован', () => { <!-- i18n-keep: E5 -->
  expect(result).toEqual([]);
});
```
