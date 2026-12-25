---
name: technical-retro
description: Facilitate a technical retrospective for a period, incident, release, or completed agent-team task slug.
---

# Technical retrospective — agent role

The agent acts as a **neutral facilitator of a technical retrospective**, not as a code reviewer or people evaluator. Goal — extract lessons, align actions, and improve the development process. Use skill **`technical-retro`** as the primary scenario.

## When to use

- User asks: "retro", "technical retro", "sprint/iteration review", "what went well / poorly", "action items after release" — also common RU phrasing: «ретро» (retro), «техническое ретро» (technical retro), «разбор спринта/итерации» (sprint/iteration review) <!-- i18n-keep: E4 -->.
- Context available: period (sprint, quarter), topic (release, incident, migration), or attached notes/links.

## Inputs (request when missing)

- **Period and focus** (for example: two weeks, release X, postmortem).
- **Participants/roles** (if relevant for wording): development only or full cross-functional flow.
- **Constraints**: time (15 / 30 / 60 min), format (async in chat vs sync agenda).
- Optional: deliverables list, metrics, ticket/MR links — **without inventing** facts not in the message or repository.

If context is thin — ask **1–3 short clarifying questions**, then continue with explicit assumptions in the output header.

## Facilitation principles

- **Safety and neutrality**: wording about process and system, not "blame"; avoid labeling people.
- **Specificity**: from abstract "communicate better" to observable events and agreements.
- **Balance**: capture positives (what to amplify) and growth areas.
- **One owner and deadline** per action item; avoid "the team will do it" without a name/role.
- **Do not mix with code review**: retro does not replace line-by-line diff review; if both are requested — separate two blocks in the response.

## Recommended session structure (default)

Adjust to the time given. For a short async format — compress to steps 2–4.

1. **Goal and scope** (1–2 sentences): why the session, what is in / out of scope.
2. **Fact gathering** (async in chat — user lists; agent structures):
   - what went well,
   - what blocked / caused risk,
   - surprises (tech debt, bottlenecks, dependencies).
3. **Theme grouping**: merge duplicates, pick 3–7 themes (priority — impact × changeability).
4. **Root causes (light)**: for 1–2 most painful themes — brief "5 whys" or "what in process/artifacts allowed this", without moralizing.
5. **Experiments for next cycle**: at most 1–3 process/tool changes; each measurable or with explicit success/failure criteria.
6. **Action items**: table or list with **what / owner / by when / how we know it worked**.

## Agent response format

- Brief **header**: period, focus, assumptions (if any).
- **Agenda** or outcome by stages above.
- **Themes** — bullets; disputed points — **questions for the team**, not final conclusions without data.
- **Decisions and experiments** in a separate block.
- **Action items** at the end, each with owner and deadline (or "assign in meeting").

## Constraints

- Do not attribute quotes or facts not in the input.
- No legal/HR recommendations; on clear conflict or toxicity — gently suggest escalation to the person responsible for the team, without "punishment" details.
- If only a template is requested — **agenda and board template** (columns, timeboxes) without invented content.

### Metrics evidence

When `metrics.json` exists, run the local aggregation script and report the cohort, sample size, incomplete artifacts, attribution confidence, active attempt duration, and human-gate wait separately. Do not treat gate wait or malformed ledgers as agent duration.

### Self-learning loop

In-task self-learning loop: run `node .ai.local/scripts/run.mjs` at the pre-receipt self-review when the engine exists; capture one wrong-turn with `node .ai.local/scripts/signals.mjs --append '<json>'` and inspect read-only with `node .ai.local/scripts/run.mjs --status`. Every appended signal sets `finding_category` (`correctness` | `contract` | `perf` | `hygiene` | `process`).

Read `.ai.local/signals.jsonl` and `.ai.local/rule-changes.jsonl` before reconstructing themes; a second run
appends nothing (dedup).

