# Agent team artifacts

Shared `/task` runtime for Cursor, Claude, Mavis, and OpenCode. Seeded at **`.ai.local/team/`**. Overlay must not load this tree as rules.

`init` refreshes README + fixtures. It never overwrites `tasks/<slug>/`. `clean <tool>` never deletes `.ai.local/`.

## Layout

```
.ai.local/team/
  README.md
  active-task.json           # current slug pointer (runtime)
  fixtures/                  # pipeline profile examples
  tasks/<slug>/
    pipeline.json            # router-owned plan
    status.json              # hook-owned lifecycle
    metrics.json             # hook-owned append-only ledger
    artifact-manifest.json   # producer receipts
    prompt.md                # verbatim original ask + resolved `language: <BCP-47>` header (write-if-absent; write point = /task Slug bootstrap; path on the routing entry)
    prompt-log.md            # append-only ledger of subsequent user-authored prompts (orchestrator-written; created on first follow-up; path on the routing entry)
    brief.md, decomposition.md, implementation.md, review.md, …
    figma-contract.json      # frozen Figma node map + per-node spec (writer: mockup-reviewer)
    .memlog.md               # optional agent notes (hook does not parse)
```

Bootstrap a slug by **writing** `pipeline.json` (editor Write tool). Do not `mkdir -p` from a sandboxed Shell. The hook owns `status.json` / `metrics.json`; agents must not patch lifecycle fields.

## pipeline.json

```json
{
  "slug": "order-history-date-filter",
  "intent": "feature",
  "specMode": "consume",
  "profile": "standard",
  "routingDecision": {
    "complexity": "moderate",
    "riskFlags": ["cross-layer"],
    "routingReasons": [
      "The filter spans UI state and the API service, so implementation and validation stay separate steps.",
      "One human gate after decomposition; no architecture or security specialist is required."
    ],
    "estimatedWorkPackages": 1,
    "openDecisionCount": 0
  },
  "summary": "Add date filter to Order History",
  "steps": [
    { "agent": "task-analyst", "label": "Clarify and decompose" },
    { "agent": "feature-developer", "label": "Implement + unit tests", "scope": "unit-in-dev" },
    { "agent": "build-verifier", "label": "Validation gate" },
    { "agent": "code-reviewer", "label": "Code review" }
  ],
  "humanGates": ["after:task-analyst"],
  "autoChain": true,
  "skipped": []
}
```

| Field | Notes |
|-------|--------|
| `agent` | kebab-case, or an array when `parallel: true` |
| `scope` | e.g. `unit-in-dev`, `e2e-only` |
| `skipIf` | `debugger.fixed` \| `ci-investigator.resolved` |
| `model` | optional `cheap` \| `standard` \| `strong` |
| `specMode` | `consume` \| `generate` \| `none` — `brief.md` `## Spec mode` wins |

## status.json

Prefer `phase: executing`. States: `in_progress`, `completed`, `awaiting_approval` (`/task-continue`), `changes_requested`, `validation_failed`, `blocked` (graph mode still dispatches independent ready steps), `awaiting_artifact_receipt`.

## artifact-manifest.json — write protocol

The manifest is a **whole-file merge target**. Producers rewrite it, and every write refreshes `updatedAt`, so a fragment/replace edit of the JSON fails its match and aborts the receipt. Merge by entry `id` and rewrite the file:

```bash
node .ai.local/scripts/manifest.mjs upsert --slug <slug> --id <id> --producer <agent> \
  --outcome completed --paths brief.md,decomposition.md --acs AC-1 --tasks T1 --attempt <attemptId>
node .ai.local/scripts/manifest.mjs check --slug <slug>
```

- Absent file → `manifest.mjs init --slug <slug>` (the hook seeds the same skeleton).
- Never patch the JSON with a fragment/replace edit (`edit`, `str_replace`, `apply_patch`): a foreign parallel write or a refreshed `updatedAt` breaks the match, the produced artifact ends up without a receipt, and the step stalls in `awaiting_artifact_receipt`.
- Merge or parse error → re-read and merge again, at most twice, then report `blocked` with the error. Never leave the file truncated.
- Parallel wave → the writer holds `.manifest.lock` in the task directory, so concurrent producers serialize; a hand-written merge must take the same lock.
- Plan closure → tick (`- [ ]` → `- [x]`) every `tasks.md` row this receipt closes, in the same turn. An unticked row makes `openspec list` report stale progress and hides the exit criteria from the next agent.
- **Closeout:** run `manifest.mjs check --slug <slug>` before the terminal receipt. If the hook moved a producer body to `archive/<date>/` and the entry still points at the root, restore the root copy and repoint the entry; do not leave a deleted root file plus an untracked archive copy for the human commit.
- Schema and completion conventions: `agent-team/agent-artifact-contracts.md`.

