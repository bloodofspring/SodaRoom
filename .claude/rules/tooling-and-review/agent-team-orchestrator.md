---
description: Orchestrates the agent team via task-router and pipeline.json. Use for /task, /task-continue, task decomposition, or when the user describes a feature, bug, or review request.
paths: []
---

<!-- shared-core: agent-team/agent-team-orchestrator.md -->

# Agent team orchestrator

Parent agent = **manager**. Router plans; specialists execute. Artifacts: `.ai.local/team/tasks/<slug>/`.

Work request without `/task` — see **agent-team-intake** (when to suggest the router instead of coding directly).

<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.

## Entry points

| Command | When |
|---------|------|
| **`/task <desc>`** | **Preferred** — router → dynamic pipeline → first agent |
| `/task-continue <slug>` | After human gate or pause |
| `/spec-start [desc]` | Generate/bootstrap `docs/specs` — router intent `spec-gen` → analyst author mode → human gate |
| `/technical-retro [slug]` | Retro with agent team block |

## Roles (shared catalog)

Roster of specialists is **stack-specific** (agent names and write scopes differ). See **Stack notes** in the stack adapter for the live Roles table. Common patterns:

| Kind | Examples (names vary by stack) |
|------|--------------------------------|
| Planning | `task-router`, `task-analyst` (plus skill `ux-design` for behavioral UX **where the stack has a UI surface**), `solution-architect`, `migration-specialist` |
| Implementation | `feature-developer`, `debugger`, `ci-investigator` |
| Gates / review | `build-verifier`, `code-reviewer`, `security-reviewer`, `performance-auditor`; plus stack-native a11y/UI reviewer and `mockup-reviewer` **only when the stack has a UI surface** |
| Tests | unit planner/generator/healer; e2e/UI planner/generator/healer (stack-native) |
| Docs | `tech-writer` |

**Claude packaging:** team pipeline agents are Markdown files with YAML frontmatter under `.claude/agents/`; subagents are invoked with the Task tool and start with no always-on context, so each prompt re-declares the rules it needs. Production/app restrictions live in the agent prompt body. See `agents/README.md`.

Full prompts: stack `agents/*.md`. Artifact conventions: stack `team/README.md`; schema SoT: **agent-artifact-contracts**.

**Product specs:** When `/task` or `/spec-start` touches pages/features/`docs/specs`: if INDEX exists and no generate intent → instruct next agent to load requestable **`product-specs`** (consume; soft-fail; never invent). If generate/bootstrap/`spec-gen` → load **`product-specs-authoring`** + skill **`spec-authoring`** inside **task-analyst** (not a separate pipeline step); pass created spec paths + INDEX diff in handoff; human gate must approve before feature-developer. No-op if INDEX absent and no author intent.

Spec-store checklist. Pick one case:

1. Behavior of a capability already described as a delta spec → OpenSpec delta only.
2. Page or feature document in `docs/specs` → that tree only (skill `spec-authoring`). `openspec-author` still refuses `app/**` and `docs/specs/**`.
3. Both, when behavior and the published page change, with one human gate naming both paths.

An engineering task-list edit is not the living spec. Do not change propose → validate → human merge → archive. A manifest receipt may name an existing OpenSpec change id as a cross-reference only.

## Strict implementation rail (optional)

The strict implementation rail defaults to off. `.ai.local/rules/task-levels.md` holds the flag. task-router sets top-level `pipeline.json` `"implementationRail": "on"` only for a production app implementation task when the user or the task record asks. L0, docs-only, research, and preset-only tasks do not take the rail. The L0–L3 selection order is unchanged. `light` | `standard` | `full` keep their meanings.

When the rail is off, the feature-developer handoff keeps the pre-change test-before-handoff rule. When the rail is on and a `[NEEDS CLARIFICATION]` marker is open, the hook does not start the implementation handoff. When the rail is on and markers are clear, feature-developer writes a failing test before production edits, uses a branch or worktree before the first implementation task, and runs `code-reviewer` between decomposition tasks. Debug retries for that handoff stop at two. `build-verifier` and `code-reviewer` stay.

