# UX design: mobile-shelf-actions

## Mode
synthesize

## Verdict
PASS_WITH_NOTES

Notes (do not block DoR): (1) panels opened by the shelf actions have no touch close affordance — pre-existing behavior (`ui.ts` closes on Escape/F keydown only), out of scope here, recorded as risk R-2 in `brief.md`; (2) after the view action the shelf panel receives no focus move — identical to the keyboard F path today; editor title focus on the new action is preserved (`showEditor`).

## Scope
- Form factor: web (browser, Phaser canvas game + vanilla DOM overlay `#ui-root`)
- Figma present: no
- Required-signal: ac-requires-flows-states

## Information architecture
Single overlay surface: `#ui-root` in play mode contains `.hint`, `.shelf-prompt` (shelf info plate row), `.chat-bar`, `.panel`. The touch actions live **inside** `.shelf-prompt` as a sibling to the plate: plate (count info) on the left, `.shelf-touch-actions` (two buttons) on the right. No new route, screen, modal, or drawer.

## Entry / actors
- Actor: player in the world (`enterWorld` after the name gate).
- Entry: `WorldScene.step()` emits `onShelfPrompt(shelf | null)` each frame; `ui.setShelfPrompt` shows the prompt when `shelf != null && !panelOpen`.
- Device classes: desktop (fine pointer + hover) → keyboard hint only; touch phone/tablet (`hover: none` + `pointer: coarse`) → count plate + two buttons.

## Primary flows
- **F1 — Touch: view shelf books.** Player walks (tap-to-move) near a shelf → prompt appears with plate `N книг` and buttons `[Смотреть] [Книга]` → tap `Смотреть` → `openShelf(shelf)` → non-empty: `shelfOpen` request → server `shelf` message → shelf panel; empty: toast `copy.emptyShelf`, no panel. Same endpoint logic as keyboard F.
- **F2 — Touch: create a book.** Near shelf → tap `Книга` → `newBook(shelf)` → `state.shelfId = shelf.id` + editor panel opens, title input focused → player writes and taps `Подписать` (existing flow unchanged). Same endpoint logic as keyboard N.
- **F3 — Keyboard: unchanged.** Desktop sees plate `F — посмотреть · N — книга · N книг`; F/N/Escape/Enter handling unchanged; touch buttons are not rendered visually, not focusable, not announced.
- **F4 — Leave shelf range.** Player moves away → `onShelfPrompt(null)` → whole prompt wrapper hidden → buttons disappear with it; stored nearby shelf cleared so a stray click cannot fire.

## States
| State | Desktop | Touch (`hover: none` + `pointer: coarse`) |
|---|---|---|
| Near shelf, no panel, chat closed | Count plate with keyboard hint; no buttons | Count plate + `[Смотреть] [Книга]` |
| Loading | n/a (no async state in prompt; book count from local `shelfBooks`) | Same |
| Empty shelf (0 books) | Hint unchanged; F shows toast `copy.emptyShelf` | `Смотреть` shows the same toast, no panel |
| Panel open (shelf / editor / reader) | Prompt hidden | Prompt hidden, buttons hidden |
| Chat open | Prompt hidden | Prompt hidden |
| Far from shelf | Prompt hidden | Prompt hidden |
| Narrow viewport (320 px) | Plate wraps; smaller clamp font | Row fits (~233 px estimated at 8 px font); wraps buttons under the plate if count text grows |
| Error | Existing server `error` toast path untouched | Same |

## Interaction notes
- Buttons are `type="button"`, click/tap only (no hover-only affordance); `touch-action: manipulation` from `body` applies.
- Row wrapper keeps `pointer-events: none`; only plate and actions accept pointer events, so taps in the gap fall through to the game canvas.
- Prompt `pop-in` animation continues to run on show and on count change (change detection compares the count span).
- `flex-wrap: wrap` with `justify-content: center` keeps buttons right of the plate on normal widths and stacks them below the plate rather than overflowing on extreme narrow widths.
- No new `aria-live`; the prompt is not a live region today and count changes are already visual-only.
- Tablet with hardware keyboard matches coarse/hover-none → buttons visible while F/N keys still work (additive superset).

## Microcopy direction
- Plate (touch): count label only — `3 книги` (existing `bookCountLabel` declension via `copy.shelfCount`).
- Plate (desktop): unchanged `F — посмотреть · N — книга · N книг` (`copy.shelfPrompt`).
- Buttons (ru, matching the existing hint vocabulary `посмотреть` / `книга`): `Смотреть` — aria-label `Посмотреть книги на полке`; `Книга` — aria-label `Создать книгу`.
- No English user-facing copy. Short labels chosen for the 8 px Press Start 2P width budget on 320 px screens.

## Accessibility floor (behavioral)
- Accessible names present on both buttons; visible label is a prefix of the aria-label.
- Tap targets ≥ 44×44 CSS px.
- Visible `:focus-visible` indicator (`#f0d36b` outline, offset) with ≥ 3:1 contrast against the dark overlay and the button fill.
- Text contrast ≥ 4.5:1: white on `#6d5a8d` (~6.0:1), `#f0d36b` on `rgba(42,36,24,0.62)` over dark game (~12:1).
- Hidden controls on desktop use `display: none` → removed from tab order and a11y tree.
- Keyboard F/N continue to work when a button has focus (key handler ignores only inputs/textareas).
- No context is conveyed by color alone; button labels are text.

## Spec feed
- Consume mode; `docs/specs/INDEX.md` has zero rows → no spec file updates in this task. If a page/feature spec is later authored for the play screen, feed: Scope + IA → Overview; Primary flows → Primary flows; States → States; Interaction notes + Microcopy → Acceptance criteria / Edge cases; Accessibility floor → testable AC.

## Open probes
- Touch exit from panel/editor/reader: pre-existing gap, not invented or filled here; follow-up candidate (see `brief.md` R-2).
- Zoom is disabled by the existing viewport meta (`user-scalable=no`); untouched by this task.
