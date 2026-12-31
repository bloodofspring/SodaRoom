# Autonomy contract

Mode: auto

## Approval envelope
The original prompt approves the plan and implementation choices inside the stated goal. A goal change or scope expansion is a hard stop.

## Answer policy
- Prefer the repository analog and the existing pattern.
- Prefer the smallest reversible change.
- Prefer the conservative security, privacy, and compliance option.
- Prefer the smallest blast radius when two options are equally safe.
- Record each decision as `D-N` in `decisions.md`: decision, alternatives, why, reversible, evidence.
- Do not ask and do not call the question tool.

## Hard stops
Write `blocked.md` and stop on:
- destructive or irreversible operations;
- auth, payments, PII, or a compliance boundary;
- a public API or contract change without a source of truth;
- a missing external source (Figma MCP, credentials) whose absence would force invented claims;
- a goal change or scope expansion;
- conflicting acceptance criteria or an impossible task;
- a repeated gate failure after two retries;
- `mockup-reviewer` FAIL or `mockup-change-requested`;
- `changes_requested` or `validation_failed` with no `feature-developer` step;
- a `.ai.local` rule conflict or an R-03 escalation.

## Quality gates
`build-verifier`, `code-reviewer`, `mockup-reviewer`, `api-contract-reviewer`, security, a11y, and every `.ai.local` gate stay. Do not lower `profile` or the task level.
