# Code review: mobile-shelf-actions

Using .ai.local: task-levels (root overlay; `conventions.md` has no `## Language` section).

**Hook attemptId:** `mobile-shelf-actions-1798714479857-99e1b988b93f28:step-4:code-reviewer:attempt-1`

## Verdict

**APPROVED_WITH_NOTES**

Touch buttons (`Смотреть` / `Книга`) dispatch through `runShelfAction` to the same `openShelf`/`newBook` functions that `main.ts` passes as the scene's `onShelf`/`onNewBook`, with a click-time panel/chat guard and a prompt-visibility shelf state; desktop plate text stays byte-identical to `copy.shelfPrompt(count)` by derivation, buttons are `display: none` outside the coarse-pointer query, and keyboard F/N/Escape paths are untouched. All 12 ACs are met; the a11y fix round (D-24..D-29) is present in the code and re-verified by `accessibility-reviewer`. Remaining findings are **4 nits** (CSS declaration hygiene, one duplicated predicate, one non-exhaustive dispatch, one untested derived-string invariant) and need no production round.

**No production code was modified by this review.**

## Scope and method

- **Inputs consumed:** `artifact-manifest.json`, `brief.md`, `decomposition.md`, `implementation.md`, `decisions.md` (D-12..D-29), `goal.md`, `pipeline.json`, `autonomy.md`, `archive/2026-12-31/validation-report.md` (PASS), `archive/2026-12-31/a11y-review.md` (PASS_WITH_NOTES, attempt-2).
- **Diff reviewed:** `git status --short` / `git diff -- client/src/copy.ts client/src/ui.ts client/src/style.css` plus full contents of new `client/src/shelf-actions.ts`, `client/src/shelf-actions.spec.ts`. Scope = 5 declared `client/src` files; `.ai.local/team/active-task.json`, `.ai.local/signals.jsonl`, `.ai.local/team/tasks/mobile-shelf-actions/**` are orchestration-owned. `client/src/game/WorldScene.ts`, `client/src/main.ts`, `client/index.html`, `server/**`, `shared/**` have empty diff.
- **One-hop context read:** `client/src/main.ts:40-100` (`onShelf`/`onNewBook` wiring), `WorldScene.step()`/`trackKey()`/`nearestShelf`/`tryOpenShelf`/`tryNewBook`/`approachOrOpen` (`client/src/game/WorldScene.ts:280-330,460-500,940-1000`), `server/src/world.ts:230-290,330-365` (`requireShelf`, `openShelf`, save reply broadcast scope).
- **Commands run fresh this turn (repo root):** `yarn lint` → exit 0 (`eslint .` + `tsc --noEmit` in all 4 workspaces); `yarn vitest run client/src/shelf-actions.spec.ts` → 7/7; `yarn test` → **10 files / 47 tests passed** (exit 0).

## Critical (must fix)

None.

## Warnings (should fix)

None.

## Suggestions (nice to have)

**N-1 — Redundant / no-op CSS declarations in the new touch-prompt block.** `confidence: medium` (`nit`)
- **Where:** `client/src/style.css:415-417` (`.shelf-prompt-keys { display: inline }` is the initial display for a `<span>`, so the media-query `display: none` at `:443-445` is the only needed rule), `client/src/style.css:404` (`.shelf-prompt-plate { pointer-events: auto }` repeats the grouped rule at `:68-71`), `client/src/style.css:424` (`.shelf-touch-button { pointer-events: auto }` — `pointer-events` is inherited from `.shelf-touch-actions`, which already sets it at `:68-71`), `client/src/style.css:434` (`image-rendering: pixelated` is inherited from `:root` at `:18`).
- **Impact:** none on rendering (all redundant values equal the used values); drift surface if one copy changes later. `css-property-order-stylelint` § Declarations asks to delete declarations whose removal leaves the used value unchanged. Repo has no stylelint gate (`package.json` scripts), so this is cosmetic.
- **Fix direction:** drop `display: inline` from `.shelf-prompt-keys`, drop `pointer-events: auto` from `.shelf-prompt-plate` and `.shelf-touch-button` (keep the `:68-71` group), optionally drop `image-rendering: pixelated` from `.shelf-touch-button` (C8 explicitness is the only reason to keep it).

**N-2 — Duplicated panel-open predicate in `setShelfPrompt`.** `confidence: high` (`nit`)
- **Where:** `client/src/ui.ts:341-342` re-derives `const panelOpen = box instanceof HTMLElement && !box.hidden` while this diff lifts the identical predicate into `isPanelOpen()` at `client/src/ui.ts:106-109`.
- **Impact:** two copies of the same visibility rule (`ui.ts:106-109` and `:341-342`) can drift if panel visibility logic changes; the click guard uses `isPanelOpen()` and the prompt guard uses the inline copy.
- **Fix direction:** use `const panelOpen = isPanelOpen()` in `setShelfPrompt` (the `box` local is then unused).

