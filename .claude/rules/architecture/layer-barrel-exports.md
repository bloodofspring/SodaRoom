---
description: Two-level barrel exports for layers with a regulated public API
paths:
  - app/src/**/index.ts
impact: MEDIUM
---

# Layer barrel exports with public API

## When to apply

For **any layer** (directory, package, bounded context) that has:

- a **root barrel** — single import entry for external consumers;
- deep imports inside the layer **forbidden** from outside (ESLint `no-restricted-imports`, `architecture/public-imports.md` rules).

Example alias/entry points in different projects: `@/api`, `@/types`, `@/core`, `@/store`, `packages/foo`.

## Two barrel levels

1. **Local** — module/feature `index.ts` inside the layer.
2. **Root public API** — layer barrel (e.g. `src/<layer>/index.ts`).

**Inside** the layer — relative imports and paths between submodules. **Outside** — only the root barrel and **explicitly allowed** secondary entry points (if fixed in project rules, e.g. `@/types/enums`).

## What to re-export externally

Only symbols that **must be available** to layer consumers: public functions/services/facades, contract types, constants and helpers needed by other layers or tests.

**Do not re-export:** internal adapters, mappers, transport details, intermediate objects used to assemble a facade inside the layer.

Grouping in the root barrel — **per repo convention** (guide — neighboring modules in the same layer).

## Agent checklist (must)

When adding or substantially extending a **module inside a regulated layer**:

1. Identify the layer, its **root barrel**, and additional entry points (`architecture/public-imports.md`).
2. Create/update **local** `index.ts` — public symbols only.
3. If the layer has a **facade/aggregator** (`*ApiService.ts`, `rootReducer`, …) — wire the module there.
4. Add **re-export** of new public symbols in the layer **root barrel**.
5. **Check:** grep for the symbol name or path `./<Module>` in the root barrel; no deep imports from outside the layer.

The module is **not done** until the checklist passes.

## How to find regulated layers in the repo

1. `architecture/public-imports.md` rules in `.claude/rules/`.
2. ESLint `no-restricted-imports` — patterns `@/<layer>/*` with barrel exception.
3. `architecture/architecture-boundaries.md`, project README.

## In this repo

| Layer | Root barrel | Import rule |
|------|-------------------|------------------|
| API | `app/src/api/index.ts` | `architecture/public-imports.md` |
| Types | `app/src/types/index.ts` | `architecture/public-imports.md` (+ `@/types/enums`) |
| Core | `app/src/core/index.ts` | ESLint: `@/core/index` |

Two-level illustration (API): local `services/.../<Feature>/index.ts` → facade `*ApiService.ts` → `app/src/api/index.ts`.

## Incorrect

```ts
// app/src/api/index.ts — leaking internals
export { mapCardResponse } from './services/CardsApi/cardResponseMappers'
export { rawCardsClient } from './clients/rawCardsClient'
```

## Correct

```ts
// app/src/api/index.ts — public facade only
export { cardsApi } from './services/CardsApi'
```
