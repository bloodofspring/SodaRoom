# Brief: Touch-device shelf actions (F/N buttons) + viewport-scaled shelf prompt

| field | value |
|---|---|
| slug | `mobile-shelf-actions` |
| intent | `feature` |
| profile | `standard` |
| task level | **L1** (team task) — 5 files in one subsystem (`client/src`), no boundary/data-flow change |
| language | user-facing copy **ru**; artifacts and reasoning **en** |
| specMode | `consume` (`docs/specs/INDEX.md` exists with zero rows → no product spec to cite) |
| autonomy | `auto` (recommended option per decision; no questions asked) |
| applyReadiness | **sufficient** |
| plan revision | rev 1 |
| pipeline | `task-analyst` → `feature-developer` (unit-in-dev) → `build-verifier` → `accessibility-reviewer` → `code-reviewer` |

## Hard rules applied

| Rule | How applied |
|---|---|
| `task-levels` (`.ai.local`) | L1: brief + decomposition produced; 5 files, one subsystem. `Using .ai.local: task-levels` |
| `ux-design` (rule + skill, synthesize mode) | Required-signal: AC enumerate device classes and visibility states. `ux-design.md` produced, `PASS_WITH_NOTES`. |
| `anti-hallucination-contract`, `anti-sycophancy-discipline` | Every repo claim below was read from the listed file; no third-party API is added (`matchMedia`/CSS media queries/`HTMLButtonElement` are platform APIs). |
| `code-quality-and-refactoring` | Match existing vanilla-TS style (arrow `const`s, `.ts` import extensions, `verbatimModuleSyntax` type-only imports); one small pure module for testable dispatch; no new utility for single call site beyond that. |
| `package-manager` | `yarn@1.22.22`; root scripts `yarn lint`, `yarn test`. |
| `post-change-lint` | feature-developer runs root `yarn lint` + `yarn test` before handoff; build-verifier re-runs both. |
| `feature-delivery-workflow`, `reference-features` | Preset Next.js layer order/`app/` paths do **not** apply: repo is yarn-workspaces `client/` (Vite + Phaser + vanilla TS/CSS) — router-verified. Analog for DOM/UI code: the existing `client/src/ui.ts` + `client/src/style.css` patterns. |
| `anti-sycophancy` / `ai-local-overlay` | `list-ai-local.mjs` run with the touched paths: `.ai.local` overlay = `task-levels` + empty `conventions.md`; language `ru` from `prompt.md`. |
| N/A | `next-app-core`, `architecture-boundaries`, `public-imports`, `store-rtk`, `react-ui`, `react-a11y-coding`, `tests-unit` (Next/React layout absent in repo; repo specs live in `client/src/*.spec.ts`), `mcp-usage` (no third-party API), `design-guidance` (not a refactor/architecture task). |

## Compliance impact

None. No auth, payments, PII, analytics, SSR cookies, error reporting, or third-party scripts. New copy is static ru constants.

## Goal frame

### Goal
On a touch device without a physical keyboard (phone/tablet), while the player is near a shelf, show two on-screen buttons — view shelf books (keyboard **F**) and create a book (keyboard **N**) — with the same behavior as the keys. Render the buttons to the right of the shelf info plate, in the site's pixel-art style. Scale the shelf info plate and its text with the viewport and make them smaller than the current fixed sizing.

### User value
A phone/tablet player can open a shelf and create a book without a keyboard; the shelf prompt stops dominating small screens.

### Boundaries
In scope: `client/src/ui.ts`, `client/src/style.css`, `client/src/copy.ts`, new `client/src/shelf-actions.ts` + `client/src/shelf-actions.spec.ts`.
Out of scope: `client/src/game/WorldScene.ts`, `client/src/main.ts` (no change needed — see D-14), `server/**`, `shared/**`, movement/touch camera controls, chat input on touch, editor/shelf panel redesign, adding a touch close button for panels (pre-existing gap, recorded as risk R-2 / follow-up), dependencies, docs.

### Result-evaluation criteria (named oracles)