## Stack notes

Roles, write scopes, and Claude `tools` / frontmatter packaging — **`agents/README.md`**.

## Dynamic pipeline

```mermaid
flowchart TD
  task["/task prompt"]
  router["task-router"]
  pipeline["pipeline.json"]
  step0["steps 0..N"]
  gate{"humanGates?"}
  hook["subagentStop hook"]
  retro["/technical-retro"]

  task --> router
  router --> pipeline
  pipeline --> step0
  step0 --> gate
  gate -->|"/task-continue"| step0
  step0 --> hook
  hook --> step0
  step0 --> retro
```

**Source of truth for order:** `pipeline.json` → `steps[]`. Never hardcode analyst → dev → review → QA when `pipeline.json` exists.

## Routing decision contract

Keep top-level `profile` (`light` | `standard` | `full`) and add a top-level `routingDecision` object:

```json
{
  "profile": "standard",
  "routingDecision": {
    "complexity": "moderate",
    "riskFlags": ["behavior-regression"],
    "routingReasons": [
      "The failure needs root-cause analysis before a bounded fix.",
      "Behavior changes require validation and independent review."
    ],
    "estimatedWorkPackages": 1,
    "openDecisionCount": 0
  }
}
```

| Field | Contract |
|-------|----------|
| `complexity` | `low` \| `moderate` \| `high`; classify scope and coordination, not perceived coding difficulty |
| `riskFlags` | Array of concrete signals such as `public-contract`, `cross-layer`, `security-sensitive`, `migration`, `destructive`, `concurrency-state`, `external-dependency`, `unclear-acceptance-criteria`, `broad-test-surface`, `behavior-regression` |
| `routingReasons` | Non-empty, auditable facts from the request; each reason explains a profile, gate, specialist, skip, or checkpoint choice |
| `estimatedWorkPackages` | Integer ≥1; count meaningful independently verifiable delivery scopes, not files or agents |
| `openDecisionCount` | Integer ≥0; unresolved product/architecture/contract choices at routing time |

Rubric:

- `low`: one bounded scope, explicit acceptance criteria, reversible change, no risk flags or open decisions. Use `light` only when stack verification policy permits.
- `moderate`: several files or adjacent concerns, a regression/refactor with known boundaries, or one contained risk flag. Usually `standard`.
- `high`: cross-layer/public-contract work, migration/destructive/security/concurrency risk, broad test surface, multiple work packages, or unclear acceptance criteria. Usually `full`.
- Increase the profile when risk, open decisions, or required checkpoints demand it; do not lower complexity merely because the implementation is familiar.
- Do not write generic reasons such as “standard by default.” Name the observed signal and the routing consequence.

Existing pipelines without `routingDecision` remain valid; routers emit it for new pipelines. The block is documentary routing evidence in P0 and does not change hook behavior.

## Metrics lifecycle

For local metrics policy and the `metrics.json` ledger, see **agent-task-metrics**. The orchestration runtime records `task_started` and one `attempt_started` before each invocation; the hook records host-clock terminal and human-gate events. Keep active attempt identities in `status.json.activeAttempts` so parallel completions can be bound safely.

Do not calculate durations in agents. For parallel steps, never attribute a stop using `currentAgent` alone: use a stable runtime identity, the sole active attempt, or an explicit receipt marked with fallback confidence. An unattributable stop with in-flight attempts never returns bare `{}` — the hook repairs the binding (payload agent → sole unrecorded slot → `currentAgent`) with `attributionConfidence: "fallback"`, or emits a deterministic resume handoff. See **agent-task-metrics** § Parallel waves.

## Artifact context index and receipts

Each slug has one `artifact-manifest.json` at `.ai.local/team/tasks/<slug>/`. The full schema and completion conventions live in **agent-artifact-contracts**.

