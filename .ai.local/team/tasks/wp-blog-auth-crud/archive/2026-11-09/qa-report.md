# QA report: wp-blog-auth-crud

| field | value |
|---|---|
| slug | `wp-blog-auth-crud` |
| scope | `e2e-only` (T16) |
| attempt | `wp-blog-auth-crud-1794166835458-c089a801b52f58:step-7:qa-tester:attempt-1` |
| date | 2026-11-09 |
| verdict | **PASS_WITH_NOTES** |

## Verdict

**PASS_WITH_NOTES.** T16's 19 Playwright scenarios (auth, public read, post CRUD, revisions) plus the pre-existing `smoke.spec.ts` pass on Chromium against the browser MSW stack (20 tests total). O2 is green for the MSW scope. O3 (real backend) was not executable here because no API/DB runs on `:8200`, so the cookie/CORS/header/real-413/restore-snapshot matrix is **not claimed**. No product bug was found by the e2e suite. Known review minors M-13 (expired notice is never consumed) and M-14 (revisions 403 copy remains generic) are non-blocking and are recorded as notes rather than treated as T16 failures.

## Scope

### Added/changed paths

- `app/src/__tests__/e2e/auth.spec.ts` — AUTH-001..AUTH-006
- `app/src/__tests__/e2e/public-read.spec.ts` — PR-001..PR-003
- `app/src/__tests__/e2e/posts-crud.spec.ts` — CRUD-001..CRUD-006
- `app/src/__tests__/e2e/revisions.spec.ts` — REV-001..REV-004
- `app/src/__tests__/e2e/_shared/auth.ts` — login/logout, client-side navigation helpers, returnTo-safe submit, editor-flash tracker
- `app/src/__tests__/e2e/_shared/selectors.ts` — stable test ids, routes, seeded post ids derived from `seedMockPosts()`, seeded revision ids

Unchanged: `app/src/__tests__/e2e/smoke.spec.ts`, `app/playwright.config.ts`, production `app/src/**`. The `playwright.config.ts` diff in the worktree is T15's `testDir` fix, not a T16 change.

### Environment

| Item | Value |
|---|---|
| Node / yarn | v26.13.0 / 1.22.22 |
| Next.js / Playwright | 16.4.5 / 1.65.0 |
| Working directory | `app/` for all scripts |
| Mocking | `app/.env` has `NEXT_PUBLIC_IS_API_MOCKING_ENABLED="1"` and no API base URL → relative MSW requests |
| Browser | Chromium only (Firefox/WebKit projects are not installed/run) |
| Server | Playwright-managed `yarn dev` on the default `:3000` for the final run; no server remains |

## Commands and results

| Command (from `app/`) | Result |
|---|---|
| `yarn test:e2e --list` | **exit 0** — 60 tests in 5 files: 20 tests per project (19 T16 scenarios + smoke) × 3 projects |
| `yarn test:e2e --project=chromium` (clean `yarn dev`, cold routes) | **exit 0 — 20 passed** (19 T16 + smoke; 22.9 s; 23.4 s total) |
| `yarn lint` | **exit 0** — ESLint 0 errors / 10 pre-existing advisory `react-you-might-not-need-an-effect` warnings; Stylelint 0; `tsc` 0 |
| `yarn type-check` | **exit 0** |
| Process check | no listener on `:3000`/`:3100`; no `next dev`; generated `app/AGENTS.md` removed |

Stability: after the first locator fix the suite passed twice at 19 tests (18 T16 + smoke); the final suite passed at 20 tests (19 T16 + smoke) on a cold server. No retries or skips were used.

## Scenario matrix (AC → test → result)

### Auth and session (AC-27..AC-33)

| AC | Test | Result | Notes |
|---|---|---|---|
| AC-27 | AUTH-004 | PASS with note | Guard redirect observed, `auth-hydration` absent after redirect, and a MutationObserver proves no editor field ever mounted. The transient shell itself is unit-covered (too short to assert reliably in e2e) |
| AC-28 | AUTH-004 | PASS | `/posts/new` → `/login` → login returns to `/posts/new` (`returnTo`) |
| AC-29 | AUTH-004, AUTH-005 | PASS | Protected children never rendered anonymously; `/login` is outside the guard |
| AC-30 | AUTH-002, AUTH-003 | PASS with note | Labelled `Логин`/`Пароль` fields work by role; required/≤200 validation is unit-covered |
| AC-31 | AUTH-001, AUTH-006 | PASS with note | Login redirects to `/posts`; expired-session login redirects to the recorded path; `/login` while already authenticated is not reachable through a UI link and remains unit-covered |
| AC-32 | AUTH-002, AUTH-003 | PASS | 400/401 share generic copy; 429 shows `mm:ss`, disables submit, ticks, and clears on edit |
| AC-33 | AUTH-005, PR-001 | PASS | Logout exists only when authenticated, lands on `/login`; anonymous header hides “Новая запись”/edit affordances |

### Public read (AC-34..AC-42)

