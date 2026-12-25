# `.cursor/agents` (preset next)

Role-based subagents for the Cursor team pipeline.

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

Copied to `.cursor/agents/` on `ai-rules init cursor --preset next`.

## Frontmatter `readonly`

All pipeline agents — **`readonly: false`**. They need write access to `.ai.local/team/**` (`pipeline.json`, `brief.md`, `review.md`, `artifact-manifest.json`, …). Hooks own `status.json` and `metrics.json`.

The “do not touch production / `app/**`” constraint is set **in the prompt body**, not via the `readonly` flag. In Cursor `readonly: true` blocks *any* file edits (including team artifacts) — that breaks the pipeline for team agents.

## Model matrix (frontmatter `model`)

Default SoT — YAML `model` in each agent file. Optional `steps[].model` (`cheap` \| `standard` \| `strong`) overrides tier per pipeline step (see `task-router.md`, `agent-team-orchestrator.mdc`).

**Provider resolution.** In platforms that accept an explicit model (OpenCode subagent Task), the orchestrator resolves the tier through `.ai.local/team/model-tiers.json` → `tiers.<tier>` and passes that `providerID/modelID` (or `#variant`). The matrix below is the Cursor frontmatter default; the JSON map is the provider-specific override. A declared tier without a mapping is a start error (`model-tier-unmapped`), not a silent inherit.

| Tier | Default frontmatter | Agents |
|------|---------------------|--------|
| **cheap** | `fast` | `task-router`, `task-analyst`, `build-verifier`, `code-reviewer`, `tech-writer`, `codebase-analyzer` |
| **standard** | `inherit` | `feature-developer`, `debugger`, `ci-investigator`, `api-contract-reviewer`, `accessibility-reviewer`, `qa-tester`, `unit-test-*`, `playwright-test-*`, `openspec-author` |
| **strong** | `claude-opus-4-8[effort=high]` | `solution-architect`, `migration-specialist`, `security-reviewer`, `performance-auditor`, `mockup-reviewer` |

**Notes**

- `inherit` = parent chat model (usually stronger than `fast`).
- Strong pin uses Cursor bracket options (`[effort=high]`). If the ID is blocked by plan/admin, Cursor falls back to a compatible model.
- Alternate strong pin when Opus unavailable: `composer-2.5[fast=false]` (edit frontmatter locally).
- Never put `strong` on `build-verifier` / `tech-writer` / `task-router`.

## Orchestration

| Command | Purpose |
|---------|------------|
| `/task <desc>` | Router → dynamic pipeline → first agent |
| `/task-continue <slug>` | After human gate |

Rule: `agent-team-orchestrator.mdc`. Artifact schema: `.ai.local/team/README.md`. Intents and profiles: `task-router.md` only.

## Plan contract

The analyst frames every task before decomposition: **goal frame** (goal, user value, success + result-evaluation criteria) → **requirements + AC-IDs** → **information-sufficiency** verdict → decomposition with `dependsOn[]` / DAG / epics-with-exit-criteria. `decomposition.md` is the plan graph; `pipeline.json` may add the optional, hook-ignored `epics[]`, `planRevision`, and `contextBudget` fields. Progress is checkpointed to `.memlog.md` and is resumable from `artifact-manifest.json`.

**Self-review & context hygiene (producer-side):** before its terminal receipt (per wave for multi-wave work) each producing agent self-reviews its output against the framed goal + `AC-`IDs — coverage, evidence, alignment/drift — and, on drift, **re-anchors** to the goal frame + `decomposition.md` and records the correction in `.memlog.md`. Ratchets down for `bounded`/`spike`.