**N-3 — `runShelfAction` dispatch is not exhaustive over `ShelfAction`.** `confidence: high` (`nit`)
- **Where:** `client/src/shelf-actions.ts:35-39` — `if (action === 'view') { … } else { handlers.newBook(state.shelf) }`.
- **Impact:** if a third member is ever added to `ShelfAction` (`:4`) and to `SHELF_PROMPT_ACTIONS`, the new action would silently dispatch `newBook`; the compiler would not flag it.
- **Fix direction:** `switch` with a `never` exhaustiveness check, or `if (action === 'new') …` plus an unreachable guard.

**N-4 — Desktop text-parity derivation is untested (AC-2/O3 seam).** `confidence: high` (`nit`)
- **Where:** `client/src/ui.ts:65-67` derives the desktop prefix by `copy.shelfPrompt(0).slice(0, len - copy.shelfCount(0).length)` and `:351-356` writes `copy.shelfCount(n)` into `.shelf-prompt-count`; the spec only asserts the literal `copy.shelfPrompt(3)` (`client/src/shelf-actions.spec.ts:60`). No test asserts `prefix + copy.shelfCount(n) === copy.shelfPrompt(n)` nor exercises the span split (no DOM test env, D-18).
- **Impact:** the desktop plate text equals the old `copy.shelfPrompt(count)` only by construction; a regression in the slice (e.g. a future `shelfPrompt` template that no longer ends with the count) would keep all 47 tests green and break AC-2/O3 on fine-pointer devices.
- **Fix direction:** move the prefix derivation into `copy.ts`/`shelf-actions.ts` as an exported helper (e.g. `shelfPromptKeys`) and add a spec case `for (const n of [0, 1, 3, 11, 21]) expect(shelfPromptKeys + copy.shelfCount(n)).toBe(copy.shelfPrompt(n))`.

## Depth passes

| Pass | Outcome | Evidence or reason |
|------|---------|--------------------|
| Call-site sweep | `no finding` | Grepped `shelfPrompt\|shelfCount\|shelfAction\|SHELF_PROMPT_ACTIONS\|runShelfAction\|shelf-prompt` across `client/src` + `client/index.html` (excluding the 5 changed/new files) → no stale consumer; `copy.shelfPrompt` is only referenced from `client/src/ui.ts:66`. `ui.openShelf`/`ui.newBook`/`ui.isChatOpen`/`ui.isPanelOpen` are consumed at `client/src/main.ts:80-88` and keep their signatures (lifted `const` arrow functions returned unchanged, `ui.ts:336-366`); `WorldScene.ts` was not edited. `SHELF_PROMPT_ACTIONS` consumers: `ui.ts:68,86`, `shelf-actions.spec.ts:46-57`. |
| Invariant check | `finding` | Invariant: **desktop rendered plate text === old `copy.shelfPrompt(count)` byte-for-byte**; holds by construction (`keysText` = template minus count suffix, count span = `shelfCount`, adjacent spans without whitespace, `ui.ts:67,75,351-356`) but has no named test → N-4. Failure modes: **empty** — count 0 → `0 книг` (labels unchanged), empty-shelf view → `toast(copy.emptyShelf)` now announced by `role="status"` (`ui.ts:33-34,255-257`); tag-empty list not shown (`showShelf` returns to toast, `ui.ts:159-163`). **Boundary** — `runShelfAction` returns `false` without handler calls for `shelf: null` / `blocked: true` (`shelf-actions.ts:32-34`, spec cases 3–4); click-time guard re-checks `isPanelOpen() \|\| isChatOpen()` (`ui.ts:92`); `nearbyShelf` is nulled on every `setShelfPrompt` hide and reset in `renderPlay` (`ui.ts:64,344`). **Repeated/concurrent** — double tap on view may send `shelfOpen` twice within the server round-trip (same as pressing F twice; accepted A5), server `requireShelf` re-validates proximity (`server/src/world.ts:246-259`) and returns `too_far`; double tap on new-book is blocked immediately by `isPanelOpen()` after the first click; click listeners are bound on the freshly rendered root once per `renderPlay` (`ui.ts:84-96`, `root.innerHTML` replaces old nodes at `:72`), so no accumulation. Touch proximity state is at most one scene-step stale vs keyboard's consumption-time `isNearShelf` (`WorldScene.ts:981-996`) — bounded by prompt visibility and server validation, accepted per brief A2/A3. |
| Trust boundary | `no finding` | All new markup strings are static `copy` constants (`copy.ts:30-34`) interpolated in `renderPlay` (`ui.ts:68-77`); no user/server-controlled data enters the new markup (`book.title`/`authorName` still pass `escapeHtml`, `ui.ts:135,207-208`). No new network message, no server/shared change (`git diff` empty). `isInteractive` uses standard CSS selectors only and is null-safe (`ui.ts:375-378`). |
| Test gap | `finding` | N-4: the AC-2 desktop text split/count-span path has no test (would pass on regression). Secondary: `toHaveBeenCalledWith(shelf)` in `shelf-actions.spec.ts:14,21` would still pass if a handler were invoked twice with the same shelf (`toHaveBeenCalledTimes(1)` would tighten it). Everything else new is covered: both dispatches, both guards looped over both actions, metadata order/labels/aria, label-in-name, unchanged `copy.shelfPrompt`/`hint`/`shelfCount` (7 tests, green this turn). |
| Half-life | `finding` | N-1 (redundant CSS), N-2 (duplicated panel predicate), N-3 (non-exhaustive dispatch), N-4 (slice coupling in `keysText`). Documented risks: R-2 touch panels have no close affordance (D-19/D-23, pre-existing), M-4 zoom lock/viewport meta deferred (D-29, out of write scope), `(hover: none) and (pointer: coarse)` proxy (D-13, additive superset on keyboard tablets). |

