globs: storybook/stories/**/*.stories.tsx, storybook/stories/**/README.md, storybook/stories/**/*

## Body

# Storybook catalog structure

When editing Storybook catalog files, acknowledge: `Using .ai.local: storybook-catalog-structure(, …)*`.

## Before you add a story

- UI develop/refactor starts with **`storybook-ui-quality-gate`** (preview vs mockup + story tests) — stories are not post-hoc docs.
- Read the folder README: `storybook/stories/pages/README.md`, `components/README.md`, `modals/README.md`.
- Copy the nearest analog file; do not invent a new sidebar branch.
- After add/edit (and after UI refactors that stories cover): **`storybook-keep-tests-current`** — tests + baselines green.

## Sidebar roots (fixed)

| Title pattern | Path | Notes |
|---------------|------|-------|
| `UI/Pages/<ShortName>` | `pages/<Page>/<Page>.stories.tsx` | Full page; `layout: 'fullscreen'`, `defaultViewport: 'desktop'`. |
| `UI/Pages/<Page>/Components/<Block>` | `pages/<Page>/Components/<Block>.stories.tsx` | **Required** for page-level blocks. |
| `UI/Pages/<Page>/Cards/<Card>` | `pages/<Page>/Cards/` | List cards only. |
| `UI/Components/<Name>` | `components/` | Reusable `app/src/ui/components/**`. |
| `UI/Modals/<Domain>/<Modal>` | `modals/<Domain>/` | Isolated dialogs only. |

## Page Components section (required)

When a page has distinct blocks (summary, side panel, files, skeletons, etc.):

- Add `storybook/stories/pages/<Page>/Components/<BlockName>.stories.tsx`.
- Title: `UI/Pages/<ShortName>/Components/<BlockName>`.
- Cover **every code-implemented visual state** (loading skeleton, empty, error, feature-flag variants).
- Document in page `README.md`: block × state → export name → fixture/mock id.
- Nested modals inside blocks: story the **block** or use existing `UI/Modals/*` — not a separate modal story.
- Pure skeleton/presentational blocks: single default export is OK.
- White-card blocks: apply the grey-canvas decorator so the card edge is visible. Skip grey/primary/secondary roots (see `storybook-csf-authoring`).
- If the page CSF grows: extract a block into `Components/` — **never** `PageName.p1.stories.tsx`.

## Placement rules

- Reusable across pages → `storybook/stories/components/` (see components README out-of-scope table).
- Modal/dialog → `storybook/stories/modals/` only.
- Page-only block → page `Components/` (not `UI/Components/`).
- List cards → `pages/<Page>/Cards/` (not modal wrappers).

## README requirement

Each page folder keeps `README.md`: mock id map, state vocabulary, vitest validation path, Components catalog when present.

Example validation (from `storybook/`):

```bash
yarn vitest run --project=storybook stories/pages/<Page>/Components/<Block>.stories.tsx
```

## Forbidden

- Duplicating a modal under page/Components when `UI/Modals/...` already exists.
- New `*Modal*` titles under `UI/Components/`.
- New flat page-block files at page root — use `Components/`.
- **No** `*.p1.stories.tsx`, `*.p2.stories.tsx`, or any `*.pN.stories.tsx` — one CSF per `title`.
- **No** viewport-duplicate stories: `Mobile*`, `Mobile_*`, `defaultViewport: 'mobile*'`, `isMobile` preloads.
