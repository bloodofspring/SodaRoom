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

L0 has no required files and does not use `brief.md`. Skip-analyst L1 (acceptance criteria and scope already specified) may omit `brief.md`. Any other L1 uses the files in the table. L2 and L3 keep the OpenSpec files in the table.

Never demote a task to keep the artifact small.

## Strict implementation rail

Default **off**. The flag is top-level `implementationRail` in `pipeline.json`. Omit the field, or set `"off"`. `"on"` is the only value that turns the rail on.

This flag does not change the selection order above. It does not change the `light` | `standard` | `full` profiles.

L0, docs-only, research, and preset-only tasks do not take the rail.

task-router sets `"implementationRail": "on"` only for a production app implementation task when the user or the task record asks for the strict implementation rail. The hook reads that field. It blocks the implementation handoff when the rail is on and a `[NEEDS CLARIFICATION]` line is open in `brief.md`, and it caps debug retries at two for that handoff only. When the rail is off or unset, those constraints are absent.
