---
name: task
description: "Route a natural-language task through the agent-team pipeline: task-router, pipeline.json, and the first planned specialist."
---

Route a natural-language task through the agent-team pipeline: task-router, pipeline.json, and the first planned specialist.

<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.

# Task — single entry point

Main command for submitting work in Claude Code. Parent agent = orchestrator (`rules/tooling-and-review/agent-team-orchestrator.md`). Intake — `rules/tooling-and-review/agent-team-intake.md`.

## Arguments

Everything after `/task` is the task description in natural language.

Examples:

- `/task Add date filter to Order History`
- `/task Order History crashes on empty list — fix it`
- `/task CI failed on type-check in PR`
- `/task Migrate HTTP client to fetch`
- `/task Check login form a11y`
- `/task Add unit tests for payments mapper`
- `/task Write changelog for filter release`
- `/task Review my changes in store/orders`
- `/task Write e2e for payment flow`
- `/task Review mockup https://figma.com/design/...`
- `/task Design UX flows for Order History` (no Figma)

## Algorithm

1. **Slug** — kebab-case from description (≤48 characters). Create `.ai.local/team/tasks/<slug>/` via Write / Edit; runtime/hook owns `status.json` — **do not** rely on Shell `mkdir` as the only way to create the directory. Also write the user's **verbatim** prompt to `.ai.local/team/tasks/<slug>/prompt.md` (write-if-absent; never overwrite on resume; not a manifest `artifacts[]` body). In the same step write `goal.md`: `Goal`, `User value`, `Success criteria`, `Non-goals`, and Derived from `prompt.md`. The goal is a formulated outcome, not a copy of the prompt (see **agent-artifact-contracts** § Goal artifact). Do **not** create the follow-up ledger `prompt-log.md` here; it is created on the first subsequent user-authored prompt (see **agent-artifact-contracts** § Prompt log).
2. **Router** — invoke subagent **task-router** with the task description and slug path.
3. **Plan** — show the user the table from `pipeline.json`: intent, steps, skipped, humanGates, and the `goal.md` fields.
4. **Intent retro** — if `intent === "retro"`, run `/technical-retro` and **stop**.
5. **Confirm plan** — **stop** and ask the user to confirm the plan and the `goal.md` fields before any specialist runs. Wait for explicit approval before invoking `steps[0]`. A change to the plan at this point is a named `planRevision` (see Plan contract), not a silent edit. Record the confirmation verbatim in `prompt-log.md`.
6. **Start** — after confirmation:
   - confirm `pipeline.json` and `active-task.json`;
   - **do not** write lifecycle fields in `status.json` / `metrics.json` yourself — orchestration runtime/hook owns them (see **agent-artifact-contracts**). If `status.json` is missing, only minimal bootstrap is allowed (`slug`, `intent`, `pipelineIndex: 0`, `currentAgent: steps[0]`, `state: in_progress`) — **do not** increment `pipelineIndex` manually;
   - invoke subagent for `pipeline.steps[0].agent` (slug, artifact paths, scope).
7. **After each agent** — wait for hook handoff / reconciliation terminal receipt → `status.state`; do not start the next step until `status.json` reflects handoff (or until hook returns `followup_message`).
8. **Human gate** — if there is a gate in `humanGates` after the current step (`after:<agent>`), **stop** after the agent finishes and ask for `/task-continue <slug>`.

## Plan contract

Intake runs the planning workflow before any implementation: **goal frame** (goal, user value, success + result-evaluation criteria) → **requirements + AC-IDs** → **information-sufficiency** verdict (`sufficient` | `insufficient`) → decompose with a **dependency graph** (`dependsOn[]`, DAG, critical path) and, for large flows, **epics / stages** with exit criteria. The plan is revisable: a **plan revision** is a named, recorded operation (`planRevision`), and progress is checkpointed to `.memlog.md` (with the optional `contextBudget` note) so a run can resume.

The producer closes each wave with a **pre-receipt self-review** — a `## Self-review` block in the owned artifact (goal/AC coverage, evidence, alignment/drift) — and names **context loss** vs **context excess/noise**; a detected drift triggers a **re-anchor**: re-read the goal frame + `decomposition.md`, repair, re-run the affected gate, and record append-only in `.memlog.md` (`event:` line, or `decision: replan rev N → N+1`). No new pipeline step; ratchets down for `bounded`/`spike`.

Before any specialist runs, `goal.md` is written and shown with the plan. When the pipeline reaches a terminal state, write `outcome.md` and roll up `review-ledger.md` (see **agent-artifact-contracts**). A `fair: yes` row appends one signal per distinct signature, then runs `node .ai.local/scripts/run.mjs` once. Preset-prose targets stay staged for `/technical-retro`.

## Do not

- Invoke developer before router and (if in pipeline) analyst/architect.
- Invoke `steps[0]` before the user confirms the plan.
- Hardcode role order — only `pipeline.json`.
- Skip human gate without explicit continue.

## If slug is taken

- `awaitingHumanGate` / `state: awaiting_approval` → offer artifact review or `/task-continue <slug>`.
- `in_progress` → ask: continue or new slug.


## Dialogue language

The always-on language rule already resolved the user-facing language on this turn (`.ai.local` `## Language` → prompt language → English; mixed → dominant). Record that tag in the `prompt.md` header (`language: <BCP-47>`) and reuse it for every user-facing message and `/task-continue`. This command records the tag. See `language-policy`.


## Metrics

Runtime/hook owns `metrics.json` and `status.json` attempt ledgers. Before the first invocation ensure `task_started` and one `activeAttempts[attemptId]` + `attempt_started` exist (router/runtime bootstrap — parent must not invent parallel indices). On `/task-continue`, run the installed chain hook `end_human_gate` action (or wrapper) so `human_gate_ended` lands before the next attempt. Do not calculate durations in agents.