| # | Oracle | Owner |
|---|---|---|
| O1 | From repo root: `yarn lint` (eslint `.` + workspaces `type-check`) exits 0 | `build-verifier` |
| O2 | From repo root: `yarn test` (vitest run) green, including `client/src/shelf-actions.spec.ts` | `build-verifier` |
| O3 | Diff touches only the declared 5 files; `copy.shelfPrompt` output and keyboard F/N paths (ui.ts keydown, WorldScene `trackKey`) are byte-identical to baseline | `code-reviewer` |
| O4 | accessibility-reviewer: `type="button"`, accessible names, ≥44×44 tap targets, `:focus-visible`, contrast, hidden controls removed from tab order (`display:none`) | `accessibility-reviewer` |

## Related specs

- N/A — `docs/specs/INDEX.md` exists with zero rows; no page/feature spec matches.

## Spec gaps / generation requested

- [x] none

## Information sufficiency

**Verdict: `sufficient`.** All product choices are resolved below under § Resolved design choices (also recorded as D-12…D-19 in `decisions.md`). No `[NEEDS CLARIFICATION]` lines remain.

## Repo facts verified (read in this run)

| Fact | Evidence |
|---|---|
| `setShelfPrompt(shelf)` hides the prompt unless `shelf && !panelOpen`; sets `prompt.textContent = copy.shelfPrompt(count)` | `client/src/ui.ts` (`setShelfPrompt`) |
| `WorldScene.step()` emits `onShelfPrompt(nearby && !chatOpen && !panelOpen ? nearby : null)` every step | `client/src/game/WorldScene.ts` lines ~300–302 |
| Keyboard F/N: `trackKey` sets `interactQueued`/`newBookQueued` when `!panelOpen`; `step()` consumes them via `tryOpenShelf`/`tryNewBook` (proximity `isNearShelf` check) → `onShelf`/`onNewBook` | `WorldScene.ts` lines ~304–316, ~487–494, ~980–996 |
| `main.ts` wires `onShelf → ui.openShelf(shelf)`, `onNewBook → ui.newBook(shelf)`, `onShelfPrompt → ui.setShelfPrompt(shelf)` | `client/src/main.ts` `startGame(...)` call |
| `ui.openShelf(shelf)`: count 0 → `toast(copy.emptyShelf)`, else `net.send({type:'shelfOpen'})`; `ui.newBook(shelf)`: `state.shelfId = shelf.id; showEditor()` | `ui.ts` returned API |
| `.shelf-prompt` styles: shared border/shadow rule, absolute `left:50%; bottom:48px; transform: translateX(-50%)`, `font-size:16px`, `padding:6px 10px`, `max-width:min(86vw,420px)`; `pop-in` animation keyframes translate `-50%` | `client/src/style.css` lines ~65, ~94, ~370–433 |
| Global `button` style: `background:#6d5a8d; color:#fff; padding:6px 10px; box-shadow: inset -2px -2px 0 #0005, inset 2px 2px 0 #fff3` | `style.css` lines ~470–480 |
| Class `.shelf-actions` already used by the editor save row (`display:flex; gap:8px`) — must not be reused for the touch buttons | `ui.ts` `showEditor`, `style.css` ~line 340 |
| `copy.shelfPrompt(count)` = `` `F — посмотреть · N — книга · ${bookCountLabel(count)}` ``; `bookCountLabel` is module-private | `client/src/copy.ts` |
| `client/tsconfig.json` inherits `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `allowImportingTsExtensions` | `tsconfig.base.json` |
| Root scripts: `lint` = `yarn lint:js && yarn type-check`; `lint:js` = `eslint .`; `type-check` = `yarn workspaces run type-check`; `test` = `vitest run` (includes `client/src/**/*.spec.ts`) | `package.json`, `vitest.config.ts` |
| No jsdom/happy-dom in repo; existing vitest specs test pure modules (`chat-stack.spec.ts`, `book-look.spec.ts`), node environment | `client/package.json`, `vitest.config.ts`, specs |
| Mobile movement already exists via map pointerdown (`approachOrOpen`/`moveTo`), and tapping a shelf tile already opens the same panels on touch | `WorldScene.ts` `create()` pointerdown handler |
| Panels close only on Escape / F keydown (`closePanels`) — no touch exit affordance (pre-existing) | `ui.ts` window keydown |
| `client/index.html` viewport meta disables user zoom (`maximum-scale=1.0, user-scalable=no`) — pre-existing, untouched | `client/index.html` |

## Resolved design choices (feature-developer: implement exactly these)

| # | Choice | Detail |
|---|---|---|
| C1 | Device detection = **CSS only** | `@media (hover: none) and (pointer: coarse)` toggles touch UI. No JS `matchMedia`/`navigator`. Desktop (fine pointer/hover, incl. touchscreen laptops) stays clean. |
| C2 | Plate content per device | DOM: `<div class="shelf-prompt" hidden><span class="shelf-prompt-plate"><span class="shelf-prompt-keys">…</span><span class="shelf-prompt-count">…</span></span><span class="shelf-touch-actions">…2 buttons…</span></div>`. Desktop: `.shelf-prompt-keys` shows `F — посмотреть · N — книга · ` + count span → visible text identical to `copy.shelfPrompt(count)`. Touch: `.shelf-prompt-keys { display:none }`, plate shows only the count label (`3 книги`), buttons carry the actions. `copy.shelfPrompt` itself stays unchanged. |
| C3 | Buttons | Two `<button type="button" class="shelf-touch-button" data-shelf-action="view|new">` inside `.shelf-touch-actions`, **after** the plate (right side). Visible labels: `Смотреть` (view, F) and `Книга` (new, N). `aria-label`: `Посмотреть книги на полке` / `Создать книгу`. |
| C4 | Wiring / guards | Pure helper `runShelfAction(action, { shelf, blocked }, handlers)` in `client/src/shelf-actions.ts`: returns `false` when `!shelf || blocked`; otherwise calls `handlers.openShelf(shelf)` for `view` or `handlers.newBook(shelf)` for `new` and returns `true`. `ui.ts` keeps `nearbyShelf = visible ? shelf : null` in `setShelfPrompt`; click handler calls `runShelfAction(action, { shelf: nearbyShelf, blocked: isPanelOpen() || isChatOpen() }, { openShelf, newBook })` where `openShelf`/`newBook` are the existing returned methods (the exact functions `main.ts` passes as the scene's `onShelf`/`onNewBook`). WorldScene/main.ts untouched. |
| C5 | Prompt structure / animation | `.shelf-prompt` stays the positioned/animated wrapper (`hidden`, `pop-in`, `left:50%; bottom:48px; transform: translateX(-50%)`). Move border/box-shadow/background/padding/typography to `.shelf-prompt-plate`. Wrapper: `display:flex; align-items:center; justify-content:center; gap: clamp(4px, 1.5vw, 8px); flex-wrap: wrap; max-width: calc(100vw - 24px); pointer-events: none` with `pointer-events: auto` on plate/actions. `pop-in` `changed` detection compares the **count span** text, not `prompt.textContent`. |
| C6 | Touch-action visibility | `.shelf-touch-actions { display: none; }` by default; inside `@media (hover: none) and (pointer: coarse)` → `display: inline-flex; gap: clamp(4px, 1.5vw, 8px);` and `.shelf-prompt-keys { display: none; }`. Hidden controls are out of tab order and the a11y tree. |
| C7 | Plate sizing (smaller + viewport-scaled) | `.shelf-prompt-plate`: `font-size: clamp(8px, 2.4vw, 12px);` `padding: clamp(4px, 1.4vw, 8px) clamp(6px, 2vw, 12px);` `max-width: min(86vw, 420px);` keep `line-height: 1.5`, colors `#f0d36b` on `rgba(42, 36, 24, 0.62)` and 4px black border + `0 0 0 4px #6d5a8d` shadow. At every viewport this is strictly smaller than the previous 16px / 6px 10px (cap 12px < 16px). |
| C8 | Button style / a11y | `.shelf-touch-button`: inherits global `button` (`#6d5a8d`, white text) + `border: 4px solid #000; box-shadow: inset -2px -2px 0 #0005, inset 2px 2px 0 #fff3; image-rendering: pixelated; font-size: clamp(8px, 2.2vw, 10px); padding: 8px 10px; min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center;`. `:focus-visible { outline: 2px solid #f0d36b; outline-offset: 3px; }`. No `aria-live` additions. |
| C9 | Copy keys | `copy.ts`: add `shelfCount: (count: number) => bookCountLabel(count)`, `shelfActionView: 'Смотреть'`, `shelfActionNew: 'Книга'`, `shelfActionViewLabel: 'Посмотреть книги на полке'`, `shelfActionNewLabel: 'Создать книгу'`. `shelfPrompt` and `hint` unchanged. |
| C10 | Testable surface | `client/src/shelf-actions.ts`: `SHELF_PROMPT_ACTIONS` (ordered metadata: action id, label/aria key or literal, `data-shelf-action` value) and `runShelfAction`; `client/src/shelf-actions.spec.ts` covers dispatch and guards. No DOM test environment added. |

