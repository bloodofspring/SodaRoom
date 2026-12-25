---
description: Behavioral UX design checklist (IA, flows, states). On-demand — load via task-analyst / skill ux-design.
paths: []
---

<!-- shared-core: review/ux-design.md -->

# UX design checklist

On-demand behavioral UX checklist (IA, named flows, state matrix). **Procedure:** skill `ux-design`. **Producer:** `task-analyst` (not a pipeline agent). Do not inline this checklist into the analyst prompt.

Stack-agnostic: no app-source globs, Playwright, or `xcodebuild`. Form-factor **examples** live in adapter **Stack notes** only.

## When to load

- Standalone `/task` intent `ux-design` (modes `synthesize` | `review`; profile `light`; steps only `task-analyst`)
- Embedded on a UI-capable stack when **required-signal** or advisory UI AC fires on `feature` / `refactor` / `spike` / `spec-gen`
- Required-signal (any one): the user asked for UX, **or** AC explicitly require flows/states, **or** intent is `spec-gen` / `/spec-start` for a **page/feature**. Else **advisory** (notes only; skip if no UI surface)
- **Do not** load for backend-only AC even on a UI stack. Classify `mockup-review` (Figma) before `ux-design` before `review-only`

## Inputs

1. Task `artifact-manifest.json`, then prompt / `brief.md` / `decomposition.md` when present
2. Skill `ux-design` + this rule
3. Approved `docs/specs` only as product-behavior SoT **after** UX synthesis maps via Spec feed — do not write INDEX here

## Forbidden Figma MCP

Do **not** call Figma MCP. Only `mockup-reviewer` reads Figma. Forbidden by name: `get_metadata`, `get_design_context`, `get_screenshot`, `search_design_system`, `get_variable_defs`, `use_figma`, `create_new_file`, `generate_*`.

When `figma.com` is present and required-signal fires, emit a **thin** `ux-design.md` from AC only (IA/flows the mockup must cover; no visual or DS claims). If the user only pasted a URL and AC are visual, the UX file may be omitted; `mockup-review.md` coverage stands.

Do **not** write BMAD-style `DESIGN.md` or a second visual spine. One experience artifact: `ux-design.md`.

## Modes

| Mode | When |
|------|------|
| `synthesize` | Design UX from a brief/AC (standalone «разработай UX» / embedded required-signal) | <!-- i18n-keep: E4 -->
| `review` | Critique a brief/wireframe/description **without** Figma («ревью UX»). Figma + review-not-implement remains intent `mockup-review` | <!-- i18n-keep: E4 -->

## Required vs advisory

- **Required** when required-signal fires (user-asked-ux / ac-requires-flows-states / spec-gen-page-feature)
- **Advisory** otherwise (UI AC without those signals). Advisory `INCOMPLETE` → notes only; DoR may complete
- Skip the skill when there is no UI surface or the prompt is empty of UX-relevant AC

## Verdicts

`PASS` | `PASS_WITH_NOTES` | `INCOMPLETE`. Never copy the mockup FAIL-only hook (`changes_requested` + do-not-retry-developer). Incomplete UX is an analyst/DoR problem.

| Verdict | Required step | Advisory step | Standalone intent `ux-design` |
|---------|---------------|---------------|-------------------------------|
| `PASS` / `PASS_WITH_NOTES` | Analysis may complete DoR | Analysis may complete | `completed` |
| `INCOMPLETE` | DoR **not** met: `open_questions` / blocked analysis; existing `after:task-analyst` gate | Notes only; DoR may complete | `completed` (report-only) |

**Block (`INCOMPLETE` as DoR failure) only when the step was required and primary flows *or* the empty/error/loading matrix are missing.** Isolated missing microcopy or optional protagonist names never block.

## Surface-closure

Each stated need → a surface; each surface → a flow that lands there. If closure fails, list probes under **Open probes** — **do not invent** screens, flows, or copy to fill gaps.

## Spec feed

Analyst remains the **only** writer of `docs/specs` INDEX and page/feature files. Map `ux-design.md` → templates **after** UX synthesis (UX before `spec-authoring` author mode):

| `ux-design.md` heading | Page template | Feature template |
|------------------------|---------------|------------------|
| Scope + IA | **Overview** | **Overview** |
| Entry / actors | **Entry / actors** | — (page-level) |
| Primary flows | **Primary flows** | **Shared behavior / constraints** when a flow is cross-page |
| States | **States** (loading/empty/error/success) | **Cross-cutting states** when shared |
| Interaction notes + microcopy direction | Inform **Acceptance criteria**; leftover → **Edge cases** | Shared constraints |
| Accessibility floor (behavioral) | Testable AC without pixels; else Edge cases | Shared constraints |
| Surface-closure probes | Analyst `open_questions` — **do not** invent spec rows | Same |

## Manifest

When produced, append `ux-design.md` to the **`analysis`** entry `authoritativePaths` and `evidencePaths`. Do **not** add a new default producer row for v1 (`ux-designer` is deferred).

## Report headings

Write `ux-design.md` with these headings (must match the architecture artifact contract):

```markdown
# UX design: <slug>
## Mode
synthesize | review
## Verdict
PASS | PASS_WITH_NOTES | INCOMPLETE
## Scope
- Form factor: web | ios | android | mixed
- Figma present: yes | no
- Required-signal: user-asked-ux | ac-requires-flows-states | spec-gen-page-feature | advisory
## Information architecture
## Entry / actors
## Primary flows
## States
## Interaction notes
## Microcopy direction
## Accessibility floor (behavioral)
## Spec feed
## Open probes
```

## Stack notes

Form-factor **web**: browser chrome, responsive layout, pointer + keyboard. Do not FAIL on exact pixels; name surfaces (page, modal, drawer) as in the product.
