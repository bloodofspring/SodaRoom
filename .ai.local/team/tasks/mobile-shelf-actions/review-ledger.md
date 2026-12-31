# Review ledger: mobile-shelf-actions

Attempt-1 review findings (code-reviewer, 2026-12-31). `source: reviewer`; `fair` = based on a diff/code line, not a preference. No blocker or important finding; N-1..N-4 are nits carried as suggestions (verdict APPROVED_WITH_NOTES). Orchestrator rolls up at terminal.

| id | source | severity | path:line | finding | disposition | evidence |
|---|---|---|---|---|---|---|
| N-1 | reviewer | nit | `client/src/style.css:415-417,404,424,434` | redundant/no-op CSS declarations (`display:inline` on span, duplicate `pointer-events:auto`, inherited `image-rendering`) | **open** | `css-property-order-stylelint` § Declarations; repo has no stylelint script; no rendering impact |
| N-2 | reviewer | nit | `client/src/ui.ts:341-342` | `setShelfPrompt` re-derives panel-open predicate instead of using lifted `isPanelOpen()` (`:106-109`) | **open** | duplicated predicate; click guard uses `isPanelOpen()` |
| N-3 | reviewer | nit | `client/src/shelf-actions.ts:35-39` | `runShelfAction` `else` routes any future `ShelfAction` member to `newBook` (non-exhaustive dispatch) | **open** | `ShelfAction` union `:4`; suggest switch/`never` check |
| N-4 | reviewer | nit | `client/src/ui.ts:65-67,351-356` | desktop text-parity derivation (`keysText` slice + count span) has no spec assertion; `shelf-actions.spec.ts:60` asserts only the literal `copy.shelfPrompt(3)` | **open** | AC-2/O3 seam; fix = export `shelfPromptKeys` helper + assert `prefix + shelfCount(n) === shelfPrompt(n)` |

## Roll-up (terminal)

- Gates: `build-verifier` PASS (1 attempt); `accessibility-reviewer` FAIL → PASS_WITH_NOTES (2 attempts; H-1/M-1/M-2/M-3/L-1 fixed in attempt-2, M-4 deferred D-29); `code-reviewer` APPROVED_WITH_NOTES (1 attempt).
- Open findings: N-1..N-4 nits only — accepted as non-blocking follow-ups; no blocker/warning remains.
- Residual risks: R-2 (pre-existing no touch panel close), M-4 (zoom lock/viewport meta), CSS-media-query proxy, no browser harness; documented in `outcome.md`.

