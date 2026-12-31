# Decomposition: mobile-shelf-actions

Plan revision **1**. Task level **L1**. Pipeline is linear: one `feature-developer` step (`unit-in-dev`) executes T1–T3; `build-verifier` runs the repo-root gates; `accessibility-reviewer` and `code-reviewer` review after. No `parallel: true` groups (single executor, single package).

## Tasks

| ID | Layer | Description | dependsOn | writeScopes | AC | Verification | Done when |
|---|---|---|---|---|---|---|---|
| **T1** | copy + pure logic + unit spec | `client/src/copy.ts`: export `bookCountLabel` via new `copy.shelfCount(count)`, and add `shelfActionView: 'Смотреть'`, `shelfActionNew: 'Книга'`, `shelfActionViewLabel: 'Посмотреть книги на полке'`, `shelfActionNewLabel: 'Создать книгу'`; keep `shelfPrompt`/`hint` byte-identical. New `client/src/shelf-actions.ts`: `type ShelfAction = 'view' \| 'new'`; `SHELF_PROMPT_ACTIONS` ordered metadata `[{ action: 'view', label, ariaLabel }, { action: 'new', label, ariaLabel }]` sourced from `copy`; `runShelfAction(action, { shelf, blocked }, handlers)` returning `false` without calling handlers when `!shelf \|\| blocked`, else dispatching `view → handlers.openShelf(shelf)`, `new → handlers.newBook(shelf)` and returning `true`. New `client/src/shelf-actions.spec.ts` (vitest): dispatch for both actions with a stub `ShelfRecord`-shaped object; `shelf: null` → no call, `false`; `blocked: true` → no call, `false`; metadata order/actions/labels/aria vs `copy`. | — | `client/src/copy.ts`, `client/src/shelf-actions.ts`, `client/src/shelf-actions.spec.ts` | AC-3, AC-4, AC-5, AC-10, AC-11 | `yarn test` (root) shows the new spec green; `yarn lint` type-check accepts `verbatimModuleSyntax` imports (`.ts` extension, `import type { ShelfRecord } from '@sodoroom/shared'`) | `copy.shelfPrompt`/`copy.hint` unchanged; `shelf-actions.spec.ts` green; no `any`; module has no DOM/network imports |
| **T2** | ui (DOM + wiring) | `client/src/ui.ts`: (a) in `mountUi` lift `openShelf` and `newBook` from the returned object into `const` arrow functions and return them as before; add `let nearbyShelf: ShelfRecord \| null = null` reset in `renderPlay`; (b) `renderPlay` renders the prompt skeleton once: `<div class="shelf-prompt" hidden><span class="shelf-prompt-plate"><span class="shelf-prompt-keys"></span><span class="shelf-prompt-count"></span></span><span class="shelf-touch-actions">…buttons from SHELF_PROMPT_ACTIONS (`type="button"`, `class="shelf-touch-button"`, `data-shelf-action`, `aria-label`, text = label)…</span></div>`; (c) bind click handlers on `[data-shelf-action]` buttons in `renderPlay` (or one delegated handler on `.shelf-touch-actions`): resolve the action via `SHELF_PROMPT_ACTIONS` (ignore unknown), call `runShelfAction(action, { shelf: nearbyShelf, blocked: isPanelOpen() \|\| isChatOpen() }, { openShelf, newBook })`; (d) `setShelfPrompt(shelf)`: compute `visible = Boolean(shelf) && !panelOpen`; set `nearbyShelf = visible ? shelf : null`; set keys span text = `copy.shelfPrompt(0).slice(0, …)` — concretely: keys span text is the static prefix `${'F — посмотреть'} · ${'N — книга'} · ` (build from a single constant or from `copy.shelfCount(0)` split — must visually equal the old string `F — посмотреть · N — книга · `); count span text = `copy.shelfCount(count)`; `changed` compares the count span text; keep `pop-in` class toggle and `hidden` logic on the `.shelf-prompt` wrapper. | T1 | `client/src/ui.ts` | AC-1 (DOM part), AC-2, AC-3, AC-4, AC-5, AC-6 (DOM part), AC-8 (DOM part), AC-9 (per-button part), AC-10 | `yarn lint` type-check; `yarn test`; grep that `WorldScene.ts`/`main.ts` are untouched | Desktop visible text equals old `copy.shelfPrompt(count)` exactly; no `prompt.textContent = …` overwrite that would wipe button nodes; `nearbyShelf` null whenever prompt hidden; buttons call the same `openShelf`/`newBook` functions returned to `main.ts` |
| **T3** | style (CSS) + self-verify | `client/src/style.css`: split `.shelf-prompt` into wrapper (absolute `left:50%; bottom:48px; transform: translateX(-50%)`; `display:flex; align-items:center; justify-content:center; flex-wrap: wrap; gap: clamp(4px, 1.5vw, 8px); max-width: calc(100vw - 24px); pointer-events:none`) and `.shelf-prompt-plate` (move border 4px `#000`, `box-shadow: 0 0 0 4px #6d5a8d`, background `rgba(42,36,24,0.62)`, color `#f0d36b`, `text-align:center`, `white-space: normal`, `font-size: clamp(8px, 2.4vw, 12px)`, `line-height: 1.5`, `padding: clamp(4px, 1.4vw, 8px) clamp(6px, 2vw, 12px)`, `max-width: min(86vw, 420px)`, `pointer-events:auto`). Remove `.shelf-prompt` from the shared `.gate form, .panel, .toast` border rule and from the shared `.hint, .shelf-prompt` typography rule (plate and wrapper replace it); keep `.shelf-prompt[hidden]` display none and `.shelf-prompt.pop-in` animation on the wrapper. Add `.shelf-prompt-keys` (default inline) / `.shelf-prompt-count`; `.shelf-touch-actions { display: none; }`; `.shelf-touch-button { pointer-events:auto; display:inline-flex; align-items:center; justify-content:center; min-width:44px; min-height:44px; border:4px solid #000; font-size: clamp(8px, 2.2vw, 10px); line-height:1.4; padding: 8px 10px; image-rendering: pixelated; }` and `.shelf-touch-button:focus-visible { outline: 2px solid #f0d36b; outline-offset: 3px; }`; `@media (hover: none) and (pointer: coarse) { .shelf-prompt-keys { display:none; } .shelf-touch-actions { display: inline-flex; gap: clamp(4px, 1.5vw, 8px); } }`. Do **not** reuse existing `.shelf-actions` class (editor save row). Then run root `yarn lint` and `yarn test`. | T2 | `client/src/style.css` | AC-1, AC-2, AC-6, AC-7, AC-8, AC-9, AC-12 | From repo root: `yarn lint` (eslint `.` + workspaces type-check) exit 0; `yarn test` (vitest run) green; `git diff --stat` lists only the 5 declared files | Both commands green; no `.shelf-prompt` rule left with `font-size: 16px` or `padding: 6px 10px`; buttons hidden by default (`display:none`) and shown only under the coarse/no-hover media query; tap targets 44×44; no edits to `WorldScene.ts`, `main.ts`, `server/**`, `shared/**` |