## Requirements with acceptance criteria

- **REQ-1 (AC-1)** — On a coarse-pointer / no-hover device (`@media (hover: none) and (pointer: coarse)`), while the shelf prompt is visible (near shelf, chat closed, panel closed), the two shelf action buttons are displayed inside the prompt row.
- **REQ-2 (AC-2)** — On desktop/fine-pointer devices the buttons are not displayed (`display: none`), the plate shows exactly the previous `copy.shelfPrompt(count)` text, and keyboard F/N behavior (ui.ts keydown + WorldScene `trackKey`/queues) is unchanged.
- **REQ-3 (AC-3)** — Clicking the view button (`Смотреть`) with the prompt visible calls `ui.openShelf(shelf)` — the same function invoked by keyboard F (`onShelf` callback): sends `shelfOpen`, or toasts `copy.emptyShelf` when the shelf has 0 books.
- **REQ-4 (AC-4)** — Clicking the new-book button (`Книга`) with the prompt visible calls `ui.newBook(shelf)` — the same function invoked by keyboard N (`onNewBook` callback): sets `state.shelfId` and opens the editor panel (`showEditor`, title focused).
- **REQ-5 (AC-5)** — Buttons never act when there is no nearby shelf or when a panel/chat is open: `runShelfAction` returns `false` and calls neither handler (unit-tested for `shelf: null`, `blocked: true`, and both actions).
- **REQ-6 (AC-6)** — Layout: buttons sit to the right of the plate in one flex row; the row wraps below the plate instead of overflowing on narrow viewports; no horizontal overflow at 320 CSS px; does not overlap `.chat-bar` (bottom: 0) or `.hint` (bottom: 12px) because the wrapper stays anchored at `bottom: 48px` and grows upward.
- **REQ-7 (AC-7)** — The shelf info plate and its text scale with viewport via `clamp()` and are smaller than the previous fixed sizing at every viewport (C7 values).
- **REQ-8 (AC-8)** — Buttons match the site's pixel-art style: Press Start 2P (inherited), `#6d5a8d` fill / white text, 4px black border + inset pixel shadow, `image-rendering: pixelated`.
- **REQ-9 (AC-9)** — Accessibility: `type="button"`, accessible name (`aria-label` in ru; visible label matches), min tap target 44×44 CSS px, visible `:focus-visible` outline (`#f0d36b`, ≥3:1 against the dark overlay and the button fill), text contrast ≥4.5:1 (`#fff` on `#6d5a8d` ≈ 6.0:1; `#f0d36b` on the dark plate ≈ 12:1), hidden buttons not focusable/announced on desktop, keyboard F/N still work while a button has focus (not an input → `trackKey` still handles keys).
- **REQ-10 (AC-10)** — All new user-visible strings live in `copy.ts` in ru; `copy.shelfPrompt` and `copy.hint` strings are unchanged.
- **REQ-11 (AC-11)** — `client/src/shelf-actions.spec.ts` (vitest) covers: `view → openShelf(shelf)`, `new → newBook(shelf)`, no call + `false` for `shelf: null`, no call + `false` for `blocked: true`, metadata exposes exactly the two actions in order `view, new` with the C9 labels/aria.
- **REQ-12 (AC-12)** — From repo root `yarn lint` and `yarn test` pass; `git diff` touches only the 5 declared files (no `WorldScene.ts`, `main.ts`, `server/**`, `shared/**` changes).

