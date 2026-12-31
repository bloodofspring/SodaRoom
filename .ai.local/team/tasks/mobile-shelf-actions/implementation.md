---
slug: mobile-shelf-actions
producer: feature-developer
applyReadiness:
  state: all_done
  contextFiles:
    - brief.md
    - decomposition.md
    - decisions.md
    - goal.md
---

# Implementation: mobile-shelf-actions

Implemented T1–T3 per `brief.md` choices C1–C10 and `decomposition.md` writeScopes. No edits to `client/src/game/WorldScene.ts`, `client/src/main.ts`, `server/**`, `shared/**`.

## What changed

### T1 — copy + pure logic + unit spec

- `client/src/copy.ts`: added `shelfCount`, `shelfActionView` (`Смотреть`), `shelfActionNew` (`Книга`), `shelfActionViewLabel` (`Посмотреть книги на полке`), `shelfActionNewLabel` (`Создать книгу`). `shelfPrompt` and `hint` lines untouched (byte-identical output).
- `client/src/shelf-actions.ts` (new): `ShelfAction`, `ShelfPromptAction`, `SHELF_PROMPT_ACTIONS` (ordered `view`, `new`, labels/aria from `copy`), `runShelfAction(action, { shelf, blocked }, handlers)` — returns `false` without invoking handlers when `!shelf || blocked`; otherwise dispatches `view → openShelf(shelf)` / `new → newBook(shelf)` and returns `true`.
- `client/src/shelf-actions.spec.ts` (new): vitest coverage for both dispatches, `shelf: null`, `blocked: true`, metadata order/labels/aria, and unchanged `copy.shelfPrompt`/`copy.hint`/`copy.shelfCount`.

### T2 — prompt DOM + wiring (`client/src/ui.ts`)

- `mountUi`: `let nearbyShelf: ShelfRecord | null = null`, reset in `renderPlay`.
- Lifted `openShelf`, `newBook`, `isChatOpen`, `isPanelOpen` to `const` arrow functions and returned them in the public object unchanged (same functions `main.ts` passes as `onShelf`/`onNewBook`).
- `renderPlay` renders the prompt skeleton: `.shelf-prompt` wrapper → `.shelf-prompt-plate` (`.shelf-prompt-keys` + `.shelf-prompt-count`) → `.shelf-touch-actions` with buttons from `SHELF_PROMPT_ACTIONS` (`type="button"`, `class="shelf-touch-button"`, `data-shelf-action`, `aria-label`, text = label).
- Keys prefix derived from `copy.shelfPrompt(0)` minus the `copy.shelfCount(0)` suffix (D-20), so desktop plate text equals the old `copy.shelfPrompt(count)` exactly.
- Click listeners on `[data-shelf-action]` resolve the entry via `SHELF_PROMPT_ACTIONS.find(...)` (unknown ignored) and call `runShelfAction(entry.action, { shelf: nearbyShelf, blocked: isPanelOpen() || isChatOpen() }, { openShelf, newBook })`.
- `setShelfPrompt`: computes `visible = Boolean(shelf) && !panelOpen`, sets `nearbyShelf = visible ? shelf : null`, hides wrapper, updates `.shelf-prompt-count` text to `copy.shelfCount(count)`, compares the count span text for `pop-in` change detection (no `textContent` overwrite of the wrapper). Keyboard F/N handling and `closePanels` untouched.

### T3 — styles (`client/src/style.css`)

- `.shelf-prompt` is now the positioned/animated flex wrapper (`left:50%; bottom:48px; transform: translateX(-50%)`; `display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap: clamp(4px, 1.5vw, 8px); max-width: calc(100vw - 24px); pointer-events:none`).
- `.shelf-prompt-plate` carries the shared 4px `#000` border + `0 0 0 4px #6d5a8d` shadow, `rgba(42,36,24,0.62)` / `#f0d36b`, `padding: clamp(4px, 1.4vw, 8px) clamp(6px, 2vw, 12px)`, `font-size: clamp(8px, 2.4vw, 12px)`, `line-height:1.5`, `max-width: min(86vw, 420px)`, `white-space: normal`, `text-align:center`, `pointer-events:auto`.
- Removed `.shelf-prompt` from the shared pointer-events, border, and `.hint` typography rules; `.hint` keeps its previous computed styles.
- `.shelf-touch-actions { display: none }`; under `@media (hover: none) and (pointer: coarse)`: `.shelf-prompt-keys { display: none }`, `.shelf-touch-actions { display: inline-flex; gap: clamp(4px, 1.5vw, 8px) }`.
- `.shelf-touch-button`: `min-width/min-height: 44px`, `border: 4px solid #000`, `font-size: clamp(8px, 2.2vw, 10px)`, `line-height:1.4`, `padding: 8px 10px`, `image-rendering: pixelated`, `display: inline-flex` centered, `pointer-events:auto`; inherits global `button` fill/text/inset-shadow (D-21). `:focus-visible { outline: 2px solid #f0d36b; outline-offset: 3px }`.
- `.shelf-prompt[hidden]` and `.shelf-prompt.pop-in` rules kept; existing `.shelf-actions` (editor save row) not reused.

