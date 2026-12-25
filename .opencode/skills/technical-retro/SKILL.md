---
name: technical-retro
description: "Facilitates technical retrospectives for tasks, sprints, incidents, releases, and agent-team pipelines. Use when the user asks for retro, postmortem, process review, or action items after delivery."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.

# Technical Retro

## Inputs

Ask for missing period, focus, task slug, participants, or format constraints. If a slug is provided, read `.ai.local/team/tasks/<slug>/` artifacts and local git status/diff. Do not invent facts not present in artifacts or the user's message.

## Facilitation Principles

- Focus on process and system behavior, not blame.
- Separate facts, interpretations, and proposed actions.
- Balance what worked with what slowed delivery.
- Keep action items concrete, owned, and measurable.

## Default Structure

1. Goal and scope.
2. Timeline or factual observations.
3. What worked.
4. What hurt quality, speed, or confidence.
5. Root causes for the top one or two issues.
6. Experiments and action items.

## Agent Team Block

For `/task` pipelines, include router, analyst, developer, **build-verifier**, reviewer, QA/e2e, hooks, and rules.

## Wrong-turn taxonomy (optional)

When artifacts or the user mention agent mistakes, tag incidents:

| Kind | Signal |
|------|--------|
| `correction` | User pushback («no», «don't», «actually») |
| `retry` | Same tool/approach 2+ times before success |
| `waste` | Many searches before the right file |
| `reversal` | Edit then revert / delete |
| `dead-end` | Env/tool failure (missing binary, wrong path) |

Severity: **high** (explicit correction / large waste) · **med** · **low**. Confidence 0–100 — be honest; low-confidence items are optional.

## Preset feedback loop

Read structured evidence before proposing changes: `.ai.local/signals.jsonl` (wrong-turn signals grouped by
`signature` — the machine-enforced Rule of Three: ≥2 distinct tasks → edit a local rule / `conventions.md` gotcha,
≥3 → new rule) and `.ai.local/rule-changes.jsonl` (applied and **staged** mutations with `before` snapshots).
Reconstruct issues from these ledgers, not free text. Every appended signal sets `finding_category` (`correctness` | `contract` | `perf` | `hygiene` | `process`) so the signature ledger can turn a repeated `gate-changes-requested` into a rule instead of only counting it.

If the same issue appeared in **2+** tasks (or **3+** for packaging a new rule/skill — Rule of Three), add section
**Preset updates**:

- Proposed change to `.opencode/rules/`, `.opencode/agents/`, `.opencode/skills/`, or **`.ai.local/conventions.md`**
  (prefer conventions for project gotchas)
- One concrete snippet or file path
- Whether it belongs in always-on vs globs vs skill vs conventions (see `PRESET-CONTRIBUTION` → Building blocks)

**Human promote.** `staged` entries (new rules, `override: kill`, Decisions, compliance, high-severity) are the
human-promote set: move a `.ai.local/rules-library/<stem>.md` seed to `.ai.local/rules/` or approve a staged edit,
and record the promotion in `.ai.local/rule-changes.jsonl`.

Do not apply preset or conventions changes without user approval.

In-task self-learning loop: run `node .ai.local/scripts/run.mjs` at the pre-receipt self-review when the engine exists; capture one wrong-turn with `node .ai.local/scripts/signals.mjs --append '<json>'` and inspect read-only with `node .ai.local/scripts/run.mjs --status`.