| AC | Test | Result | Notes |
|---|---|---|---|
| AC-34 | PR-001 | PASS | Anonymous list returns 2 published posts only; no status filter/status query is exposed |
| AC-35 | — | NOT E2E | Seed has 4 posts, so filter/pagination are unit/component-covered only |
| AC-36 | PR-001 | PASS | Empty title falls back to the archive date; status badge and archive date render |
| AC-37 | — | NOT E2E | Loading/empty/error/retry/clamp are component-covered |
| AC-38 | PR-003 | PASS | `/posts/not-a-number` renders the not-found state; no slug fallback |
| AC-39 | PR-003, AUTH-006 | PASS | Draft/unknown id → “Запись не найдена.”, never “Forbidden”; protected 401 expires and redirects |
| AC-40 | PR-002, REV-002 | PASS | Stored HTML renders through `PostContent`; revision body is sanitized; the XSS table remains unit-covered |
| AC-41 | — | NOT E2E | Single `dangerouslySetInnerHTML` is a static/unit check |
| AC-42 | PR-002, CRUD-002 | PASS | Admin actions absent anonymously and present after login; version label shown on detail |

### CRUD and conflicts (AC-43..AC-52)

| AC | Test | Result | Notes |
|---|---|---|---|
| AC-43 | CRUD-001, CRUD-002 | PASS | Create sends title/content/status/slug and lands on `/posts/{id}` with the server slug; edit saves and adopts the new version |
| AC-44 | CRUD-003 | PASS | Stale `version` → 409 with “Серверная версия: 4.”; “Загрузить последнюю” adopts server data; “Сохранить мою версию” overwrites and adopts version 6 |
| AC-45 | CRUD-006 | PASS | Taken slug → field error, focus on slug, no version wording; editing the slug clears it; save then succeeds |
| AC-46 | CRUD-005 | PASS | 1 MiB + 1 byte → “1.0 МБ из 1 МиБ”, limit copy, Save disabled (client pre-check) |
| AC-47 | — | NOT E2E | Server 400 form-level mapping is unit/component-covered; the UI validates before the request |
| AC-48 | — | NOT E2E | 403/CORS and 5xx copy are component-covered; MSW browser handlers expose no failure hook |
| AC-49 | CRUD-004 | PASS | Delete confirmation → `/posts` with a one-shot notice naming the post; row disappears |
| AC-50 | CRUD-004 | PASS | Restore from the notice clears it, refetches the list, and returns the row |
| AC-51 | CRUD-004 | PASS | Purge is offered only after delete, names the post/revisions in a second confirmation, and is cancellable; only the confirmed purge removes it |
| AC-52 | CRUD-004 | PASS | No trash list/screen is exercised or required; restore is only reachable from the one-shot notice |

### Revisions (AC-53..AC-57)

| AC | Test | Result | Notes |
|---|---|---|---|
| AC-53 | REV-001, REV-004 | PASS with note | Metadata columns/rows, autosave label, and empty history render; pagination is not e2e-covered because the seed post has 3 revisions |
| AC-54 | REV-002 | PASS with note | Revision body renders sanitized; an empty revision is not in the seed and remains unit-covered |
| AC-55 | REV-003 | PASS | Confirmation states two new versions, nothing deleted, content-only restore, current title preserved |
| AC-56 | REV-003 | PASS | Count 3 → 5; newest rows are “Восстановление” + “Снимок перед восстановлением”; snapshot body equals the pre-restore body; title unchanged; detail and list refresh |
| AC-57 | REV-004 | PASS with note | Missing post/revisions → “Запись не найдена.”; revision-restore 409 is not reachable because the browser MSW setter is not exposed (unit-covered) |

### Tests and gates (AC-62..AC-66)

| AC | Result | Evidence |
|---|---|---|
| AC-62 | NOT RE-RUN | e2e-only step; the validation report records 165/165 Jest tests. T16 adds no unit code |
| AC-63 | PASS | All scenarios rely on the MSW module-level session flag; the full-reload caveat is documented and handled by client-side navigation/re-login |
| AC-64 | PASS | `testDir` discovery: 60 tests in 5 files; 20/20 tests pass on Chromium (19 T16 + smoke). Firefox/WebKit are not run |
| AC-65 | PARTIAL | `yarn test:e2e` and `yarn lint` are green; `yarn test`/`yarn build` were not re-run by QA and remain build-verifier scope |
| AC-66 | PASS | `yarn lint` exit 0; stylelint alignment unaffected |

## MSW-only vs real backend (O3)

