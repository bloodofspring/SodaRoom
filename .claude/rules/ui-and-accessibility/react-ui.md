---
description: React/Next UI and styling patterns (preset)
paths:
  - app/src/ui/**/*.tsx
  - app/src/ui/**/*.ts
impact: HIGH
---

# General component rules

- Use **functional components** with hooks, no classes.
- Export as `export const ComponentName = ({ ... }: IProps) => …` (arrow + props type). No `FC` / `React.FC`.
- A component should:
  - stay as "thin" as possible on business logic;
  - delegate state to store/hooks when needed in multiple places;
  - rely on **shared project UI design primitives** (packages or local component library), if present.
- Before a new custom control — search for an existing or close component in the repository / project UI packages and reuse or extend it.
- For repeated logic, create `useSomething` hooks nearby or in `src/ui/hooks/**`.
 - When accessing store, API, shared helpers, and utilities, components and hooks must use only their **public API** (for example, `@/store`, `@/store/slices/Foo`, `@/lib/utils`), not internal implementation files of other modules.

# Conditional rendering

- Prefer **decomposition over conditionals**: a component with more than one or two branches (nested ternaries, long `&&` chains, several early returns) should extract each branch into a child under `./components/<Name>/`, keeping the parent a thin switch.
- Keep the condition in the parent; the child receives resolved props.
- No nested ternaries in JSX. For not-ready / empty / error, use an early return or a dedicated `EmptyState` / `ErrorState` component.
- A `variant` / `mode` flag that renders two unrelated layouts is **two** components, not one.

# One component / one styled element — one purpose

- Each component **and** each styled element serves exactly **one** purpose. Do not drive two distinct shapes (different padding, slot set, alignment, visual identity) from a `variant` / `is…` flag or branchy styles.
- Two call sites that need visibly different markup → two named components (or two named styled exports). Share the base via a small primitive (`BaseCard` styled block + two thin extensions), not a universal branchy `Card`.
- A flag that flips a single non-layout property (`compact`, `disabled`) is fine; a flag that flips layout, slots, or visual identity is not — split it.

# CSS-in-JS interpolation functions

- Inside `${…}` interpolations of a styled template (`styled.*`), do **not** write an inline arrow (`${({ tone }) => …}` or `${({ gap }) => gap}`). Reference a **module-level function** that takes the styled props: `${getPromoStatusColor}`.
- Name it `get` + the value (`getColor`, `getGap`, `getPromoStatusColor`); keep the prop type shared between the styled generic and the function parameter.
- A module-level function is debuggable, type-checkable in isolation, and reusable across sibling styled blocks; an inline arrow compiles to an untestable one-shot.

# Async UI states

- Loading, empty, error, and load-failed are **distinct** states — render each explicitly; do not collapse them into one spinner/blank branch.
- Prefer a **per-block skeleton** over a page-level spinner, and reuse the repo's existing primitives (`Skeleton`, `EmptyState`, `ErrorState`, load-failed stub, global `ErrorBoundary`) instead of inventing new ones.
- Error boundaries are usually mounted once at the app root; add a local boundary only when the repo already does so for that region.

## Incorrect

```tsx
export const OrderPanel = ({ order }: Props) => (
  <div>
    {order == null ? (
      <Spinner />
    ) : order.items.length === 0 ? (
      <p>No items</p>
    ) : order.status === 'paid' ? (
      <PaidList items={order.items} />
    ) : (
      <UnpaidList items={order.items} />
    )}
  </div>
)
```

## Correct

```tsx
export const OrderPanel = ({ order }: Props) => {
  if (order == null) return <Spinner />
  if (order.items.length === 0) return <EmptyState />
  return <OrderItems order={order} />
}
```

# File structure

For a page/large block:
- `FeatureBlock.tsx` — JSX and composition.
- `styles.ts` or adjacent style module — per repository convention (CSS Modules, CSS-in-JS, etc.).
- `index.ts` — re-export (if needed externally).

## Child components (`./components`)

- Local subcomponents used only by this block go in **`./components/<ComponentName>/`** relative to the parent component folder (do not leave large JSX chunks and "internal" components in the same file as the parent).
- Each subcomponent has **its own** folder with the same name as the public component:
  - `ComponentName.tsx` — markup and composition;
  - `styles.ts` — styles for this subcomponent only (do not import `styles` from sibling components — see Styles below);
  - when needed — `ComponentName.data.ts`, `ComponentName.utils.ts`, `ComponentName.hooks.ts` with the same prefix rules as the parent;
  - optional `index.ts` re-export.
