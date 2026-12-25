---
name: debug-investigation
description: Investigates bugs, failing tests, crashes, and incorrect behavior with runtime evidence before applying minimal fixes. Use for bugfix tasks, debugger agent runs, regressions, and flaky test diagnosis.
---

# Debug Investigation

## Process

1. Reproduce the issue or collect the closest available evidence: error output, failing test, browser snapshot, logs, or user steps.
2. Define expected vs actual behavior in one sentence.
3. Trace the failing path through the smallest relevant slice of the codebase.
4. Identify the root cause before editing. Avoid broad refactors during bugfixes.
5. Apply the smallest fix that preserves existing architecture and public contracts.
6. Add or update a regression test when the behavior is user-facing or likely to recur.
7. Run the narrow failing check first, then relevant lint/type/test validation.

## Artifacts

For agent team tasks, write `.cursor/team/tasks/<slug>/debug-report.md` with:

- Reproduction steps or evidence source.
- Root cause.
- Fix scope.
- Regression coverage.
- Remaining risk.

Update `status.json` when complete.
