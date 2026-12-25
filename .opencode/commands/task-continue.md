---
description: "Continue an agent-team task after a human gate, pause, or review changes request using pipeline.json and status.json."
---

## Invocation arguments

$ARGUMENTS

# Task continue — after human gate or pause

Resume the pipeline from `pipeline.json`.

## Arguments

`<slug>` — task identifier.

## Preconditions

1. Read `.ai.local/team/tasks/<slug>/pipeline.json` and `status.json`.
2. Continue if:
   - `awaitingHumanGate: true` or `state: awaiting_approval`, **or**
   - `state: changes_requested` (after review), **or**
   - the task was interrupted and must resume from `pipelineIndex`.

## Algorithm

1. Write `.ai.local/team/active-task.json` → `{ "slug": "<slug>" }`.
2. **Human gate resume** (`awaitingHumanGate` / `awaiting_approval`):
   1. **Do not** manually increment `pipelineIndex` or invent `currentAgent` first.
   2. Close the gate + activate the next attempt via the **installed** hook (single authority for ledger + status):

```bash
printf '%s\n' '{"status":"completed","action":"end_human_gate","activateNext":true}' | bash .opencode/hooks/chain-team-phases.sh
```

   3. Re-read `status.json` (and the hook `followup_message`).
   4. Invoke the subagent named in `status.currentAgent` / followup — do **not** advance the pipeline a second time.
3. **Review `changes_requested`** (not a human gate): if `currentAgent` is **`mockup-reviewer`**, this is the FAIL-only mockup gate — do **not** retry `feature-developer`. Read `mockup-review.md` and resume via the human-gate path (`end_human_gate` / `activateNext`). Otherwise: set `currentAgent` to `feature-developer` (same index / find developer in steps), `state: in_progress`, then invoke developer. Do **not** call `end_human_gate` unless `activeHumanGateEventId` is set.
4. **`blocked` + `currentAgent: mockup-reviewer`** (`BLOCKED_MCP`): skip-forward via the same `end_human_gate`/`activateNext` path (explicit «proceed without MCP»). Do not invent DS claims.
5. **Other resume**: restore `pipelineIndex` / `currentAgent` from status and invoke that agent.
6. After the invoked agent completes, `chain-team-phases.sh` on `subagentStop` continues the chain when `autoChain: true`.

## Checkpoint & resume

Resume from the on-disk checkpoint, not from chat: read `.ai.local/team/tasks/<slug>/focus.md` first (a view, not the system of record), then `artifact-manifest.json` (authoritative paths per producer) and `.memlog.md` (`## <date>` + `event:` entries), skip completed waves, and continue at the first stage whose exit criteria are unmet. Record produced paths on the `implementation` manifest entry as you go. Do **not** overwrite or duplicate `.ai.local/team/tasks/<slug>/prompt.md` — it records the original ask (write-if-absent). Append the `/task-continue` arguments (when present) and any gate feedback verbatim to `.ai.local/team/tasks/<slug>/prompt-log.md` (`seq` = max + 1; skip when the invocation carries no new user words).

Plan revision during execution is a named, auditable operation: an evaluation oracle failing twice, a scope/requirement change, or a newly discovered dependency triggers `decision: replan rev N → N+1` in `.memlog.md`, an edit to `decomposition.md` (+ optional `planRevision`), and a **re-run of the affected gate**.

A producer-side **re-anchor** (detected context loss / excess against the framed goal) is recorded append-only in `.memlog.md` (`event:` line, or `decision: replan rev N → N+1` when the plan changes); resume reads that line with the checkpoint and does not re-derive the correction from chat.

## Self-learning loop (optional)

The chain hook runs the loop after every producer receipt; with the hook disabled or no auto-chain, run it yourself:

In-task self-learning loop: run `node .ai.local/scripts/run.mjs` at the pre-receipt self-review when the engine exists; capture one wrong-turn with `node .ai.local/scripts/signals.mjs --append '<json>'` and inspect read-only with `node .ai.local/scripts/run.mjs --status`.

Never pass `--strict` from this path — it exits 1 when capture is broken and would fail a healthy resume. The
store deduplicates, so a second run appends nothing.

## Artifacts for handoff

| Agent | Read |
|-------|------|
| feature-developer | brief.md (incl. **Related specs**), decomposition.md, ux-design.md (if present), mockup-review.md (if present), validation-report.md (if retry), review.md (if retry), architecture.md; if `docs/specs/INDEX.md` exists → load **`product-specs`** |
| build-verifier | git diff, decomposition.md |
| code-reviewer | brief.md, validation-report.md, git diff |
| mockup-reviewer | mockup-review.md |
| qa-tester | brief.md, decomposition.md, scope from pipeline step |

## Product specs (docs/specs)

When the next agent is **feature-developer** (or other implementer): if `docs/specs/INDEX.md` exists or brief lists approved specs, instruct them to load **`product-specs`** and honor **Related specs** / approved generated specs as behavior SoT. Soft-fail on miss; never invent product behavior.

If analyst ran **author mode**, confirm human approved drafts before developer. Pass spec paths + INDEX diff in the handoff. No-op if INDEX is absent and no approved specs.

