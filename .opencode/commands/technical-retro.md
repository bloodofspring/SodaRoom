---
description: "Facilitate a technical retrospective for a period, incident, release, or completed agent-team task slug."
---

## Invocation arguments

$ARGUMENTS

# Technical retrospective

The agent acts as a **neutral facilitator of a technical retrospective**, not as a code reviewer or people evaluator. Use skill **`technical-retro`** as the primary scenario.

## When to use

- User asks: "retro", "technical retro", "sprint/iteration review", "action items after release" — also common RU phrasing: «ретро» (retro), «техническое ретро» (technical retro), «разбор спринта/итерации» (sprint/iteration review) <!-- i18n-keep: E4 -->.
- After completing the agent-team pipeline.
- Context available: period, topic (release, incident), task slug, notes.

## Inputs (gather; do not invent)

Request when missing:

- **Period and focus**.
- **Task slug** (if retro is about agent-team work).
- **Participants/roles** (if relevant).
- **Constraints**: time, format (async vs sync).

### Agent-team artifacts (if slug present)

Read from the repository:

- `.ai.local/team/tasks/<slug>/pipeline.json`
- `.ai.local/team/tasks/<slug>/brief.md`
- `.ai.local/team/tasks/<slug>/decomposition.md`
- `.ai.local/team/tasks/<slug>/status.json`
- Git diff / `git status` for changed files

Do not attribute facts not present in artifacts, diff, or the user's message.

## Facilitation principles

- **Safety**: process and system, not "blame".
- **Specificity**: from abstractions to observable events.
- **Balance**: positives and growth areas.
- **Action items**: owner and deadline for each.
- **Do not mix with code review** — separate blocks if both were requested.

## Default session structure

1. **Goal and scope**.
2. **Fact gathering**: went well / blocked / surprises.
3. **Theme grouping** (3–7).
4. **Root causes** for 1–2 painful themes.
5. **Experiments** (1–3 process changes).
6. **Action items**: what / owner / by when / success criteria.

## "Agent work" block (required when slug present)

If retro is tied to an agent-team pipeline:

| Question | What to capture |
|--------|-----------------|
| Router | Intent error, extra/missing pipeline steps |
| Analyst | Assumption errors, missed AC, extra/missing tasks |
| Decomposition | Incomplete layer coverage, wrong order, blocked dependencies |
| Developer | Scope creep, missed rules, lint/type gaps |
| Reviewer | Missed defects, false positives, checklist quality |
| QA | AC test coverage, flakiness, e2e plan gaps |

**Action items** in this block — improve **prompts, subagents, and rules** (not only code).

## Response format

- Header: period, focus, slug (if any), assumptions.
- Agenda by stage.
- **"Agent work"** block (if applicable).
- Themes — bullets; disputed points — **questions for the team**.
- **Action items** at the end.

## Constraints

- Do not attribute quotes or facts without input.
- No HR recommendations.
- If only a template is requested — **agenda template** without invented content.

### Metrics evidence

When `metrics.json` exists, run the local aggregation script and report the cohort, sample size, incomplete artifacts, attribution confidence, active attempt duration, and human-gate wait separately. Do not treat gate wait or malformed ledgers as agent duration.

### Self-learning loop

In-task self-learning loop: run `node .ai.local/scripts/run.mjs` at the pre-receipt self-review when the engine exists; capture one wrong-turn with `node .ai.local/scripts/signals.mjs --append '<json>'` and inspect read-only with `node .ai.local/scripts/run.mjs --status`. Every appended signal sets `finding_category` (`correctness` | `contract` | `perf` | `hygiene` | `process`).

Read `.ai.local/signals.jsonl` and `.ai.local/rule-changes.jsonl` before reconstructing themes; a second run
appends nothing (dedup).

