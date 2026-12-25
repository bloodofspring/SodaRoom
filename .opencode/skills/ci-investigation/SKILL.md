---
name: ci-investigation
description: "Investigates failing CI checks on PRs and branches — lint, type-check, unit, e2e — with local reproduction and minimal fixes. Use when CI is red or for ci-fix pipeline tasks."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.
Load `react-next-anti-hallucination` before writing or patching code or tests.

# CI Investigation

## Workflow

1. Identify the **first failing check** (lint, type-check, unit, e2e, build).
2. Capture error output — ignore cascading failures until root cause is found.
3. Reproduce locally with the same commands CI uses from `app/`:
   - `lint:js`, `lint:css`, `type-check`
   - targeted unit test file or suite
   - affected Playwright spec if e2e failed
4. Inspect git diff for changed files related to the failure.
5. Apply **minimal fix** — no unrelated refactors.

## Artifact

Write `ci-report.md` under the task slug folder:

- Failed check name and link/log excerpt
- Root cause classification
- Fix applied (or handoff to feature-developer)
- Validation commands and results


## MCP usage

Load requestable rule `mcp-usage` when verifying third-party library APIs (Context7) or when a local overlay MCP is present and the task fits. Discover tools at runtime; do not invent schemas. Overlay absence is not a blocker unless the user required that MCP as source of truth.

If a Sentry/Datadog (or similar) MCP is ready and the task is a production error, event, or trace, use it. Do not invent telemetry.


## Handoff Rules

- Config-only or one-line fixes → fix in place, re-run check.
- Missing tests or architecture work → document and route to `feature-developer` or `qa-tester`.
- Flaky e2e → prefer `playwright-test-healer` after ci-investigator identifies the spec.

## Validation

Always re-run the failing command locally before marking complete. If environment blocks execution, state the exact command and blocker.
