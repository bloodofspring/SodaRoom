# Next.js stack — OpenCode agent team

Short OpenCode entry. Native discovery: `.opencode/agents/`,
`.opencode/skills/`, `.opencode/commands/`. Rule files under
`.opencode/rules/*.md` are **not** auto-loaded.

Root `AGENTS.md` is native always-on. Read it first, then this file.

## How to load

- Essential rules: Read immediately (paths below). Do not preload the catalog.
- Other rules: lazy `Read` `.opencode/rules/<stem>.md` when the task matches.
- Agents: native `@name` / Task from `.opencode/agents/`.
- Commands: native `/task` from `.opencode/commands/`.
- After a producer receipt, run the chain by hand (`projectHooks` is `manual`; this preset ships no plugin):
  `printf '%s\n' '{"status":"completed"}' | bash .opencode/hooks/chain-team-phases.sh`.
  Slash commands are native (`/task` from `.opencode/commands/`). Do not assume `SubagentStop` auto-chain.
  Agents must not write lifecycle fields in `status.json` / `metrics.json`.

## Essential rules (read every turn)

- `.opencode/rules/next-app-core.md`
- `.opencode/rules/package-manager.md`
- `.opencode/rules/code-quality-and-refactoring.md`
- `.opencode/rules/ai-local-overlay.md`

Every turn, run `list-ai-local.mjs` from the host hooks directory with the paths this step will touch, then apply the printed `.ai.local/rules/*.md` and
`.ai.local/conventions.md`. Acknowledge `Using .ai.local: <rule-name>`.
Guide: `docs/LOCAL-OVERLAY.md`. These essential rules are a prompt contract.
`nativeProjectRules` is `no-equivalent` — do not claim engine `alwaysApply`.

See `.opencode/rules/README.md` for the full catalog and loading strategy.

## Harness wiring

- `opencode.json` carries a compact `instructions` list (always-on rule
  paths + `.opencode/AGENTS.md`) and a `permission.bash` map. OpenCode
  resolves `bash` rules by pattern match, last match wins, so the
  catch-all `"*": "allow"` stays first and the `git commit` / `git push`
  `deny` rows after it bind. An explicit `deny` is enforced rather than
  prompted, so `--auto` / auto-approve does not turn it into an approval.
  **This is not a hard boundary.** An agent-level `permission` block overrides
  the global map, a command whose parsed form does not match the pattern is not
  covered, and a user editing their own `opencode.json` can widen it.
  `commit-hygiene` plus the human commit step is the control; the config deny
  is defence in depth.
  On re-init, `mergeOpencodeConfig` unions preset instruction paths, fills
  missing `permission.bash` keys, and re-applies the universal `git commit` /
  `git push` `deny` rows even against a same-key consumer row. Unrelated
  consumer keys and extra instruction paths stay.
- **Subagent rules** are re-declared inside every `.opencode/agents/*.md`
  via the `## Rules to load (subagent context)` block (always-on + zone
  rules filtered to stems that exist for this stack). `Task`-launched
  subagents do not inherit the parent's `instructions`, so this block
  is the authoritative mechanism.

**Platform docs:** published with the `@bonesofspring/ai-rules` package
(`docs/OPENCODE.md`, `docs/OPENCODE-COMPATIBILITY.md`) — **not** copied into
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
npx @bonesofspring/ai-rules init opencode --preset next
```

Copies rules, commands, agents, hooks, skills, `OPENCODE.md` →
`.opencode/AGENTS.md`, `MCP.md`, `opencode.json` → project `opencode.json`
(`mcp` merge, instruction-path union, missing bash keys), plus
`REPO_AGENTS.md` → root `AGENTS.md`. Seeds `.ai.local/team/`.
