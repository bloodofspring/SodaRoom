glob: always

## Body

# Storybook UI quality gate

When this rule applies, acknowledge: `Using .ai.local: storybook-ui-quality-gate(, …)*`.

Storybook is the **mandatory** surface for developing and refactoring UI. Use it to compare the canvas with the mockup and to control visual/interaction quality. A Next.js route screenshot, source-only review, or unit tests without stories is **not** enough.

## When (mandatory)

Triggers:

1. New page, block, modal, or reusable component (`app/src/ui/**`).
2. Visual or interaction refactor — layout, styles, tokens, copy, hover/open, empty/error/loading.
3. Existing UI that already has stories (then also **`storybook-keep-tests-current`**).

**Skip:** types / API / store / mocks with **no** render or style change.

## Loop (do not skip steps)

1. **Before UI code:** read the Storybook story instructions (Storybook MCP) if available. Copy the nearest analog CSF. If the brief has a `figma.com` URL, keep that node as the visual SoT.
2. **Stories with the UI — not after.** Cover **every implemented visual state** (see `storybook-catalog-structure`). New state without an export is incomplete work.
3. **Compare with mockup:** preview the stories and open **every** returned URL. Side-by-side story canvas vs Figma (or vs AC / `ux-design.md` when there is no Figma). Check spacing, tokens, typography, empty/error/loading, hover/open. Use the viewport **toolbar** — no `Mobile*` duplicate stories.
4. **Quality:** run the story tests, then **`storybook-keep-tests-current`** (play + vis green without `--update`). Then **`storybook-cleanup-temp-screenshots`**.

Mismatch with the mockup → fix **production** (or the fixture if data was wrong), then preview again. Do not "accept" drift.

MCP down: `yarn storybook` + folder README analog; still visually review the canvas and run vitest from `storybook/`.

## Forbidden

- Shipping UI without stories for new/changed visual states.
- "Looks fine on the Next.js page" without Storybook preview.
- Skipping preview / story tests when MCP is up.
- Treating Storybook as post-hoc docs after the feature is "done".
- Closing the task while canvas ≠ mockup for a state that was in scope.