## Dependency graph

```text
T1 ──► T2 ──► T3
```

- edges: `T2 ← T1`; `T3 ← T2`
- critical path: `T1 → T2 → T3`
- parallelizable groups: none (single `feature-developer` executor; T3 shares the class names/skeleton defined by T2)

## Ready

- ready: `T1`
- blocked: `T2` waiting_on `T1` · `T3` waiting_on `T2`

After T1 completes → ready `T2`. After T2 → ready `T3`. After T3 → developer handoff → `build-verifier`.

## Execution status

- [x] **T1** completed — `client/src/copy.ts`, `client/src/shelf-actions.ts`, `client/src/shelf-actions.spec.ts` (6 vitest cases green)
- [x] **T2** completed — `client/src/ui.ts` (prompt skeleton, lifted handlers, `runShelfAction` wiring, count-span change detection)
- [x] **T3** completed — `client/src/style.css` (flex wrapper + plate, clamp sizing, touch media query, button style); root `yarn lint` + `yarn test` green

## AC → task coverage

| AC | Tasks |
|---|---|
| AC-1 touch buttons visible when prompt visible | T2, T3 |
| AC-2 desktop buttons hidden, hint + keyboard F/N unchanged | T2, T3 |
| AC-3 view button → `openShelf` (same as F) | T1, T2 |
| AC-4 new button → `newBook` (same as N) | T1, T2 |
| AC-5 guards (no shelf / panel or chat blocked) | T1, T2 |
| AC-6 layout right-of-plate, wrap-safe, no overflow | T2, T3 |
| AC-7 plate/text viewport-scaled and smaller | T3 |
| AC-8 pixel-art style | T2, T3 |
| AC-9 a11y (type, labels, 44px, focus, contrast, tab order) | T2, T3 |
| AC-10 ru copy in `copy.ts`, old strings unchanged | T1, T2 |
| AC-11 vitest specs | T1 |
| AC-12 root `yarn lint` + `yarn test` green; 5-file diff | T1, T3 |

## Epics / stages

| id | name | tasks | exit criteria |
|---|---|---|---|
| S1 | Pure copy + dispatch contract | T1 | `shelf-actions.ts` + spec green; copy keys added; keyboard strings untouched |
| S2 | Prompt DOM + wiring + styles | T2, T3 | Prompt wrapper renders plate + buttons; touch media query shows buttons; click dispatches through `runShelfAction` to `openShelf`/`newBook`; `yarn lint` + `yarn test` green |

## Handoff notes for feature-developer

- Do not edit `WorldScene.ts` or `main.ts` (D-14): the scene invokes `ui.openShelf`/`ui.newBook` through `onShelf`/`onNewBook`, and the buttons invoke the same functions directly.
- `noUncheckedIndexedAccess` + `strict` are on: index lookups into `SHELF_PROMPT_ACTIONS` / `[data-shelf-action]` must be narrowed (`find` + guard, not array index).
- Import extension `.ts` is required by `allowImportingTsExtensions`; `verbatimModuleSyntax` requires `import type` for `ShelfRecord`.
- The `setShelfPrompt` change-detection currently compares `prompt.textContent`; with child button text nodes that comparison breaks — compare the count span (`shelf-prompt-count`) text instead, and only add `pop-in` when the count text changes or the prompt transitions hidden → visible.
- Keep the emitted DOM text exactly: desktop plate textContent = `` `F — посмотреть · N — книга · ${bookCountLabel(count)}` `` (put the literal prefix in the keys span including trailing ` · `).

## Suggested rule references

- `feature-delivery-workflow` — layer order (copy/pure logic → UI wiring → styles → tests), adapted to the vanilla TS client; repo scripts from root (`package-manager`).
- `post-change-lint` — `yarn lint` + `yarn test` from repo root after edits.
- `code-quality-and-refactoring` — smallest change, no new deps, no `any`.

## Plan revision

rev: 1 — record each replan as `decision: replan rev N → N+1` in `.memlog.md`, then re-gate.
