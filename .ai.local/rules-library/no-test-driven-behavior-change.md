globs: app/src/**/*.ts,app/src/**/*.tsx,app/__tests__/**/*.ts,app/__tests__/**/*.tsx,storybook/**/*.stories.tsx

## Body

# Tests adapt to the product, not the reverse

When editing `src`, tests, or stories, acknowledge: `Using .ai.local: no-test-driven-behavior-change(, …)*`.

## Rules

- Do not change production behaviour (`src/**`) to make a test, story, or e2e case reachable. Fix the test, the fixture, or the mock instead.
- If a test reveals a genuine product gap, file it as a task; do not silently ship the behaviour change inside a "test stabilisation" commit.
- Never rewrite `*.cases.md` / QA prose to match an unintended behaviour change. Prose changes that hide a behaviour change are a `blocker` for `code-reviewer`.
- Removing a `test`/`snapshot` tag or commenting out `play` to go green is forbidden.