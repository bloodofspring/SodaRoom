---
description: Shared HTTP client, error types, and response types
paths:
  - app/src/lib/clients/HttpClient/**/*.ts
  - app/src/api/clients/**/*.ts
impact: HIGH
---

# HTTP transport

**Names** of factories, error classes, response types, and config — **as in the current repo code** and in the barrel `app/src/types/index.ts`. Below are **architectural rules**, not a rename specification.

## Layer role

- Ordinary REST calls to the backend go through **one implementation** in `app/src/lib/clients/**` (shared client module) and **preconfigured instances** in `app/src/api/clients/**`, following the pattern already adopted in the project.
- Where transport sits in the overall **ports and adapters** picture — see `architecture/architecture-boundaries.md` (section **“Ports and adapters”**).
- **Do not** call `fetch` directly from `app/src/api/services/**`, store, or UI (see `architecture/architecture-boundaries.md`, `api-and-data/api-services.md`); from store/UI — only calls through services from `@/api` (`architecture/public-imports.md`).
- **Exceptions** (narrow protocols, separate transport) — only where the repo already has an example; repeat it, do not invent arbitrary bypasses of the shared client.

## Types

- Everything related to the **request/response/error contract** of the app and re-exported for the HTTP layer must be imported **only** from the `@/types` barrel, without deep imports from internal `app/src/types/**` files (see `architecture/public-imports.md`).
- Do not introduce **types or dependencies on an external HTTP client** the project has moved away from; use **`package.json`** and existing calls as the guide.

## Error contract

- Network and HTTP errors must arrive in the **single shape** defined by the shared client (usually a class/wrapper with a field like `response` for body and status).
- In **`catch`**, align with the **actual error shape** in this repo (as in neighboring slices/services): access body, status, diagnostic code — **via fields of the current implementation**, without inventing a second format.

## Behavior that stays in the client

- Common headers, `credentials`, file uploads (**FormData** / stripping extra headers), binary responses (**blob** and equivalents), uniform parsing of JSON and other bodies.
- Intercepting **401 / refresh**, handling **404**, etc. — **centrally**, if the client already does so; do not duplicate the same logic in every service.

## Store relationship

- A thunk may return the **successful response wrapper type** if the service is structured that way; in **state**, prefer **domain** types after mapping. See `api-and-data/store-rtk.md`.

## Agent requirement

- When changing the shared client implementation — **update or add behavior tests** under the mirrored `app/__tests__/unit/lib/clients/**` path (`testing/tests-unit.md`).
- Do not introduce a **second full HTTP stack** without an explicit task and alignment with repo architecture.

## Incorrect

```ts
// Inside api/services — ad-hoc fetch bypasses shared client
export const getSettings = async () => {
  const res = await fetch('/api/settings')
  return res.json()
}
```

## Correct

```ts
import { appHttpClient } from '@/api/clients/appHttpClient'

export const getSettings = async () => {
  const { data } = await appHttpClient.get('/settings')
  return mapSettingsResponse(data)
}
```
