---
description: Author/generate product specs (docs/specs) — modes, INDEX/frontmatter, checklist
paths:
  - docs/specs/**/*
---

<!-- shared-core: architecture/product-specs-authoring.md -->

# Product specs authoring

Load when **Generate** or **Bootstrap** is requested (`/spec-start`, router `spec-gen`, brief AC, or analyst author mode). Discovery-only work stays on **`product-specs`**.

**Optional prefix:** when the user or AC asks **research-before-spec**, load skill **`spec-discovery`** first (subset of methods; **claim-ledger** mandatory). Not the default `/task` consume path and not a new pipeline step.

## Modes

1. **Consume** — default; never invent INDEX/specs (see `product-specs`).
2. **Generate** — create/update page/feature specs + INDEX rows from brief AC, user intent, Figma, or code archaeology. Inventing *product* behavior is forbidden without a stated source (AC / user / UI copy / code-observed behavior labeled `status: draft` or `inferred`).
3. **Bootstrap** — create `INDEX.md` + `_templates/` copies + first domain spec under greenfield policy.

## Greenfield policy

Agents **may** create INDEX + first specs **only when** one of:

1. User runs `/spec-start` or explicitly asks to bootstrap `docs/specs`.
2. Brief/AC includes generation or bootstrap language.
3. Router detects `spec-gen` intent.

Otherwise: missing INDEX → optional tree; do **not** invent INDEX merely because discovery loaded.

## Conflict precedence

1. **Human gate** decision (approved brief/spec edits).
2. **Current task `brief.md` AC** — if AC contradicts an existing spec, analyst must reconcile (update spec as `draft` or revise AC) before developer; no silent contradiction.
3. **Approved `docs/specs/**`** — behavior SoT for feature-developer once gate passed.
4. **Code / `.ai/context`** — discovery evidence only; never override approved spec without gate.

Label inferred-from-code lines with `status: draft` until human promotes.

## INDEX.md contract (v1)

| Column | Required | Notes |
|--------|----------|-------|
| `id` | yes | Stable kebab/id matching frontmatter `id` |
| `type` | yes | `page` \| `feature` |
| `domain` | yes | Domain folder under `docs/specs/domains/<domain>/` |
| `title` | yes | Human label |
| `path` | yes | Repo-relative path to markdown file |
| `routes` | no | Summary; may duplicate frontmatter |
| `aliases` | no | Comma-separated PageName / deep-link aliases |
| `status` | no | `draft` \| `active` \| `deprecated` |

Layout: `docs/specs/domains/<domain>/<id>.md` (page) and optional `docs/specs/domains/<domain>/feature.md`. Adding/renaming/removing a linked file **must** update INDEX in the **same change set**.

## Frontmatter v1

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `id` | string | yes | Unique; matches INDEX |
| `type` | enum `page` \| `feature` | yes | Backend/MCP: prefer `feature` |
| `domain` | string | yes | |
| `routes` | string[] | yes (may be `[]`) | Web: URL paths; mobile: deep links/screens; backend: HTTP paths; mcp-ts: tool names |
| `ui` | string[] | yes (may be `[]`) | Component/screen refs; empty on backend/mcp |
| `store` | string[] | yes (may be `[]`) | Slice/module refs; empty when N/A |
| `api` | string[] | yes (may be `[]`) | Services/ports/tools |
| `aliases` | string[] | yes (may be `[]`) | |
| `e2e` | string[] | yes (may be `[]`) | Stack-appropriate test paths |
| `status` | enum | no | default `draft` on agent generate |
| `owners` | string[] | no | |
| `related` | string[] | no | Spec ids or paths |

Arrays are **always present** (empty allowed). Do not omit keys for N/A stacks.

## Body headings (minimum)

**`page` required:** Overview; Entry / actors; Primary flows; States (loading / empty / error / success as applicable — mark N/A explicitly); Acceptance criteria (links or bullets to brief AC / product source).

**`page` optional:** Analytics, Accessibility, Edge cases, Related specs.

**`feature` required:** Overview; Shared behavior / constraints; Related pages (links).

**`feature` optional:** Cross-cutting states, Analytics.

Compliant = valid frontmatter + all required headings present (non-empty prose or explicit `N/A`) + INDEX row with resolvable `path`.

## Templates & assets

**Package SoT:** `packages/ai-rules/presets/_shared/assets/docs-specs/` (`INDEX.md` stub, `_templates/page.md`, `_templates/feature.md`; `schemas/frontmatter-v1.schema.json` is a documentation artifact — the checker does not evaluate it).

**CLI `init`:** when consumer `docs/specs/` is **absent**, copy INDEX stub + `_templates/*` (idempotent; **never overwrite** existing INDEX). When the tree already exists, skip seed entirely.

**Skill fallback:** if consumer `_templates/` missing during author mode, copy from package/skill assets before authoring.

## Author roles

| Role | Responsibility |
|------|----------------|
| **task-analyst** | Primary author (Generate + Bootstrap); INDEX bootstrap; brief **Related specs** + **Spec gaps / generation requested**; loads this stem + skill `spec-authoring`; optional skill `spec-discovery` when research-before-spec |
| **tech-writer** | Post-delivery sync where present; never invent product behavior without AC/code source |
| **feature-developer** | Consumes approved specs as SoT; mechanical INDEX/frontmatter fixes only on renames |
| **mcp-ts** | No tech-writer — author + post-sync via **task-analyst** only |

## Self-check before handoff (soft block)

Block handoff via `open_questions` until fixed:

- [ ] Required frontmatter keys present; arrays always present (may be `[]`)
- [ ] Required body headings present (or explicit `N/A`)
- [ ] INDEX row added/updated with resolvable `path` in the **same change set**
- [ ] Sources cited; invented product behavior absent (or labeled `draft` / `inferred`)
- [ ] Conflict with brief AC reconciled or flagged

## Related

- `product-specs` — discovery / consume
- Skill `spec-authoring` — procedural checklist
- Skill `spec-discovery` — opt-in research-before-spec (not default)
- Optional consumer script `scripts/check-product-specs.sh` (ships in the npm package; WARN default; `--strict` FAIL). Bash checks INDEX links, required frontmatter keys, and body headings — it does **not** evaluate `frontmatter-v1.schema.json`

## Stack notes

- Author via skill `spec-authoring`; templates from package assets / consumer `docs/specs/_templates/`.
- **Glossary & contrast (mandatory):** before authoring, read the repo glossary (`openspec/config.yaml` `context:`, `.ai/context/**`, domain README). Each generated spec maps product terms to code symbols + record types and adds one **contrast** requirement/scenario against the nearest confusable symbol. Declare **compliance impact** (None | Affected) for any spec touching medical/personal data or analytics.
- Field semantics match discovery stem (`routes` = URL paths; `e2e` = Playwright).
- Requestable — not always-on / session-start.
