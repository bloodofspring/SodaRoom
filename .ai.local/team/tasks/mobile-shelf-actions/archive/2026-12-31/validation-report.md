# Validation: mobile-shelf-actions

Using .ai.local: task-levels

## Verdict
PASS

## Commands run
| Command (workdir: repo root) | Exit | Notes |
|------------------------------|------|-------|
| `yarn lint` | 0 | `lint:js` = `eslint .` (no findings) + `type-check` = `yarn workspaces run type-check` (`tsc --noEmit` in `@sodoroom/shared`, `@sodoroom/server`, `@sodoroom/client`, `@sodoroom/generate-map`, all clean). Done in 8.12s. |
| `yarn test` | 0 | `vitest run`: **Test Files 10 passed (10), Tests 46 passed (46)**; `client/src/shelf-actions.spec.ts` = 6 tests (5ms). Duration 190.18s (suite is dominated by `server/src/world.spec.ts` 169–189s). Exit code captured from a clean run redirected to `/tmp/sodoroom-yarn-test.log`. |
| `node .ai.local/scripts/run.mjs` | 0 | Pre-receipt self-review: 0 derivations, 0 appended, self-learning store absent (no signals yet). No rules changed. |
| `git diff --stat` / `git diff --name-only` / `git ls-files --others --exclude-standard` | 0 | Production diff = exactly the 5 declared files (see below) + `.ai.local/team/active-task.json` (runtime-owned). |
| `git diff --stat -- client/src/game/WorldScene.ts client/src/main.ts server shared` | 0 | Empty output — none of these touched (AC-2 / AC-12 / O3). |
| `grep -rn "shelf-prompt\|shelfPrompt\|shelf-touch\|shelfAction\|shelfCount\|runShelfAction\|SHELF_PROMPT_ACTIONS" client/src client/index.html` (excluding the 3 changed/new source files) | 1 | No stale consumer/old assertions outside the changed files. |
| `grep -n "shelf-prompt\|shelf-touch\|font-size: 16px\|padding: 6px 10px" client/src/style.css` | 0 | No `.shelf-prompt` rule retains `font-size: 16px` / `padding: 6px 10px`; remaining hits are `:root { font-size: 16px }` (line 16), global `button { padding: 6px 10px }` (line 528) — unchanged global rules. |

## Changed files validated
| File | Change | Declared |
|------|--------|----------|
| `client/src/copy.ts` | +5 copy keys (`shelfCount`, `shelfActionView`, `shelfActionNew`, `shelfActionViewLabel`, `shelfActionNewLabel`); `shelfPrompt`/`hint` untouched | yes |
| `client/src/shelf-actions.ts` | new: `ShelfAction`, `ShelfPromptAction`, `SHELF_PROMPT_ACTIONS`, `runShelfAction` | yes |
| `client/src/shelf-actions.spec.ts` | new: 6 vitest cases | yes |
| `client/src/ui.ts` | prompt skeleton (plate/keys/count + touch actions), lifted `openShelf`/`newBook`/`isChatOpen`/`isPanelOpen`, click wiring via `runShelfAction`, `nearbyShelf` state, count-span change detection | yes |
| `client/src/style.css` | flex wrapper + `.shelf-prompt-plate` clamp sizing, split shared rules, `.shelf-touch-actions`/`.shelf-touch-button` + coarse-pointer media query | yes |

Non-production diff: `.ai.local/team/active-task.json` (orchestration runtime). No `WorldScene.ts`, `main.ts`, `server/**`, `shared/**`. No new dependencies (`package.json` / `yarn.lock` untouched).

## AC verification (static / runtime where applicable)