## Code Map

- `client/src/copy.ts` — new ru copy keys; keyboard strings untouched.
- `client/src/shelf-actions.ts` — action metadata + guarded dispatch (`runShelfAction`).
- `client/src/shelf-actions.spec.ts` — unit coverage for dispatch/guards/metadata.
- `client/src/ui.ts` — prompt skeleton, button wiring to `openShelf`/`newBook`, count-span updates.
- `client/src/style.css` — flex wrapper/plate split, clamp sizing, touch media query, button style.

## Suggested Review Order

- Scope guard | `client/src/ui.ts:61` | wrapper renders plate + buttons, no textContent wipe
- Touch dispatch | `client/src/ui.ts:82` | `runShelfAction` with `nearbyShelf` + blocked guard
- Guarded state | `client/src/ui.ts:332` | `setShelfPrompt` updates `nearbyShelf` and count span
- Pure contract | `client/src/shelf-actions.ts:27` | returns false when null/blocked, else dispatches
- Responsive plate | `client/src/style.css:389` | flex wrapper + clamp-sized plate, buttons right
- Touch visibility | `client/src/style.css:442` | coarse-pointer media query shows actions

## Evidence

- `yarn lint` (root): `eslint .` + workspaces `tsc --noEmit` (shared, server, client, generate-map) — exit 0.
- `yarn test` (root): 10 files / 46 tests passed, including `client/src/shelf-actions.spec.ts` (6 tests).
- `git diff --stat`: production changes only in `client/src/copy.ts`, `client/src/ui.ts`, `client/src/style.css`; new `client/src/shelf-actions.ts`, `client/src/shelf-actions.spec.ts`; `git status` confirms no `WorldScene.ts`/`main.ts`/`server/**`/`shared/**` edits. (`.ai.local/team/active-task.json` modified by the orchestration runtime, not this step.)
- Grep for stale expectations: `grep -rn "shelf-prompt\|shelfPrompt\|shelf-actions" client/src client/index.html` (excluding changed/new files) → no matches; no existing specs reference the shelf prompt.
- CSS check: no `.shelf-prompt` rule retains `font-size: 16px` or `padding: 6px 10px` (remaining hits are `:root font-size: 16px` and global `button padding: 6px 10px`).

## Existing-suite impact check

- Grep performed: `grep -rn "shelf-prompt\|shelfPrompt\|shelf-actions"` across `client/src`, `client/index.html` (excluding edited/new files) and `grep -n "font-size: 16px\|padding: 6px 10px" client/src/style.css`. No existing test asserts on the shelf prompt; new spec covers the added surface.
- Affected suite run: root `yarn test` (all 10 spec files) green; root `yarn lint` green.

## UI self-check vs Figma

- N/A — no Figma reference/mockup in brief, goal, or repo (`decisions.md` D-5).

## Self-review

- AC coverage: AC-1 (DOM/buttons + touch media query — T2/T3), AC-2 (desktop text identical via derived prefix, buttons `display:none`, keyboard paths untouched — T2/T3), AC-3/AC-4 (buttons call the same `openShelf`/`newBook` returned functions — T1/T2), AC-5 (guard unit-tested — T1), AC-6 (flex row, wrap, max-width, bottom:48px — T3), AC-7 (`clamp(8px,2.4vw,12px)` plate/padding — T3), AC-8 (inherited pixel palette + 4px black border + pixelated — T3), AC-9 (`type="button"`, ru aria labels, 44px min, focus-visible, `display:none` off tab order — T2/T3), AC-10 (all new strings in `copy.ts`; `shelfPrompt`/`hint` source and output unchanged — T1/T2), AC-11 (spec covers dispatch/guards/metadata — T1), AC-12 (lint/test green; 5 declared files — evidence above).
- Evidence: fresh same-turn root `yarn lint` and `yarn test` outputs; `git diff --stat`; grep checks.
- Alignment: stayed inside the declared writeScopes; decisions D-20…D-23 recorded; no scope expansion (no touch close button, no WorldScene/main.ts changes).