| Surface | Verified in MSW e2e | Real-backend O3 (not claimed) |
|---|---|---|
| Login/logout | 204 flow, anonymous /me, invalid 401, locked 429 + `Retry-After`, expiry redirect | `bs_session` httpOnly/Secure/SameSite/host-only flags, Max-Age, real `/me` |
| Public read | Published-only list, detail, 404 for draft/unknown, no admin controls | Real visibility, CORS/preflight, `PUBLIC_READ` behaviour |
| CRUD | Create 201 → detail, edit version increment, 409 version conflict, slug 409, delete/restore/purge, client 413 pre-check | `Location`, real `X-Current-Version`, real 413 status/body, Origin 403, 5xx |
| Revisions | Metadata, viewer, empty/404, restore +2/snapshot/title | Real `restore-snapshot` body equality, real revision-restore 409 |
| Session caveat | MSW session is a module flag: a full reload loses it; per-page mock DB; no shared second tab | Cookie persists across reloads/tabs |

O3 was not executed: no API is running on `:8200` and no imported DB/bootstrap admin was available. `frontend-plan.md` §6.3 remains the real-backend matrix.

## Failures and flakes

**Final run: none.** No test was skipped or retried.

Test-code issues found and fixed during authoring:

1. `REV-004` used `getByRole('link', { name: /02 ноября 2022/ })`, which also matched the admin edit link's accessible name (`Редактировать: …`). Anchored the regex to `^02 ноября 2022`. First full run was 18 passed / 1 failed; the next run was 19/19.
2. `REV-004` empty-state assertion matched both the visually hidden results live region and the visible paragraph. Switched to the stable `[data-qa="revisions-empty"]` hook.
3. `PR-003` asserted `data-testid="post-not-found"` for `/posts/not-a-number`; that branch renders the same heading/back link without the test id (only the fetched-404 branch carries it). The test now asserts the heading and back link.

No product failure was observed. Known non-blocking product notes from review remain:

- **M-13** — after session expiry the `expiredNotice` is not consumed; an unauthenticated ex-admin who navigates back to a public route can be redirected to `/login` again until a login or full reload. The e2e expiry test verifies the redirect, one notice, and `returnTo` re-login; it does not assert the public-route edge.
- **M-14** — revisions list/viewer/restore 403 still use generic copy. The browser MSW handlers cannot produce that 403, so this is not e2e-covered.

## Not covered

- **O3 real-backend matrix**: cookie flags, CORS preflight/Origin 403, real `409`/`429` headers, real `413`, restore `+2` and pre-restore `restore-snapshot` body equality.
- **Firefox/WebKit projects** (Chromium is the only installed/run browser).
- **AC-35** authenticated status filter and pagination (seed has 4 posts); **AC-37** loading/empty/error toggles; **AC-47** server 400 form-level mapping; **AC-48** 403/5xx copy on list/detail; **AC-54** empty revision; **AC-57** revision-restore 409 and the no-header overwrite guard. All remain unit/component-covered.
- **AC-31** “visit `/login` while already authenticated” has no UI link and is unit-covered.
- **AC-62** Jest suite was not re-run by QA (test-only change; validation record 165/165).
- **Accessibility in a real browser** (axe/screen reader/contrast) and reduced-motion/zoom checks.
- **No separate `*.cases.md`** was added: T16's write scope names the four specs and two helpers; the canonical scenario sources are `frontend-plan.md` §6.2 and this report's matrix.

## Self-review

**Goal/AC coverage.** Every requested flow has an executable scenario: login success/invalid/429, guard redirect + `returnTo`, logout, expired-session notice/redirect, public published-only list/detail/404/no-admin-controls, create/edit/version conflict/slug conflict/413, delete/restore/purge, and revisions metadata/viewer/restore/empty/404. AC-27..AC-57 and AC-62..AC-66 are mapped above; items that cannot be driven through the browser MSW stack are named as unit/component-only rather than claimed.

**Evidence.** All exit codes are fresh from this step: `yarn test:e2e --list` (60 tests, 5 files), `yarn test:e2e --project=chromium` (20/20 tests on a clean server — 19 T16 + smoke), `yarn lint` (0 errors; 10 pre-existing advisory warnings), `yarn type-check` (0). The first full run exposed one locator collision; the final suite is green after test-only fixes. No production code, `status.json`, `metrics.json`, or `playwright.config.ts` was edited by QA.

**Alignment / drift.** The MSW caveat from `implementation.md` deviation 14 is handled explicitly: helpers never use `page.goto` after login, and `returnTo` flows use `submitLogin` without a reload. Test isolation relies on Playwright's fresh browser context, which re-creates the mock DB and session flag per test. The 409 version conflict is simulated by a direct `PUT` through the public mock API from the same page because a second tab cannot share the page-local mock state; this is test setup, not a production hook. No brittle sleeps or `any` were introduced.

**Environment hygiene.** The Playwright-managed `yarn dev` stopped after the final run; no listener remains on `:3000`/`:3100`. `next dev` generated an untracked `app/AGENTS.md`, which was removed. A pre-existing stale `next dev` on `:3000` (it served 404 for `/login`, so it was not serving this build) was stopped during cleanup; it was not part of the current app.

**Residual risk.** The e2e suite is MSW-only; a real-backend run could still surface cookie/CORS/header or real `restore-snapshot` differences (O3). M-13/M-14 remain non-blocking review notes.
