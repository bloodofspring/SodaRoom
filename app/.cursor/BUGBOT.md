# Cursor Bugbot Review Guidelines

Follow the **`code-review` skill** and **`code-review-mr.mdc`** for the full checklist.

## Priorities

1. Correctness regressions and runtime bugs.
2. Architecture boundary violations (`architecture-boundaries.mdc`).
3. Missing unit tests for mapper/domain/store logic; e2e updates for user flows.
4. Type safety, `@/types` / `@/api` imports, barrel exports.

## Review style

Lead with concrete findings: file, impact, fix direction. Skip style-only nits unless they violate lint rules or project conventions.

**Source of truth:** `packages/ai-rules/fragments/BUGBOT.md` — sync manually when updating.
