# `.mavis/agents` (preset next)

Role-based subagents for the Mavis team pipeline (`mcode exec --file`).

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

Copied to `.mavis/agents/` on `ai-rules init mavis --preset next`.

## Mavis packaging (no YAML frontmatter)

Mavis agents ship as **plain Markdown** without Cursor-style YAML frontmatter (`name`, `readonly`, `model`). Adapter-map marks every agent `loadMode: manual`; attach with:

```bash
mcode exec --file .mavis/agents/<role>.md --output-format json
```

**Team artifacts:** agents write `.ai.local/team/**` deliverables (`pipeline.json`, `brief.md`, `review.md`, `artifact-manifest.json`, …). They must **not** mutate lifecycle fields in `status.json` or `metrics.json` — `bash .mavis/hooks/chain-team-phases.sh` owns those after each producer receipt.

Production-code restrictions live in each agent's **prompt body**, not in frontmatter flags.

## Model tiers (advisory)

Model routing is **prose-only** in this preset (no YAML `model` frontmatter). Optional `steps[].model` in `pipeline.json` (`cheap` | `standard` | `strong`) is advisory for `mcode` operators — see `task-router.md` and `agent-team-orchestrator.md`.

| Tier | Agents |
|------|--------|
| **cheap** | `task-router`, `task-analyst`, `build-verifier`, `code-reviewer`, `tech-writer`, `codebase-analyzer` |
| **standard** | `feature-developer`, `debugger`, `ci-investigator`, `api-contract-reviewer`, `accessibility-reviewer`, `qa-tester`, `unit-test-*`, `playwright-test-*`, `openspec-author` |
| **strong** | `solution-architect`, `migration-specialist`, `security-reviewer`, `performance-auditor`, `mockup-reviewer` |

## Orchestration

| Command | Purpose |
|---------|------------|
| `/task <desc>` | Router → dynamic pipeline → first agent |
| `/task-continue <slug>` | After human gate |

Rule: `agent-team-orchestrator.md`. Artifact schema: `.ai.local/team/README.md`. Intents and profiles: `task-router.md` only.

## Plan contract

The analyst frames every task before decomposition: **goal frame** (goal, user value, success + result-evaluation criteria) → **requirements + AC-IDs** → **information-sufficiency** verdict → decomposition with `dependsOn[]` / DAG / epics-with-exit-criteria. `decomposition.md` is the plan graph; `pipeline.json` may add the optional, hook-ignored `epics[]`, `planRevision`, and `contextBudget` fields. Progress is checkpointed to `.memlog.md` and is resumable from `artifact-manifest.json`.

**Self-review & context hygiene (producer-side):** before its terminal receipt (per wave for multi-wave work) each producing agent self-reviews its output against the framed goal + `AC-`IDs — coverage, evidence, alignment/drift — and, on drift, **re-anchors** to the goal frame + `decomposition.md` and records the correction in `.memlog.md`. Ratchets down for `bounded`/`spike`.
