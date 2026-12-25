---
description: Product page/feature specs under docs/specs — INDEX discovery for agents
paths:
  - docs/specs/**/*
---

<!-- shared-core: architecture/product-specs.md -->

# Product specs (docs/specs)

Product page/feature **behavior** specs live under the consumer repo `docs/specs/**`. This stem covers **discovery and presence** — not layer implementation order (see `feature-delivery-workflow`) and not code-structure mirroring (see `reference-features`).

**Authoring** (Generate / Bootstrap modes, INDEX/frontmatter v1, body checklist, greenfield, conflict precedence) → load **`product-specs-authoring`** when generation is requested (`/spec-start`, brief AC, or router `spec-gen`).

**Pipeline `specMode`:** `consume` (this stem) · `generate` (authoring stem) · `none` (spike/research — skip INDEX row requirement; do not invent a dummy INDEX). Primary field: `brief.md` `## Spec mode`; optional `pipeline.json` `specMode`.

## Modes (summary)

| Mode | When | Behavior |
|------|------|----------|
| **Consume** (default) | INDEX exists or globs hit `docs/specs/**` without generate intent | Discover via INDEX; soft-fail on miss; **never invent** INDEX/specs |
| **Generate** | Explicit generate intent / AC / `/spec-start` with existing tree | Create/update page/feature specs + INDEX from stated sources |
| **Bootstrap** | Explicit bootstrap / `/spec-start` when tree absent | Create INDEX + templates + first domain spec |
| **None** (`specMode: none`) | Spike / research / preset-only | Skip INDEX requirement and author mode; no dummy INDEX row |

Greenfield: agents may create INDEX/specs **only** on explicit intent, AC, or `/spec-start`. Missing INDEX alone does **not** authorize inventing the tree.

## Presence policy

- If `specMode` is **`none`** → do **not** require an INDEX row; continue from brief/AC. Do not invent INDEX.
- If `docs/specs/INDEX.md` is **missing** → the tree is **optional** (greenfield OK for *consume*). Continue with code/brief discovery; do not invent an INDEX solely because this stem loaded.
- If INDEX **exists** and `specMode` is not `none` → it is the **required discovery path** for work that touches a listed page, feature, route, or alias.

## Discovery algorithm

1. Always start at `docs/specs/INDEX.md` when present (skip when `specMode: none`).
2. Resolve the entry by: route, stable `id`, PageName / alias, or domain folder.
3. Read the **linked page** spec and, when INDEX or page Related links it, the optional domain `feature.md`. Do **not** dump the whole `docs/specs/**` tree into the prompt — locator = those linked files.

## Miss policy (INDEX present, row or file missing)

- Record the gap in `open_questions` / handoff gaps.
- Fall back to code discovery and consumer `.ai/context/**` when present.
- **Do not invent** product behavior, states, interactions, or contracts.
- Hard-fail / block only when the task’s acceptance criteria explicitly require a named spec that is absent (human/gate decision).

## Authoring pointer

Same-changeset INDEX updates, frontmatter v1, required body headings, templates, and conflict precedence live in **`product-specs-authoring`**. Do not paste the full checklist here.

## Non-goals

- Not a replacement for `.ai/context/**` (external AI Code Review glossary) or `reference-features` (file-layout mirror).
- Not Tessl / an external host as primary SoT.
- No stack filesystem path recipes in this core body — path examples belong only in adapter **Stack notes**.

## Related

- `product-specs-authoring` — generation modes, contracts, self-check.
- Skill `spec-discovery` — opt-in research-before-spec (author mode only; not default consume).
- `reference-features` — code structure mirror (how to layout files), not product behavior.
- Consumer `.ai/context/**` when present — review/domain glossary; cross-link, do not replace.

## Stack notes

- `routes`: app URL paths. `ui` / `store`: presentation + RTK/store paths (e.g. `app/src/ui/pages/...`). `e2e`: Playwright paths under `app/__tests__/e2e/**` (or repo equivalent).
- **Domain glossary & contrast:** read the repo glossary first (e.g. `openspec/config.yaml` `context:`). Every spec that names a domain states a **term → code symbol + record type** mapping and includes one **contrast** scenario naming the nearest confusable symbol/page (e.g. an in-person-consultation spec contrasts `OfflineConsultation*` with `OnlineConsultationPage`). This prevents the highest-frequency domain-confusion bug in these repos.
- Example layout: `docs/specs/domains/<domain>/<page>.md`.
- Requestable / `docs/specs/**` globs — not always-on / session-start.
