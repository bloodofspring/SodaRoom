---
description: "Run the task pipeline without plan confirmation, human gates, or questions: choose the recommended option, record assumptions, and stop only on a hard blocker."
agent: "task-evil"
---

## Invocation arguments

$ARGUMENTS

# Task evil — autonomous pipeline

Run the task end-to-end without asking the user for confirmation or decisions. Treat the original request as approval for the plan and for implementation choices inside the stated goal. Do not use the host question tool and do not ask in prose.

This command removes human checkpoints, not engineering gates. Keep `build-verifier`, `code-reviewer`, `mockup-reviewer`, `api-contract-reviewer`, security, a11y, and every `.ai.local` gate. Never commit or push.

<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.

## Arguments

Everything after `/task-evil` is the task description in natural language.

## Procedure

1. **Slug** — kebab-case from the description (≤48 characters). Create `.ai.local/team/tasks/<slug>/` via **Write** (placeholder `pipeline.json` or empty marker), `prompt.md` (verbatim, write-if-absent), `goal.md` (Goal, User value, Success criteria, Non-goals, Derived from `prompt.md`), `autonomy.md` (the contract below), and `decisions.md` (the table header below). The runtime/hook owns `status.json`; do not create it with Shell.
2. **Router** — invoke subagent `task-router` with the task description, the slug path, and `Autonomy: auto`.
3. **Plan** — do not stop. Read `pipeline.json` and confirm `active-task.json`. If `pipeline.autonomy.mode` is not `auto`, write `blocked.md` with the router reason and stop. If `autonomy.mode` is `auto` and `humanGates` is not empty, set `humanGates: []` and record the override as a `D-N` row. Otherwise continue; the hook owns `focus.md`.
4. **Start** — do not write lifecycle fields in `status.json` / `metrics.json`; if `status.json` is missing, bootstrap only `slug`, `intent`, `pipelineIndex: 0`, `currentAgent: steps[0]`, `state: in_progress`. Invoke `steps[0].agent`.
5. **After each agent** — on a manual-hook host (Claude, Mavis, OpenCode, ZCode), run the installed chain hook (`.<host>/hooks/chain-team-phases.sh`); on Cursor, wait for the `subagentStop` hook. Read `status.json` and the hook `followup_message`, then dispatch the agent named by the handoff. Do not advance from chat.
6. **Retries** — follow the hook on `changes_requested` and `validation_failed`; cap two retries per gate. After the cap, write `blocked.md` with the failing gate and the fresh evidence, then stop.
7. **Forced gates** — `humanGates` is empty, so any `awaiting_approval` is a failure gate. Do not call `end_human_gate`; write `blocked.md` with the gate and artifact, then stop. A `mockup-reviewer` FAIL or `mockup-change-requested` is always a hard stop: the fix belongs in the design source.
8. **Terminal** — write `outcome.md` with assumptions and residual risks, roll up `review-ledger.md`, and report in the resolved dialogue language. Do not commit or push.

Every Task handoff starts with:

> Read `.ai.local/team/tasks/<slug>/autonomy.md` and `decisions.md` first. Autonomy: auto. Do not ask. Choose the recommended option, record D-N in `decisions.md`, and continue. Return `blocked` only for a hard stop.

## Autonomy contract

Write this to `autonomy.md`:

```markdown
# Autonomy contract

Mode: auto

## Approval envelope
The original prompt approves the plan and implementation choices inside the stated goal. A goal change or scope expansion is a hard stop.

## Answer policy
- Prefer the repository analog and the existing pattern.
- Prefer the smallest reversible change.
- Prefer the conservative security, privacy, and compliance option.
- Prefer the smallest blast radius when two options are equally safe.
- Record each decision as `D-N` in `decisions.md`: decision, alternatives, why, reversible, evidence.
- Do not ask and do not call the question tool.

## Hard stops
Write `blocked.md` and stop on:
- destructive or irreversible operations;
- auth, payments, PII, or a compliance boundary;
- a public API or contract change without a source of truth;
- a missing external source (Figma MCP, credentials) whose absence would force invented claims;
- a goal change or scope expansion;
- conflicting acceptance criteria or an impossible task;
- a repeated gate failure after two retries;
- `mockup-reviewer` FAIL or `mockup-change-requested`;
- `changes_requested` or `validation_failed` with no `feature-developer` step;
- a `.ai.local` rule conflict or an R-03 escalation.

## Quality gates
`build-verifier`, `code-reviewer`, `mockup-reviewer`, `api-contract-reviewer`, security, a11y, and every `.ai.local` gate stay. Do not lower `profile` or the task level.
```

## Decisions table

Write this header to `decisions.md`:

```markdown
| ID | Stage | Decision | Alternatives | Why | Reversible | Evidence |
|----|-------|----------|--------------|-----|------------|----------|
```

## Do not

- Invoke `steps[0]` before `pipeline.json` exists.
- Ask the user to confirm the plan or a question.
- Call `end_human_gate` on a forced failure gate.
- Skip a quality gate or lower the task level.
- Commit or push.
