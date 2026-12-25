globs: app/src/ui/**/*.ts,app/src/ui/**/*.tsx

## Body

# UI change review gate

Before a UI change is considered complete, acknowledge: `Using .ai.local: ui-change-review-gate(, …)*`.

## Required before completion

1. **Mockup review artifact.** If the task scope contains `app/src/ui/**`, a terminal `mockup-review.md` with verdict `PASS`/`PASS_WITH_NOTES` exists — even when no `figma.com` URL was supplied (then review against AC / `ux-design.md`). Missing artifact = incomplete work, not a warning.
2. **Composed frame.** For a page or block, the review node set includes the **composed page frame**, not only isolated component sets. A node id claimed by another task must be declared in `## Scope`.
3. **Same-day rewrite.** Do not rewrite a block shipped the same day without a new review artifact and an owner (single-writer rule).
4. **Storybook tests run.** Targeted storybook tests green without `--update`.
5. **Frozen contract + post-implementation diff.** For a Figma-referenced UI task, `.ai.local/team/tasks/<slug>/figma-contract.json` exists and the post-implementation gate (skill `figma-fidelity`, G0..G6) has run with the `## UI WP Definition of Done` satisfied — or every unmet item carries a named `degraded:` / `blocked:` marker. Missing contract or missing diff = incomplete work, not a warning.
