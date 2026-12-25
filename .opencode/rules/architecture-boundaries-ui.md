# UI layer boundaries (slim)

- **Imports:** `@/ui/**`, `@/store/**`, types from `@/types` and enums from `@/types/enums`, API — only `from '@/api'` (`public-imports.md`).
- **Forbidden:** direct HTTP client; DTO knowledge — domain types only.
- **State:** write scenarios and multi-step coordination — via store/thunk; narrow direct `@/api` reads — only as in neighboring features.
- **Organization:** `@/` alias; no deep imports into other features; public API only.
- **Barrel:** for new public symbols — re-export per `layer-barrel-exports.md` (rule loads on `index.ts`).

Full layer map (store, API, ports/adapters): **`architecture-boundaries.md`** — when editing `app/src/api`, `store`, `types`, `lib`.
