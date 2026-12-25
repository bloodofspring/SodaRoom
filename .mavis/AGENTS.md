# Next.js stack — Mavis agent team

Short Mavis entry. Detailed rules live under `.mavis/rules/*.md`; procedures
under `.mavis/skills/**`. This file is ai-rules-owned (`.mavis/AGENTS.md`),
not a MiniMax-reserved filename.

Root `AGENTS.md` is the compatibility floor. Read it first, then this file.
Do not write `~/.minimax/**`.

## How to load

- Rules and skills: follow the explicit paths in this file and root `AGENTS.md`.
  Native project discovery without a reference is unconfirmed.
- Roles: `mcode exec --file .mavis/agents/<role>.md --output-format json`.
- Commands: natural-language procedures in `.mavis/commands/`, or
  `mcode exec --file .mavis/commands/task.md "<task>"`.
- After a producer receipt, run the chain by hand (`projectHooks` is `manual`, not auto-registered):
  `printf '%s\n' '{"status":"completed"}' | bash .mavis/hooks/chain-team-phases.sh`.
  Procedures: `mcode exec --file .mavis/commands/<name>.md`. Roles: `mcode exec --file .mavis/agents/<role>.md`.
  Agents must not write lifecycle fields in `status.json` / `metrics.json`.

## Essential rules (read every turn)

- `.mavis/rules/next-app-core.md`
- `.mavis/rules/package-manager.md`
- `.mavis/rules/code-quality-and-refactoring.md`
- `.mavis/rules/ai-local-overlay.md`

Every turn, run `list-ai-local.mjs` from the host hooks directory with the paths this step will touch, then apply the printed `.ai.local/rules/*.md` and
`.ai.local/conventions.md`. Acknowledge `Using .ai.local: <rule-name>`.
Guide: `docs/LOCAL-OVERLAY.md`. These essential rules are a prompt contract.
`nativeProjectRules` is `unknown` — do not claim engine `alwaysApply`.

See `.mavis/rules/README.md` for the full catalog and loading strategy.

## Harness wiring

- **Subagent rules** are re-declared inside every `.mavis/agents/*.md` via
  the `## Rules to load (subagent context)` block (always-on + zone rules
  filtered to stems that exist for this stack). Subagents run via
  `mcode exec --file` and inherit no global context, so the block is the
  authoritative mechanism.
- **MiniMax Code has no permission/instructions config schema** (no analog
  of OpenCode's `opencode.json` `permission.bash` or Claude Code's
  `.claude/settings.json`). Universal `git commit/push deny` and
  package-manager guards live in the agent prompt bodies; harness-level
  enforcement is intentionally omitted.

**Platform docs:** published with the `@bonesofspring/ai-rules` package
(`docs/MAVIS.md`, `docs/MAVIS-COMPATIBILITY.md`) — **not** copied into
the consumer repo. Source: https://github.com/bonesofspring/ai-rules

**Repo-root agents:** see [`AGENTS.md`](../../AGENTS.md) at the project root (cross-tool setup, commands, security, living conventions pointers).

## Quick start

| Task | Where to look |
|------|----------------|
| Any new work task | `/task` → `commands/task.md` + `agent-team-orchestrator.md` (+ `agent-team-intake.md` on-demand) |
| New end-to-end feature | skill `feature-delivery` + `feature-delivery-workflow.md` |
| Stack and layers | `next-app-core.md` |
| Reference features | `reference-features.md` (fill paths in the repo) |
| After code edits | `post-change-lint.md` (**requestable**, but required after edits; full gate — `build-verifier`) |
| Code review MR | skill `code-review` + `code-review-mr.md` |
| Security (auth/forms/env) | `security-next.md` + agent `security-reviewer` |
| Validation before review | agent `build-verifier` |
| Technical retro | `/technical-retro` + skill `technical-retro` |
| Update installed presets | `/update` |

## When to use `/task`

- Implementation, bugfix, migration, tests, MR review, CI fix — **prefer `/task`**.
- Simple one-liner without architectural risk — may skip the pipeline if the user explicitly asks.
- Questions «как работает X» (how does X work) — agent `codebase-analyzer` (explain-as-is) or answer without `/task`. <!-- i18n-keep: E4 -->

## Pipeline routing

Intent detection, profiles (`full` / `standard` / `light`), and default steps — **only** in `agents/task-router.md`. Schema and examples — `agents/README.md`.

## Install

```bash
npx @bonesofspring/ai-rules init mavis --preset next
```

Copies rules, commands, agents, hooks, skills, `MAVIS.md` → `.mavis/AGENTS.md`,
`MCP.md`, `mcp.json` → `.mavis/mcp.json`, plus `REPO_AGENTS.md` → root `AGENTS.md`.
Seeds `.ai.local/team/`.
`freshInit` is `unknown`: `mcode init` is TTY-only and a live first `init mavis` is not verified.
MCP mode is `fallback-manual-import`: import `.mavis/mcp.json` in the MiniMax Code UI. Do not write `~/.minimax/**`.
Skills: `write-adr`, `react-performance` (on-demand). Import MCP from `.mavis/mcp.json`
in the MiniMax Code UI.
