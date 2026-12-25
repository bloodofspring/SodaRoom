globs: storybook/**/*.stories.tsx, storybook/**/*.fixtures.ts, storybook/**/*.fixtures.data.ts, storybook/**/*.stories.meta.ts

## Body

# Storybook CSF authoring

When editing CSF/fixtures, acknowledge: `Using .ai.local: storybook-csf-authoring(, …)*`.

## CSF3 skeleton

```tsx
import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'UI/Pages/ExamplePage',
  component: ExamplePage,
  tags: ['test', 'snapshot'],
  decorators: [withStoreProvider({ preloadedState })],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'desktop' } },
} satisfies Meta<typeof ExamplePage>;

export default meta;
type TStory = StoryObj<typeof meta>;

/** S01 — default loaded state */
export const Default: TStory = { /* … */ };
```

## Imports

- Production: `@/ui/...`, `@/store/...`, `@/types/...`.
- Storybook: the project's shared decorators/helpers (`withStoreProvider`, `withGreyCanvas`, `withStorybookSearchParams`, `withDocumentReferrer`), the shared MSW helper, and the test utilities (`expect`, `within`, `userEvent`, `fn`, `waitFor`).
- Play helpers: co-locate in `*.stories.meta.ts` or `*.fixtures.ts` — do not duplicate selectors.

## Data & decorators

- MSW: `parameters: { ...storyMsw(handlers) }` from the shared MSW helper.
- Store: `decorators: [withStoreProvider({ preloadedState })]` — use fixture builders.
- Search params: `withStorybookSearchParams({ key: 'value' })`.
- Browser globals (render-time): `withDocumentReferrer('')` — `document.referrer` and in-app list session signals are **story fixtures**, not play-only setup. Reset session keys when production reads them at render.
- White-card isolated blocks **only** (a solid white surface token): `withGreyCanvas`. Do not use on grey primary/secondary roots.
- **Never** `parameters.nextjs.appDirectory`. Do not null-guard production `useSearchParams`.

## Fixtures

Split: handlers/ids (`*.fixtures.ts`), static data (`*.fixtures.data.ts`), play constants (`*.stories.meta.ts`).
Reuse page fixtures before inventing ids. Document story-local id ranges in the README.

## One CSF file per `title` (strict)

Allowed: `PageName.stories.tsx`, `Components/<Block>.stories.tsx`, `modals/<Domain>/<Modal>.stories.tsx`.

**Forbidden:**

- New `*.p1.stories.tsx`, `*.p2.stories.tsx`, or any `*.pN.stories.tsx`.
- Adding exports to existing p1/p2 files.
- Numbered overflow siblings sharing the same `title`.

Existing p1/p2 in a repo are **legacy — do not copy or extend**. If the main file is large, extract a page block into `Components/` (new `title`).

## No mobile/viewport duplicates (strict)

One desktop canvas per logical state; reviewers use the Storybook viewport toolbar.

**Ban:** `export const Mobile*`, `Mobile_*`, `defaultViewport: 'mobile1'` / `'mobile2'`, `isMobile: true` preloads, `*MobileMediaPreload` fixtures, dedicated `*Mobile*.stories.tsx` for viewport variants.

**Keep only** product UI whose name is Mobile (a distinct component, not a second viewport of a page).

## Play vs visual

- Every snapshot story has a `play` asserting primary `data-testid`s or visible copy.
- Call the visual-settle helper after icon/header paint (~300ms) when flaking — use it on isolated blocks/modals with masked icons before vis.
- Portals: assert `within(canvasElement.ownerDocument.body)`.
- **Loading / spinner vis:** preload the store slice (`loadingStatus: 'loading'`) or MSW `delay('infinite')`. **Forbidden:** click download/submit then vis the in-flight frame without pinning the request.
- Freeze animations only on spinner/QR/skeleton stories, as the last line of `play`; then `--update -t` that story only.
- **Intentional** `LoadFailed` export (MSW 500) ≠ an accidental "failed to load the page" (missing API mocking).

## Tags & layout

- `tags: ['test', 'snapshot']` on visual catalog entries.
- Page: `layout: 'fullscreen'`, `viewport.defaultViewport: 'desktop'`.
- Isolated block: `layout: 'centered'` unless the block needs width.

## Grey canvas (white cards only)

Apply the grey-canvas decorator **only** when the production root is a solid white surface. Use the project's grey-surface token. Never hex.

```tsx
import { withGreyCanvas } from '<shared-decorators>' // adjust depth

decorators: [withGreyCanvas], // outer; width shells stay inside
```

**Do not apply** when the root is already grey, transparent, a fullscreen page, or a modal. Grey-on-grey hides radius and rest/hover fills.

**Forbidden:** `parameters.backgrounds` hex lists; a grey wrapper the same size as the card (edge still invisible).

## After batch

Mandatory: **`storybook-ui-quality-gate`** — preview stories, compare canvas vs mockup, then run story tests. Then **`storybook-keep-tests-current`**: fix play/fixtures, targeted vitest, `--update` vis after intentional visual changes, re-run green. Then **`storybook-cleanup-temp-screenshots`** — delete dump PNGs from this turn; do not commit them.
