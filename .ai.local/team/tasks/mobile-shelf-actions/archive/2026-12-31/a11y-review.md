# Accessibility review: mobile-shelf-actions

Using .ai.local: task-levels (root overlay; `conventions.md` has no `## Language` section).

**Review round:** attempt-2 (re-review after prior FAIL).
**Hook attemptId:** `mobile-shelf-actions-1798714479857-99e1b988b93f28:step-3:accessibility-reviewer:attempt-2`.

## Verdict

**PASS_WITH_NOTES** — all prior findings are fixed correctly and no regression was introduced. H-1 (Enter activation), M-1 (label in name), M-2 (toast live region), M-3 (focus on shelf heading) and L-1 (reduced motion) are verified in the current diff. M-4 (pre-existing zoom lock / viewport meta) remains deferred as a documented, out-of-scope follow-up (D-29), which is a reasonable deferral. Remaining items are non-blocking suggestions only.

## Re-review of prior findings

| ID | Prior severity | Status | Verification (current code) |
|----|----------------|--------|-----------------------------|
| H-1 | High | **Fixed** | `client/src/ui.ts:286-293` — Enter-opens-chat branch now requires `!isTyping(event) && !isInteractive(event)`. `isInteractive` (`ui.ts:375-378`) returns true when `event.target instanceof Element` and `target.closest('button, a[href], select, input, textarea, [role="button"]') !== null`. With focus on `Смотреть`/`Книга`, the keydown bubbles past the window listener without `preventDefault()`, so the browser's native button activation fires the click handler (`ui.ts:84-96`). `WorldScene.trackKey` (`WorldScene.ts:466-497`) ignores Enter, so no other listener cancels it. On `body`/canvas, `closest` returns null and Enter still opens chat and focuses the chat input. No listener was added to the buttons; no `stopPropagation` hack. |
| M-1 | Medium | **Fixed** | `client/src/copy.ts:34` — `shelfActionNewLabel: 'Книга — создать новую книгу'`. Visible label `Книга` (`copy.ts:32`) is now a verbatim (case-insensitive) substring of the accessible name. View button: `Посмотреть книги на полке` (`copy.ts:33`) contains `Смотреть` (`copy.ts:31`). `client/src/shelf-actions.spec.ts:53-57` asserts label-in-name for every entry in `SHELF_PROMPT_ACTIONS`; 7 tests in the file pass in this run. `copy.shelfPrompt`/`copy.hint` are unchanged (`copy.ts:29,36`). |
| M-2 | Medium | **Fixed** | `client/src/ui.ts:29-38` — `toast()` sets `role="status"` and `aria-live="polite"` (lines 33-34) on every toast, including the empty-shelf feedback from `openShelf` (`ui.ts:254-260`) and `showShelf` (`ui.ts:159-163`). No visual/behavior change to the 4200 ms lifetime. |
| M-3 | Medium | **Fixed** | `client/src/ui.ts:177-187` — `showShelf` renders `<h2 tabindex="-1">` (line 179) and focuses it with `focus({ preventScroll: true })` (lines 184-187) for non-empty shelves only; the empty-shelf branch returns before the heading exists (lines 159-163). Focus no longer falls to `<body>` when the prompt hides on the next scene step (`setShelfPrompt` lines 338-363). `showEditor` still focuses the title input (`ui.ts:249-251`); `showBook` untouched. |
| L-1 | Low | **Fixed** | `client/src/style.css:485-490` — `@media (prefers-reduced-motion: reduce)` sets `animation: none` on `.toast.pop-in, .shelf-prompt.pop-in` (base rules at `style.css:480-483`). Rule comes after the animation rule with equal specificity, so it wins. Base `transform: translateX(-50%)` on `.shelf-prompt`/`.toast` is unaffected, so layout does not shift when animation is off. Grep confirms this is the only `animation`/`@keyframes` in `style.css` (`467, 482, 485, 488`). |
| M-4 | Medium (pre-existing) | **Deferred — accepted as out of scope** | `client/index.html:5` still has `maximum-scale=1.0, user-scalable=no`; `client/src/main.ts:13-39` still locks Ctrl/Cmd zoom. Both files are untouched in `git status`/`git diff`. The task prompt restricts scope to shelf actions and the autonomy contract hard-stops on scope expansion; D-29 records the deferral and recommends a separate task. Reasonable: this is a pre-existing viewport/input-policy change with its own testing needs, not caused by this diff. |

## Critical (must fix)

None.

## Warnings (should fix)

None.

## Regression checks (requested)