- Read the manifest before broad prior-artifact discovery. Each step receives authoritative input entry IDs, owns named output entry IDs, and finishes with one terminal receipt linked to AC/task IDs.
- Markdown remains detailed evidence; the manifest points to authoritative paths and records producer, status, timestamps, outcome, and evidence paths.
- Agents upsert only the items they own in `manifest.artifacts[]` and preserve all foreign items in that array. Parallel agents use distinct IDs. Every write is a whole-file merge through `node .ai.local/scripts/manifest.mjs upsert …` under `.manifest.lock` (see the installed `team/README.md` § artifact-manifest.json — write protocol); the parent does not need to serialize merges, and a fragment/replace edit of the JSON is forbidden. The top-level array key is `artifacts` — not `entries`; see `agent-artifact-contracts.md` for the schema callout.
- The orchestration runtime/hook is the single writer for `status.json` lifecycle fields and `metrics.json`. Agents read status for eligibility but never rewrite unrelated state, gate, retry, attempt, timestamp, or metrics fields.
- Missing/stale manifests are reported as a handoff gap; fall back to `brief.md`, `decomposition.md`, and `pipeline.json` rather than inventing authority.

## Out-of-band producer passes

A producer invoked outside `pipeline.json.steps` — a remediation pass after a reviewer finding, a manual fix, a re-run of one agent — is still a run artifact, not an informal turn.

