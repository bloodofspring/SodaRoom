---
description: Agent role for running a technical retrospective (retro) for a team / sprint. On-demand — prefer the /technical-retro slash command.
paths: []
---

<!-- shared-core: review/technical-retro.md -->

# Technical retro — rule alias

Full scenario (including the **“Agent work”** block for a slug from team tasks) lives in the slash command:

**`commands/technical-retro.md`** → `/technical-retro`

When a task has `metrics.json`, use the local aggregation script and state the cohort, sample size, incomplete artifacts, attribution confidence, active attempt duration, and human-gate wait separately. Do not score malformed artifacts or gate wait as agent work.

**Findings carry a category.** When a retro appends a signal it sets `finding_category` to one of `correctness` (wrong result, missed transition, bad math), `contract` (shape, route, param, enum drift), `perf` (budget, cost, unmeasured claim), `hygiene` (paths, dead code, artifacts), or `process` (sizing, ordering, gate choreography). Without the category, repeated `gate-changes-requested` rows cannot be turned into a rule: the signature only says that a gate rejected something. Gate-derived signals default to `process`; a retro that classifies a finding appends its own categorized row instead of rewriting the gate row.

Use this rule only if the command is unavailable. Do not duplicate the command contents in the response — follow the command file and skill `technical-retro`.
