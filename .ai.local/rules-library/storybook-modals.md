globs: storybook/stories/modals/**

## Body

# Storybook modals catalog

When editing modal stories, acknowledge: `Using .ai.local: storybook-modals(, …)*`.

## Scope

- Isolated modal components only — no page underlay.
- No "card wrapper" stories when `UI/Modals/...` already covers the trigger (see the modals README reuse table).
- A component-catalog open-by-default `ConfirmModal` is a component-catalog exception — **do not copy** that pattern here.

## Title & path

- Title: `UI/Modals/<Domain>/<ModalName>` matching `storybook/stories/modals/<Domain>/`.
- Never place modal titles under `UI/Pages/` or `UI/Components/`.

## Closed by default

First paint shows a labeled trigger (`BasicButton`), not an open dialog.

- Trigger: a stable `data-testid` (e.g. `modal-story__open-trigger`).
- **Forbidden:** always-open default export; snapshot variants that skip the closed state unless separately named + justified in README.

## Render helpers

From the shared modal decorators module:

- `createReduxModalStoryRender` — dispatch prod open actions from a closed `preloadedState`.
- `createLocalModalStoryRender` — `useState(isOpen)` harness.
- A `ModalStoryShell` wrapper; pass `isMounted` when prod conditionally mounts the modal.

## Play sequence

1. `expectNoModalDialog`
2. `clickModalStoryTrigger`
3. `expectVisibleTextInModal` / `expectVisibleTestIdInModal`
4. Close via prod affordances (overlay, cancel/confirm) — no story-only close button.

Portals: assert `within(canvasElement.ownerDocument.body)`.

## Visual

Vis addon snapshots **after** play (opened dialog + trigger). Document per-modal exceptions (e.g. a modal that closes after confirm).

- After open + copy assertions: call the visual-settle helper when the dialog has masked icons. Isolated green + full-suite `Test timed out in 30000ms` → vis afterEach / unbounded icon wait, not a missing node.
- Do not add `new Image()` / mask waits without a 3–5s cap.
- Do not raise story `testTimeout` to hide a CDN hang.

After add/edit/UI refactor: **`storybook-ui-quality-gate`** (preview vs mockup) then **`storybook-keep-tests-current`** — play + `--update` + re-run green.

## MSW / store / query-open

- Fetch-on-mount: shared MSW helper + store provider (same as pages).
- Postpayment / query-open modals: shell-controlled `isOpen` + `withStorybookSearchParams` when prod uses query params.

## Forbidden

- Always-open default export.
- Duplicate card modals under `modals/` when listed in the modals README reuse table.
- Viewport-duplicate modal stories (`Mobile*`, `defaultViewport: 'mobile*'`).
- New `*.pN.stories.tsx` overflow files — one CSF per modal `title`.