- **Keyboard F / N while a touch button has focus:** unchanged. The F branch (`ui.ts:271-278`) and N branch (`ui.ts:279-285`) were not edited; only the Enter condition changed (`git diff client/src/ui.ts`). `isTyping` still excludes only input/textarea (`ui.ts:370-373`), so F/N on a focused `<button>` or on the focused shelf `<h2>` still run `closePanels` / `showEditor`. `WorldScene.trackKey` (`WorldScene.ts:480-493`) still queues F/N when the target is not an input/textarea.
- **Escape:** unchanged (`ui.ts:268-270`), runs `closePanels()` regardless of focus target.
- **Enter-to-chat on body/canvas:** preserved. `body` and `<canvas>` are `Element`s but match none of `button, a[href], select, input, textarea, [role="button"]`, so `isInteractive` is false and the branch (`ui.ts:286-293`) opens chat and focuses its input. When chat is already open, `chat.hidden` is false and the branch is skipped as before. On the gate form no `.chat-bar` exists, so the branch is inert as before.
- **Enter-to-chat inside the editor / shelf panel:** pressing Enter on a focused `<button>` saves/activates that button instead of opening chat (improvement, same mechanism as H-1); pressing Enter on the `<h2>` or panel whitespace behaves as before (opens chat, because those are not interactive controls). Not a regression.
- **Editor focus:** `showEditor` still focuses `input[name="title"]` (`ui.ts:249-251`); `newBook` still sets `state.shelfId` and calls `showEditor` (`ui.ts:262-265`). `Книга` keeps the same focus handoff.
- **Empty-shelf path:** `openShelf` toasts and returns without changing panel state (`ui.ts:254-260`); prompt/buttons stay visible (`setShelfPrompt` sees panel closed) and focus stays on the triggered button; toast is now announced (M-2).
- **Desktop plate text:** `keysText` is derived from `copy.shelfPrompt(0)` minus the `copy.shelfCount(0)` suffix (`ui.ts:65-67`); the `.shelf-prompt-keys` and `.shelf-prompt-count` spans are adjacent with no whitespace between them (`ui.ts:75`), and count is written with `copy.shelfCount` (`ui.ts:351-356`). Concatenated text equals the old `copy.shelfPrompt(count)` byte-for-byte at every count. Buttons remain `display: none` outside the coarse query (`style.css:419-421`), so desktop tab order/a11y tree are unchanged.
- **Diff scope:** `git status --short` / `git diff --stat` show only `client/src/copy.ts`, `client/src/ui.ts`, `client/src/style.css` modified and new `client/src/shelf-actions.ts`, `client/src/shelf-actions.spec.ts`; `.ai.local/team/active-task.json` is runtime-owned. `WorldScene.ts`, `main.ts`, `client/index.html`, `server/**`, `shared/**` untouched.
- **Automated checks run in this attempt (read-only):** root `yarn test` → 10 files / 47 tests passed (incl. `client/src/shelf-actions.spec.ts` 7 tests); root `yarn lint` → exit 0 (`eslint .` + `tsc --noEmit` in all four workspaces).
- **No new a11y defect found in the added lines:** `role="status"` + `aria-live` attributes valid on `div`; `tabindex="-1"` on the shelf heading does not add a tab stop; `isInteractive` selector uses standard CSS selectors only and is null-safe (`instanceof Element`); reduced-motion rule does not alter base transforms; no `innerHTML` sink added for user data (`aria-label`/label strings come from the static `copy` object, `ui.ts:68-71`).

## Suggestions

- **S-1 — Dynamic live region for toasts.** `toast()` creates the `role="status"` node, sets `textContent`, then appends it (`ui.ts:29-38`). Some screen-reader/browser combinations are more reliable with a persistent empty live region that is populated after insertion; if empty-shelf announcements are ever reported missing, keep one `.toast` container in the `renderPlay` skeleton and update its text. Non-blocking: the requested `role="status"`/`aria-live="polite"` fix is present and the common pattern works in modern AT.
- **S-2 — M-4 follow-up (pre-existing, out of diff scope).** Separate task to drop `maximum-scale`/`user-scalable=no` (`client/index.html:5`) and the Ctrl/Cmd zoom lock (`client/src/main.ts:13-39`); keep the 44 px tap target while allowing zoom. Tracked by D-29; not a blocker here.
- **S-3 — R-2 follow-up (pre-existing, out of diff scope).** Touch panels still have no on-screen close affordance (`closePanels` only via Escape/F, `ui.ts:121-129, 267-285`), and `showBook` (`ui.ts:198-213`) does not move focus to the reader heading (focus falls to `<body>` when a `.spine` button is replaced by the reader markup). Both predate this diff and are outside the approved shelf-actions scope (D-19/D-23); recommend a follow-up alongside S-2.
- **S-4 — Unchanged prior notes.** L-2 plate contrast over a bright scene region still merits a visual spot-check in a live browser run (opacity pre-existing, unchanged); L-3 coarse-pointer proxy is a benign additive superset; L-4 prompt visibility changes stay visual-only by brief C8.

