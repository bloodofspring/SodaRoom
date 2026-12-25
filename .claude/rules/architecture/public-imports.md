---
description: Import domain types and API only through public barrels @/types and @/api
paths:
  - app/src/ui/**/*
  - app/src/store/**/*
  - app/src/lib/**/*
  - app/src/types/**/*
  - app/src/api/**/*
impact: HIGH
---

# Public imports (`@/types`, `@/api`)

**Collisions:** type imports — `@/types` section below; API outside `app/src/api/**` — `@/api` section below (mirrors ESLint `no-restricted-imports` in `app/eslint.config.mjs`).

## `@/types`

- **Public types API** — barrel `app/src/types/index.ts`; import types only as `@/types` (or `@/types/index`).
- **Forbidden** to bypass the barrel: `@/types/<anything>`, except enums.
- **Enums** — only `@/types/enums` / `@/types/enums.ts`.
- Inside `app/src/types/**` — relative imports between layer files.

```typescript
// ✅
import type { TUserProfile } from '@/types'
import { SomeEnum } from '@/types/enums'

// ❌
import type { TUserProfile } from '@/types/User.types'
```

New public types — re-export in `app/src/types/index.ts` per **`architecture/layer-barrel-exports.md`**.

## `@/api`

- **Public API** — barrel `app/src/api/index.ts`. Outside `app/src/api/**` — only `import … from '@/api'` (or `@/api/index`).
- **Forbidden** from outside the layer: `@/api/<anything>`, except `@/api/index`.
- Inside `app/src/api/**` — relative imports and `@/api/services/**`, `@/api/clients/**`.

```typescript
// ✅ in store, UI, lib outside app/src/api
import { UserApiService } from '@/api'

// ❌ outside app/src/api
import { UserApiService } from '@/api/services/UserApiService/UserApiService'
```

New public API symbols — re-export in `app/src/api/index.ts` per **`architecture/layer-barrel-exports.md`**.
## Incorrect

```ts
import type { TUserProfile } from '@/types/User.types'
import { OrdersApi } from '@/api/services/OrdersApi'
```

## Correct

```ts
import type { TUserProfile } from '@/types'
import { ordersApi } from '@/api'
```
