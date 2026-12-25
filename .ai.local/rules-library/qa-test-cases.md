globs: docs/qa/**/*.md,app/__tests__/e2e/**/*.cases.md

## Body

# Consolidated QA test cases (`docs/qa/**`)

When editing QA case docs or the matching e2e plan, acknowledge: `Using .ai.local: qa-test-cases(, …)*`.

## Rules

- A consolidated QA doc (`docs/qa/<area>-test-cases.md`) is a **derived view** of the spec + `*.cases.md` — not a second source of truth. Cite the source (spec path / scenario id) per case.
- Keep the route table, PREFIX map, and grouping in sync with the executable plan; mark each case `as-is` (characterization) or `target` (planned).
- On a behaviour change, update the QA doc in the same changeset as the `*.cases.md` / spec.
- Do not weaken or delete cases to match an unintended behaviour change — fix the implementation or file a task (`no-test-driven-behavior-change`).
