# Routing notes — mobile-shelf-actions

Router receipt. Intent `feature`, profile `standard`, task level L1, autonomy auto, `specMode: consume` (`docs/specs/INDEX.md` exists).

## Repo reality check (measured)

- Monorepo: yarn 1.22 workspaces (`client`, `server`, `shared`, `tools/generate-map`). Not a Next.js `app/` tree — no `next.config.*`, no `app/` directory.
- Client: Vite + Phaser 4 + vanilla TS/CSS. Relevant files:
  - `client/src/ui.ts` — `setShelfPrompt(shelf)` builds the `.shelf-prompt` plate text from `copy.shelfPrompt`; `openShelf(shelf)` sends `shelfOpen` (toast `copy.emptyShelf` when count 0); `newBook(shelf)` sets `state.shelfId` and calls `showEditor()`.
  - `client/src/copy.ts` — `shelfPrompt: (count) => 'F — посмотреть · N — книга · …'`.
  - `client/src/style.css` — `.shelf-prompt` blocks at lines ~65, ~94, ~370.
  - `client/src/game/WorldScene.ts` — keydown `'f'` → `interactQueued`, `'n'` → `newBookQueued` (lines ~488–492); `step()` consumes the queues and calls `tryOpenShelf` / `tryNewBook`; `onShelfPrompt` is emitted every step (null when chat/panel open).
  - `client/src/main.ts` — wires `onShelf`, `onNewBook`, `onShelfPrompt` into the scene.
- Commands (root): `yarn lint` = `eslint .` + `yarn workspaces run type-check`; `yarn test` = `vitest run` (root `vitest.config.ts`). Unit specs live beside source, e.g. `client/src/chat-stack.spec.ts`, `client/src/book-look.spec.ts`.
- No Playwright/e2e setup, no component catalog, no Figma reference.

## Consequences for the pipeline

1. `brief.md` / `decomposition.md` are required (L1, analyst kept). Analyst instructions: do not assume Next.js/`app/` paths or preset layer rules; load skill `ux-design` (synthesize) because AC enumerate device/visibility states.
2. `feature-developer` (`unit-in-dev`): implementation is a touch/keyboard-less affordance on `.shelf-prompt` plus viewport-scaled, smaller plate text. Mobile buttons must trigger the same paths as F/N (no forked logic). Tests: vitest specs under `client/src/` for any extracted pure logic (device detection, prompt/action state) following the colocated `*.spec.ts` pattern.
3. `build-verifier`: run from repo root — `yarn lint` and `yarn test`; note the working directory is not `app/` (preset default does not exist here).
4. `accessibility-reviewer` runs after build-verifier: tap target size, `aria-label`/`aria-hidden` on duplicated keyboard hints, focus/pointer handling, contrast of the scaled plate.
5. `code-reviewer` last.

## Open design points left to analyst/developer (not router decisions)

- Device detection strategy for "no keyboard" (e.g. `matchMedia('(pointer: coarse)')` + `navigator.maxTouchPoints`, or CSS-driven visibility) — choose one repo-idiomatic approach and record it; it is a behavioral choice, not an architecture change.
- Whether the keyboard-only "F — посмотреть · N — книга" part of the hint stays visible on touch devices; goal.md requires keyboard behavior unchanged, mobile buttons in addition.