## Figma parity (UI)

`N/A — no UI diff against a Figma reference`: no `figma.com` URL / fileKey / node id in `brief.md`, `decomposition.md`, `goal.md`, `pipeline.json` (mockup-reviewer skipped, D-5), no `mockup-review.md`, no `figma-contract.json`. Visual contract is brief C7/C8 + `archive/2026-12-31/ux-design.md`; no comparison source exists, so this is not an `unable_to_compare` failure. Static conformance: C7 `clamp(8px, 2.4vw, 12px)` / `clamp(4px, 1.4vw, 8px) clamp(6px, 2vw, 12px)` (`style.css:407,411`) and C8 palette/border/focus (`style.css:423-440`, inherits `button` `:531-538`) match the brief values.

## AC coverage

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC-1 touch buttons shown when prompt visible | PASS (static) | `ui.ts:68-77` renders `.shelf-touch-actions` with 2 buttons inside `.shelf-prompt`; `style.css:442-451` shows actions and hides `.shelf-prompt-keys` only under `@media (hover: none) and (pointer: coarse)`; `.shelf-prompt[hidden]` still `display: none !important` (`style.css:374`). Not browser-verified (no e2e harness). |
| AC-2 desktop buttons hidden, plate text identical, keyboard unchanged | PASS | `.shelf-touch-actions { display: none }` (`style.css:419-421`); keys prefix derived from `copy.shelfPrompt(0)` minus `copy.shelfCount(0)` (`ui.ts:65-67`) + count span (`:351-356`) → byte-equal to old `copy.shelfPrompt(count)`; `WorldScene.ts`/`main.ts` empty diff; F/N/Escape branches untouched (`git diff client/src/ui.ts` shows only the Enter condition); `.hint` computed styles preserved (`style.css:379-387`). Untested seam → N-4. |
| AC-3 view → `openShelf` (same as F) | PASS | `shelf-actions.ts:35-36`; `ui.ts:90-94` passes lifted `openShelf` (`:254-260`) which is the function returned as `ui.openShelf` (`:336`) that `main.ts:80` wires as `onShelf`; empty shelf → `toast(copy.emptyShelf)` announced via `role="status"`. |
| AC-4 new → `newBook` | PASS | `shelf-actions.ts:37-38`; `ui.ts:262-265` sets `state.shelfId` and `showEditor()`, title input focused (`:249-251`); same function returned at `:337` wired at `main.ts:81`. |
| AC-5 guards | PASS | `shelf-actions.ts:32-34`; spec cases (`shelf-actions.spec.ts:25-41`) loop both actions for `shelf: null` and `blocked: true`; `ui.ts:92` passes `nearbyShelf` (null when prompt hidden, `:344`) + `isPanelOpen() \|\| isChatOpen()`. |
| AC-6 layout | PASS (static) | `style.css:389-401` flex row, `flex-wrap: wrap`, `gap: clamp(4px,1.5vw,8px)`, `max-width: calc(100vw - 24px)`, `bottom: 48px`; plate precedes actions in DOM (`ui.ts:75-76`) → actions right of plate, wrap below when needed; wrapper `pointer-events: none` with `auto` on plate/actions (`:68-71`); anchored above `.hint` (bottom 12px) / `.chat-bar` (bottom 0). |
| AC-7 plate scaled smaller | PASS (static) | `style.css:407,411`: `font-size: clamp(8px, 2.4vw, 12px)` (cap 12 < old 16), `padding: clamp(4px, 1.4vw, 8px) clamp(6px, 2vw, 12px)`; no `.shelf-prompt` rule keeps `16px`/`6px 10px`. |
| AC-8 pixel-art style | PASS (static) | inherits global `button` `#6d5a8d`/white/inset shadow (`style.css:531-538`) and `:root` Press Start 2P (`:15`); adds `border: 4px solid #000` (`:430`) and plate shared border/shadow (`:95-101`). |
| AC-9 a11y floor | PASS | `type="button"`, `aria-label` from copy with visible label verbatim in the name (`copy.ts:31-34`, spec `:53-57`), `min-width/min-height: 44px` (`style.css:428-429`), `:focus-visible` outline (`:437-440`), desktop controls out of tab order/a11y tree, Enter on focused button no longer cancelled (`ui.ts:288,375-378`), toast `role="status"`/`aria-live` (`:33-34`), shelf heading focus (`:179,184-187`), reduced-motion (`style.css:485-490`); M-4 zoom lock deferred (D-29). Confirmed by `a11y-review.md` attempt-2. |
| AC-10 ru copy in `copy.ts`, old strings unchanged | PASS | only additions at `copy.ts:30-34`; `shelfPrompt` (`:29`) and `hint` (`:36`) lines untouched and asserted in spec (`:59-63`). |
| AC-11 vitest spec | PASS | `shelf-actions.spec.ts` 7 tests green this turn; covers dispatch ×2, guards ×2 (both actions), metadata order/labels/aria, label-in-name, unchanged copy strings. |
| AC-12 lint + test green, 5-file diff | PASS (fresh) | `yarn lint` exit 0; `yarn test` 10 files / 47 tests exit 0 (this turn); diff = `client/src/{copy.ts,ui.ts,style.css}` modified + `client/src/{shelf-actions.ts,shelf-actions.spec.ts}` new; `WorldScene.ts`, `main.ts`, `client/index.html`, `server/**`, `shared/**` untouched. |