## UX / state matrix

| State | Desktop (fine pointer + hover) | Touch phone/tablet (`hover: none` + `pointer: coarse`) |
|---|---|---|
| Near shelf, chat closed, panel closed | Plate: `F — посмотреть · N — книга · N книг`; no buttons | Plate: `N книг`; buttons `[Смотреть] [Книга]` to the right; `pop-in` animation as before |
| Far from shelf | Prompt hidden (wrapper `hidden`) — unchanged | Prompt hidden → buttons hidden with it (no stray controls) |
| Shelf panel open (after view / after F) | Prompt hidden (`onShelfPrompt(null)`) — unchanged; F or Escape closes panel | Prompt hidden → buttons hidden; panel shows shelf books (exit via panel is pre-existing gap R-2) |
| Editor panel open (after new / after N) | Prompt hidden — unchanged | Prompt hidden → buttons hidden; `showEditor` focuses title input; saving sends `bookSave` → server `shelf`/`book` reply (unchanged) |
| Chat open | Prompt hidden — unchanged | Prompt hidden → buttons hidden; chat bar unchanged |
| Empty shelf (0 books), view tapped | Toast `copy.emptyShelf`, no panel | Same: toast `copy.emptyShelf`, no panel; prompt stays visible on next step |
| Narrow viewport (320 px) | Plate wraps within `min(86vw, 420px)`, smaller font | Plate + 2 buttons ≈ 233 px total at 8px font (fits); if count grows, `flex-wrap` moves buttons below the plate; wrapper `max-width: calc(100vw - 24px)` prevents horizontal overflow |
| Hardware keyboard on tablet (still coarse) | — | Buttons shown (touch-primary); F/N keys still work unchanged — harmless superset |

