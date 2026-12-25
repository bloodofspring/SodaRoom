---
description: API services and mapper conventions
paths:
  - app/src/api/services/**/*.ts
impact: HIGH
---

# Role of the API layer

- Encapsulate everything related to:
  - HTTP requests through **application API client instances** in `app/src/api/clients/**`, built on the **shared implementation** from `app/src/lib/clients/**` (as in existing code); details — **`api-and-data/http-client.md`**; layer placement in the **ports and adapters** scheme — `architecture/architecture-boundaries.md`;
  - URLs/paths,
  - headers and response codes,
  - backend DTOs.
- Provide UI and store with a **stable domain interface**:
  - functions that work with domain types from `@/types` (`architecture/public-imports.md`).
  - mappers between DTOs and domain types.

# Module structure

- For each domain area (for example, orders, billing, account settings):
  - a separate directory in `app/src/api/services/<ServiceName or feature>/**` following repository convention.
- Inside a module:
  - files with API calls — follow the repo's shape: `index.ts` / `*.service.ts`, **or** a per-domain module exporting an object (`XxxApiMethods` in `<Domain>.apiMethods.ts` with `<Domain>.endpoints.ts` and `<Domain>.responseTypes.ts`) as in neighboring services;
  - mapper files (`*responseMappers.ts`) — pure `format…` / `map…` functions named as in the repo;
  - request/response-specific types (if not moved to `app/src/types/**` with export through the `@/types` barrel).
  - when needed — local `index.ts` / barrel inside the module for structure **within** `app/src/api/**`; **outside** this layer UI, store, and other code import only from the root barrel `app/src/api/index.ts` (`import … from '@/api'`, **`architecture/public-imports.md`**).

# Mappers and types

- For each request/endpoint:
  - describe the **response type (DTO)** that exactly matches the backend contract;
  - define the **target domain type** in `app/src/types/**` that the application will use (including computed/aggregated fields).
- Mappers (for example, `*responseMappers.ts`):
  - pure functions, no side effects;
  - perform all necessary data computations and transformations (boolean flags, string concatenation, aggregates, etc.) when converting from DTO to domain models;
  - when needed, provide reverse conversion (domain models → transport types).
- UI and store work only with domain types (from `@/types` or exported from the API layer public API), not with "raw" DTOs.
- **Do not call `fetch` directly** in API method bodies: only through the client; exceptions — narrow modules (for example JSON-RPC), if that is how the repository is already structured.

# Error handling

- The API layer:
  - must not "swallow" errors without a trace;
  - either throws domain/unified errors;
  - or returns a result in a `Result<T, E>`-like form (if that pattern is adopted in the project).
- APM/tracing integration (if present in the project):
  - centrally (HTTP client, wrappers), not in every service method.

# Agent requirement

When adding/changing an API method:
- Follow existing services and mappers as the reference.
- Complete the barrel-export checklist (**`architecture/layer-barrel-exports.md`**): local `index.ts` → layer facade → root barrel.
- Do not mix the API layer and UI/store:
  - components must not depend on DTOs;
  - store must not assemble URLs/endpoint codes itself or bypass services; **transport response type** and **error contract** from `@/types` (as with the application client) are acceptable in thunks when parsing `catch`/payload, if the service is structured that way (see `api-and-data/store-rtk.md`, `api-and-data/http-client.md`).
- When using API services in UI, store, and utilities **outside** `app/src/api/**`, import **only** from `@/api` (root barrel), see **`architecture/public-imports.md`**; inside the API layer — via relative paths or `@/api/services/**` / `@/api/clients/**`, without duplicating the public contract around the root barrel for external consumers.
## Incorrect

```ts
// Returning raw DTO to store/UI without mapping
export const getCard = async (id: string) => {
  const { data } = await cardsClient.get(`/cards/${id}`)
  return data // backend DTO leaked upward
}
```

## Correct

```ts
import type { TCard } from '@/types'
import { formatCardResponse } from './cardResponseMappers'

export const getCard = async (id: string): Promise<TCard> => {
  const { data } = await cardsClient.get(`/cards/${id}`)
  return formatCardResponse(data)
}
```

Mapper function verb (`format…` vs `map…`) follows the repo — match neighboring mappers.