| AC | Status | Evidence |
|----|--------|----------|
| AC-1 touch buttons visible when prompt visible | PASS (static) | `ui.ts` renders `.shelf-touch-actions` with 2 buttons inside `.shelf-prompt`; `style.css` shows it only under `@media (hover: none) and (pointer: coarse)` (`display: inline-flex`), hidden whenever wrapper `hidden` (`hidden` rule retained). Behavior verified statically (no browser/e2e harness in repo). |
| AC-2 desktop buttons hidden + text + keyboard unchanged | PASS | `.shelf-touch-actions { display: none }` outside the media query → off layout/tab order; keys span = `copy.shelfPrompt(0)` minus `copy.shelfCount(0)` suffix ⇒ visible text identical to old `copy.shelfPrompt(count)` (`F — посмотреть · N — книга · ` + `N книг`); `WorldScene.ts`/`main.ts` have empty diff; `ui.ts` keydown path untouched (diff shows only method lift). |
| AC-3 view → `openShelf` (same as F) | PASS | `runShelfAction('view')` → `handlers.openShelf(shelf)`; `ui.ts` passes the lifted `openShelf` const that is also returned as `ui.openShelf` (`net.send({ type: 'shelfOpen', shelfId })` / `toast(copy.emptyShelf)` on 0 books — body moved verbatim). Spec case 1 green. |
| AC-4 new → `newBook` (same as N) | PASS | `runShelfAction('new')` → `handlers.newBook(shelf)`; `newBook` sets `state.shelfId` then `showEditor()` (unchanged body); returned as `ui.newBook`. Spec case 2 green. |
| AC-5 guards | PASS | `runShelfAction` returns `false` without handler calls for `shelf: null` and `blocked: true` (spec cases 3–4 green, both actions looped); `ui.ts` passes `nearbyShelf` (nulled by `setShelfPrompt` whenever not visible and reset in `renderPlay`) and `isPanelOpen() || isChatOpen()`. |
| AC-6 layout | PASS (static CSS) | `.shelf-prompt` flex row, `gap: clamp(4px,1.5vw,8px)`, `flex-wrap: wrap`, `max-width: calc(100vw - 24px)`, `bottom: 48px`; plate precedes `.shelf-touch-actions` in DOM → right of plate, wraps below on narrow viewports; wrapper `pointer-events: none` with `auto` on plate/actions; no overlap with `.hint` (`bottom: 12px`) / `.chat-bar` (`bottom: 0`). |
| AC-7 plate scaled + smaller | PASS (static CSS) | `.shelf-prompt-plate`: `font-size: clamp(8px, 2.4vw, 12px)` (cap 12 < previous 16), `padding: clamp(4px, 1.4vw, 8px) clamp(6px, 2vw, 12px)`. |
| AC-8 pixel-art style | PASS (static CSS) | `.shelf-touch-button` inherits global `button` (`#6d5a8d` bg, white text, inset pixel shadow, `font: inherit` from `:root` Press Start 2P), adds `border: 4px solid #000`, `image-rendering: pixelated`. |
| AC-9 a11y floor | PASS (static) | `type="button"`, `aria-label` from `copy` (`Посмотреть книги на полке` / `Создать книгу`), visible label matches (`Смотреть` / `Книга`), `min-width/min-height: 44px`, `:focus-visible { outline: 2px solid #f0d36b; outline-offset: 3px }`, desktop controls `display: none` (out of tab order/a11y tree), no new live regions. Formal a11y confirmation belongs to `accessibility-reviewer`. |
| AC-10 ru copy in `copy.ts`, old strings unchanged | PASS | New keys only; spec case 6 asserts `copy.shelfPrompt(3)`, `copy.hint`, `copy.shelfCount(3)` byte values. `hint` line untouched in diff. |
| AC-11 vitest spec | PASS | `client/src/shelf-actions.spec.ts`: 6 tests (view dispatch, new dispatch, shelf null, blocked, metadata order/labels/aria, copy strings) — all green in root `yarn test`. |
| AC-12 lint + test green, 5-file diff | PASS | `yarn lint` exit 0; `yarn test` exit 0 (10 files / 46 tests); diff = 5 declared files. |

### Notes / observations (non-blocking)
- `openShelf`/`newBook`/`isChatOpen`/`isPanelOpen` are `const` declarations placed after `renderPlay`; the click listener closes over them and only runs after `mountUi` returns, so no TDZ risk in practice. Type-check passes.
- `.shelf-prompt-plate` (not `.shelf-prompt`) carries the shared border/shadow rule; `.hint` was split out of the former combined position/typography rule with identical computed values (`position:absolute; left/right:12px; bottom:12px; font-size:8px; line-height:1.6; color:#cbb`).
- D-19/D-23: touch panels still have no close affordance (pre-existing, out of scope, brief R-2).

## Soft notes
- `.ai.local/` overlay present (`rules/task-levels.md`, empty `conventions.md`); acknowledgement `Using .ai.local: task-levels` recorded here and in the working transcript. No overrides to honour; no drift detected.

## Self-review
- Goal / AC coverage: AC-1…AC-12 all mapped to concrete evidence above; AC-1/AC-6/AC-7/AC-8/AC-9(style parts) are static CSS/DOM checks by design (no browser/e2e harness; D-7/D-8/D-18), everything runtime-testable is covered by the fresh vitest run.
- Evidence: fresh same-turn `yarn lint` (exit 0), `yarn test` (exit 0, 46 tests), `git diff` scope checks, CSS/grep checks.
- Alignment / drift: none — implementation stayed in the 5 declared `client/src` files, `WorldScene.ts`/`main.ts`/`server`/`shared` untouched, plan rev 1 unchanged, no scope expansion.
