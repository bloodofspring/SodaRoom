---
name: figma-fidelity
description: "Post-implementation Figma-fidelity gate (G0..G6) against the frozen figma-contract.json — screenshot diff, two-way state diff, per-node value/geometry diff, structural parity, freeze re-check, UI WP Definition of Done. Default scope is the diff's changed nodes at the primary viewports; full matrix on opt-in or for new screens. Requestable; loaded by feature-developer (self-check), code-reviewer (parity gate), mockup-reviewer (freeze/taxonomy). Next-only."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.

# Figma fidelity (post-implementation gate)

Canonical procedure for verifying built UI against the frozen contract `.ai.local/team/tasks/<slug>/figma-contract.json`. Other rules and agents point here instead of restating it. The stack-agnostic mandate lives in core `mockup-review.md` § Post-implementation gate; review dimensions before implementation belong to the `mockup-review` skill.

Loaded by: `feature-developer` (self-check), `code-reviewer` (parity gate), `mockup-reviewer` (freeze / taxonomy).

## Scope

| Scope | When | Nodes | Viewports |
|-------|------|-------|-----------|
| **default** | any UI change with a frozen contract | contract nodes touched by the diff (changed components and their mapped `nodes[]`) | the project's primary viewports — mobile + desktop from `mockup-review` Viewports / Stack notes |
| **full** | brief / pipeline step sets `fidelity: full`, or the work adds a new screen | every node in `nodes[]` | every declared viewport + fluid sweep between buckets |

Record the scope and the reason in `## Figma parity (UI)`. Unchanged nodes outside the default scope are `N/A (out of scope)`, not skipped silently.

## MCP matrix

Discover the session MCP catalog at runtime (`mcp-usage`); never invent tool names.

| Server | Role |
|--------|------|
| **Figma MCP** | source frames / variables / text styles / assets; `get_screenshot` per node × viewport; `get_metadata` for the root revision (freeze). |
| **chrome-devtools MCP** (preferred) | live DOM + `getComputedStyle` of the running app → value / geometry diff. |
| **Playwright MCP** | rendered viewports, composed-frame / breakpoint sweep, snapshots; substitute for chrome-devtools when it is down. |
| **Storybook MCP** (when present) | story render check; a browser MCP still covers the rendered-viewport diff. |

## Procedure G0..G6

### G0 Precondition

Contract present and parseable, `specChecksum` non-empty, `specVersion` current. Output: block in `## Figma parity (UI)`. Missing / stale contract → **blocked** (developer) or `unable_to_compare` → `REQUEST_CHANGES` (reviewer).

### G1 Screenshot diff

Figma `get_screenshot` vs the running app at the same width, for every in-scope node × viewport. Output: `## Post-impl screenshot diff`. An in-scope viewport skipped → FAIL.

### G2 Missing-state flagging

Two-way diff against `stateMatrix`. Output: `## State matrix diff`. Mockup state missing in the implementation → **blocker**; a state the brief requires but the mockup lacks → `mockup-change-requested`.

### G3 Variable / value diff

Per node × property: expected (contract) vs rendered / computed actual, plus geometry / auto-layout deltas. Output: `## Variable/value diff`, `## Geometry / auto-layout audit`, `## Effect parity`, `## Asset / icon audit`. "Compared visually" with no value rows → FAIL.

### G4 Structural parity

Implemented component tree ↔ in-scope `nodes[]`, 1:1. Output: `## Structural parity`. Unmapped addition → finding; missing mapped component → **blocker**.

### G5 Remediation

Every FAIL row gets a fix or a filed mockup defect; re-run the row after a fix. A FAIL row without remediation → FAIL.

### G6 Freeze re-check

Re-read root `get_metadata`; compare `lastModified` / `version` to `sourceRevision`. Output: `## Contract freeze`. Mismatch → `MOCKUP_CHANGED_AFTER_CONTRACT` (**blocker**; no silent re-baseline).

## Diff table shape (G3)

Rows are per node × property: `nodeId | property | expected (contract) | actual (rendered) | delta`.

