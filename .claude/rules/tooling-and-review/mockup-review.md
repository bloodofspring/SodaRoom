---
description: Figma mockup review checklist (DS, coverage, viewports). On-demand — load via mockup-reviewer / skill mockup-review.
paths: []
---

<!-- shared-core: review/mockup-review.md -->

# Mockup review checklist

On-demand reviewer checklist for Figma mockups. **Procedure:** skill `mockup-review`. **Agent:** `mockup-reviewer`. Do not inline this checklist into the agent prompt.

Stack-agnostic: no app-source globs, Playwright, or `xcodebuild`. Breakpoint **examples** live in adapter **Stack notes** only — do not FAIL on exact pixels.

## When to load

- Pipeline step `mockup-reviewer` (standalone intent `mockup-review` or embedded after analyst)
- Prompt or `brief.md` contains a `figma.com` URL on a UI-capable stack
- User asks to review a mockup / Figma file (not a code MR)

## Inputs

1. Task `artifact-manifest.json`, then prompt Figma URL(s); `brief.md` / `decomposition.md` when present
2. Skill `mockup-review` + this rule
3. If plugin skills `figma-use` / `figma-design-to-code` are installed: **reference** them for URL parse and MCP invocation only — do not copy their bodies; do not run design-to-code

## MCP-first

Required when MCP is up: `get_metadata`, `get_design_context`, `search_design_system`, `get_variable_defs`, `get_screenshot`. Optional: `get_libraries`, `get_code_connect_map`.

**Forbidden:** `use_figma`, `create_new_file`, `generate_*`, `weave_*`, `upload_assets`, `send_code_connect_mappings`. FigJam URL → `BLOCKED_MCP` / out of scope (do not call `get_figjam` unless the URL is a FigJam board — then still `BLOCKED_MCP`).

Cite `fileKey` + node IDs. Screenshots are supporting evidence, not a second reviewer. No screenshot-only path.

**Node caps:** ≤12 screen-level frames; `get_metadata` depth ≤3 named-frame levels; ≤3 screenshots (prefer one per small/medium/large). `search_design_system` once; `get_variable_defs` once per file. No node-id on URL: pick top-level frames matching the feature name; if still unbounded → `BLOCKED_MCP` (or `PASS_WITH_NOTES` only if MCP returned a tiny file) — do not dump the whole file.

**Degradation:** MCP unavailable or OAuth fail → verdict `BLOCKED_MCP`. Do **not** invent DS compliance claims.

## Review dimensions

### DS components

When an attached library is detectable (`search_design_system` / `get_metadata`): list **library component instances vs custom frames** with file/node references. Flag substitutions where a DS equivalent exists.

- Critical DS reimplementation (custom frame where an attached-library component exists) → **FAIL**
- One-off frame, no DS equivalent; mixed/unpublished library → WARN or notes (`PASS_WITH_NOTES`)
- No attached library detectable → notes only; do not invent DS claims (`PASS_WITH_NOTES`)

Confidence: `high` (MCP library match) / `low` (unpublished or mixed) — prefer `PASS_WITH_NOTES` over FAIL when confidence is low.

### Tokens

When variables/styles are available (`get_variable_defs`, style metadata): flag fills, strokes, spacing, or typography that use raw values instead of bound variables/styles.

- Isolated unbound values → **WARN** (`PASS_WITH_NOTES`)
- Wholesale token ignore on a library-attached file (systemic; treat as critical DS) → **FAIL**

### Quality

Cover at minimum, each item PASS / WARN / FAIL eligible:

- Layer/frame naming hygiene
- Auto-layout vs absolute positioning for responsive regions
- Text style usage
- Component variant/property correctness
- Detached or orphaned component instances

Naming hygiene, minor detached instances, text-style drift → **WARN**. Detached **core** DS component that is a substitution → **FAIL** (same as a critical DS-component finding). Absolute layout on a region that is the only «responsive» evidence → WARN unless it also fails viewports.

### Feature coverage

Map **flows → screens/frames**, **actions → interactive elements**, and **states** (empty, loading, error, success, disabled/validation). List explicit **missing** items. Label scope **`inferred`** when only a URL is provided (no brief AC).