## AC coverage

| Criterion | Status | Notes |
|-----------|--------|-------|
| AC-1 touch buttons shown when prompt visible | PASS (static) | `ui.ts:68-77` markup; `style.css:419-421, 442-451`; wrapper `[hidden]` rule `style.css:372-377`. |
| AC-2 desktop buttons hidden, plate text identical, keyboard unchanged | PASS | `.shelf-touch-actions { display: none }` outside media query; keys prefix derived `ui.ts:65-67`; Enter guard preserves chat on body/canvas and stops cancelling focused buttons (H-1 fixed); F/N/Escape branches unchanged; `WorldScene.ts`/`main.ts` untouched. |
| AC-3 view → `openShelf` (same as F) | PASS | `shelf-actions.ts:35-37`, `ui.ts:84-96, 254-260`; focus moves to shelf heading (M-3 fixed); empty-shelf toast announced (M-2 fixed). |
| AC-4 new → `newBook` / editor focused | PASS | `ui.ts:262-265, 215-252` focuses the title input (`ui.ts:249-251`). |
| AC-5 guards | PASS | `shelf-actions.ts:32-34`; spec cases 3–4 (`shelf-actions.spec.ts:25-41`); prompt hidden while panel open (`ui.ts:341-346`). |
| AC-6 layout right-of-plate, wrap, no overflow | PASS (static) | `style.css:389-413`; DOM order `ui.ts:74-77`; target size ≥44 (`style.css:428-429`). |
| AC-7 plate scaled smaller | PASS (static) | `style.css:407, 411`; 8–12 px floor caveat deferred M-4 (D-29). |
| AC-8 pixel-art style | PASS (static) | inherits global `button` (`style.css:531-538`), border `style.css:430`. |
| AC-9 a11y floor | **PASS** | `type="button"`, ru names with label-in-name for both buttons (M-1 fixed, `copy.ts:31-34`, spec `shelf-actions.spec.ts:53-57`), 44×44 min target, `:focus-visible` contrast 4.07:1/14.24:1 (`style.css:437-440`), `display:none` off desktop tab/a11y tree, F/N work with button focused, Enter activates focused button (H-1 fixed), toast status message (M-2 fixed), focus handoff to shelf heading (M-3 fixed), reduced motion honored (L-1 fixed). |
| AC-10 ru copy in `copy.ts`, old strings unchanged | PASS | `copy.ts:29-36`; `shelfPrompt` line 29 and `hint` line 36 untouched; spec `shelf-actions.spec.ts:59-63` passes. |
| AC-11 vitest spec | PASS (verified) | `shelf-actions.spec.ts` 7 tests; root `yarn test` 10 files / 47 tests passed in this attempt. |
| AC-12 lint/test green, 5-file diff | PASS (verified) | root `yarn lint` exit 0; root `yarn test` exit 0; diff re-checked via `git status`/`git diff --stat`: only the 5 declared `client/src` files. |

## Evidence consumed

- `.ai.local/team/tasks/mobile-shelf-actions/artifact-manifest.json`
- `.ai.local/team/tasks/mobile-shelf-actions/brief.md`, `decomposition.md`, `goal.md`, `autonomy.md`
- `.ai.local/team/tasks/mobile-shelf-actions/implementation.md` ("Fix round attempt-2")
- `.ai.local/team/tasks/mobile-shelf-actions/decisions.md` (D-24..D-29)
- Current diff and files: `client/src/ui.ts`, `client/src/copy.ts`, `client/src/style.css`, `client/src/shelf-actions.ts`, `client/src/shelf-actions.spec.ts`; context `client/src/game/WorldScene.ts`, `client/src/main.ts`, `client/index.html`
- Command outputs in this attempt: root `yarn test` (10 files, 47 tests, exit 0), root `yarn lint` (exit 0), `git status --short`, `git diff --stat`, `grep` for `animation`/`prefers-reduced-motion` in `client/src/style.css`
- `.opencode/hooks/list-ai-local.mjs` probe: `overlays=1`, root `.ai.local` rules = `task-levels`, `conventions=yes`