## Accessibility floor (testable)

- Each button: `type="button"`, non-empty accessible name, `min-width/min-height ≥ 44px`.
- Buttons are unreachable by tab and absent from the a11y tree on fine-pointer devices (`display: none`).
- Focus indicator visible on the dark game background (`outline: 2px solid #f0d36b`).
- Text contrast checked on both plate and button surfaces (values in AC-9).
- No new live-region announcements; prompt text changes only when book count changes.

## Assumptions

- A1: `(hover: none) and (pointer: coarse)` is the accepted proxy for "device without a keyboard" (phones, tablets). Tablets with an attached hardware keyboard still match → buttons shown in addition to working F/N keys; acceptable and explicitly allowed by goal.md ("mobile buttons in addition").
- A2: Storing the shelf passed to `setShelfPrompt` gives a fresh proximity state (scene emits it every frame with the same `nearby && !chatOpen && !panelOpen` guard the keyboard path uses).
- A3: Calling `ui.openShelf`/`ui.newBook` directly is behavior-equivalent to the scene's `tryOpenShelf`/`tryNewBook` path because those callbacks are those exact UI methods; the proximity check in the scene is encoded by prompt visibility (plus a click-time `isPanelOpen() || isChatOpen()` re-check).
- A4: The separator `· ` between keys and count stays inside `.shelf-prompt-keys`, so the touch plate reads just `3 книги`.
- A5: Double-tap races match existing keyboard double-press behavior (new-book is blocked immediately by `isPanelOpen()`; view may send `shelfOpen` twice within the server round-trip, identical to pressing F twice).

## Risks and dependencies

- R-1 **Behavior regression on keyboard path**: mitigated by not touching `WorldScene.ts`/`main.ts`, keeping `copy.shelfPrompt`/`copy.hint` intact, and O3 diff check.
- R-2 **Pre-existing, out of scope**: touch players have no on-screen way to close a panel/editor/reader (`closePanels` only on Escape/F keydown; tapping a shelf tile in the world already opens the same panels on touch today). Not introduced by this task and not fixed here (goal non-goal: desktop-only panels/editor flow). Recommend a follow-up task.
- R-3 **Device-class media query**: some Android browsers with Bluetooth mouse report fine pointer; some tablets with keyboard still coarse. Buttons are additive, keys remain functional — no blocker.
- R-4 **Pixel font legibility at 8px**: matches the existing `.hint`/`.lock-note` 8px floor; plate max 12px; floor at 8px prevents unreadable text on very narrow screens.
- Dependencies: none new; `feature-developer` → `build-verifier` → `accessibility-reviewer` → `code-reviewer`.

## Open questions

- None. (All choices resolved as D-12…D-19 in `decisions.md`; no `[NEEDS CLARIFICATION]` lines.)

## Self-review

- Goal coverage: every goal.md success criterion maps to AC-1…AC-12 (touch buttons AC-1/3/4; parity AC-3/4/5; right-of-plate + style AC-6/8; viewport-scaled smaller plate AC-7; keyboard unchanged AC-2/12; lint/test AC-12).
- Evidence: all repo claims cite files read in this run; no command results claimed beyond file reads (lint/test are owned by feature-developer/build-verifier).
- Alignment: scope stays inside `client/src` UI overlay; no production code edited by analyst; plan rev 1, no drift.
