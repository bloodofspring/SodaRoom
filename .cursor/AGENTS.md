# Next.js stack — Cursor agent team

Short Cursor entry point. Detailed rules — `.cursor/rules/*.mdc`; scenarios — `.cursor/skills/**`.

**Repo-root agents:** see [`AGENTS.md`](../../AGENTS.md) at the project root (cross-tool setup, commands, security, living conventions pointers).

See `.cursor/rules/README.md` for the full catalog and loading strategy.

## Quick start

| Task | Where to look |
|------|----------------|
| Any new work task | `/task` → `commands/task.md` + `agent-team-orchestrator.mdc` (+ `agent-team-intake.mdc` on-demand) |
| New end-to-end feature | skill `feature-delivery` + `feature-delivery-workflow.mdc` |
| Stack and layers | `next-app-core.mdc` |
| Reference features | `reference-features.mdc` (fill paths in the repo) |
| After code edits | `post-change-lint.mdc` (**requestable**, but required after edits; full gate — `build-verifier`) |
| Code review MR | skill `code-review` + `code-review-mr.mdc` |
| Security (auth/forms/env) | `security-next.mdc` + agent `security-reviewer` |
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
npx @bonesofspring/ai-rules init cursor --preset next
```

Copies rules, commands, agents, hooks, skills, `hooks.json`, `BUGBOT.md`, `AGENTS.md` → `.cursor/AGENTS.md`, `MCP.md`, `mcp.json` → `.cursor/mcp.json`, plus `REPO_AGENTS.md` → root `AGENTS.md`. Seeds `.ai.local/team/`. Skills: `write-adr`, `react-performance` (on-demand).
