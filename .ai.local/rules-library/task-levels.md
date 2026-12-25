glob: always

## Body

# Task artifact levels (L0–L3)

When sizing a task before starting, acknowledge: `Using .ai.local: task-levels(, …)*`.

Every non-trivial task must live as a file artifact, never only in chat. Pick one level by size and impact; when unsure, pick the higher level.

## Levels

| Level | When | Where | Required files |
|---|---|---|---|
| **L0 — note** | 1 file, < 30 min, no plan needed | chat todos + `git diff` | none |
| **L1 — team task** | 2–10 files, one feature/fix with discrete steps | `.ai.local/team/tasks/<slug>/` | `pipeline.json` + `status.json` + `brief.md` + `decomposition.md` + `.memlog.md` (+ per-agent artifacts) |
| **L2 — change spec** | architecture / boundary change, compliance boundary touched, > 10 files, or multi-role review | `openspec/changes/<YYYY-MM-DD>-<slug>/` | `proposal.md` + `design.md` + `tasks.md` |
| **L3 — hybrid** | formal change that also needs an execution pipeline | L2 (contract) + L1 (execution), cross-referenced | all of L2 + L1 |

## Selection order (apply in order)

1. Touches PD / medical data / analytics / third-party scripts / SSR-cookie shape → **L2 minimum** (with a compliance block).
2. Changes the data flow or a module boundary → **L2**.
3. > 10 files or > 1 subsystem → **L2**.
4. Otherwise multi-step (planning + implementation + verification) → **L1**.
5. Otherwise → **L0**.

Never demote a task to keep the artifact small.