## Gaps / notes for reviewers

- R-2 (pre-existing): touch panels still have no close affordance; out of scope per D-19/D-23.
- Visibility of the touch controls is CSS-only (C1/D-13); verified by media-query review rather than a browser run in this repo (no e2e harness).

## Fix round attempt-2 (accessibility-reviewer FAIL)

Scope unchanged: same 5 `client/src` files only; `WorldScene.ts`, `main.ts`, `index.html`, `server/**`, `shared/**` untouched. Decisions D-24…D-29.

- **H-1 fixed (D-24)** — `client/src/ui.ts`: the window `Enter` shortcut now checks `!isInteractive(event)`. New module-level `isInteractive` helper returns `event.target instanceof Element && target.closest('button, a[href], select, input, textarea, [role="button"]') !== null`, so native Enter activation on a focused `Смотреть`/`Книга` button (and the existing spine/editor buttons) is no longer cancelled. `isTyping`, Escape, F and N branches unchanged.
- **M-1 fixed (D-25)** — `client/src/copy.ts`: `shelfActionNewLabel: 'Книга — создать новую книгу'` (visible label `Книга` now verbatim in the accessible name; view label already contains `Смотреть`). `client/src/shelf-actions.spec.ts`: new label-in-name case loops `SHELF_PROMPT_ACTIONS` asserting `ariaLabel.toLowerCase().includes(label.toLowerCase())` (7 tests in the file).
- **M-2 fixed (D-26)** — `client/src/ui.ts` `toast()`: node gets `role="status"` and `aria-live="polite"`.
- **M-3 fixed (D-27)** — `client/src/ui.ts` `showShelf()`: shelf `<h2 tabindex="-1">` focused with `focus({ preventScroll: true })` after rendering (non-empty shelf only); `showEditor` still focuses the title input, `showBook` unchanged.
- **Low L-1 fixed (D-28)** — `client/src/style.css`: `@media (prefers-reduced-motion: reduce)` sets `animation: none` on `.toast.pop-in, .shelf-prompt.pop-in`.
- **M-4 deferred (D-29)** — `index.html` `user-scalable=no` / `maximum-scale=1.0` and the `main.ts` zoom lock are pre-existing and out of the task write scope; no change, recorded as follow-up.

### Fix-round evidence

- `yarn lint` (root): exit 0 — `eslint .` clean + `tsc --noEmit` clean in all four workspaces.
- `yarn test` (root): exit 0 — **Test Files 10 passed (10), Tests 47 passed (47)**; `client/src/shelf-actions.spec.ts` 7 tests.
- `git diff --stat -- client/src/game/WorldScene.ts client/src/main.ts server shared client/index.html`: empty output.
- `git status --short`: modified `client/src/copy.ts`, `client/src/ui.ts`, `client/src/style.css`; new `client/src/shelf-actions.ts`, `client/src/shelf-actions.spec.ts` (plus runtime-owned `.ai.local/team/active-task.json`).

### Fix-round self-review

- Goal / AC coverage: AC-9 a11y floor now meets all reviewer findings (H-1 keyboard activation, M-1 label-in-name, M-2 status message, M-3 focus order, L-1 reduced motion); AC-2 keyboard path remains unchanged (F/N branches untouched, Enter-opens-chat still works on `body`/canvas and when no interactive target is focused); AC-10 copy stays in `copy.ts`, `shelfPrompt`/`hint` unchanged; AC-11 spec extended and green.
- Evidence: fresh same-turn root `yarn lint` and `yarn test` outputs; `git diff`/`git status` scope checks.
- Alignment: no scope expansion; M-4 documented as deferred per autonomy/rules; no drift from plan rev 1 (fix round only, no replan needed).
