---
description: Requirements for Cursor agents reviewing merge requests
paths: []
---

<!-- shared-core: review/code-review-mr.md -->

# Code review merge requests

On-demand rule for review flows. **Procedure and output format:** skill `code-review`.

## When to load

- User asks for review/MR/diff
- Pipeline step `code-reviewer`
- Platform automated review (e.g. BUGBOT) when present

## Checklist references (abstract)

- Architecture layers and stack core rules
- Public imports / module boundaries
- UI conventions of the stack
- Unit and e2e/UI test conventions
- Post-change lint/build gate before final report
- Design smells **in MR diff scope** — load `design-guidance`; do not expand the full Fowler catalog outside the diff
- Pattern name (GoF) — only if the repository already uses that shape or the match is minimal
- Principles (KISS / DRY+Ro3 / YAGNI / SOLID / CUPID) — via always-on `code-quality-and-refactoring`, do not duplicate the essay in review
- **Contract seams** — every frozen external mapping has a named test: sort key ↔ rendered column, command parameter ↔ ingestion call, nullable DTO ↔ UI formatter. A seam that exists only in prose is a finding.
- **Multi-phase flags** — a CLI or config flag honored by only one phase of a two-phase flow states its scope in the design and has a test; an undocumented partial scope is a finding.

Concrete rule stems — in **Stack notes**.

## Depth passes

A diff-shaped read is a floor, not a review. Run these five passes on every non-trivial review and record each one under `## Depth passes` in the review artifact as exactly one of:

- **`finding`** — reported like any other finding, with `path:line`.
- **`no finding`** — with one line of evidence: what was searched or read.
- **`unable to run`** — with the reason: the pass does not apply to this diff, or an input is missing.

An outcome word alone is not a record: `no finding` without its evidence line, or `unable to run` without its reason, is an unfinished pass.

1. **Call-site sweep** — for every changed exported symbol, type, config key, route, or event: grep its consumers outside the diff and check their expectations. A signature change with untouched callers is a finding.
2. **Invariant check** — name the invariant this change touches, then enumerate at least three failure modes (empty / boundary / repeated or concurrent) per `anti-sycophancy-discipline`. Unnamed invariant = the review is not finished.
3. **Trust boundary** — which data crosses a trust boundary in this change, and where is it validated. Data reaching storage, logs, HTML, SQL, shell, or an outbound request without an edge check is a finding.
4. **Test gap** — not "is there a test" but "which behaviour change would still pass every existing test". That gap is the finding.
5. **Half-life** — what breaks in six months: hidden coupling, implicit contract, missing migration, an unowned copy of the same rule.

## Constraints

- The diff defines the **change under review**, not the boundary of the review. Follow the change one hop out: call sites, consumers, contracts, migrations, and the tests that already cover the touched path. Do not review unchanged code for its own sake — cite it only as evidence about the change.
- Use local `git diff` — do not invent hosting metadata.
- Boy scout rule: suggest fixes feasible within the MR scope.
- No “big refactors” without an explicit request (`code-quality-and-refactoring`).

## Output contract

Procedure details live in skill `code-review`. Required shape:

- Each finding cites **`path:line`**, the problem, impact, and a concrete fix direction.
- Each finding states **`confidence: high | medium | low`** and rests on the `path:line` of the code, not of the comment describing it. A `low` finding names the single check that would settle it.
- Confidence is not a second severity: the verdict and the receipt still map from severity alone. A `blocker` at `low` confidence stands only with that confirming check named.
- Rank by severity: **`blocker` | `important` | `nit`** (list blocker → nit).
- Vague («looks risky») is not a finding — cite evidence or ask for surrounding file context.
- End with a verdict on its own line: **`Safe to merge | needs changes | reject`**.
- Close with `## Not verified` — what was read shallowly, which pass could not run, which assumption went unchecked. An empty section reads `none`; never omit it.

## Verdict and terminal receipt

The verdict and the receipt are the same decision expressed twice — never let a fixable defect hide behind "notes".

- Any `blocker` or `important` finding (a scale that names `high`/`medium` maps them here) means the MR is **not** mergeable as-is: emit receipt outcome `changes_requested` so the orchestrator runs its existing developer retry, not `completed`.
- Reserve a notes-only verdict for `nit`/informational items. Reporting a non-cosmetic fixable defect as a note converts it into unplanned out-of-band work and leaves it unrecorded in the run ledger.
- A divergence between the frozen spec/design and the shipped code is a finding, never a note: cite the spec line and the code line in the same finding.
- Before freezing a wire contract, confirm the stated behaviour against the repository's existing handler/decoder convention; a spec that contradicts the codebase convention is the same finding class.

## Stack notes

On-demand rule for review flows. **Procedure and output format:** skill `code-review`.

### Checklist references

- Architecture layers: `architecture/architecture-boundaries.md`, `stack/next-app-core.md`; network: `api-and-data/http-client.md`
- Imports: `architecture/public-imports.md`, `architecture/layer-barrel-exports.md`
- UI: `ui-and-accessibility/react-ui.md`
- Security: `tooling-and-review/security-next.md`
- Tests: `testing/tests-unit.md`, `testing/playwright-agents.md`, `testing/tests-e2e-structure.md`
- Lint gate before final report: `tooling-and-review/post-change-lint.md`

### UI / Figma parity (web)

When the diff touches UI / layout / styling (`app/src/ui/**`, global layout / CSS / tokens) and a Figma reference exists (URL, fileKey, or node id in `brief.md` / `decomposition.md`, or `mockup-review.md` is present):

- Run skill **`figma-fidelity`** (scope, G0..G6, degradation → `unable_to_compare`) and emit `## Figma parity (UI)` in `review.md`; findings carry `path:line` + Figma node id + viewport + severity.
- When no Figma reference exists (no `figma.com` URL, no fileKey/node id, no `figma-contract.json`) and `mockup-review.md` records `not-applicable`, emit `## Figma parity (UI) — fidelity: N/A` and do not raise a `REQUEST_CHANGES` finding. The basis is the AC + `ux-design.md` + `mockup-review.md`; never invent a Figma source.
- Storybook visual baselines are not a substitute. When a reference exists, missing or `unable_to_compare` parity → `REQUEST_CHANGES`; an explicit `fidelity: N/A` (no source) is not a finding. Unbound raw values where a token exists (`ui-and-accessibility/design-tokens-binding.md`) → `blocker` / `important`.
- CSS declarations — apply `ui-and-accessibility/css-property-order.md`: no initial or no-op value, no fractional `px`, and no property whose removal leaves the used value unchanged.

### Spec / docs sync (behaviour change)

When the diff changes documented `app/src/**` behaviour and the repo carries a spec tree (`docs/specs/**`, `openspec/specs/**`, `docs/qa/**`, or `*.cases.md`), the same changeset must update the linked page / spec / QA case (or record an explicit open-question gap). A missing update on an **AC-named** surface → `REQUEST_CHANGES`; on a non-AC surface → `important`. Do not treat `docs/specs` and `openspec` as substitutes for each other — keep both in sync.
