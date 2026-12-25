---
description: Avoid type assertions via as at module boundaries (import/export)
paths:
  - app/src/api/**/*
  - app/src/store/**/*
  - app/src/types/**/*
---

# Do not use `as` for type assertions on export and import (except necessary cases)

## Scope

This covers **type assertion** in TypeScript: an expression like `value as Type`.

**Out of scope** (module syntax, not assertion):

- rename on export: `export { foo as bar }`, `export { default as Baz } from '...'`;
- rename on import: `import { foo as bar } from '...'`;
- `import type { Foo as Bar }` — type alias in a type-only import.

## Requirement

- On the **public module boundary** (what is **exported** from a file / barrel, and what is immediately **assigned to imported symbols** with forced casting) **do not use** `as Type` to “fit” types when normal typing suffices.

## Prefer instead of `as`

- explicit annotation: `const x: T = ...` / `function f(): T`;
- **generics** on functions and classes;
- **`satisfies`** (when you need compatibility check without narrowing to `any`);
- narrowing **`unknown`** after checks (type guards, `zod`, etc.);
- fixing **source types/DTO/mappers**, not assertion at the output.

## When `as` is allowed

- interaction with **untyped** or incorrectly typed external modules where there is no reasonable alternative;
- narrow spots after **validation** when a type guard is still too noisy (prefer guard/`satisfies`);
- **`as const`** — when literal types are needed and wide inference breaks the contract (separate mechanism; use as needed, not as a substitute for API typing).
- **`catch (error)`** block after HTTP via the shared client: prefer narrowing via **`instanceof`** on the **transport error class** from `@/types` (which one — per existing implementation) and work with the narrowed type; bare **`as`** to the same type — only if `instanceof` is unavailable (different throw source) and intentional.

## Examples

```typescript
// ❌ Bad: assertion on exported API
export const config = loadRaw() as AppConfig

// ✅ Better: annotation + check or mapper
export const config: AppConfig = mapToAppConfig(loadRaw())

// ❌ Bad: immediately after import “breaks” the type
import { getData } from './api'
export const data = getData() as MyDto[]

// ✅ Better: type getData / wrap in a type-safe function
```

## Agent requirement

When reviewing and generating code **do not add** new `as Type` on exported entities and on import → export chains without explicit need; fix the type contract at the source when possible.
- In slices and services when handling API errors, consider **`instanceof`** on the transport error class from `@/types` first, following existing code (`api-and-data/http-client.md`, `api-and-data/store-rtk.md`).
