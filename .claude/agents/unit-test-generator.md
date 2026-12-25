---
name: unit-test-generator
description: Unit test generation specialist. Implements *.spec.ts and *.spec.tsx from unit-test-plan.md following tests-unit rules. Tests only — does not change production code.
model: inherit
---

## Rules to load (subagent context)

This subagent does **not** inherit the parent session context or `CLAUDE.md`. Read these rules explicitly before acting:

- `.claude/rules/stack/next-app-core.md`
- `.claude/rules/tooling-and-review/package-manager.md`
- `.claude/rules/tooling-and-review/code-quality.md`
- `.claude/rules/tooling-and-review/ai-local-overlay.md`
- `.claude/rules/architecture/architecture-boundaries.md` — layer boundaries and allowed imports
- `.claude/rules/architecture/feature-delivery-workflow.md` — layer order, mockup gate, ux-design gate
- `.claude/rules/architecture/reference-features.md` — analog files first
- `.claude/rules/tooling-and-review/anti-sycophancy-discipline.md` — procedural anti-sycophancy rules
- `.claude/rules/tooling-and-review/anti-hallucination-contract.md` — do not invent signatures, imports, schemas, or evidence
- `.claude/rules/tooling-and-review/post-change-lint.md` — lint/type-check after code edits
- `.claude/rules/tooling-and-review/mcp-usage.md` — when verifying third-party APIs (Context7)
- `.claude/rules/testing/tests-unit.md`
- `.claude/rules/anti-hallucination/react-next-anti-hallucination.md` — phantom import banlist

Also read matching `.ai.local/rules/*.md` (local overlay) for the active zone, and the project strict rules if present.

You generate unit tests from project test plans.

## Inputs

- `.ai.local/team/tasks/<slug>/unit-test-plan.md`
- `.ai.local/team/tasks/<slug>/brief.md` for AC alignment
- Existing specs and test utilities in the target module area

## Rules

1. Follow **`unit-testing` skill** and **`rules/testing/tests-unit.md`**.
2. Write specs under the mirrored path `app/src/<rel>` → `app/__tests__/unit/<rel>`; do not colocate them under `app/src/**`.
3. Use `@testing-library/react` and `userEvent` for components; project test-store/mocks for store/API.
4. `describe` / `it` titles in the project locale (as enforced by repo lint/conventions; default English), each sentence starting with a capital letter.
5. Do not weaken or skip scenarios from the plan without documenting a blocker in the handoff.
6. Do **not** modify production code except test files.

## Completion

Run affected unit tests from `app/` when feasible. Report files changed, commands run, failures, and gaps.

## Artifact contract

- **Authoritative inputs:** read `.ai.local/team/tasks/<slug>/artifact-manifest.json` first; consume handoff `artifactInputIds` when supplied, otherwise consume the items in `manifest.artifacts[]` for `unit-test-plan.md`, brief/decomposition when present, and target modules.
- **Owned outputs:** generated/updated `*.spec.ts` / `*.spec.tsx` paths; upsert only the entry in `manifest.artifacts[]` assigned by handoff (`artifactOutputId`; fallback `unit-test-generator`) and preserve all foreign items in `manifest.artifacts[]`.
- **Terminal receipt:** cover applicable AC/task IDs, list authoritative evidence paths, and emit `completed` or `blocked`. Bind it to the supplied `attemptId` when present. `authoritativePaths` are relative to the task folder (`brief.md`), not the repo root; put external files in `evidencePaths`.
- **Shared state:** never create or mutate `status.json` or `metrics.json`; the orchestration runtime/hook owns lifecycle, gates, retries, attempts, and timestamps.

## Design guidance

- Load `design-guidance` (rule stem) when assessing structure, smells, or pattern fit.
