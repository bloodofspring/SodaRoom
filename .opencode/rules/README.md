# OpenCode Next rules

Plain Markdown. OpenCode does **not** auto-load these files. Root `AGENTS.md`
and `.opencode/AGENTS.md` list four essential paths to Read immediately; the
rest are lazy-loaded when the task matches.

Subagent tasks (`Task`/`@name`) start blank and never read these rule files;
the **authoritative** mechanism is the `## Rules to load (subagent context)`
block injected into every `.opencode/agents/*.md`. The preset also adds a
compact `opencode.json` `instructions` list (alwaysOn paths +
`.opencode/AGENTS.md`) as a hedge for the parent context, with
`bin/opencode-install.js` filling-if-absent on re-init; do **not** treat
`instructions` as the only always-on path (V2 may ignore the field).

## Essential (entry-critical)

`next-app-core`, `package-manager`, `code-quality-and-refactoring`,
`ai-local-overlay`.

## Requestable

All other `*.md` files in this directory. Same stems as Cursor
`rules/README.md`.

Shared-core markers (`<!-- shared-core: … -->`) are preserved from Cursor.