- The parent imports subcomponents from `./components/...`, not inline implementations.

For a reusable component:
- Folder named after the component:
  - `ComponentName.tsx`
  - style files per project scheme;
  - optional: `types.ts`, `ComponentName.hooks.ts` (see prefix rules below).

## Adjacent helper modules (naming)

**File name prefix = public component name** (as in `ComponentName.tsx` in that folder), in **PascalCase**. Do not introduce separate "descriptive" file names by content meaning (`analysisPreparationIconMap.ts`, `buildAnalysisIdToNameMap.ts`, etc.) — that breaks the link to the component and creates one-off names.

**Role suffix:**

| Suffix | Purpose | Content examples |
|--------|---------|------------------|
| `ComponentName.data.ts` | Static data and UI configuration | `id → icon/label` maps, list constants, display lookup tables |
| `ComponentName.utils.ts` | Pure non-React functions | formatting, prop/data preprocessing for render, `build…`/`map…` helpers |
| `ComponentName.hooks.ts` | Hooks used only by this block | local `use…` (if not moved to `src/ui/hooks/**`) |

- Multiple constants/maps or multiple functions — still **one** `.data.ts` and one `.utils.ts`; do not split by "topic" into separate files without good reason (size, different responsibility at subcomponent level).
- If logic belongs to a **subcomponent** in a subfolder (`components/Child/Child.tsx`), the same rules apply to **`Child.data.ts`**, **`Child.utils.ts`** for that subcomponent.
- Tests for utilities and data — under the mirrored path `app/__tests__/unit/<rel>` per `testing/tests-unit.md`, with the same prefix (`RequestForAnalysisRecommendations.utils.spec.ts`, etc.).

# Styles and design tokens

- **Root** styled export in adjacent `styles` — **`Root`**; in JSX: `<s.Root>` with `import * as s from './styles'`. Nested — `Title`, `List`, etc. Not `Container`/`Wrapper` for a single wrapper.
- **Forbidden** to import another component's `styles` (`../Other/styles`, `../../styles`). Allowed: `./styles`, shared primitives from `@/ui/components/...` or design-system packages.
- CSS / `styled` order and declaration hygiene — `ui-and-accessibility/css-property-order.md` (loads on `styles.ts` / `.css`): idiomatic order; omit an initial or no-op value (`min-width: 0` stays on a flex or grid item); round a fractional `px` (`334.667px` → `335px`); then delete any other property whose removal does not change the used value.
- Token binding, raw color/spacing values, and the Figma parity checklist — **`ui-and-accessibility/design-tokens-binding.md`** (already attached on these UI files). Do not restate it here.

# Props and typing

- **Do not pass props via spread** (`<Foo {...x} />`). Only explicit attributes; details and exceptions — `ui-and-accessibility/no-props-spread.md` (in `app/src/ui` ESLint catches this too).
- Describe props with a local `interface` / `type` named as the repo does (`interface IProps` / `type TProps`); match the neighboring component. No `FC` / `React.FC`.
- Do not use `any`; when needed:
  - generics (`<T>`), `unknown`, type predicates and user-defined type guards.
- For domain entities use types from `@/types` (and enums from `@/types/enums`), not redefined locally (`architecture/public-imports.md`).

# Logic and side effects

- Side effects and async:
  - when possible, move to store (thunks, middleware) or dedicated hooks.
- Components must not:
  - know API details directly (URL, DTO shape);
  - map "raw" DTOs — only domain types;
  - contain non-trivial computations and data transforms (boolean flags, complex string concatenation, aggregates, etc.). In most cases display data should be prepared at mapping/preparation stages (API → domain model → store), and components use ready fields.

# UI testing

- For non-trivial components add tests:
  - **Testing Library** for React as adopted in the project;
  - verify behavior and business rules, not specific CSS classes.
- In tests prefer text, roles, and aria attributes.
## Incorrect

```tsx
import { mapUserDto } from '@/api/services/UsersApi/userResponseMappers'

export const UserBadge = ({ dto }: { dto: unknown }) => {
  const user = mapUserDto(dto as any) // mapping + deep import in UI
  return <span>{user.name}</span>
}
```

## Correct

```tsx
import type { TUserProfile } from '@/types'

export const UserBadge = ({ user }: { user: TUserProfile }) => {
  return <span>{user.name}</span>
}
```