- Missing **core** flow or primary action from brief AC (or labeled `inferred` primary flow from the URL) → **FAIL**
- Missing empty/loading/error/success on a form/list called out in AC → **FAIL**
- Missing secondary states (disabled/validation) not in AC → **WARN**

### Viewports

Verify **≥3 viewport representations** (small / medium / large) via dedicated frames, Figma viewport presets, or responsive component variants.

- Fewer than 3 → **FAIL**
- 3 exist but sizes ≠ stack example buckets → **WARN** only (no exact pixel enforcement in core)

## Severity (v1)

Isolated **WARN** never blocks. Overall verdict = worst FAIL > BLOCKED_MCP > PASS_WITH_NOTES > PASS. Multiple WARNs without FAIL → `PASS_WITH_NOTES`, not FAIL.

## Node→component map

The map covers the root node first, then every non-decorative child (a skipped decorative leaf gets a one-line justification). Every row resolves to exactly one target:

- `existing` — a component already in the repo UI layer (the redesign / refactor case), **with** its intended `delta` (`new` | `restyle` | `restructure` | `unchanged`);
- `ds` — an attached design-system / library symbol;
- `new` — a proposed component name **with its parent**.

New-components-only wording that omits the existing / redesign case → **FAIL**. A `new` row without a parent, or an `existing` row without a `delta`, → **FAIL**.

## Per-node spec

The mockup spec is per node, not a file-level or subtree-level variable list. Every node row carries its own bound values for color / spacing / radius / effect / typography / text, plus assets, each with the design-source variable or text-style name and the repo token / symbol it maps to. A node row with an empty value set where the node has any bound value, or a value present without its source name + repo token → **FAIL**.

## Design-source defect taxonomy

Classify every design-source defect into exactly one category, each with the node reference and an actionable disposition:

- **(a) DS violation** — a custom frame / raw value where an attached-library component or variable exists → cite the node + the suggested replacement symbol or token.
- **(b) Non-exportable effect / asset** — an effect with no DS token, an image fill with no export, or an icon absent from the DS icon set → request the export / token / DS substitute.
- **(c) Un-implementable node** — a node that cannot be faithfully implemented (e.g. arbitrary transforms, blend modes with no CSS-equivalent primitive) → request a mockup change with the reason.

A category without a disposition, or a finding without a node id → **FAIL**.

## Mockup change escalation

A defect whose fix is a change **in the design source** (not in the implementation) is escalated as a `mockup-change-requested` **report** verdict — never silently approximated. The escalation names the human action (fix the design source → re-run the mockup review) and lists one row per defect. The receipt vocabulary is unchanged.

## Contract freeze

The per-node spec + node map form a **frozen contract**. Record a checksum over the spec and the design-source revision. Any later read that observes a changed revision for the root or a mapped node emits `MOCKUP_CHANGED_AFTER_CONTRACT` with the changed node ids. Re-baselining requires a **new mockup-review pass**; a downstream agent may never mutate the contract checksum / version in place.

## Degradation

When a required design-source or browser-automation MCP is unavailable, the check is **never silently skipped**. Emit a named `degraded:` / `blocked:` marker identifying the disabled check, and cap the verdict: `BLOCKED_MCP` when the design source itself is unavailable, otherwise no better than `PASS_WITH_NOTES`. A verdict may never exceed `PASS_WITH_NOTES` while any in-scope check is degraded, and no fidelity claim may be invented.

## Post-implementation gate

For a UI work package with a mockup contract, verify the implementation before the work package is complete. Scope is proportional:

- **default** — nodes changed by the diff, at the project's primary viewports (e.g. mobile + desktop);
- **full** — every contract node at every declared viewport plus a fluid sweep between them, when the task opts in (e.g. `fidelity: full`) or adds a new screen.

In-scope checks:

- **screenshot diff** — the design-source frame vs the running application captured at the same width;
- **state diff** — two-way against the required state matrix (a state present in the mockup but missing in the implementation → `blocker`; a state required by the task but absent from the mockup → `mockup-change-requested`);
- **value diff** — per node × property (typography / color / spacing / radius / effect / asset / text): the expected design-source value vs the rendered / computed actual;
- **structural parity** — the implemented component tree against the node map, 1:1;
- **freeze re-check** — re-read the design-source revision and compare it to the recorded one.

