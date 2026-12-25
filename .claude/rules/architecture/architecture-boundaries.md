---
description: Architectural boundaries and import rules
paths:
  - app/src/api/**/*
  - app/src/store/**/*
  - app/src/types/**/*
  - app/src/lib/**/*
impact: CRITICAL
---

# Layer boundaries

- **UI (app/src/ui/**)**:
  - May import: `@/ui/**`, `@/store/**`, types from `@/types` and enums from `@/types/enums` (**only as in `architecture/public-imports.md`**), API contract — **only** `import … from '@/api'` (**`architecture/public-imports.md`**).
  - Must not:
    - call the HTTP client directly;
    - know backend DTO details — only domain types.
- **Store (app/src/store/**)**:
  - May import: `@/store/**`, services and public API entities — **only** from `@/api` (**`architecture/public-imports.md`**), types from `@/types` and enums from `@/types/enums` (**`architecture/public-imports.md`**).
  - Must not:
    - depend on specific UI components;
    - work with global/window API directly.
  - Backend calls — only through services imported from `@/api`; **transport** response and error types (from `@/types`, same shape as the application HTTP client) in thunks are acceptable if the API layer is structured that way (`api-and-data/http-client.md`, `api-and-data/store-rtk.md`).
- **API (`app/src/api/**`)** — implementation in `services/**`, `clients/**`, re-export in `app/src/api/index.ts`:
  - Inside the layer: types from `@/types` and enums from `@/types/enums` (**`architecture/public-imports.md`**); imports `@/api/services/**`, `@/api/clients/**`, relative paths between layer files (`api-and-data/http-client.md`, `api-and-data/api-services.md`).
  - Must not:
    - pull in UI or store;
    - mix HTTP and domain layers — use mappers.

## UI and API access (`@/api`)

- By default, scenarios that **change server state** and coordinate multiple steps go through **store** (`createAsyncThunk`, dispatch, feature pattern in the repository).
- Direct calls to service methods imported from **`@/api`** from UI are allowed only in **narrow cases**: mainly **reads** or actions **without needing the result in Redux**; same **domain types** a thunk would use; **do not** duplicate an existing store scenario and **do not** pass DTOs into components.
- Prefer structuring such calls like **neighboring features** in the repository (hook facade, dedicated hook, etc.).

## Ports and adapters (short map)

- **Inbound adapter**: UI — user input, display; depends on store and domain types, not transport.
- **Scenario orchestration**: store (slices, thunk) — calls services, puts **domain** models in state after mapping.
- **Outbound port (backend contract)**: public API **`@/api`** (barrel `app/src/api/index.ts`; implementation — in `app/src/api/services/**`, etc., see `architecture/public-imports.md`).
- **Outbound adapter**: shared HTTP implementation in **`app/src/lib/clients/**`** and instances in **`app/src/api/clients/**`**.

## Feature as a slice

- For a complex feature, align names and terms (**ubiquitous language** of the domain) in types, selectors, services, and UI; folder structure — as in neighboring features in the repository.

# Import rules

- Always use the `@/...` alias for cross-layer imports.
- Within one module/feature, relative imports are OK, but **without climbing above the feature root** (avoid `../../../`).
- When components, hooks, utilities, and other modules reach into another layer or feature, use only **public API** (barrel/index files and explicitly exported entities); no deep imports into other features' internal files; for regulated layers — **`architecture/layer-barrel-exports.md`** and `architecture/public-imports.md`; for the API layer from outside `app/src/api/**` — **`architecture/public-imports.md`** (only `@/api`).
- When adding new code, check:
  - if the module is reusable — it should depend only on "lower" layers (types, utils, api), not on pages.

# Feature organization

- For complex features (for example, `OrderCheckout`):
  - Page: `app/src/ui/pages/OrderCheckoutPage/**`.
  - Local components: `components/**` subdirectories inside the page.
  - Related store: `app/src/store/slices/OrderCheckout/**`.
  - API: `app/src/api/services/OrdersApi/OrderCheckout/**` (root service name from the project scheme).
  - Types: `app/src/types/**` with export through barrel **`app/src/types/index.ts`** (`architecture/public-imports.md`).

# Agent requirement

When adding new functionality:
- Place files in the **appropriate layers**.
- Check existing features with similar structure and **repeat their organization**.
- Do not "short-circuit" layers (for example, do not call API directly from a component just to simplify).
## Incorrect

```ts
// UI calling HTTP client / deep service path directly
import { httpClient } from '@/lib/clients/HttpClient'
import { fetchOrders } from '@/api/services/OrdersApi/orders.service'

export const OrdersPage = () => {
  // bypasses store and @/api barrel
  void httpClient.get('/orders')
  return null
}
```

## Correct

```ts
import { useAppDispatch } from '@/store'
import { loadOrders } from '@/store/slices/Orders'

export const OrdersPage = () => {
  const dispatch = useAppDispatch()
  // UI → store → services from @/api (inside thunk)
  void dispatch(loadOrders())
  return null
}
```
