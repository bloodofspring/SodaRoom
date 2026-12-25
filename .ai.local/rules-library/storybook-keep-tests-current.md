globs: storybook/**/*.stories.tsx, storybook/**/*.fixtures.ts, storybook/**/*.fixtures.data.ts, storybook/**/*.stories.meta.ts, storybook/stories/**/README.md, app/src/ui/**/*.tsx, app/src/ui/**/*.ts

## Body

# Storybook keep tests current

When this rule applies, acknowledge: `Using .ai.local: storybook-keep-tests-current(, …)*`.

## When (mandatory)

Storybook tests and vis baselines are **part of the change**. Do not finish with red or stale snapshots.

Triggers:

1. Add or edit a story, fixture, `*.stories.meta.ts`, or page Storybook README.
2. Change production UI a story imports (`app/src/ui/**`) — layout, styles, copy, `data-testid`, states. New/refactored UI must already have stories via **`storybook-ui-quality-gate`** (preview vs mockup); this rule is the test/baseline half.
3. Change mocks / domain / store fields that stories preload — grep `storybook/stories` and apply this gate.

Leaving play broken or skipping `--update` after an intentional visual change is incomplete work.

## Find related stories

Grep `storybook/stories` for the component name and its import. Cover **all** hits: page, `Components/<Block>`, cards, modals — not only the file you opened. Check the page `README.md` state map.

## Keep working

- **Play:** selectors, copy, `data-testid`s, settle/portal helpers must match the new UI.
- **Fixtures / MSW / preloadedState:** match domain after mapper or store changes.
- New production visual state → new story export (catalog structure). Removed UI → delete or retarget the story.
- Page `README.md`: state → export → fixture id.

**Forbidden:** commenting out `play`; dropping `test` / `snapshot` tags to silence failures; ignoring vis drift.

## Computed copy & browser fixtures

When play asserts **visible copy** that production derives from `document.referrer`, sessionStorage, in-app signals, or i18n: stub those inputs in a **decorator** (sync before mount). Play is too late.

- Do not treat a hard-coded label as a stable selector when the same `data-testid` can show two production strings. Assert the variant's **inputs** first, then the copy.
- After adding/changing a story that depends on browser document state, grep production for `document.referrer` / session keys used at render.

## Play queries & timeouts

- Static shells (no fetch): prefer `getByTestId` / `getByRole` so a missing node fails immediately, not `Test timed out in 30000ms`.
- `findBy*` / `waitFor` only when UI is actually async (MSW, loader). Cap timeout (e.g. 3–5s). Never wait for a testid that production does not mount without mocks.
- Vitest `testTimeout` includes the vis auto-snapshot `afterEach`. A 30s timeout on a story with a tiny `play` is often vis (icon masks, large SVG, full header/footer), not a missing node. Isolated green + full-suite 30s timeout → cap the wait, do not raise `testTimeout`.
- Any `new Image()` / mask-URL wait **must** have a 3–5s cap. Unbounded `Image()` → full-suite hang while isolated still passes.
- **Vis loading race:** a `userEvent.click` that dispatches an unmocked thunk (download, fetch) → vis captures spinner **or** idle. Pin the frame: preload the store slice (`loadingStatus: 'loading'`) or MSW `delay('infinite')`. **Forbidden:** click-then-snapshot an in-flight request.

## Run (from `storybook/`)

Targeted path only — do not `--update` the whole catalog.

```bash
yarn vitest run --project=storybook <path>
```

Play / fixture failures: **fix CSF**, then re-run. Do not `--update` to hide a broken `play`.

After an **intentional** visual change, refresh baselines (`--update` **after** the path):

```bash
yarn vitest run --project=storybook <path> --update
yarn vitest run --project=storybook <path> -t '<Story name>' --update
```

`--update` on a **file path** rewrites **every** export in that file. A spinner/animation-freeze story can recapture siblings not yet painted. Use `-t '<Story name>'` for one snapshot. Review each rewritten PNG; do not blind-accept.

Re-run **without** `--update` until exit 0. After a vis/timeout flake: re-run the **originally failing files together** (isolated green ≠ full-suite green).

## Baselines

- Local: `storybook/__vis__/local` (gitignored) — still refresh so the next local run is green.
- CI: `storybook/__vis__/<platform>/__baselines__` — add when those files exist in git.
- Done only when targeted vitest is green **without** `--update`.
- Done only after **`storybook-cleanup-temp-screenshots`**: no leftover dump PNGs from this turn.