## Commands

```bash
/task <description>
/task-continue <slug>
/technical-retro <slug>
```

After a human gate, close wait via the **installed** hook (do not hand-edit `pipelineIndex`):

```bash
printf '%s\n' '{"status":"completed","action":"end_human_gate","activateNext":true}' | bash .<tool>/hooks/chain-team-phases.sh
```

Use the hook path for the platform that installed the tree: `.cursor`, `.claude`, `.mavis`, `.opencode`, or `.zcode`.

## Plan graph & checkpoint (optional)

`decomposition.md` is a dependency graph: every task carries `dependsOn[]`; the artifact holds a DAG (critical path + parallelizable groups) and, for large flows, epics/stages with exit criteria (`## Epics / stages`); `## Plan revision` tracks replans (`rev: N`).

`pipeline.json` MAY carry these additive, **hook-ignored** fields (schema v1 ignores unknown fields; the hook never parses them): `epics[]` (staging + exit criteria), `planRevision` (current plan rev), `contextBudget` (budget / checkpoint note).

`pipeline.json` `steps[]` MAY also carry the optional **step graph**: `id`, `taskIds[]`, `dependsOn[]`, `writeScopes[]`. While no step declares `dependsOn`, the hook keeps the linear pass; any occurrence switches it to graph mode, where the hook computes the ready queue and dispatches each conflict-free wave (one turn, multiple Task calls). `writeScopes` is the declared write surface that proves conflict-freedom (see shared-core `agent-team/plan-graph.md` § Pipeline step graph / § Conflict model). The hook records satisfaction in `status.joinedSlots` and names the in-flight wave in `status.waveSteps` / `status.waveId`.

**Checkpoint / resume:** progress is checkpointed to `tasks/<slug>/.memlog.md` (`## <date>` + `event:` entries) and the `artifact-manifest.json` `implementation` entry (`authoritativePaths`). A resumed run reads both and continues at the first stage whose exit criteria are unmet.

**Self-review / re-anchor:** each producing agent records a `## Self-review` block in the artifact it owns (`brief.md` / `implementation.md` / `debug-report.md` / `validation-report.md` / `review.md`) and, on detected context loss / excess, a re-anchor line in `.memlog.md` — `event:` (no plan change) or `decision: replan rev N → N+1` (plan change). No hook/lifecycle field is added.

## Database projection

`team-db.mjs` projects this tree into `.ai.local/team/team.db` (SQLite, WAL). The files remain authoritative: the database is rebuildable and git-ignored (`team.db`, `team.db-wal`, `team.db-shm`, `team-db-errors.log`).

- Write points: the chain hook after its file writes, and `manifest.mjs` after a receipt. Both run one bounded 5 s child; a failure logs one line and never fails the file write.
- No agent writes lifecycle fields through the database. `status.json` / `metrics.json` stay hook-owned.
- `AI_RULES_TEAM_DB_DISABLE=1` stops every write point and `serve`; a runtime without `node:sqlite` stays file-only with exit 0.
- Inspect: `node .ai.local/scripts/team-db.mjs sync`, then `check`; `serve` opens the read-only dashboard at `http://127.0.0.1:4178`.
- Migrate or reconcile in one command: `node .ai.local/scripts/team-db.mjs migrate-tasks`
  creates the database when absent and writes only the delta.
- Never commit the database. Delete `team.db*` and run `sync` to rebuild.

## Contracts

- **Manifest field name:** receipts go in `artifacts[]`. Anything written under `entries` is ignored — the hook reads only `artifacts` and prints a dual-read warning naming the file. See `agent-team/agent-artifact-contracts.md` § Schema field name.
- **Evidence paths:** `authoritativePaths[]` is relative to the task directory (`brief.md`). A repo-root path (`.ai.local/team/tasks/<slug>/brief.md`) is rejected. Put anything outside the task directory — e.g. `openspec/changes/**` — in `evidencePaths[]`.
- Manifest schema: shared core `agent-team/agent-artifact-contracts.md`. Read it first; producers upsert only their IDs.
- Metrics: append-only allowlisted events — `agent-team/agent-task-metrics.md`. Aggregate: `node node_modules/@bonesofspring/ai-rules/scripts/aggregate-agent-task-metrics.mjs --team-root .ai.local/team`.
- Commit `.ai.local/team/` templates (and slugs if you want them in clones).
