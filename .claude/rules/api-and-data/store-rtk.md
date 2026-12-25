---
description: Redux Toolkit and application state
paths:
  - app/src/store/**/*.ts
impact: HIGH
---

# General principles

- Use **Redux Toolkit**:
  - `createSlice`, `createAsyncThunk`, RTK Query (if used).
- Store **domain models**, not "raw" DTOs from the API.
- All data computations and transformations (including computed fields, boolean flags, aggregates, human-readable strings, etc.) must happen **between the API response and writing to store** — in mappers or a separate data-preparation layer. Store holds the prepared domain model.
- Separate:
  - "server" state (data from API) and
  - local UI state (selection/filters/flags).

# Slice structure

- Each domain module — its own slice in `app/src/store/slices/**`.
- A slice exports — follow the repo's shape:
  - a named slice (`xxxSlice`) re-exported through a per-slice barrel (`index.ts`), **or** a default `reducer`;
  - actions as named exports;
  - selectors named as in the repo (`selectSomething(state: RootState): Type`, or a curried `xxxSelector = (args) => (state) => …`); memoize derived values with `createSelector`.
- State:
  - explicit state type;
  - careful `initialState` initialization;
  - typed root state — use the repo's `RootState` if present, otherwise the local `IRootState` interface neighboring slices use.

# Async and side effects

- Async requests:
  - via `createAsyncThunk` or RTK Query.
  - inside thunks:
    - call API through services imported from `@/api` (**`architecture/public-imports.md`**);
    - do not call the HTTP client directly — only through those services.
- Side effects (logging, analytics, file handling):
  - move to middleware (`app/src/store/middleware/**`) or specialized slices.

# Typing

- Use `RootState`, `AppDispatch`, and typed hooks `useAppDispatch`, `useAppSelector` (if present).
- **HTTP and API errors**:
  - do not import types from **third-party HTTP libraries** that are not in current dependencies and existing slices (guide — **`package.json`** and neighboring files);
  - when a service returns the application client's **response wrapper** — use the **matching type from `@/types`** (as in the barrel and similar thunks);
  - on errors after a service call — rely on the **same transport error class/contract** the shared client uses (from `@/types`), and parse body/status **by fields of the current implementation**, not an imagined API;
  - in **`catch`**, prefer **`instanceof`** on the transport error class from `@/types` (if present in code) over bare `as`, when expressible without noise (see `stack/no-type-assertion.md`).
- For entities:
  - define domain types (including computed fields) in `app/src/types/**`, export through barrel, import in slices from `@/types` as **source of truth** for data shape (`architecture/public-imports.md`);
  - avoid duplicating entity descriptions in multiple places.
- **Domain boundary**: in **state**, store domain models; the client **response wrapper** type is acceptable as a thunk **return type** or interim before mapping — without duplicating DTOs in state fields unnecessarily (aligned with `api-and-data/api-services.md` and `api-and-data/http-client.md`).

# Middleware and cross-slice orchestration

- Cross-cutting side effects (analytics, captcha, file lifecycle, cross-slice sync) live in **listener middleware** at `app/src/store/middleware/<Domain>Middleware/`, registered in the store factory — follow the repo's `prepend`/`concat` order.
- A slice **must not import another slice**. When two domains must react to each other, orchestrate in middleware or a dedicated `_complexSlices/<Domain>` module (`_utilsSlices` for pure helpers) — never a direct slice→slice import.
- Prefer a thunk for a single request/response; prefer middleware for reactions that span slices or emit analytics.

# Slice testing

- For important slices:
  - test reducers (initialization, main state transitions).
  - test selectors (including edge cases).
- Thunks:
  - cover with tests and API-layer mocks when possible.

# Agent requirement

When changing/creating a slice:
- Do not put API logic inside reducers/components.
- Strictly type state and actions.
- Use a consistent naming style for actions and selectors, as in existing slices.
- For HTTP errors and responses, rely on **`api-and-data/http-client.md`** and contracts from `@/types`, not external HTTP library types outside project dependencies.
## Incorrect

```ts
export const loadProfile = createAsyncThunk('profile/load', async () => {
  const res = await fetch('/api/profile')
  return res.json() // raw DTO into slice
})
```

## Correct

```ts
import { profileApi } from '@/api'

export const loadProfile = createAsyncThunk('profile/load', async () => {
  // service returns domain model already mapped
  return profileApi.getProfile()
})
```
