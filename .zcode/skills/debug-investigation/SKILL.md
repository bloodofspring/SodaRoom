---
name: debug-investigation
description: "Investigates bugs, failing tests, crashes, and incorrect behavior with runtime evidence before applying minimal fixes. Use for bugfix tasks, debugger agent runs, regressions, and flaky test diagnosis."
---

<!-- shared-core: quality/debug-investigation.md -->

# Debug investigation

Stack-agnostic root-cause loop. Consumed by skill `debug-investigation` and agent `debugger`. Platform paths, MCP, and stack commands belong in adapter **Stack notes**.

## When

Any bug, test failure, build failure, or unexpected behavior — **before** proposing a fix.

## Phases (in order)

1. **Evidence** — reproduce, or collect the closest evidence (error output, failing test, logs, user steps).
2. **Isolate** — expected vs actual in one sentence; smallest relevant slice of the codebase.
3. **Root cause** — name the cause before editing. One hypothesis at a time; do not stack speculative fixes.
4. **Minimal fix + verify** — smallest change that preserves architecture and public contracts. Add a regression test when the behavior is user-facing or likely to recur. Re-run the **failing** check first, then the relevant lint/type/test slice.

## 3-fix architecture gate

If **three** fix attempts fail, or the same symptom returns after two supposed fixes: **STOP**. Do not attempt fix #4. Escalate — the design is likely wrong (human partner or `solution-architect`). Chasing symptoms is the failure mode.

## Do not

- Broad refactor during a bugfix.
- Fix only where the error surfaces if invalid data originates elsewhere.
- Claim `fixApplied: true` without re-running the failing check (see `quality/verification-before-completion.md`).

## Stack notes

<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.
Load `react-next-anti-hallucination` before writing or patching code or tests.

### Artifacts

For agent team tasks, write `.ai.local/team/tasks/<slug>/debug-report.md` with:

- Reproduction steps or evidence source.
- Root cause.
- Fix scope.
- Regression coverage.
- Remaining risk.

Agent team: upsert the owned terminal receipt in `artifact-manifest.json`; do not mutate `status.json`.

### MCP usage

Load requestable rule `mcp-usage` when verifying third-party library APIs (Context7) or when a local overlay MCP is present and the task fits. Discover tools at runtime; do not invent schemas. Overlay absence is not a blocker unless the user required that MCP as source of truth.

If Chrome DevTools MCP is ready and the app is running, use it for console, network, and runtime evidence.

Shipped browser split: Playwright MCP for e2e specs/selectors; Chrome DevTools MCP for live-app debug and performance (app must be running). Storybook MCP if present and the work is component docs/stories.

If a Sentry/Datadog (or similar) MCP is ready and the task is a production error, event, or trace, use it. Do not invent telemetry.

### Design guidance

- Load `design-guidance` (rule stem) when assessing structure, smells, or pattern fit.
