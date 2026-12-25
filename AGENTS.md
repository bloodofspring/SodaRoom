# Next.js — agent instructions

Cross-tool repo-root guide. Tool-specific maps stay under `.cursor/AGENTS.md`, `.claude/CLAUDE.md`, `.mavis/AGENTS.md`, and `.opencode/AGENTS.md`.

## Cross-tool setup

- Treat this file as the **shared** entry for any agent (Cursor, Claude Code, Mavis, OpenCode, ZCode, or other).
- All five platforms ship **the same** root file. `init` overwrites it; content does not depend on which tool ran last.
- Tool maps (agent-team tables, slash commands) live in `.cursor/AGENTS.md` / `.claude/CLAUDE.md` / `.mavis/AGENTS.md` / `.opencode/AGENTS.md` — use them when that tool is installed.
- **Language.** On every user message, before you answer, resolve the dialogue language and answer in the user's **native language** (`.ai.local/conventions.md` `## Language`, else the prompt language, else English), including a question and a message without a slash command. Commands reuse this resolution. Development, reasoning, and artifacts stay **English**. See the `language-policy` rule.
- Install:

```bash
npx @bonesofspring/ai-rules init multi --preset next
```

Refresh tools already installed in this repository, keeping each recorded preset (`/update` runs the same command):

```bash
npx @bonesofspring/ai-rules update
```

Per-tool: `init cursor|claude|mavis|opencode|zcode --preset next`. `init` overwrites this file from the preset (`REPO_AGENTS.md` → `AGENTS.md`). `clean` of one tool leaves this file if another tool install remains. Living gotchas belong in `.ai.local/conventions.md`, not here.

## Presence-based load

Read the map and the essential rules for the tool you are running in. Do not preload the full catalog. Do not read the other installed tool trees — their copies of the same rules belong to that host.

- Cursor host: `.cursor/AGENTS.md`. Always-on rules are already injected.
- Claude Code host: `.claude/CLAUDE.md`. Session-start rules are already injected.
- Mavis host: read `.mavis/AGENTS.md`, then `.mavis/rules/next-app-core.md`, `.mavis/rules/package-manager.md`, `.mavis/rules/code-quality-and-refactoring.md`, `.mavis/rules/ai-local-overlay.md`.
- OpenCode host: read `.opencode/AGENTS.md`, then `.opencode/rules/next-app-core.md`, `.opencode/rules/package-manager.md`, `.opencode/rules/code-quality-and-refactoring.md`, `.opencode/rules/ai-local-overlay.md`.

Mavis has no native rule discovery without those root paths. OpenCode has no `alwaysApply` engine — those root-entry files are its always-on set.

## Pipelines are shared

`/task` slug, `status.json`, and `metrics.json` live under `.ai.local/team/tasks/<slug>/`. Cursor, Claude, Mavis, OpenCode, and ZCode share this folder (including `init multi`).

## Prompt persistence (every work request)

For **every** work request — with or without `/task` — persist the user's **verbatim** prompt to `.ai.local/team/tasks/<slug>/prompt.md` (write-if-absent; never overwrite on resume). Append each **subsequent** user-authored prompt for the same slug (a new message while the slug is active, `/task-continue` arguments, human-gate feedback, a clarification answer) verbatim to `.ai.local/team/tasks/<slug>/prompt-log.md` (`seq` = max + 1; never rewrite or duplicate an entry; never touch `prompt.md`). Never persist machine-generated hook messages or empty/argument-less invocations; pure questions and trivial one-liners are not work requests. Details: the `agent-team-intake` and `agent-team-orchestrator` rules.

## Commands (test / lint / build)

Working directory for app scripts: **`app/`**. Detect the package manager from lockfile / `packageManager` (`package-manager` rule).

| Gate | Typical command |
|------|-----------------|
| Lint JS | `yarn lint:js` (or project equivalent) from `app/` |
| Lint CSS | `yarn lint:css` from `app/` |
| Unit tests | project unit script under `app/` |
| Build | project `build` under `app/` |

After code edits: invoke **`post-change-lint`** (requestable). Full gate: agent `build-verifier`.

Repositories with more than one package (e.g. `app/` + `storybook/`) run each package's own scripts from its own directory; do not conflate runners.

## Preset version

On the first reply of a session, run `node .cursor/hooks/check-preset-update.mjs` when it exists, otherwise the copy under `.claude/hooks/`, `.mavis/hooks/`, `.opencode/hooks/`, or `.zcode/hooks/`.
Cursor `sessionStart` and Claude `SessionStart` run the same script.
When it prints a notice, the first block of the reply is a level-2 heading and one markdown blockquote in the user's native language, then a blank line, then the task answer. Bold both versions. Name the installed version, the latest version, and `/update`. Do not fold the notice into the task text.
Do not run the update unless they ask.
Empty output or a failed run stays silent.

## Security basics

