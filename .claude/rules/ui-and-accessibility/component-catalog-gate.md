---
description: Component catalog (Storybook/Ladle) is the required UI dev + visual-review surface — stories ship with the UI change
paths:
  - app/src/ui/**/*
  - storybook/**/*
  - stories/**/*
impact: MEDIUM
---

# Component catalog gate (UI quality)

When the repo ships a **component catalog** (Storybook, Ladle, Chromatic, or a `stories/` tree), it is the required surface for developing and reviewing UI. A route screenshot, a source-only review, or unit tests without stories is **not** enough.

## Scope

- Triggers: a new `app/src/ui/**` component / page / block / modal, or a visual/interaction refactor (layout, styles, tokens, copy, hover/open, empty / error / loading).
- Skip: types / API / store / mocks with no render or style change.

## Rules

- **Stories ship with the UI**, in the same change — not after.
- **Compare against the design source** (Figma, else the AC): the catalog is the canvas, the design is the truth. Visual baselines are a **regression detector**, not a design spec — fix the implementation first, then update the baseline.
- **Package isolation:** when the catalog is its own package (own `package.json` / lockfile / `node_modules`), it resolves dependencies from **its own** `node_modules` — never the app's. Missing package ⇒ add it to the catalog manifest; never alias into the app.
- **Clean up** temp screenshots you created this turn; keep only intentional baselines and product assets.
- Keep catalog tests green — do not finish with red or stale baselines.

## Stack notes

- Catalog: Storybook. Developer loop: read Figma → implement → preview the story → screenshot → compare → fix → **update baselines last**.
- Run the catalog runner from the catalog directory (e.g. its own Vitest project), not the app's unit runner.

## Handoff

- `feature-developer`: a UI work package in a catalog repo is **not done** without a story and a green catalog test run.
- `code-reviewer`: a UI-touching MR with a catalog present and no story → `REQUEST_CHANGES`.

## Related

- `ui-and-accessibility/design-tokens-binding.md` — Figma → repo token binding for the implementation.
- `tooling-and-review/mockup-review.md` — the reviewer-side parity gate.

## Incorrect

```tsx
export const Price = () => null
```

## Correct

```tsx
export const Price = () => null
export const Primary = () => <Price />
```
