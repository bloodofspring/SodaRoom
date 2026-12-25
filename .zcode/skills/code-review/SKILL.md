---
name: code-review
description: "Reviews pull requests, merge requests, git diffs, and branch changes using the preset's architecture, import, UI, API, and testing standards. Use when the user asks for review or when code-reviewer runs in an agent pipeline."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.
Load `react-next-anti-hallucination` before writing or patching code or tests.

# Code Review

## Inputs

Use the local repository as the source of truth: `git status`, `git diff`, task artifacts under `.ai.local/team/tasks/<slug>/` when present, and opened files. Do not invent hosting metadata such as labels, CI status, or reviewers.

## Review Order

1. Understand the intent and affected layers.
2. Check correctness and regressions first.
3. Verify architecture boundaries: UI does not know DTO/transport, store does not depend on UI, API services do not pull UI/store.
4. Check public imports through `@/types` and `@/api`, plus barrel updates for new public symbols.
5. Review UI consistency, styling conventions, and prop shape. For CSS, apply declaration hygiene in `css-property-order-stylelint` (no initial or no-op value, integer `px`, drop a property that does not change the used value).
6. Check tests: unit for mapper/domain logic, behavior tests for HTTP client changes, e2e plan/spec updates for user flows.
7. **Reuse lens:** flag new helpers that duplicate existing utilities; prefer adjacent shared modules over copy-paste.
8. **Efficiency lens:** unnecessary work, sequential ops that should be parallel, hot-path bloat, no-op store updates, overly broad reads.
9. **Depth passes** — run all five from `code-review-mr` § Depth passes (call-site sweep, invariant check, trust boundary, test gap, half-life).
10. **Scope** — one hop out per `code-review-mr` § Constraints.
11. Report validation gaps: lint, stylelint, type-check, or relevant tests not run.
12. **UI / Figma parity** (diff touches UI / layout and a Figma reference exists): run skill `figma-fidelity` and emit `## Figma parity (UI)` in `review.md`; Storybook baselines are not a substitute; missing or `unable_to_compare` parity → `REQUEST_CHANGES`.

## Output

Lead with findings ordered by severity. Required shape (also in `code-review-mr`):

- Each finding: **`path:line`** — problem — impact — concrete fix direction.
- Severity: **`blocker` | `important` | `nit`** (list blocker → nit).
- Vague («looks risky») is not a finding — cite evidence or ask for surrounding context.
- End with a verdict line: **`Safe to merge | needs changes | reject`**.
- If there are no findings, say so and call out remaining test or validation risk.
- Carry `confidence` on every finding and close with `## Not verified` (see `code-review-mr` § Output contract).

For agent team tasks, write `.ai.local/team/tasks/<slug>/review.md` and upsert the owned terminal receipt (`completed` or `changes_requested`); do not mutate `status.json`.

## Receiving review feedback

<!-- shared-core: review/receiving-code-review.md -->

When **implementing** review comments (not when issuing them): verify each item against the codebase before changing code; do not perform agreement (`You're absolutely right!`). Unclear items → ask, do not guess.

## Reviewer side: re-review

1. A finding stays open until the artifact it complains about changed. "Fixed" / "done" / "will do later" without a new diff is not evidence.
2. Close a finding on one of two things: the new code at `path:line`, or a factual refutation citing the repository (wrong file, stale API, contract says otherwise).
3. `blocker` closes only on a code change or an explicit human decision recorded in the review artifact — never on explanation alone.
4. When re-reviewing, re-run the pass that produced the finding (the depth passes in `code-review-mr`), not only the changed hunk. A fix that satisfies the comment and breaks the call-site sweep is a new finding.

## Design guidance

- Load `design-guidance` (rule stem) when assessing structure, smells, or pattern fit.
