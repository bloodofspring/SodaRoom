# Testing

Unit, e2e, Playwright agents.

| File | Contents | Loading |
|------|----------|---------|
| `playwright-agents.md` | Planner / generator / healer — e2e structure | session start |
| `tests-unit.md` | Unit/integration; mirrored `app/__tests__/unit/**` placement; describe/it naming in Russian (locale) | `paths: app/__tests__/unit/**/*.spec.*`, `*.test.*` |
| `tests-e2e-structure.md` | `*.cases.md`, page objects, data-testid | `paths: app/__tests__/e2e/**` |

See also `.claude/agents/playwright-test-*.md` after `ai-rules init`.

## Shared core

| Shared core | Cursor adapter | Claude twins |
|-------------|----------------|--------------|
| `testing/testing-principles.md` | `tests-unit.mdc`, `tests-e2e-structure.mdc` | `tests-unit.md`, `tests-e2e-structure.md` |
