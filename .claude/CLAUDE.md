# Next.js stack — project instructions

Short Claude Code entry point. Detailed rules — modular files under `rules/` (topic subfolders).

**Repo-root agents:** see [`AGENTS.md`](../../AGENTS.md) at the project root (cross-tool setup, commands, security, living conventions pointers).

See @rules/README.md for the full catalog and loading strategy.

## Conventions

- **One topic per file**; for large areas — subfolders under `rules/<topic>/`.
- **Session-start rules** (no `paths:`) — 3–10: `next-app-core`, `package-manager`, `code-quality`, `ai-local-overlay`.
- **Local overlay (session-start):** `ai-local-overlay` has no `paths:` and counts in the 3–10 budget. On every turn, run `list-ai-local.mjs` from the host hooks directory (`.cursor`, `.claude`, `.mavis`, or `.opencode`) with the paths this step will touch, apply the printed `.ai.local/rules/*.md` and `.ai.local/conventions.md`, and acknowledge `Using .ai.local: <rule-name>`. Guide: `docs/LOCAL-OVERLAY.md`.
- **Domain-specific rules** — YAML frontmatter `paths:` (loaded when matching files are in play); `post-change-lint` — requestable (**required after code edits**); orchestrator and code-review — on-demand.
- Slash commands — in `commands/`; scenarios — in `skills/`; subagents — in `agents/`.

## Quick start

| Task | Where to look |
|------|----------------|
| Any new work task | `commands/task.md` + `rules/tooling-and-review/agent-team-orchestrator.md` |
| New end-to-end feature | skill `feature-delivery` + `rules/architecture/feature-delivery-workflow.md` |
| Reference features | `rules/architecture/reference-features.md` (fill TBD in the repo) |
| Stack and layers | `rules/stack/next-app-core.md` |
| App Router | `rules/stack/next-app-router.md` |
| A11y while coding UI | `rules/ui-and-accessibility/react-a11y-coding.md` |
| After code edits | `rules/tooling-and-review/post-change-lint.md` (**requestable**, required after edits) |
| Validation before review | agent `build-verifier` |
| Code review MR | skill `code-review` + `rules/tooling-and-review/code-review-mr.md` |
| Security (auth/forms/env) | `rules/tooling-and-review/security-next.md` + agent `security-reviewer` |
| How X works | agent `codebase-analyzer` (explain-as-is; without `/task`) |
| Technical retro | `commands/technical-retro.md` + skill `technical-retro` |
| Update installed presets | `commands/update.md` |

## Install

```bash
npx @bonesofspring/ai-rules init claude --preset next
```

Copies `CLAUDE.md`, `rules/**`, `commands/**`, `agents/**`, `hooks/**`, `MCP.md` into `.claude/`; seeds `.ai.local/team/` from `team/` (slugs preserved), plus `mcp.json` → **`.mcp.json`** and `REPO_AGENTS.md` → root **`AGENTS.md`**. Skills: `write-adr`, `react-performance` (on-demand).

## Harness wiring

- **Subagent rules** are re-declared inside every `.claude/agents/*.md` via
  the `## Rules to load (subagent context)` block (always-on + zone rules
  filtered to stems that exist for this stack, using the nested
  `.claude/rules/<topic>/<stem>.md` paths). Claude Code subagents inherit
  no parent context, so this block is the authoritative mechanism.
- `.claude/settings.json` ships harness-level denials (universal
  `git commit/push deny`; JS stacks also `npx jest* deny` and `npm/npx/pnpm/bun`
  ask). Re-init overwrites the file (consumer can edit afterwards); mirror
  with root `AGENTS.md` if you change the harness.
- **Pipeline hooks:** `.claude/settings.json` `hooks` wires `check-preset-update.mjs` (`SessionStart`; opens the reply with a level-2 heading and a blockquote naming the installed version, the latest version, and `/update` when the install is older), `guard-shell-command.sh` (`PreToolUse` / `Bash`, `permissionDecision` `ask` or `allow`) and `chain-team-phases.sh` (`SubagentStop` for kebab-case `agent_type`). See `hooks/README.md`. No `hooks.json`.