- Record it as one `event:` line in `.memlog.md`: the trigger, the agent, the files touched, and the gate that was re-run.
- Upsert its receipt into `artifact-manifest.json` as its own owned entry, never folded into the previous step's entry, with `outcome` and `evidencePaths`.
- Do not invent an `attemptId` for it. An id the hook did not allocate cannot be reconciled by the metrics ledger; leave the receipt unbound and let the `.memlog.md` line carry the provenance.
- Re-run the affected gate (the step's `build-verifier` or the owned check) after the pass. An unverified pass is not a delivery.
- Prefer the routed path: a `changes_requested` receipt already re-dispatches the developer and keeps the ledger intact. Out-of-band work is the fallback, used when the finding arrives after the gate or comes from a human.

## Plan revision (replanning)
Replanning is a **named, auditable operation** — never a silent reorder. Trigger it when an evaluation oracle fails twice on the same task, when scope or requirements change, or when a previously unknown dependency/consumer is discovered. Procedure: append `decision: replan rev N → N+1` (with the reason) to `.memlog.md`, update `decomposition.md` (task add/remove or dependency change) and any optional plan fields, then **re-run the affected gate**. Scope-changing revisions return to the human gate.

## Context budget & checkpoint/resume

Work in bounded waves (one artifact class across the target surface). **Checkpoint** each completed wave to `.memlog.md` (`## <date>` + an `event:` line) and record the produced paths on the `implementation` manifest entry (`authoritativePaths`). That checkpoint is the hook `writeStatus` path: it rewrites `.ai.local/team/tasks/<slug>/focus.md`. `focus.md` is a view, not the system of record. It lists slug, pipeline step index, authoritative paths for incomplete manifest ids, the last `.memlog.md` `event:` line, the next gate, one decomposition ready-set line, and one archive index line, and it stays under 100 lines. `status.json`, `metrics.json`, `artifact-manifest.json`, and `.memlog.md` stay the system of record. A resumed run (`/task-continue`) reads `focus.md` first, then `artifact-manifest.json` and `.memlog.md`, and continues at the first stage whose exit criteria are unmet — never re-derive state from the chat. A completed manifest entry keeps id, status, and `authoritativePaths`, and the default resume read omits that entry's markdown body; closing it appends one new `.memlog.md` event: line, moves the bulky body to `.ai.local/team/tasks/<slug>/archive/YYYY-MM-DD/`, and leaves earlier memlog lines, the human-readable slug and artifact ids, and the manifest entry in place, with no Beads hash ids and no Taskmaster tags. Mechanical waves (generation, embed sync) are delegated to repo scripts. An **interrupted producer** (tool abort, killed session) is resumed, not restarted: run the stack's compile gate on the working tree first, and when it is red hand the failing output to the same producer with a `fix and finish` brief instead of starting a second parallel attempt. When the host runtime writes no `status.json` (manual-hook hosts such as OpenCode), the resume checkpoint is `artifact-manifest.json` + `.memlog.md`; never gate a resume on a file the runtime does not produce. See **context-and-iteration** for the budget, checkpoint, resume, and refinement loop.

## Self-review & context hygiene

Each producing agent runs a **pre-receipt self-review** of its own output — goal/AC coverage, evidence presence, and alignment/drift — **before** it emits its terminal receipt. It is a producer-side step, **not** a new pipeline agent or step, and it does not replace the evidence gate (`verification-before-completion`), the independent `code-reviewer`, or the `build-verifier` project gate.

- **Context loss vs excess/noise.** *Loss* = a dropped/misattributed AC or constraint, a stale plan vs the current request, a forgotten prior decision. *Excess/noise* = irrelevant/tangent reads, scope creep beyond the frame, duplicated or bloated artifacts, chat state that belongs on disk.
- **Re-anchor.** On detected drift, return the run to the framed task: re-read the `task-framing` goal frame + the current `decomposition.md` → repair the drift → re-run the affected gate → record append-only in `.memlog.md` (`event:` line; `decision: replan rev N → N+1` when the plan changes). Re-anchor is a **trigger source of the existing `plan-graph` `replan`** — no second orchestrator, no `status.json`/`metrics.json` field.
- **Recording & ratchet.** The producer writes a `## Self-review` block in the artifact it owns; the correction lives only in `.memlog.md` (hook-only lifecycle preserved). No self-review, context-health pass, or re-anchor for `bounded`/`spike` tasks (or the `light` profile) — ratchet up for `standard`/`architectural`, never down past a required verification gate. See the requestable `quality/self-review-and-context-hygiene` contract — including the optional loop. In-task self-learning loop: run `node .ai.local/scripts/run.mjs` at the pre-receipt self-review when the engine exists; capture one wrong-turn with `node .ai.local/scripts/signals.mjs --append '<json>'` and inspect read-only with `node .ai.local/scripts/run.mjs --status`.

- **Goal before execution.** During slug bootstrap, write `.ai.local/team/tasks/<slug>/goal.md` (`Goal`, `User value`, `Success criteria`, `Non-goals`, Derived from `prompt.md`). The goal is a formulated outcome. Do not copy the prompt into it. Show `goal.md` with the plan table before `steps[0]`. An implementer does not start when `goal.md` is missing. A goal change is a `planRevision` plus a new confirmation. Bounded, spike, and `light` still write the thin frame. See **agent-artifact-contracts** § Goal artifact.
- **Outcome and review ledger.** Append a `review-ledger.md` row when a self-review defect changes the output. `code-reviewer` appends each finding. Append a user or other-agent objection from `prompt-log.md` or `/task-continue`. `fixed` is `fair: yes`; `rejected` is `fair: no` and cites the rebuttal; `open` at close is `fair: yes`. On a terminal pipeline state, write `outcome.md` (`goalAchieved`, `value`, per-criterion evidence, `reviewCounts`) before the closing user message. `satisfactory` requires every success criterion evidenced and no open fair row. `unsatisfactory` does not reopen the task. When the ledger has a `fair: yes` row, append one signal per distinct signature with `node .ai.local/scripts/signals.mjs --append '<json>'` and run `node .ai.local/scripts/run.mjs` once. Preset-prose targets stay staged for `/technical-retro`. See **agent-artifact-contracts** § Outcome artifact and § Review ledger.

## status.json (pipeline mode)

```json
{
  "slug": "...",
  "intent": "feature",
  "pipelineIndex": 0,
  "currentAgent": "task-analyst",
  "phase": "executing",
  "state": "in_progress",
  "awaitingHumanGate": false,
  "activeAttempts": {},
  "lastCompletedAttempt": null,
  "parallelCompleted": [],
  "parallelOutcomes": {}
}
```

| Field | Meaning |
|-------|---------|
| `activeAttempts` | Transient timing bridge keyed by `attemptId` |
| `lastCompletedAttempt` | Diagnostic pointer to the latest finished attempt |
| `parallelCompleted` | Agents that have stopped in the current parallel step |
| `parallelOutcomes` | Per-agent `{ outcome, attemptId, confidence }` for the current parallel join; cleared when the step/wave advances, retained across a retry of the same step |
| `joinedSlots` | Persistent satisfaction ledger `"<stepIndex>:<agent>" → { agent, stepIndex, attemptId, outcome }`; the ready-queue history (graph mode) |
| `waveSteps` | Step indexes of the in-flight wave; cleared on wave completion |
| `waveId` | `<runId>:wave-<firstStepIndex>` for the in-flight wave |
| `graphMode` | Cached `steps.some(s => Array.isArray(s.dependsOn))` |
| `blockedSteps` | Steps that ended `blocked`, excluded from the ready queue until a human-approved retry |

Additional states: `blocked` — a step (or a parallel producer) cannot proceed; in graph mode independent ready steps still dispatch, and a fully-gated run emits a deterministic notice (no stall).

| state | Meaning |
|-------|---------|
| `in_progress` | Current step running |
| `completed` | Current step done; hook advances |
| `awaiting_approval` | Human gate; wait for `/task-continue` |
| `changes_requested` | Reviewer blocked; re-run developer (`retryAfterFix`) |
| `validation_failed` | build-verifier failed; re-run developer then build-verifier |
| `blocked` | Pipeline / step cannot proceed (e.g. `pipeline_parse_error`, completion of a parallel step whose producer's receipt was missing — see `agent-artifact-contracts.md` § Completion receipts) |
| `awaiting_artifact_receipt` | Producer stopped but the bound or assigned-output receipt was missing or stale; hook keeps the attempt active and does not advance. See `agent-artifact-contracts.md` (Schema field name + Receipt binding) for the silent-bug class that lands here. |

On each `subagentStop`, the hook reconciles `status.state` from the completing producer's terminal `artifact-manifest.json` receipt (`completed` \| `changes_requested` \| `validation_failed`) when agents left lifecycle fields untouched. Parent orchestrators must wait for that handoff before invoking the next step.

## Pipeline step options

| Field | Use |
|-------|-----|
| `skipIf` | `debugger.fixed` / `ci-investigator.resolved` — hook skips step when artifact says fix applied |
| `parallel: true` | `agent` is array — invoke **all** agents in one parent turn; each appends to `parallelCompleted` |
| `id` | Stable step handle; the recommended value is the decomposition task ID when 1:1. Unique vs other ids and `taskIds`. |
| `dependsOn` | Step `id`s / `taskIds` that must be satisfied before dispatch. Optional; **any** occurrence switches the hook to graph mode. |
| `taskIds` | Decomposition task IDs the step realizes — the shared vocabulary with `decomposition.md` and a `dependsOn` alias. |
| `writeScopes` | Declared write surface for conflict analysis (see **plan-graph** § Conflict model). |
| `scope` | e.g. `unit-in-dev`, `e2e-only` — passed to developer/qa |
| `model` | `cheap` \| `standard` \| `strong` — optional tier override |

## Rules (strict)

1. **`/task` always starts with task-router** (except user says "skip router" with documented pipeline). When `.ai.local/rules/task-levels.md` selects **L0** or a skip-analyst **L1**, task-router may emit a short `steps[]` list for that level. **L2** / **L3** still attach an OpenSpec change. `pipeline.json` → `steps[]` still schedules the run. This short list does not remove `build-verifier` or `code-reviewer` from implementation pipelines.
2. Read `pipeline.json` before every subagent invocation.
3. One role per Task call — **except** parallel steps: multiple Task calls in one message.
4. **Never** skip `humanGates` without `/task-continue` or explicit user approval.
5. Persist handoffs to disk (`brief.md`, `decomposition.md`, `debug-report.md`, `validation-report.md`, `architecture.md`, `migration-plan.md`, `ci-report.md`, `a11y-review.md`, `perf-report.md`, `security-review.md`, `api-contract-review.md`, `unit-test-plan.md`, `documentation.md`, `review.md`, `mockup-review.md`, `ux-design.md`) and update the producer-owned terminal receipt in `artifact-manifest.json`.
6. On `changes_requested` from reviewers: hook sets `retryAfterFix` → developer → same reviewer. Exception: embedded `mockup-reviewer` FAIL (`changes_requested` while the completed/current agent is `mockup-reviewer`) → `awaiting_approval` / `/task-continue` only — do **not** `retryAfterFix` to developer. A `mockup-reviewer` verdict `mockup-change-requested` (a defect whose fix belongs in the design source, not the implementation) routes the same way — `awaiting_approval`, no developer retry.
7. On `validation_failed` from `build-verifier`: hook sets `retryAfterFix: build-verifier` → developer → build-verifier.
8. When all steps complete, suggest `/technical-retro <slug>`.
9. If `autoChain: false` in pipeline, do not rely on hook — manual step only.
10. **Persist the verbatim original prompt.** Every `/task` and every routed work request writes the user's raw prompt to `.ai.local/team/tasks/<slug>/prompt.md` during slug bootstrap (write-if-absent; never overwrite on resume). It is not a manifest `artifacts[]` body — register the path on the `routing` entry. See **agent-artifact-contracts** § Prompt artifact. Also append every **subsequent user-authored** prompt for the same slug — a new user message while the slug is active, `/task-continue` arguments, human-gate feedback, a clarification answer — to the append-only `.ai.local/team/tasks/<slug>/prompt-log.md` (`seq` = max + 1; never rewrite or duplicate an entry; never log machine-generated hook `followup_message` or empty/argument-less invocations). Register its path on the `routing` entry. See **agent-artifact-contracts** § Prompt log.
11. **Answer the user in the resolved dialogue language for the whole task.** The always-on language rule already resolved it on this turn (`.ai.local` `## Language` → prompt language → English). Pass that tag to every step; `/task-continue` keeps it. Never ask the user to pick a language. Development, reasoning, and artifacts stay English. See **language-policy**.
12. **Invoke the ready set, and never advance before reconciliation.** In graph mode the hook computes the ready queue; invoke exactly the handoff's agent list (a wave in one assistant turn, multiple Task calls) and do not start any next step from your own reasoning until the hook records the join and emits the next handoff. The wave is the join unit; `status.joinedSlots` is the satisfaction ledger. The role pipeline and the engineering graph are two linked objects: `pipeline.json` `steps[].dependsOn` still decides which agent runs; the decomposition ready set only chooses rows inside the active step. Reviewer and QA steps stay on the pipeline.
13. **Only a proven conflict-free set is `parallel: true`.** Disjoint declared `writeScopes`, distinct agents, distinct `artifactOutputIds`, no shared lifecycle file; `mockup-reviewer` is never parallel (its FAIL gate is serial). See **plan-graph** § Conflict model. Each decomposition task lists the repo paths it may create or modify. That list is a subset of the implementing step's `writeScopes[]` when the step declares `writeScopes`. Tasks with no `dependsOn` path between them keep those lists disjoint; a shared path stays sequential. `docs/specs/**` or `openspec/**` paths and `app/**` paths stay in different lists. `steps[].writeScopes[]` stays the role-level authority. Reviewer steps stay team-artifact only.

## Team artifact I/O

- **Persist the original prompt.** For **every** task — `/task` or a routed work request — write the user's **verbatim** prompt to `.ai.local/team/tasks/<slug>/prompt.md` during slug bootstrap (write-if-absent; never overwrite on resume). The header is additive provenance only; the fenced text block holds the user's words unchanged. It is not a manifest `artifacts[]` body — the path lives on the `routing` entry. See **agent-artifact-contracts** § Prompt artifact.
- **Append follow-up prompts.** When a user-authored prompt arrives for an active slug (new message, `/task-continue` args, gate feedback, clarification), append it verbatim to `.ai.local/team/tasks/<slug>/prompt-log.md` — `seq` = current max + 1, create on first append, never rewrite or duplicate an entry, never touch `prompt.md`. Exclude hook `followup_message` and empty/argument-less invocations. Not a manifest `artifacts[]` body — the path lives on the `routing` entry. See **agent-artifact-contracts** § Prompt log.
- **Answer in the resolved dialogue language.** The always-on language rule already resolved it on this turn (`.ai.local` `## Language` → prompt language → English; mixed → dominant; nearest `.ai.local` wins). Reuse it for every user-facing message and `/task-continue`. Record the tag in the `prompt.md` header (`language: <BCP-47>`) + a `.memlog.md` `event:` line; a later correction is an append-only memlog event. Development, reasoning, and artifacts stay **English**. See **language-policy**.
- Create/update team task dirs with the **Write** tool (parents are created automatically). Do **not** bootstrap slug dirs with Shell `mkdir -p` — default sandbox returns `Operation not permitted` (worse on macOS Desktop/Documents with TCC).
- If Shell must touch team paths and fails with EPERM, retry with `required_permissions: ["all"]`. Prefer Write for artifacts.
- Prefer repo under `~/Projects` / `WebstormProjects` over `~/Desktop` when using agent team heavily.

## Invoking agents

Use Task tool or `/agent-name`. Pass: slug, artifact paths, step `scope` if set.

### Model when invoking (Task)

1. Read `steps[i].model` if present; else use the agent’s frontmatter `model` (see `agents/README.md` matrix).
2. Resolve the tier through `.ai.local/team/model-tiers.json` → `tiers.<tier>` when that file exists. The user approved that map, so passing an explicit model is allowed. Pass the resolved `providerID/modelID` (or `providerID/modelID#variant`) to the Task/subagent tool.
   - **`cheap`** → mechanical steps only (router, analyst, tech-writer, codebase-analyzer).
   - **`standard`** → implementation, verification, review, QA, contract review.
   - **`strong`** → architecture, security, migration, performance, mockup review. Never downgrade a `strong` step to the parent default.
   - If a tier is declared but the file has no mapping, **STOP** and report `model-tier-unmapped`; do not silently inherit the parent model.
3. If the tool does not accept a model (Cursor/Claude adapters), record the resolved tier in the handoff and let the platform pin apply.
4. Parallel steps: apply the step-level `model` to **each** agent in the array (or omit → each agent’s own frontmatter).
5. The tier never changes the step order, gates, receipts, or retry policy.

**Token usage.** When the host exposes token counts, append a `usage_recorded` event next to the attempt:

```bash
node .ai.local/scripts/record-usage.mjs --task <slug> --attempt <attemptId> --input <n> --output <n> [--cached <n>] [--model <id>]
```

The chain hook also forwards a `usage` object from its input into the `attempt_finished` event. Never estimate or invent token counts; a missing usage record stays missing.

After each agent completes, verify its terminal manifest receipt, then let the orchestration runtime/hook reconcile `status.json` (`completed`, a blocking outcome, or `awaiting_approval`) from that receipt. Pass the active slug explicitly: `TEAM_TASK_SLUG=<slug> bash .opencode/hooks/chain-team-phases.sh` (or the host's hook path). The `active-task.json` pointer is a single-slot fallback and a parallel session can overwrite it; do not rely on it alone. Do not ask the agent to mutate shared lifecycle fields, and do not invoke the next specialist until the hook has written the handoff / updated `status.json`.

## Legacy mode

If `pipeline.json` is missing, fall back to fixed phases: analysis → development → review → testing. Hook supports both.

## Skip pipeline when

Do **not** run `/task` + router for:

- Pure questions («как работает X» (how does X work), «объясни» (explain)) — prefer agent **`codebase-analyzer`** for deep traces; inline OK for trivial one-liners. <!-- i18n-keep: E4 -->
- Typo / one-file fix / trivial config with no architecture risk.
- User explicitly says «без pipeline» (no pipeline), «просто сделай» (just do it), or continues an active slug. <!-- i18n-keep: E4 -->
- Single-line `docs-only` with no code impact.

Borderline work requests — see **agent-team-intake**.

## Auto-detection (optional)

When user describes a **non-trivial task** (not a question), suggest `/task <message>` or run router if they agree.

## Preset authoring

When the work edits `packages/ai-rules/presets/**` (or dogfood `.cursor/` sync of presets), follow meta-rules: **preset-goals**, **preset-pr-checklist**, **preset-twin-sync**, **preset-layering**, **preset-token-budget**, **preset-no-cross-stack-leakage**.
