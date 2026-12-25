# `.claude/agents` (preset next)

Specialized subagents (personas) — per [Claude Code documentation](https://code.claude.com/docs), when used in the project.

## Planning and routing

| Agent | File | Production code |
|-------|------|----------------|
| Router | `task-router.md` | no |
| Analyst | `task-analyst.md` | no |
| Architect | `solution-architect.md` | no |
| Migration planner | `migration-specialist.md` | no |
| API contract reviewer | `api-contract-reviewer.md` | no |

## Analysis (on-demand)

| Agent | File | Production code |
|-------|------|----------------|
| Codebase analyzer | `codebase-analyzer.md` | no (explain-as-is only) |

## Implementation and CI

| Agent | File | Production code |
|-------|------|----------------|
| Debugger | `debugger.md` | minimal fix only |
| CI investigator | `ci-investigator.md` | minimal CI fix only |
| Build verifier | `build-verifier.md` | no |
| Developer | `feature-developer.md` | yes |

## Review specialists

| Agent | File | Production code |
|-------|------|----------------|
| Reviewer | `code-reviewer.md` | no |
| A11y reviewer | `accessibility-reviewer.md` | no |
| Security reviewer | `security-reviewer.md` | no |
| Performance auditor | `performance-auditor.md` | no |
| Mockup reviewer | `mockup-reviewer.md` | no |

## Testing

| Agent | File | Production code |
|-------|------|----------------|
| QA | `qa-tester.md` | tests only |
| Unit planner | `unit-test-planner.md` | no |
| Unit generator | `unit-test-generator.md` | tests only |
| Unit healer | `unit-test-healer.md` | tests only |
| Playwright planner | `playwright-test-planner.md` | e2e plans only |
| Playwright generator | `playwright-test-generator.md` | e2e tests only |
| Playwright healer | `playwright-test-healer.md` | e2e fixes only |

## Documentation

| Agent | File | Production code |
|-------|------|----------------|
| Tech writer | `tech-writer.md` | docs only |
| OpenSpec author | `openspec-author.md` | `openspec/**` only (proposal/design/tasks/spec deltas; reads `app/**` for evidence) |

The folder is copied to `.claude/agents/` on `ai-rules init claude --preset next`.

## Model matrix (frontmatter `model`)

Default SoT — YAML `model` in each agent file. Optional `steps[].model` (`cheap` \| `standard` \| `strong`) overrides tier per step (see `task-router.md`, `tooling-and-review/agent-team-orchestrator.md`).

| Tier | Default frontmatter | Agents |
|------|---------------------|--------|
| **cheap** | `haiku` | `task-router`, `task-analyst`, `build-verifier`, `code-reviewer`, `tech-writer`, `codebase-analyzer` |
| **standard** | `inherit` or `sonnet` | `feature-developer`, `debugger`, `ci-investigator`, `api-contract-reviewer`, `accessibility-reviewer`, `qa-tester`, `unit-test-*`, `playwright-test-*`, `openspec-author` (`sonnet` where already pinned) |
| **strong** | `opus` | `solution-architect`, `migration-specialist`, `security-reviewer`, `performance-auditor`, `mockup-reviewer` |

**Notes**

- Claude Code aliases: `haiku` / `sonnet` / `opus` / `inherit` (full IDs also OK). Cheap agents pin `haiku`; an unknown value is substituted with the parent model, so the cheap tier is not delivered. Cursor keeps its own `fast` tier, which is not a Claude alias.
- Resolution order (Claude Code): per-invocation `model` → frontmatter `model` → env `CLAUDE_CODE_SUBAGENT_MODEL` → parent session.
- Never put `strong` on `build-verifier` / `tech-writer` / `task-router`.

## Orchestration

| Command | Purpose |
|---------|------------|
| `/task <desc>` | Router → dynamic pipeline → first agent |
| `/task-continue <slug>` | After human gate |

Rule: `tooling-and-review/agent-team-orchestrator.md`. Plan: `pipeline.json` in `.ai.local/team/tasks/<slug>/`.

## Pipeline routing

**Source of truth:** intent table, profiles (`full` / `standard` / `light`), and default steps — **`task-router.md`** only. Do not duplicate intent→pipeline tables in entry docs.

## Artifacts

Schema: `.ai.local/team/README.md`. Intents and profiles: `task-router.md` only.

## Plan contract

The analyst frames every task before decomposition: **goal frame** (goal, user value, success + result-evaluation criteria) → **requirements + AC-IDs** → **information-sufficiency** verdict → decomposition with `dependsOn[]` / DAG / epics-with-exit-criteria. `decomposition.md` is the plan graph; `pipeline.json` may add the optional, hook-ignored `epics[]`, `planRevision`, and `contextBudget` fields. Progress is checkpointed to `.memlog.md` and is resumable from `artifact-manifest.json`.

**Self-review & context hygiene (producer-side):** before its terminal receipt (per wave for multi-wave work) each producing agent self-reviews its output against the framed goal + `AC-`IDs — coverage, evidence, alignment/drift — and, on drift, **re-anchors** to the goal frame + `decomposition.md` and records the correction in `.memlog.md`. Ratchets down for `bounded`/`spike`.