An in-scope check skipped without a named marker → **FAIL**. The product MCP names and the procedure live in the adapter **Stack notes** and the post-implementation skill.

## Report headings

Write `mockup-review.md` with these headings (must match the agent template):

```markdown
# Mockup review: <slug>

## Verdict
PASS | PASS_WITH_NOTES | FAIL | BLOCKED_MCP | mockup-change-requested

## Scope
- Figma fileKey / node IDs
- MCP: available | unavailable (reason)
- Feature scope source: brief AC | prompt | inferred

## Critical (must fix)
## Warnings (should fix)
## Suggestions
## DS compliance
## Quality
## Feature coverage
## Viewport matrix
## Design contract
## Node decomposition
## Per-node spec
## State matrix
## Design-source defect taxonomy
## Mockup change requests
## Contract freeze
## AC coverage
| Criterion | Status | Notes |
```

## Stack notes

Illustrative web buckets (not enforced pixels): ~375 / ~768 / ~1280 mapped to small / medium / large.

### Node-link input — child→component decomposition + Design contract (mandatory)

When the Figma URL contains a node id (`?node-id=…`), `mockup-reviewer` must:

1. Walk the node subtree via Figma MCP `get_metadata` and emit a **Node→component map** (each child node id/name/type → target `app/src/ui/**` component, attached library component (e.g. `@sds/*`), or `new: <ProposedName>`). The map goes in `mockup-review.md` under `## Node decomposition` as a table plus a short prose summary, with a `Bindings` column / per-row note for the Figma design bindings.
2. Extract the **Design contract** (above the Node decomposition table): Figma variables used by the subtree (color, spacing, radius, effect — one `get_variable_defs` call per file), text styles used, and components / assets (library instances, image fills via `get_design_context`, icons). Each item mapped to the repo equivalent: `@sds/tokens-colors` / `@sds/brand-colors` / `@sds/tokens-typography` / `@sds/tokens` / DS component (`@sds/icon` symbol name, `Text variant="…"`) / `next/image` with Figma-derived `src/width/height`.

Both sections are the **pre-implementation contract** the developer reads before coding; the DS/tokens/quality/coverage/viewport dimensions still apply on top. Verdict: missing map **or** missing Design contract on a node-link input → `FAIL` (unless `BLOCKED_MCP`). The developer (`feature-developer`) must not start UI work until both sections are present, and must bind implementation to the Design contract (see `ui-and-accessibility/design-tokens-binding.md`).

### Contract artifact — `figma-contract.json`

`mockup-reviewer` writes the machine-readable contract to `.ai.local/team/tasks/<slug>/figma-contract.json` (`figmaContractVersion: 1`) and registers it on the existing `mockup-review` manifest entry `authoritativePaths`.

- `mockup-review.md` carries the human projections (`## Design contract`, `## Node decomposition`, `## Per-node spec`, `## State matrix`, `## Design-source defect taxonomy`, `## Mockup change requests`, `## Contract freeze`), rendered from the JSON in the same pass; the JSON is authoritative.
- Consumers: `feature-developer` (precondition + self-check), `code-reviewer` (parity gate), `build-verifier` (presence).

### Verdicts + mockup-change escalation

Report verdicts: `PASS | PASS_WITH_NOTES | FAIL | BLOCKED_MCP | mockup-change-requested`. A defect whose fix belongs in Figma (DS violation / non-exportable effect or asset / un-implementable node) → verdict `mockup-change-requested` with a `## Mockup change requests` row (`nodeId | category | evidence | requested change | why the agent cannot reproduce faithfully`). Embedded → receipt `changes_requested`, artifact `blocked` → the hook routes to `awaiting_approval` (`/task-continue`); standalone → `completed`.

### Post-implementation gate

Procedure, scope (default: changed nodes at mobile + desktop; full matrix on `fidelity: full` or new screens), Figma MCP / chrome-devtools MCP / Playwright MCP / Storybook MCP roles, and `degraded:` / `blocked:` markers: skill `figma-fidelity`.