### Task coverage

| Task | Status | Evidence |
|------|--------|----------|
| T1 | done | `copy.ts:30-34`, `shelf-actions.ts` (metadata + `runShelfAction`), `shelf-actions.spec.ts`; 7 tests green. |
| T2 | done | `ui.ts`: skeleton (`:63-97`), lifted handlers (`:102-109,254-265,336-366`), `nearbyShelf` (`:27,64,344`), count-span change detection (`:351-361`), a11y fixes (`:33-34,179-187,288,375-378`). |
| T3 | done | `style.css`: wrapper/plate split (`:389-413`), touch media query (`:419-421,442-451`), button style/focus (`:423-440`), reduced motion (`:485-490`). |

## Not verified

- **No browser run** (repo has no e2e/Playwright harness, D-7): media-query activation on a real coarse-pointer device, flex wrap at 320 CSS px, `:focus-visible` rendering, and plate/button contrast are verified from CSS/DOM values and the accessibility reviewer's static analysis only; `yarn build` was not re-run this turn (build-verifier evidence covers lint/type-check/test; build is not in the repo's `lint`/`test` scripts).
- **`yarn test` per-suite timings vary** (`server/src/world.spec.ts` 86 s, `tools/generate-map` 35 s in this run); the 47-test total matches attempt-2 evidence.
- **A11y reviewer's S-1** (live region inserted together with text) is a common-pattern caveat, not re-tested with a screen reader.
- **Reports consumed, spot-checked at cited lines:** `validation-report.md` (PASS) and `a11y-review.md` (PASS_WITH_NOTES, attempt-2) — their claims about `ui.ts:29-38,177-187,286-293,375-378`, `copy.ts:31-34`, `style.css:485-490` were re-read in the current files; their command runs were not all repeated.
- **`server/src/world.ts` proximity re-validation** read statically (`requireShelf` at `:246-259`, called by `openShelf`/`getBook`/save), not exercised over a socket in this review.

## Self-review

- **Goal / AC coverage:** all 12 AC-1..AC-12 rows have file:line evidence; T1–T3 all accounted for; verdict is notes-only because every finding is `nit` (N-1..N-4), none is blocker/important, and the receipt outcome is `completed`.
- **Evidence:** fresh this turn — `git status --short`, `git diff` (3 modified + 2 new files), full reads of the 5 files and `main.ts`/`WorldScene.ts` excerpts/`server/src/world.ts` excerpts, `yarn lint` exit 0, `yarn vitest run client/src/shelf-actions.spec.ts` 7/7, `yarn test` 10 files / 47 tests exit 0. No production code, `status.json`, or `metrics.json` touched.
- **Alignment / drift:** reviewed against plan rev 1 and decisions D-12..D-29; no scope expansion in the diff (5 declared files, no `WorldScene.ts`/`main.ts`/`index.html`), no context loss or stale-plan mismatch detected; R-2 (touch panel close) and M-4 (zoom lock) are documented follow-ups, not findings in this diff.