| Property group | Expected (contract) | Actual (live) |
|---|---|---|
| typography | `variables.typography` (family / size / line-height / weight / letter-spacing) | computed `font-family/size/line-height/font-weight/letter-spacing`, `color` |
| color | `variables.color` | computed `color`, `background-color`, `border-*-color`, icon `fill` |
| spacing | `variables.spacing` + auto-layout intent | computed `padding*`, `gap`, `margin*`, DOM box model |
| radius | `variables.radius` | computed `border-radius` |
| effect | `variables.effect` | computed `box-shadow`, `filter`, `backdrop-filter` |
| asset | `asset.figmaRef/repoRef/exportFormat` | resolved `<img src>` / `<svg>` / DS icon symbol, intrinsic `width`/`height` |
| text | `variables.text` | rendered text-node content |

Severity: token-backed property mismatch → `important`; user-visible / broken / missing state / missing mapped component → `blocker`; latent / cosmetic → `nit`.

## Conditional checks

- **Fluid sweep** (full scope) — between viewport buckets: no horizontal scroll, clipping, or unexpected reflow. Sweep-only cosmetic issue → `nit` / `important`.
- **i18n / long-copy / RTL** — only when the repo declares `locales[]`: diff the longest-copy locale (and an RTL locale when shipped). Otherwise `N/A` with a reason.
- **Theme / mode parity** — only when the DS exposes `modes[]`: diff each mode against its variable values. Otherwise `N/A` with a reason.
- **Stable selectors** — when the UI layer uses `data-testid`: interactive nodes record `selector.dataTestId`; otherwise `selector.strategy = role+name`.

## Degradation

Emit a named `degraded:` / `blocked:` marker and cap the verdict:

- Figma MCP down → `BLOCKED_MCP` (no fidelity claim).
- only chrome-devtools down → `PASS_WITH_NOTES` + `degraded: computed-style diff via Playwright (chrome-devtools MCP unavailable)` if Playwright covers it; else `blocked: variable/value diff disabled (no browser MCP)`.
- only Playwright down → `PASS_WITH_NOTES` + `degraded: composed-frame/breakpoint check disabled (Playwright MCP unavailable)`.
- both browser MCPs down → `blocked: variable/value diff disabled (no browser MCP)`.
- Storybook MCP down → `PASS_WITH_NOTES` + `degraded: story-render check disabled (Storybook MCP unavailable)`.
- `sourceRevision` unknown → `PASS_WITH_NOTES` at best + `degraded: freeze check unavailable (no lastModified)`.

Invariants: an in-scope check is never skipped without a marker; the verdict never exceeds `PASS_WITH_NOTES` while an in-scope check is degraded; `code-reviewer` maps a degraded in-scope check to `unable_to_compare` → `REQUEST_CHANGES`.

## UI WP Definition of Done

A UI work package with a frozen contract is complete when every row passes, is `N/A` with a reason, or is degraded with a named marker:

| # | Item | Section |
|---|------|---------|
| 1 | contract present, `specVersion` / `specChecksum` current, scope recorded | `## Figma parity (UI)` |
| 2 | screenshot diff for every in-scope node × viewport | `## Post-impl screenshot diff` |
| 3 | two-way state matrix diff | `## State matrix diff` |
| 4 | per-node value diff (typography / color / spacing / radius / effect / asset / text) | `## Variable/value diff` |
| 5 | geometry / auto-layout deltas | `## Geometry / auto-layout audit` |
| 6 | typography parity + font availability | typography rows + fallback note |
| 7 | effect parity | `## Effect parity` |
| 8 | asset / icon export audit | `## Asset / icon audit` |
| 9 | structural parity 1:1 | `## Structural parity` |
| 10 | viewport matrix (+ fluid sweep in full scope) | `## Viewport matrix` |
| 11 | i18n / RTL stress (when `locales[]`) | `## i18n / RTL stress` |
| 12 | theme / mode parity (when `modes[]`) | `## Theme / mode parity` |
| 13 | freeze re-check | `## Contract freeze` |
| 14 | every FAIL has a fix or a filed mockup defect | remediation rows |

`feature-developer` records the items in `implementation.md`; `code-reviewer` confirms them in `review.md`.

## Handoff

Figma-side defects (`defects[]`) are escalated by `mockup-reviewer` as verdict `mockup-change-requested` → receipt `changes_requested` (embedded), artifact `blocked` → `awaiting_approval`; the human fixes Figma, re-runs `mockup-review` (new `specVersion` / `specChecksum`), and resumes via `/task-continue`. Contrast / a11y is a cross-reference to `accessibility-reviewer` (the contract records the resolved color pairs) — no separate blocking contrast gate.
