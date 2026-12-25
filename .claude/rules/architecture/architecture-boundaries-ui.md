---
description: UI layer boundaries — slim rule for component edits (without the full store/API map)
paths:
  - app/src/ui/**/*.tsx
  - app/src/ui/**/*.ts
---

# UI layer boundaries (slim)

- **Imports:** `@/ui/**`, `@/store/**`, types from `@/types` and enums from `@/types/enums`, API — only `from '@/api'` (`architecture/public-imports.md`).
- **Forbidden:** direct HTTP client; DTO knowledge — domain types only.
- **State:** write scenarios and multi-step coordination — via store/thunk; narrow direct `@/api` reads — only as in neighboring features.
- **Organization:** `@/` alias; no deep imports into other features; public API only.
- **Barrel:** for new public symbols — re-export per `architecture/layer-barrel-exports.md` (rule loads on `index.ts`).

Full layer map (store, API, ports/adapters): **`architecture/architecture-boundaries.md`** — when editing `app/src/api`, `store`, `types`, `lib`.