- Do not commit secrets (`.env`, tokens, credentials).
- Review destructive git (`reset --hard`, force-push) before running; respect shell hooks.
- Do not weaken CI or skip hooks unless the user explicitly asks.

## Tool entry points

| Tool | Map |
|------|-----|
| Cursor | `.cursor/AGENTS.md` (optional if Cursor not installed) |
| Claude Code | `.claude/CLAUDE.md` (optional if Claude not installed) |
| Mavis | `.mavis/AGENTS.md` (optional if Mavis not installed) |
| OpenCode | `.opencode/AGENTS.md` (optional if OpenCode not installed) |
| ZCode | this file — loaded natively, no per-tool copy |

Rules: `.cursor/rules/`, `.claude/rules/`, `.mavis/rules/`, `.opencode/rules/`, or `.zcode/rules/`.
Skills: `.cursor/skills/`, `.claude/skills/`, `.mavis/skills/`, `.opencode/skills/`, or `.zcode/skills/`.

## ZCode host

ZCode loads this file natively and has no per-tool map: this file is the entry. Read the essential rules under `.zcode/rules/` (plain Markdown) when the task scope matches their subject, and use the agents in `.zcode/agents/`, commands in `.zcode/commands/`, and skills in `.zcode/skills/` as the pipeline directs.
On the first reply of a session, run `node .zcode/hooks/check-preset-update.mjs` when it exists; the notice rules above apply.
On every turn, run `node .zcode/hooks/list-ai-local.mjs` with the paths this step will touch, apply the printed `.ai.local/rules/*.md` and `.ai.local/conventions.md`, and acknowledge `Using .ai.local: <rule-name>`. Authoring guide: `docs/LOCAL-OVERLAY.md` in the `@bonesofspring/ai-rules` package.

## Living conventions

Gotchas, local patterns, and team decisions: **`.ai.local/conventions.md`** (fill after init; `init` does not overwrite it).

## Seed library (`.ai.local/rules-library/`)

`init` copies `ai-local/rules/*.md` into `.ai.local/rules/` and does not overwrite an existing file. `init` and `update` also write `.ai.local/.template-base.json`, and a flagged drift run may write `.ai.local/.rollback/template-drift/**`. Neither write replaces an existing rule file. The next stack ships `task-levels` there, so L0–L3 selection is active on install. `init` also copies `router-pages` into `.ai.local/rules/` when `output: 'export'` and a Pages `_app` are both present; an existing `.ai.local/rules/router-pages.md` is left untouched and every other seed stays inactive. `init` seeds **staged-inactive** rule templates here (Cursor `.mdc` sources analog: `presets/cursor/next/ai-local/rules-library/**`). They are **not** active until moved into `.ai.local/rules/`. When a seed matches the task scope, apply it and tell the owner to move it. Typical seeds: `router-pages` (Pages Router override), `no-react-fc`, `component-child-decomposition`, `single-source-copy-constants`, `commit-hygiene`, `pre-pr-checklist`, `api-contract-source`, `agent-pipeline-gates`, `analytics-events`, `feature-flags-experiments`, `pwa-service-worker`, `qa-test-cases`, and the `storybook-*` set. (`forms-validation` is an active preset rule, not a seed. `task-levels` is an active overlay rule, not a seed.)

## Managed vs preserved

`init` owns `.cursor/**`, `.claude/**`, `.mavis/**`, `.opencode/**`, `.zcode/**`, root `AGENTS.md`, and the tool MCP config; it **overwrites/merges** them. Durable project config and authoritative specs belong **outside** those trees: `.ai.local/**`, `.ai/context/**`, `docs/specs/**`, `openspec/**`, repo-root `.mcp.json`. After a re-init, re-check any consumer-owned block added to a managed file.

## Local overlay (`.ai.local/`) — MANDATORY

A `.ai.local/` directory MAY exist at the repo root or at any nesting depth in monorepos. **All agents MUST read and apply it on every turn.** Rules there override preset rules; in conflicts, the local rule wins. `override: kill <preset-rule-name>` drops the named preset rule from the agent's context entirely.

Plain markdown rules under `.ai.local/rules/*.md` are read by the agent with higher priority than preset rules. Living gotchas live in `.ai.local/conventions.md`. Staged seeds live in `.ai.local/rules-library/**`; a matching seed must be moved into `.ai.local/rules/` to activate.

On every turn, run `list-ai-local.mjs` from the host hooks directory (`.cursor`, `.claude`, `.mavis`, `.opencode`, or `.zcode`) with the paths this step will touch, apply the printed `.ai.local/rules/*.md` and `.ai.local/conventions.md`, and acknowledge `Using .ai.local: <rule-name>`. Authoring guide: `docs/LOCAL-OVERLAY.md` in the `@bonesofspring/ai-rules` package. The `ai-local-overlay` rule is always-on on Cursor and session-start on Claude (no `paths:`). Mavis and OpenCode have no native `alwaysApply`; this section plus the platform entry's essential-rules list is the reinforcement.
