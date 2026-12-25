# ZCode Next rules

Plain Markdown. ZCode does **not** auto-load these files. The repo-root
`AGENTS.md` (shared, all hosts) points at the essential rules under
`.zcode/rules/` (`## Essential` below); the rest are lazy-loaded when the
task matches.

Subagent tasks start blank and never read these rule files; the
**authoritative** mechanism is the `## Rules to load (subagent context)`
block injected into every `.zcode/agents/*.md`.

## Essential (entry-critical)

`next-app-core`, `package-manager`, `code-quality-and-refactoring`,
`ai-local-overlay`.

## Requestable

All other `*.md` files in this directory. Same stems as Cursor
`rules/README.md`.

`nativeProjectRules` is `no-equivalent` — ZCode does not auto-load rule
files; do not claim engine `alwaysApply`.

Shared-core markers (`<!-- shared-core: … -->`) are preserved from Cursor.
