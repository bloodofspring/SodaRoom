# Outcome — mobile-shelf-actions

| field | value |
|---|---|
| slug | `mobile-shelf-actions` |
| intent | `feature` |
| profile | `standard` (L1 execution) |
| language | ru (user copy), artifacts en |
| state | `completed` |
| pipeline | task-analyst → feature-developer (unit-in-dev) → build-verifier → accessibility-reviewer (FAIL → PASS_WITH_NOTES) → code-reviewer (APPROVED_WITH_NOTES) |
| autonomy | auto (no human gates; router set `humanGates: []`, D-2) |
| commit | none (human commit pending) |

## Value delivered

Touch-device players near a shelf now get on-screen pixel-style buttons `Смотреть` (keyboard **F**) and `Книга` (keyboard **N**) to the right of the shelf info plate. The plate and its text scale with the viewport and are smaller:

- `client/src/shelf-actions.ts` + `client/src/shelf-actions.spec.ts` — pure `SHELF_PROMPT_ACTIONS` metadata and guarded `runShelfAction` dispatch to the same `ui.openShelf` / `ui.newBook` functions wired to `WorldScene`.
- `client/src/ui.ts` — prompt DOM split into plate (keys + count spans) and touch actions; desktop text stays byte-identical to the old `copy.shelfPrompt(count)`; touch buttons show only under `@media (hover: none) and (pointer: coarse)`; Enter on focused buttons no longer swallowed by the chat shortcut; toast `role="status"`; shelf `h2` focus on open; `prefers-reduced-motion` support.
- `client/src/style.css` — flex wrapper with wrap-safe layout, plate `font-size: clamp(8px, 2.4vw, 12px)` and `padding: clamp(4px, 1.4vw, 8px) clamp(6px, 2vw, 12px)` (was 16px / 6px 10px), 44×44 touch buttons in site palette with `:focus-visible`, buttons `display: none` on desktop.
- `client/src/copy.ts` — new ru strings; `shelfPrompt` and `hint` unchanged.

## Success criteria and evidence

| # | Criterion | Evidence |
|---|---|---|
| 1 | Touch devices show view/new buttons beside the plate near a shelf | `ui.ts` DOM skeleton, `style.css` coarse/no-hover media query, `brief.md` AC-1; static verification (no browser harness) |
| 2 | Buttons mirror F/N logic | `runShelfAction` → `ui.openShelf` / `ui.newBook` (same functions passed to scene by `main.ts`); guarded when no shelf or panel/chat open; `shelf-actions.spec.ts` 7 tests |
| 3 | Site-style buttons right of the plate | flex row wrapper, plate before actions, palette/border/shadow from existing `button` + `.shelf-prompt` styles |
| 4 | Plate/text viewport-scaled and smaller | `clamp(8px, 2.4vw, 12px)` / clamp padding; old 16px / 6px 10px removed |
| 5 | Keyboard/desktop behavior unchanged | `WorldScene.ts`, `main.ts`, `index.html` empty diff; desktop text derivation equals old `copy.shelfPrompt(count)`; `yarn lint` exit 0 |
| 6 | Tests green | `yarn test` 10 files / 47 tests (7 in `shelf-actions.spec.ts`), re-run by build-verifier, a11y re-review, and code-reviewer |
| 7 | a11y | `accessibility-reviewer` PASS_WITH_NOTES after fix round (H-1, M-1..M-3, L-1 fixed; M-4 deferred) |
| 8 | Code review | `code-reviewer` APPROVED_WITH_NOTES (4 nits, non-blocking) |

## Review counts

| Gate | Attempts | Final |
|---|---|---|
| `build-verifier` | 1 | PASS (`yarn lint` exit 0, `yarn test` 10 files / 46 tests at that point) |
| `accessibility-reviewer` | 2 | FAIL (H-1, M-1..M-4, L-1) → PASS_WITH_NOTES (fixes verified; M-4 deferred) |
| `code-reviewer` | 1 | APPROVED_WITH_NOTES (N-1..N-4 nits open) |

## Assumptions and residual risks

- Touch detection is CSS-only `@media (hover: none) and (pointer: coarse)` — a touch device with a keyboard/trackpad may still see touch buttons and loses the F/N key hint; F/N keys themselves still work.
- Visual/media-query behavior is verified statically and by CSS/DOM inspection; no browser/e2e harness exists in the repo (`yarn test` is vitest only).
- Pre-existing gap R-2: touch devices have no on-screen way to close an opened shelf/reader/editor panel (only Escape/F); not expanded in this task.
- M-4 deferred: `client/index.html` disables user zoom and `main.ts` locks browser zoom; out of write scope.
- Open review nits N-1..N-4 (CSS hygiene, duplicated panel predicate, non-exhaustive dispatch, untested desktop prefix derivation) left as follow-up suggestions.
- No commit or push performed; working tree has the 5 modified/added `client/src` files plus task artifacts.

## Artifacts

Task folder `.ai.local/team/tasks/mobile-shelf-actions/`: `brief.md`, `decomposition.md`, `implementation.md`, `decisions.md` (D-1..D-29), `goal.md`, `pipeline.json`, `review-ledger.md`, `artifact-manifest.json` (6 entries, `manifest.mjs check` ok), `archive/2026-12-31/{ux-design,validation-report,a11y-review,review,routing-notes}.md`.
