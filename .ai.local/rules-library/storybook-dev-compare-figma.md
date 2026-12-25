globs: app/src/ui/**/*.tsx, app/src/ui/**/*.ts, storybook/stories/**/*.stories.tsx

## Body

# Storybook dev-time Figma visual compare (mandatory)

When this rule applies, acknowledge: `Using .ai.local: storybook-dev-compare-figma(, …)*`.

While implementing or refactoring `app/src/ui/**` (new component, visual/interaction change, layout, styles, copy, hover/open), the **source of visual truth is Figma** — not Storybook vis-baselines. Vis-baselines are a **regression detector** (they catch "you broke what was working"), not a design spec (they do not validate "this matches the Figma mockup"). They can lock in a wrong implementation as the baseline if `--update` is run before the implementation is correct.

This rule makes the dev-loop **mandatory** and forbids the failure mode where an agent captures a `--update` baseline against a wrong implementation, the wrong implementation becomes the "correct" baseline, and the next round of changes is compared against the wrong baseline — drift is hidden forever.

## The required loop (every visual change)

1. **Read Figma first** — `figma_get_metadata` for the node structure, `figma_get_design_context` for the actual styles/tokens, `figma_get_variable_defs` for design tokens, `figma_get_screenshot` for the visual reference. Do not pick the wrong reference node (e.g. a wrapper frame instead of the card component). Pick the **innermost** matching node.
2. **Implement to spec** — every token (color, padding, gap, font, radius) must come from `figma_get_design_context` / `figma_get_variable_defs`, not from memory or from guessing. If a style is not in the Figma spec, the implementation is wrong; do not invent.
3. **Open the story in a browser** — navigate to the story URL (e.g. `http://localhost:6006/?path=/story/<story-id>`). If Storybook is not running, start it with `yarn storybook` from `storybook/`.
4. **Take a screenshot** — of the **opened dialog / visible state**, not the Storybook iframe placeholder.
5. **Visual compare with Figma** — open the Figma screenshot in the same view (saved PNG of the Figma node). Compare element-by-element:
   - Title (font, size, weight, color, line-height, letter-spacing)
   - Subtitle / supporting text (same)
   - Container (background, border, radius, padding, gap)
   - Icon (image content, size, container styling)
   - Status / state (text + color)
   - Disclosure / actions (icon, size, position)
   - Hover state (compare in both the Figma "Hover" variant AND Storybook hover)
6. **Diff and fix** — if the Storybook render does not match the Figma, fix the production code (or fixture, if the data was wrong) and re-screenshot. Do not `--update` the baseline until the Figma match is confirmed by a human-readable visual side-by-side.
7. **Only then `--update`** — `yarn vitest run --project=storybook <path> --update` records the now-correct baseline. After the rewrite, run **without** `--update` once to confirm the new baseline is stable.

## Why baselines are NOT enough

A baseline is a pixel diff against an existing image. If the existing image is wrong, the baseline silently approves future wrongness.

The failure mode this guards against: an agent implements UI with wrong border, wrong icon, wrong font, and wrong background; captures a `--update` baseline; vis-tests go green. The next round tightens tokens but keeps the wrong icon; `--update` again; still green. An operator later opens the story and it looks nothing like Figma. The "green" vis-tests had been comparing to a wrong baseline for two rounds.

The fix is not "more `--update` discipline". The fix is a **mandatory dev-time visual compare with Figma** before any `--update`.

## Forbidden

- Running `yarn vitest -u` against a story that has not been visually compared with Figma in the current session.
- "Vis-tests are green" used as evidence the UI matches Figma.
- Comparing only via a single Figma screenshot and then trusting memory for the rest of the change.
- Using a Figma screenshot of a **different node** as the reference (e.g. the outer modal instead of the card component, the empty state instead of the loaded state, the desktop variant instead of the mobile variant).
- Skipping the dev-time compare and relying on the operator to spot drift after the fact.

## Required when

Mandatory for any change under `app/src/ui/**` that affects:

- Layout, padding, gap, alignment
- Typography (font, size, weight, color)
- Color, background, border, radius, shadow
- Icon / image / illustration
- Hover / open / focused / error / empty / loading visual states
- Storybook vis-baseline first capture (`--update`) or any intentional change to baselines

## MCP wiring

- `chrome-devtools_*` (in the session MCP catalog) is the preferred browser navigation / screenshot tool for the dev-time compare. If it is `error` / `needsAuth` / `loading`, **stop** and report the block, do not approximate.
- `playwright` MCP can be used as a substitute **only if** `chrome-devtools` is unavailable — but `chrome-devtools` is preferred because it gives a real DOM + screenshot of the running app.
- A `localhost:6006` reached via a browser MCP is the right way; a screenshot of the production Next.js route is **not** an acceptable substitute (per `mcp-required-for-ui-layout.md`).

## Contract baseline + value-diff loop

The baseline for the compare is the frozen contract `.ai.local/team/tasks/<slug>/figma-contract.json` (per-node variables + values) — not a vis-baseline. Run the per-node value diff (expected contract vs computed via chrome-devtools / Playwright) per skill `figma-fidelity` (G3). `yarn vitest run --project=storybook <path> --update` only **after** the fidelity gate PASSes — never merely because the story renders.

## Reference

- `storybook-ui-quality-gate.md` — this rule makes its "compare with mockup" step mandatory and dev-time, not at-the-end.
- `storybook-keep-tests-current.md` — the post-change half (play + baseline refresh); this rule is the pre-`--update` half.
- `mcp-required-for-ui-layout.md` — Figma + Storybook MCP gate.
