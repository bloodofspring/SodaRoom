---
name: spec-discovery
description: "Opt-in research-before-spec for task-analyst author mode. 11 named methods plus a mandatory claim ledger. Use when the user or AC asks discovery before generating docs/specs — not default /task consume."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.

# Spec discovery

Requestable — **not** always-on. Load **only** in **task-analyst author mode** when the user or AC asks research-before-spec (including `/spec-start` with that intent). Never default consume `/task`. Not a pipeline step.

Load **`product-specs`** (and **`product-specs-authoring`** after this skill if authoring follows). Do **not** invent product behavior. Do **not** create a second spec-file tree.

## Load policy

1. Pick a **subset** of methods that fit the task — not all 11 every time.
2. **`claim-ledger` is mandatory** whenever this skill runs.
3. Write chronological notes to `.ai.local/team/tasks/<slug>/.memlog.md` (append-only). Do **not** mutate `status.json` / `metrics.json`.
4. Discovery output lives in memlog + `brief.md` sections. Then hand off to skill **`spec-authoring`** (or stop if `specMode: none`).

Backend / MCP stacks: skip UI-only examples; prefer `analog-scan`, `code-archaeology`, `problem-define`, `assumption-audit`, `claim-ledger`.

## Methods

| Method | Produces | Skip when |
|--------|----------|-----------|
| **intake-capture** | Raw idea, origin, first unknowns → memlog + brief Research inputs | User prompt + AC already complete |
| **index-locator** | Related INDEX rows + linked spec paths + gaps | `specMode: none` or INDEX absent without consume intent |
| **code-archaeology** | Observed behavior labeled `inferred`/`draft` with path citations | Greenfield with no relevant code |
| **research-pack-scan** | Claims from `team/tasks/<slug>/research/**` or user-supplied paths | No research paths cited |
| **evidence-against** | Reasons the idea may fail | Internal spike with no product/external risk |
| **problem-define** | Who hurts, goals, non-goals, cost of inaction → brief | Brief Goal + Out of scope already exhaustive |
| **concept-shape** | 2–3 approach options + appetite (small/medium/large); no API design | `architecture.md` exists or one obvious path |
| **working-backwards-check** | Headline + 5 customer objections + verdict `forged` / `needs-heat` / `cracked` | Consume mode with approved specs |
| **assumption-audit** | Assumption register → brief Assumptions + `open_questions` | Never skip in author mode (keep lightweight) |
| **analog-scan** | 2–3 repo analogs via `reference-features` / code search | No plausible analog |
| **claim-ledger** | Markdown table `source → claim` for every product-behavior claim | **Never skip** when this skill is loaded |

## Claim ledger (required)

Block spec authoring until every product-behavior claim has a source:

```markdown
| Source | Claim |
|--------|-------|
| brief AC-3 | Checkout shows empty cart copy |
| code-archaeology inferred | Empty state uses an illustration |
```

Sources: AC / user / UI copy / labeled code inference / research path. Unsourced claims → `open_questions`.

## Memlog

Path: `.ai.local/team/tasks/<slug>/.memlog.md`. Chronological `## YYYY-MM-DD` headings. Optional tags: `decision`, `assumption`, `override`, `event`, `claim`.

## Forbidden

- 108-technique catalogs, HTML composers, party-mode, five `assess.*` slash commands, Python memlog runtime.
- Dummy INDEX rows when `specMode: none`.
- Dumping the whole `docs/specs/**` tree — locator is INDEX → linked page + optional `feature.md`.
