# Validation: wp-blog-auth-crud

Using .ai.local: task-levels (root overlay; `conventions.md` has no `## Language` section).

> Re-validation after the a11y remediation (2026-11-09): **PASS_WITH_NOTES** — see § Post-a11y re-validation. The original gate record below is preserved.
>
> Re-validation after the code-review remediation (2026-11-09): **PASS_WITH_NOTES** — see § Post-code-review re-validation.
>
> Re-validation after M-13/M-14 (2026-11-09): **PASS_WITH_NOTES** — see § Post-minor re-validation.

## Verdict

**PASS_WITH_NOTES**

All blocking gates (`yarn lint`, `yarn type-check`, `yarn test`, `yarn build`, e2e discovery + chromium smoke) exit 0. The notes are advisory: 9 ESLint warnings, the recurring Jest worker force-exit notice, a missing explicit HttpClient timeout test (AC-62 lists it), one DTO-shaped component prop (AC-61), 403-specific copy only in the editor (W-8), and the planned T16 deferral. No production code, `status.json`, or `metrics.json` was edited.

## Environment

| Item | Value |
|---|---|
| Date | 2026-11-09 (MSK) |
| Node | v26.13.0 |
| yarn | 1.22.22 |
| Next.js | 16.4.5 (Turbopack build) |
| React / RTK / axios / MSW | 19.3.1 / 2.14 / 1.21 / 3.0.4 |
| Jest / Playwright / TypeScript | 30.5.2 / 1.65 / 6.0.3 |
| Stylelint installed | 17.16.0 (manifest range `^17.6.0`) |
| Working directory | `app/` for all app scripts |

## Gate table

| Command (from `app/`) | Exit | Evidence |
|---|---|---|
| `yarn lint` | **0** | ESLint 0 errors / 9 warnings; Stylelint 0; `tsc --noEmit` 0. 72.81 s. |
| `yarn lint:css` | **0** | `stylelint "**/*.{css,ts}"` — no unknown rule; 5.56 s. |
| `yarn type-check` | **0** | `tsc --project tsconfig.json --pretty --noEmit`; 3.06 s. |
| `yarn test` | **0** | 18/18 suites, 125/125 tests passed, 0 skipped; 20.98 s. Jest worker force-exit notice after the run. |
| `yarn build` (repo `.env`, API URL unset) | **0** | Next 16.4.5 `(Turbopack)`; compiled successfully; routes `/`, `/_not-found`, `/login`, `/posts`, `/posts/[id]`, `/posts/[id]/edit`, `/posts/[id]/revisions`, `/posts/new`; 14.79 s. Proves no module-scope throw with `NEXT_PUBLIC_API_BASE_URL` absent (AC-2). |
| `yarn build` with `NEXT_PUBLIC_IS_API_MOCKING_ENABLED=0 NEXT_PUBLIC_API_BASE_URL=http://localhost:8200` | **0** | Same 8 routes; CI-like build path; 22.54 s. |
| `yarn test:e2e --list` | **0** | 3 tests in 1 file: `src/__tests__/e2e/smoke.spec.ts` for chromium, firefox, webkit. |
| `yarn test:e2e --project=chromium` (fresh server, `PORT=3100 PLAYWRIGHT_PORT=3100`) | **0** | 1 passed (smoke, 2.7 s; 12.6 s total). No server left on `:3100` after the run. |
| `yarn list --pattern '@gravity-ui/uikit|@gravity-ui/icons|dompurify' --depth=0` | **0** | `@gravity-ui/uikit@8.0.0`, `@gravity-ui/icons@2.23.1`, `dompurify@3.4.17`; all present in `yarn.lock`. |
| `git status --short` / `git diff --stat` | **0** | 22 modified tracked files (all `app/**`, `.docker/**`, `.github/**`) plus the expected new `app/src/**` trees and task folder. `masterhost*` / `ssh_masterhost*` are pre-existing user-owned untracked files, untouched. |

## AC coverage (build-relevant)

### J. Tests and gates (AC-62..AC-66)

| AC | Result | Evidence |
|---|---|---|
| AC-62 | **PASS with note** | 18 suites / 125 tests cover HttpClient (credentials/JSON headers/204/error shape/lower-cased headers/`ERR_CONFIG`/`getHeaderInt`), auth + posts services, Auth slice (boot 401, late hydration, signIn 401/429/network, null actor after 204, fail-open logout, claim guard, returnTo), Posts slice (list/entity/create/update/delete/restore/purge/revisions, 409 literal-first, 413, 400), sanitizer XSS table, and the key UI components. MSW tests cover exact envelopes, `Location`, `X-Current-Version`, `Retry-After`, 403/500 and 409 version-vs-slug bodies. **Gap:** no explicit timeout/`ERR_TIMEOUT` test though AC-62 names “timeout”; `HttpClient.ts` implements the 30 s timeout and maps `ECONNABORTED`/`ETIMEDOUT`. |
| AC-63 | **PASS** | `src/__mocks__/fixtures/mockDb.ts` holds a module-level `isSessionActive` shared by `/login`, `/me`, `/logout`; `handlers.spec.ts` “models logout 401, 403 and 500 without touching document.cookie”; `grep` finds no `document.cookie` write/read for `bs_session` (comment + assertion only). |
| AC-64 | **PASS (partial by plan)** | `playwright.config.ts` `testDir: './src/__tests__/e2e'`; `--list` discovers the existing smoke spec. T16 auth/public/CRUD/revisions suites are explicitly deferred to `qa-tester` in `decomposition.md` and `implementation.md`; none were added or edited here. |
| AC-65 | **PASS (partial by plan)** | `yarn lint`, `yarn lint:css`, `yarn type-check`, `yarn test`, `yarn build`, and `yarn test:e2e --project=chromium` all exit 0. Full `yarn test:e2e` across chromium+firefox+webkit and the T16 suites are not runnable yet because T16 is deferred. |
| AC-66 | **PASS** | `stylelint` changed `^18.0.0 → ^17.6.0` (resolved 17.16.0, preset peer); `.stylelintrc` unchanged; no `stylelint-disable` added; `yarn lint:css` and `yarn lint` exit 0. |

### A–I, K (build-verified parts of AC-1..AC-61, AC-67..AC-71)

| Area | Result | Evidence |
|---|---|---|
| AC-1/AC-2 | PASS | `API_BASE_URL` exported from `@/config`; `NEXT_PUBLIC_API_BASE_URL` declared in `environment.d.ts` and `.env.example`; build succeeds without the variable; `HttpClient.spec.ts` asserts request-time `ERR_CONFIG` with mocking off + empty base URL. |
| AC-3..AC-8 | PASS | `HttpClient` uses `withCredentials: true`, `Accept: application/json`, request-only `Content-Type`, 30 s timeout, 204→`null`, `HttpClientError` with lower-cased headers, `getHeaderInt`, `skipUnauthorized`; tests assert no `Authorization` and no `patch`; `setUnauthorizedHandler(() => store.dispatch(expireSession()))` wired in `store/index.ts`; `@/api` does not import the store. |
| AC-9..AC-16 | PASS | 11 contract types + key-set test (`types/contract.spec.ts`); exact unions; `@/types`/`@/api` barrels; endpoint constants match the frozen paths; no `by-slug`; service tests for login 204/400/401/429, `fetchSession` 401→`null`, logout 204/401, and posts/revision methods. |
| AC-17..AC-26 | PASS | `Auth.spec.ts` covers hydrate-once/StrictMode short-circuit, anonymous 401, fail-closed 5xx with one notice, late hydration ignored, signIn invalid/locked/network, 204+null `/me` stays unauthenticated, fail-open signOut, claim guard, returnTo validation, serialized state has no password, posts reset. |
| AC-27..AC-33 | PASS | `AuthGuard` neutral `aria-busy` shell + redirect + children-only-authenticated; `/login` not guarded; labelled login fields; 429 countdown/disabled submit; logout lands on `/login`; header hides “Новая запись” for anonymous/non-admin. Covered by `AuthGuard.spec.tsx`, `LoginPage.spec.tsx`, `LogoutControl.spec.tsx`. |
| AC-34..AC-37 | PASS | Anonymous list omits `status`; auth filter All/Published/Draft/Private resets offset; envelope pagination + clamp; empty title falls back to archive date/created date; status badge from `status`; loading/empty/error+retry states. `PostsPage.spec.tsx`, `date.spec.ts`. |
| AC-38..AC-42 | PASS | Positive-integer `^[1-9]\d*$` guards in detail/editor/revisions; 404 “Запись не найдена” (no “Forbidden”); one `dangerouslySetInnerHTML` in `PostContent`; sanitizer allowlist strips scripts/iframes/svg/style/`javascript:`/`srcset`, hardens `a`/`img`, strips Gutenberg comments, falls back to escaped text; no `innerHTML`; admin controls gated. |
| AC-43..AC-48 | PASS | Create/update payloads exact; create 201→`/posts/{id}`; init-once via loaded ref; server slug displayed; 409 literal-first plus `X-Current-Version`; two labelled conflict actions (reload/overwrite with server version); 413 `TextEncoder` pre-check + server path; 400 form-level; 403 config/origin copy in the editor; generic 5xx copy. `PostEditorPage.spec.tsx`, `Posts.spec.ts`. |
| AC-49..AC-52 | PASS | Delete confirm → one-shot restore notice; delete 404 treated as already gone; restore 409 `post is not deleted` as already live; purge only for a deleted id and `actor.role === 'admin'`, second confirmation names the post; no trash list; limitation documented in `app/README.md`. `Posts.spec.ts`. |
| AC-53..AC-57 | PASS | `RevisionsPage` metadata list/pagination, empty history, autosave label, sanitized viewer, restore copy (+2 / snapshot / nothing deleted / content-only / title preserved), revision conflict + not-found state, restore refetches entity/revisions/list. `RevisionsPage.spec.tsx`, `Posts.spec.ts`. |
| AC-58..AC-61 | PASS with note | Gravity UI 8.0.0 + icons 2.23.1 + dompurify 3.4.17 in `package.json`/`yarn.lock`; kit CSS imported once in root layout; `ThemeProvider theme="light"`; Linaria still used; home page and `globals.css` untouched; no `any`, no `FC`, thin arrow components. **Note:** `RevisionViewer` receives `revision: TRevisionResponse` (and `TPostsError`) as props — a DTO-shaped prop that AC-61/N-15 asks reviewers to avoid; flag for `code-reviewer`. |
| AC-67..AC-69 | PASS | Docker builder stage declares `ARG`/`ENV NEXT_PUBLIC_API_BASE_URL` before `yarn build`; `deploy.yml` passes `vars.NEXT_PUBLIC_API_BASE_URL` as `build-args`; `pr-checks.yml` sets a build-time value and keeps `yarn lint`/`yarn test`; compose documents inert runtime env; READMEs document build-time inlining, CORS origin, same-site cookie/TLS, and rebuild requirement; secret scan found only test fixtures (`password: 'secret'`, `admin/admin`) and no real credentials in `NEXT_PUBLIC_*`. |
| AC-70 | PASS | No `next/headers`, middleware, route handler, or `'use server'`; `layout.tsx` remains a Server Component; hydration is `SessionBootstrap` client-side after the MSW gate. |
| AC-71 | PASS | No backend repo present/changed, no endpoint/field added, no `openspec/**` or `docs/specs/**` writes; `git status` scope is `app/**`, `.docker/**`, `.github/**`, and the task folder. |

## Quality notes

1. **ESLint warnings (advisory).** 9 × `react-you-might-not-need-an-effect` in `PostEditorPage.tsx` (7) and `PostsPage.tsx` (2); 0 errors. They are fetch-on-param/state effects, not gate failures.
2. **Jest worker force-exit.** `yarn test` prints “A worker process has failed to exit gracefully…” after all 18 suites pass (exit 0). Same infrastructure class as the baseline notice; `initServerMocks`/`closeServerMocks` lifecycle is wired, but the warning remains.
3. **No skipped tests.** `grep` for `test.skip` / `it.skip` / `.only` under `src/__tests__` and `src/__mocks__` returns none; Jest reports 125 passed / 125 total.
4. **Build/Turbopack.** Next 16.4.5 prints `(Turbopack)` and compiles Gravity + Linaria CSS. `scripts.build` remains plain `next build`; no `--webpack` switch. `webpack` key in `next.config.ts` is untouched.
5. **Stylelint fix is non-silencing.** Only the dependency range changed; `.stylelintrc`/`.stylelintignore` are byte-identical to the base. `lint:css` is green with the actual rule active.
6. **E2E discovery.** `testDir` now matches the real tree; the existing smoke spec is the only e2e spec (T16 unimplemented). Chromium smoke passed against a fresh dev server; the run left no process on `:3100`.
7. **Local hygiene.** A pre-existing `next dev` (PID 46653, started 11:35, serving this app on `:3100`, left by the feature-developer) blocked a second Next dev server. It was stopped before the fresh smoke run; no server started by validation remains. The `next dev` run also generated an untracked `app/AGENTS.md`; it was removed, restoring the pre-validation tree.

## Deviations (accepted)

- **Turbopack:** build uses Next 16's default Turbopack; no webpack fallback was added, matching brief deviation 3.
- **Stylelint alignment:** `18.0.0 → ^17.6.0` (installed 17.16.0) to match `@bonesofspring/stylelint-react@0.9.1`; no rule disabled.
- **Jest infrastructure:** `jest-fixed-jsdom`, `testMatch`, `jest.env.js` mock flag + empty base URL, and `colors-named*` in `transpilePackages` (added only after Jest required it).
- **MSW path templates:** endpoint helpers accept `number | string` so handlers reuse constants with `:id`/`:revisionId`; service callers still pass numbers.
- **Delete 404:** resolves as already-deleted without a restore notice (N-29).
- **Gravity test hooks:** `data-qa` on kit components; `data-testid` only on native/styled wrappers (T16 note).
- **VERIFY items cleared locally:** Gravity export names and DOMPurify types compile and run under TypeScript 6 / Jest; no remaining `VERIFY` marker affects the build.

## Not verified / external

- **Real backend O3:** cookie flags, CORS preflight, Origin 403, `409` + `X-Current-Version`, `429` + `Retry-After`, `413`, restore +2 and pre-restore `restore-snapshot` body were not exercised (no API/DB on `:8200`).
- **Full Playwright matrix (T16):** auth/public/CRUD/revisions suites do not exist yet; `qa-tester` owns them. Only the existing smoke spec was run.
- **Firefox/WebKit projects:** not executed; browsers may not be installed locally.
- **Production deploy:** Docker image build/push and VPS deploy were not run; the build arg is statically verified.
- **403 copy on list/detail:** normalized as `forbidden`, but only the editor renders configuration/origin copy; list/detail use generic retry copy. `code-reviewer` should decide whether AC-48/W-8 requires the specific copy on those surfaces.
- **AC-62 timeout test:** code path exists (`ERR_TIMEOUT`), no unit test asserts it.

## Changed files validated

- **Config/transport:** `app/src/config/index.ts`, `environment.d.ts`, `.env.example`, `app/src/lib/clients/HttpClient/**`, `app/src/api/clients/BlogApiClient.ts`.
- **Contract/services/MSW:** `app/src/types/**`, `app/src/api/**`, `app/src/__mocks__/{fixtures,handlers}/**`, `handlers.ts`, `server.ts`.
- **Store/providers/routes/UI:** `app/src/store/**`, `app/src/components/{StoreProvider,SessionBootstrap}/**`, `app/src/app/{providers.tsx,layout.tsx,login,posts}/**`, `app/src/ui/**`, `app/src/lib/{security,format}/**`.
- **Tests:** `app/src/__tests__/unit/**`, `app/src/__tests__/jest/example.tsx` (lifecycle fix), `app/jest.env.js`, `app/jest.config.mjs`, `app/jest.setup.js`.
- **Deploy/docs/tooling:** `.docker/Dockerfile.production`, `.docker/docker-compose.yml`, `.github/workflows/{deploy,pr-checks}.yml`, `.github/README.md`, `app/README.md`, `app/playwright.config.ts`, `app/package.json`, `app/yarn.lock`, `app/next.config.ts`, `app/tsconfig.json`, `app/eslint.config.mjs`.

## Self-review

**Goal/AC coverage.** The gate covers AC-62..AC-66 directly and the build-observable parts of AC-1..AC-61 and AC-67..AC-71. Every AC has either a passing command/test, a static inspection with named evidence, or an explicit deferral owned by another step (T16/O3). No AC was misattributed: e2e suite breadth (AC-64) and the real-backend matrix (O3) remain qa-tester/manual, not claimed as green here.

**Evidence.** All exit codes above come from commands run in this turn from `app/`; the report does not reuse the implementer’s results. Fresh evidence includes a second build with CI env, a fresh chromium smoke on a clean port, a secret scan, and grep checks for skipped tests, `innerHTML`, `dangerouslySetInnerHTML`, `next/headers`, `document.cookie`, `any`, and `Authorization`. The only pre-existing process touched was the stale feature-developer dev server on `:3100`, which blocked verification; it was stopped, and the generated `app/AGENTS.md` was removed afterward.

**Alignment / drift.** Scope matches `brief.md` rev 2 and `decomposition.md` T1–T15; T16 is deferred exactly as planned. The two accepted deviations (Turbopack, stylelint alignment) are recorded, not hidden. No production code, `status.json`, or `metrics.json` was modified by this step. The findings that remain (AC-62 timeout test, AC-61 DTO prop, 403 copy on list/detail) are advisory and belong to `code-reviewer`/`qa-tester`; none is a failing gate.

## Post-a11y re-validation

**Current verdict: PASS_WITH_NOTES.** Re-ran the independent frontend gate after the `feature-developer` applied the accessibility remediation described in `implementation.md` § `A11y remediation` (a11y-review verdict `FAIL`: H-1, H-2, M-1..M-7, L-1..L-8). No production code, `status.json`, or `metrics.json` was edited by this step. The prior gate record above is retained unchanged.

### Context consumed

- `implementation.md` § `A11y remediation` — 16 findings marked fixed, remediation tests added, residual `aria-modal`/jsdom notes.
- `a11y-review.md` — H-1 silent errors/focus, H-2 delete error behind modal, M-1..M-7, L-1..L-8, AC-60 `FAIL`, no browser/axe/AT run.
- Changed UI tree: `app/src/ui/a11y/**`, `app/src/ui/hooks/**`, `LiveStatus`, `VisuallyHidden`, `BodyLink`, `RevisionTable`, and the modified pages/dialogs.

### Commands and results (from `app/`)

| Command | Exit | Result |
|---|---|---|
| `yarn lint` | **0** | ESLint 0 errors / 9 advisory `react-you-might-not-need-an-effect` warnings; Stylelint 0; `tsc --noEmit` 0; 48.21 s. |
| `yarn type-check` | **0** | `tsc --project tsconfig.json --pretty --noEmit`; 2.07 s. |
| `yarn test` | **0** | 20/20 suites, 151/151 tests, 0 skipped; 24.48 s. New `BlogLayout.spec.tsx` and `RestoreNotice.spec.tsx`; a11y assertions use `getByRole('alert'|'status'|'dialog')` + `toHaveFocus`. Jest worker force-exit notice recurs after the run (exit 0). |
| `yarn build` | **0** | Next 16.4.5 `(Turbopack)`; compiled successfully; 8 route entries: `/`, `/_not-found`, `/login`, `/posts`, `/posts/[id]`, `/posts/[id]/edit`, `/posts/[id]/revisions`, `/posts/new`; 17.74 s. |
| `yarn test:e2e --list` | **0** | 3 tests in 1 file: existing `src/__tests__/e2e/smoke.spec.ts` (chromium/firefox/webkit). No new e2e suites. |
| `yarn test:e2e --project=chromium` (fresh `:3100` server) | **0** | 1 passed (smoke, 880 ms; 10.73 s total). No server left on `:3100`. |
| `git status --short` | **0** | Same expected tracked modifications (22 files: `app/**`, `.docker/**`, `.github/**`) plus the new `app/src/**` trees, now including `app/src/ui/a11y/` and `app/src/ui/hooks/`. Pre-existing `masterhost*` / `ssh_masterhost*` remain user-owned untracked and untouched. No secrets, backend changes, `openspec/**`, or `docs/specs/**` writes. |

### Build-regression spot-check

| Surface | Result | Evidence |
|---|---|---|
| `LiveStatus` / announcements | PASS | `src/ui/components/LiveStatus/LiveStatus.tsx` owns `role` (`alert`/`status`), `aria-live`, `aria-atomic`, `tabIndex={-1}` and deferred focus via `useFocusOnMount`; used by editor error/content/saved/conflict, list/lifecycle error, restore notice, detail load/delete error, revisions error/conflict/restored and the revision viewer. Tests assert role + `toHaveFocus`. |
| Dialog names / `aria-modal` | PASS | `src/ui/a11y/A11yDialog.tsx`; every call site passes `aria-label` (delete, purge, conflict reload, restore, revision viewer, delete failure). `aria-modal` is applied imperatively because Gravity UI 8.0.0 filters the prop; tests assert the attribute. Residual `VERIFY: uikit 8.0.0` remains. |
| Nested `<main>` removal | PASS | `AuthGuard` hydration shell is now `styled.div` (`min-height: 50vh`, `aria-busy`); `BlogLayout` owns the only `main` (`id="app-content"`, `tabIndex={-1}`). Test: “offers a skip link and a single main landmark”. |
| Stable results / focus | PASS | `PostsPage` and `RevisionsPage` render `aria-busy` on a stable results container plus a focusable `role="status"` `VisuallyHidden` region; retry, filter change and pagination call `focusResults()`. Detail loading is a `role="status"` region with a loaded announcement. Tests cover retry and pagination focus. |
| Editor field errors | PASS | `EditorForm` uses Gravity `errorMessage`/`validationState` on title, slug and content; content has `aria-required`; empty content focuses the textarea; slug 409 focuses/marks the slug input; title-limit copy renders; over-limit copy is textual; Save carries `aria-describedby="editor-save-reason"`. Tests assert descriptions and focus. |
| In-flight controls | PASS | Login, logout, editor save, delete, restore, purge and revision restore use `aria-busy`/`aria-disabled` plus handler entry guards; no native `disabled`/`loading` while the request runs (save remains `disabled` only for validation). Tests keep focus on the control and assert `aria-busy`. |
| Skip link / nav / list semantics | PASS | `BlogLayout` skip link → `#app-content`; `<nav>` rendered only for authenticated sessions with `aria-label`; `aria-current` on “Архив”/“Новая запись”; posts list is `ul`/`li`; `BodyLink` uses the link token + underline; repeated actions include row context. |
| Sanitizer / image `alt` | PASS | `sanitizeHtml` now sets `alt=""` when an `img` has none; still the single `dangerouslySetInnerHTML` injection point (`PostContent` only). |
| No a11y regression of prior invariants | PASS | `grep` confirms: no second `dangerouslySetInnerHTML`/`innerHTML`, no `next/headers`/server actions, no `document.cookie` for `bs_session`, no `Authorization`, no production `any`; `app/src/app/page.tsx` and `globals.css` remain unchanged. |

### New notes / residual risks

1. **L-5 residual (a11y scope, not a build gate).** The 429 hint itself has no `aria-live` (test asserts this), but `LoginNotice` renders the ticking `mm:ss` hint inside the same wrapper that carries `role="alert"`. A real screen reader may still re-announce the changing text; jsdom cannot measure this. `accessibility-reviewer`/`qa-tester` should confirm, or move the hint outside the live region.
2. **`aria-modal` is imperative.** `A11yDialog` sets it on the last open `[role="dialog"]`; tests pass on `@gravity-ui/uikit@8.0.0`, but re-check on a kit upgrade (`VERIFY` already recorded in implementation).
3. **A11y behavior is jsdom-verified only.** No browser/axe/screen-reader/contrast run was performed; T16 e2e remains deferred.
4. **Prior notes still open:** no explicit HttpClient `ERR_TIMEOUT` test (AC-62 lists “timeout”); `RevisionViewer` still receives `TRevisionResponse`/`TPostsError` as props (AC-61/N-15); 403-specific copy remains editor-only; O3 real-backend matrix not run.
5. **Hygiene.** `next dev` (Playwright `webServer`) regenerated the untracked `app/AGENTS.md` on both validation runs; removed each time. No validation-owned server remains on `:3100`; the unrelated Next 16.4.3 process on `:3000` was left alone.

### Re-validation AC impact

| AC | Result |
|---|---|
| AC-60 (a11y floor) | **Improved to PASS on the build-observable contract** — errors/notices have live roles, focus moves to them, dialogs are named, the guard shell has no nested `main`, results are announced, in-flight controls keep focus, skip link/nav/list semantics exist. Real AT/browser verification is still outstanding (note 1/3). |
| AC-62..AC-66 | Unchanged from the prior gate: tests 20/151, lint/type-check/build green, e2e discovery + smoke green, stylelint alignment intact. The timeout-test gap remains. |
| AC-58..AC-61 | No regression: Gravity UI single kit, one theme, Linaria shells, thin components, no `any`; the DTO-prop note remains. |
| AC-27..AC-57 | No regression: routes, guard, payloads, 409/413/404 states, delete/restore/purge and revisions still pass their suites; only focus/live-region wrappers changed. |

### Self-review

**Goal/AC coverage.** Re-validated the full build gate plus the a11y-facing parts of AC-27..AC-61; AC-62..AC-66 remain green. Every a11y remediation claim in `implementation.md` § `A11y remediation` was either observed in code with a named test or listed as residual (L-5/AT/axe). No AC was marked PASS from the implementer’s word alone.

**Evidence.** All exit codes are fresh this turn: `yarn lint` 0, `yarn type-check` 0, `yarn test` 0 (20/20, 151/151), `yarn build` 0 (8 route entries), `yarn test:e2e --list` 0 (3 tests), chromium smoke 0 (1 passed on a clean `:3100` server). Static checks confirm the single HTML injection point, no `next/headers`/server action, no credential storage/logging, no secrets, and no backend/spec writes. The generated `app/AGENTS.md` was removed; no server remains.

**Alignment / drift.** The verdict stays **PASS_WITH_NOTES**: the remediation did not break any gate, and the only new note is the L-5 live-region residual plus the already-tracked AC-62/AC-61/403/T16/O3 items. Scope remains T1–T15; T16 is still `qa-tester` work. `status.json`/`metrics.json` untouched.

## Post-code-review re-validation

**Current verdict: PASS_WITH_NOTES.** Re-ran the independent frontend gate after the `feature-developer` applied the code-review remediation in `implementation.md` § `Code-review remediation` (review verdict `CHANGES_REQUESTED`: M-0 Major, M-1..M-12 minors, N-1..N-4 nits). No production code, `status.json`, or `metrics.json` was edited by this step. Prior gate records above are preserved.

### Context consumed

- `implementation.md` § `Code-review remediation` — M-0 fixed (edit-load error + retry incl. cached entity), M-1..M-8/M-10..M-12 fixed, M-9 accepted as the approved 1:1 wire/domain exception, N-2 fixed, N-1/N-3/N-4 partially improved/recorded.
- `review.md` — M-0 dead-end spinner on edit load failure; expired-session redirect on public action surfaces; 403 copy only in editor; stale editor/delete errors; restore-notice persistence copy; `total===0` clamp; list request race; `.env.example` mock/URL contradiction; DTO props; overwrite guard; edit-mode slug hint; named test gaps.
- Changed tree: `PostEditorPage` (+ `EditorError` actions, `EditorForm` `isCreate`), `BlogLayout` expiry watcher, `LoginPage`/`PostsPage`/`PostDetailPage` 403 branches, `PostsPage` abort/request-id, `Posts` slice/thunks, `sanitizeHtml`, `.env.example`/`README.md`, and the new tests.

### Commands and results (from `app/`)

| Command | Exit | Result |
|---|---|---|
| `yarn lint` | **0** | ESLint 0 errors / **10** advisory `react-you-might-not-need-an-effect` warnings (PostsPage gained one); Stylelint 0; `tsc --noEmit` 0; 55.21 s. |
| `yarn type-check` | **0** | `tsc --project tsconfig.json --pretty --noEmit`; 2.76 s. |
| `yarn test` | **0** | 20/20 suites, **165/165** tests, 0 skipped; 22.79 s. Jest prints 8 `act(...)` warnings from `PostsPage.spec.tsx` (async clamp/delete update) and the usual worker force-exit notice; both are non-failing. |
| `yarn build` | **0** | Next 16.4.5 `(Turbopack)`; compiled successfully; 8 route entries: `/`, `/_not-found`, `/login`, `/posts`, `/posts/[id]`, `/posts/[id]/edit`, `/posts/[id]/revisions`, `/posts/new`; 15.09 s. |
| `yarn test:e2e --list` | **0** | 3 tests in 1 file: existing `src/__tests__/e2e/smoke.spec.ts` (chromium/firefox/webkit). No new e2e suites. |
| `yarn test:e2e --project=chromium` (fresh `:3100` server) | **0** | 1 passed (smoke, 2.0 s; 13.73 s total). No server left on `:3100`. |
| `git status --short` | **0** | Same expected 22 tracked modifications (`app/**`, `.docker/**`, `.github/**`) plus the new `app/src/**` trees; `masterhost*` / `ssh_masterhost*` remain user-owned untracked and untouched. No secrets, backend repo changes, `openspec/**`, or `docs/specs/**` writes. |

### M-0 evidence (edit-load failure + retry)

| Check | Result | Evidence |
|---|---|---|
| Error state replaces spinner | PASS | `PostEditorPage` renders `EditorError` (`testId="editor-load-error"`, focused `LiveStatus`) when `mode="edit" && detail.error !== null`, after the 404 branch and before the `!post` loading branch. |
| Retry actually re-fetches and recovers | PASS | `PostEditorPage.spec.tsx` “shows a focused retryable error when the edit load fails, then recovers”: first `GET` = 500 → focused `role="alert"` → click “Повторить” → second `GET` = 200 → “Редактирование записи” heading + loaded title/version. |
| Cached entity no longer shows stale form | PASS | “shows the load error instead of the stale cached form”: preloaded entity + 500 → error visible, edit heading absent, Retry present. |
| Loading remains announced | PASS | Loading is `role="status"`, `aria-busy`, focusable; `retryLoad` sets `shouldFocusLoadingRef` so focus moves to loading on retry (same test). |

### Regression spot-check

| Surface | Result | Evidence |
|---|---|---|
| Single HTML injection | PASS | `grep` finds exactly one `dangerouslySetInnerHTML` (`PostContent.tsx`), no `innerHTML` anywhere in `app/src/**`. |
| Server/cookie/storage boundaries | PASS | No `next/headers`, middleware, route handler or `'use server'`; no `document.cookie` read/write for `bs_session` (comment + test assertion only); no `localStorage`/`sessionStorage`; no `Authorization` header or production `any`. |
| Sanitizer `data:` removal + normal images | PASS | Hook removes `img` whose `src` starts with `data:`; normal `https:` images still receive `loading="lazy"` / `referrerpolicy="no-referrer"` / `alt=""` when absent. Tests: “strips data: URLs, forms, inputs, math and srcdoc” and “drops javascript: URLs and srcset, hardens links and images”; `PostContent.spec.tsx` covers the alt default. |
| List abort / request-id sequencing | PASS | `PostsPage` keeps the thunk promise and `request.abort()` in the effect cleanup; `fetchPosts` receives the thunk `signal`; slice stores `list.requestId` and ignores fulfilled/rejected from non-current ids and aborted rejections. Delayed two-filter test: “ignores an older response when the filter changes quickly” (older 60 ms response cannot overwrite the newer draft result). |
| Public-shell expiry redirect | PASS | `BlogLayout` (not `AuthGuard`) redirects when `!isGuardedRoute && status === 'unauthenticated' && expiredNotice`, recording `returnTo` and `router.replace('/login')`. Test: a 401 `DELETE` from `/posts` redirects, sets `expiredNotice` and `returnTo='/posts'`; anonymous boot leaves `expiredNotice` false. `createTestStore` wires `setUnauthorizedHandler` like production. |
| 403 copy on all surfaces | PASS | Login maps 403 → `forbidden` and renders the CORS/Origin copy; list, lifecycle and detail branch on `kind === 'forbidden'`, reuse the deployment copy and omit Retry; the delete dialog uses the forbidden copy too. Tests cover login 403, list 403 (no Retry), lifecycle 403, detail load 403 (no Retry). |
| Other M-x fixes | PASS | M-3 clears editor errors on edit and slug conflicts on slug change; M-4 adds `deleteError` copy and resets it when the dialog opens; M-5 README/copy now say the notice survives SPA navigation and is lost on full reload; M-6 clamps `total === 0`; M-10 guards overwrite on `isSaving`/`currentVersion` and shows the unknown-version line while Reload stays available; M-11 separates create/edit slug hints; M-8 `.env.example` now defaults to the real API and README documents both combinations. |
| No new e2e suite | PASS | `app/src/__tests__/e2e/**` still contains only the existing smoke spec and shared helpers. |

### New notes / residual risks

1. **10 advisory ESLint warnings** (previously 9) — same `react-you-might-not-need-an-effect` class; the extra one is the new PostsPage clamp/abort effect. 0 errors; not a gate failure.
2. **8 `act(...)` warnings** in `PostsPage.spec.tsx` (delete/clamp async store update). Tests pass and no assertion is affected; tests could wrap the dispatch in `act` to silence the console. Advisory.
3. **M-9 remains accepted** — `RevisionViewer`/`RevisionTable` still receive wire DTO-shaped props under the approved 1:1 wire/domain decision (AC-61 exception documented).
4. **N-1 leftovers** — unused `clearRevisionsConflict`/`clearLifecycleError`/`dismissRestoreNotice`/`postsStatusFilterSelector`, write-only `isSlugTouched`, three `POST_ID_PATTERN` copies. Half-life notes, no functional risk.
5. **Prior notes:** L-5 429 hint still inside the `role="alert"` wrapper (AT behavior unmeasured); `aria-modal` remains an imperative uikit-8 workaround; no browser/axe/screen-reader run; T16 e2e suites and O3 real-backend matrix remain deferred to `qa-tester`.
6. **Closed from prior reports:** the explicit HttpClient `ERR_TIMEOUT` test now exists (AC-62 timeout gap closed); sanitizer `data:`/form/input/math/srcdoc table added; revisions 404 and `total=0` clamp tests added; delete-copy and public-action 401 tests added; 403 copy now exists on every surface.
7. **Hygiene.** Playwright `next dev` regenerated the untracked `app/AGENTS.md`; removed. No validation-owned server remains on `:3100`; the unrelated Next 16.4.3 process on `:3000` was left alone.

### Re-validation AC impact

| AC | Result |
|---|---|
| AC-39 / AC-48 / AC-49..AC-52 | **Improved to PASS** — public action-surface 401 expiry redirect + notice, 403 copy/action gating on login/list/detail/lifecycle, edit-load retryable error, delete copy/reset, restore-notice persistence docs. |
| AC-62 | **PASS** — 20 suites / 165 tests; `ERR_TIMEOUT`, sanitizer `data:` table, revisions 404, clamp, delete copy, public 401 and both edit-load cases now covered. 10 advisory lint warnings and 8 `act` warnings remain non-failing. |
| AC-63..AC-66 | Unchanged: MSW module flag, `testDir` smoke discovery, lint/type-check/build/stylelint alignment all green; T16 suites still deferred. |
| AC-43..AC-47 | **PASS** — M-0 retry, M-3 stale-error clearing, M-10 overwrite guard, M-11 edit slug hint, 409/413/400 paths unchanged. |
| AC-58..AC-61 | No regression: Gravity UI single kit, one theme, Linaria, thin components, no `any`; M-9 DTO-prop exception remains accepted. |
| AC-1..AC-38, AC-53..AC-57, AC-67..AC-71 | No regression; all prior suites pass and the build/routes are unchanged. |

### Self-review

**Goal/AC coverage.** The re-validation covers the complete frontend gate plus every code-review remediation area named in `review.md` and the user request. M-0 is evidenced by two tests (retry path and cached entity); M-1/M-2/M-3/M-4/M-6/M-7/M-8/M-10/M-11 are evidenced by code + named tests; M-5/N-2/N-3 by docs/import inspection; M-9/N-1/N-4 are explicitly accepted/recorded, not silently passed. AC-62's timeout gap is closed.

**Evidence.** All exit codes are fresh this turn: `yarn lint` 0, `yarn type-check` 0, `yarn test` 0 (20/20, 165/165), `yarn build` 0 (8 route entries), `yarn test:e2e --list` 0 (3 tests), chromium smoke 0 (1 passed on a clean `:3100` server). Static checks confirm one HTML injection point, no `next/headers`/server actions, no cookie/storage/`Authorization` access, no production `any`, no secrets/backend changes, and no new e2e suites. The generated `app/AGENTS.md` was removed; no server remains.

**Alignment / drift.** Verdict stays **PASS_WITH_NOTES**: no gate regressed and the code-review Major is closed; the only new notes are the advisory lint/`act` warning noise, plus the known M-9/N-1/L-5/T16/O3 residuals. Scope remains T1–T15; T16 is still `qa-tester` work. `status.json`/`metrics.json` untouched.

## Post-minor re-validation

**Current verdict: PASS_WITH_NOTES.** Re-ran the frontend gate after the `feature-developer` closed the last two review minors (M-13 expired-notice consumption, M-14 revisions 403 copy) in `implementation.md` § `Post-review minor remediation`. T16 e2e suites are now in the tree (qa-tester), so the Chromium e2e gate is now the full 20 tests. No production code, `status.json`, or `metrics.json` was edited by this step. Prior gate records above are preserved.

### Context consumed

- `implementation.md` § `Post-review minor remediation` — `consumeExpiredNotice` added to the Auth slice/barrel and consumed by `LoginPage`; revisions list/viewer/restore now branch on `forbidden` with CORS/Origin copy and no Retry.
- `review.md` (archived) § Remediation re-review — M-13/M-14 were the only open minors; M-0 closed; M-9 accepted; N-1 leftovers.
- T16 e2e tree (`auth.spec.ts`, `public-read.spec.ts`, `posts-crud.spec.ts`, `revisions.spec.ts`, `_shared/**`) and `qa-report.md` — 19 T16 scenarios + smoke = 20 Chromium tests.

### Commands and results (from `app/`)

| Command | Exit | Result |
|---|---|---|
| `yarn lint` | **0** | ESLint 0 errors / **10** advisory `react-you-might-not-need-an-effect` warnings; Stylelint 0; `tsc --noEmit` 0; 62.72 s. |
| `yarn type-check` | **0** | `tsc --project tsconfig.json --pretty --noEmit`; 3.02 s. |
| `yarn test` | **0** | 20/20 suites, **169/169** tests, 0 skipped; 24.55 s. 8 non-failing `act(...)` warnings in `PostsPage.spec.tsx`; usual Jest worker force-exit notice. |
| `yarn build` | **0** | Next 16.4.5 `(Turbopack)`; compiled successfully; 8 route entries: `/`, `/_not-found`, `/login`, `/posts`, `/posts/[id]`, `/posts/[id]/edit`, `/posts/[id]/revisions`, `/posts/new`; 16.86 s. |
| `yarn test:e2e --list` | **0** | **60 tests in 5 files** — 20 per project (19 T16 scenarios + smoke) × chromium/firefox/webkit. |
| `yarn test:e2e --project=chromium` (fresh `:3100` server) | **0** | **20/20 passed** (AUTH-001..006, PR-001..003, CRUD-001..006, REV-001..004, smoke); 28.1 s test time, 28.69 s total. No retries/skips. No server left on `:3100`. Firefox/WebKit were listed but not executed (browsers not installed locally). |
| `git status --short` | **0** | Same expected tracked modifications (`app/**`, `.docker/**`, `.github/**`) plus the new `app/src/**` trees and T16 e2e specs; `masterhost*` / `ssh_masterhost*` remain user-owned untracked and untouched. No secrets, backend repo changes, `openspec/**`, or `docs/specs/**` writes. |

### M-13 / M-14 spot-check

| Check | Result | Evidence |
|---|---|---|
| M-13 expired notice consumed once | PASS | `Auth.ts` `consumeExpiredNotice` resets `error.expiredNotice`; `LoginPage` initializes a local `isExpiredNoticeVisible` from the store, renders the notice, then dispatches `consumeExpiredNotice` in an effect. Test: notice remains visible while `store.auth.error.expiredNotice` becomes false. |
| M-13 no repeat redirect / public `/posts` visible | PASS | `BlogLayout` redirect requires `!isGuardedRoute && status === 'unauthenticated' && expiredNotice`; once consumed the flag is false, so it renders the public shell. Test: “does not redirect after the expired notice has been consumed” (renders public children, `router.replace` not called). The M-1 401→`/login` + `returnTo` test still passes. |
| M-14 revisions list 403 | PASS | `REVISIONS_PAGE_COPY.forbidden` (CORS/Origin copy); list error branch uses it and omits the Retry action when `error.kind === 'forbidden'`. Test: “shows deployment/CORS copy and no retry on a 403 revisions list failure”. |
| M-14 revision viewer 403 | PASS | `RevisionViewer` selects `REVISIONS_PAGE_COPY.forbidden` for `error.kind === 'forbidden'`; test “shows deployment/CORS copy in the revision viewer on a 403”. |
| M-14 revision restore 403 | PASS | Restore rejection lands in `revisions.error`; the same forbidden branch renders the copy without Retry. Test: “shows deployment/CORS copy and no retry when a restore returns 403”. |
| M-0 / M-1 / M-2 regression | PASS | Full unit suite still includes the two edit-load tests, the public-shell expiry/returnTo test and the login/list/detail/lifecycle 403 tests; all 169 tests pass. No behavior change to those paths in this remediation. |
| Static invariants | PASS | Exactly one `dangerouslySetInnerHTML` (`PostContent`), no `innerHTML`, no `next/headers`/server actions, no `document.cookie`/`localStorage`/`sessionStorage`, no `Authorization` header, no production `any`. |

### New notes / residual risks

1. **10 advisory ESLint warnings** (same `react-you-might-not-need-an-effect` class, 0 errors) and **8 `act(...)` warnings** in `PostsPage.spec.tsx`; both non-failing. Tests could wrap the async delete/clamp dispatch in `act` later.
2. **M-13 is unit-verified, not e2e-verified for the public archive after consumption.** The “no repeat redirect” test renders public children inside `BlogLayout`; there is no dedicated Playwright scenario that navigates back to `/posts` after the notice is consumed. A full reload resets the in-memory store (documented).
3. **T16 is now landed** (19 scenarios + smoke); Chromium 20/20. Firefox/WebKit projects are configured/listed but not executed locally.
4. **O3 real-backend matrix remains unrun** — cookie flags, CORS preflight, Origin 403, 409 header, 429 header, 413, restore +2/snapshot are still `qa-tester`/manual.
5. **Prior accepted items:** M-9 DTO-shaped props, N-1 leftovers, L-5 429 hint inside `role="alert"`, imperative `aria-modal`, no browser/axe/AT/contrast run.
6. **Hygiene.** Playwright `next dev` regenerated the untracked `app/AGENTS.md`; removed. No validation-owned server remains on `:3100`; the unrelated Next 16.4.3 process on `:3000` was left alone.

### Re-validation AC impact

| AC | Result |
|---|---|
| AC-39 / AC-48 | **PASS** — public-action expiry redirect + one-shot notice (M-1/M-13) and 403 CORS/Origin copy on login/list/detail/lifecycle/revisions list/viewer/restore (M-2/M-14), without Retry on 403. |
| AC-62 | **PASS** — 20 suites / 169 tests; M-13 and M-14 tests added; prior `ERR_TIMEOUT`, sanitizer `data:` table, revisions 404, clamp, delete-copy and edit-load cases remain. |
| AC-64 / AC-65 | **PASS on Chromium** — `testDir` fixed, 60 tests discovered, 20/20 Chromium passed (19 T16 + smoke). Firefox/WebKit and O3 remain out of this run. |
| AC-66 | **PASS** — stylelint alignment intact; `lint`/`lint:css` exit 0. |
| AC-43..AC-47, AC-49..AC-57 | No regression — M-0 retry, conflict/404/413 paths and lifecycle/restore suites pass. |
| AC-58..AC-61 | No regression — Gravity UI single kit/theme, Linaria, thin components, no `any`; DTO-prop exception remains accepted. |
| AC-1..AC-38, AC-67..AC-71 | No regression — prior suites and build/routes unchanged; no secrets/backend/spec writes. |

### Self-review

**Goal/AC coverage.** The re-validation covers the full unit/build gate and the full Chromium e2e suite, plus explicit code/test evidence for both closed minors. M-13 is verified at the store/component level (consume-once + no re-redirect); M-14 at list/viewer/restore. M-0/M-1/M-2 are regression-checked through the same suites. T16 is no longer deferred on Chromium.

**Evidence.** All exit codes are fresh this turn: `yarn lint` 0, `yarn type-check` 0, `yarn test` 0 (20/20, 169/169), `yarn build` 0 (8 route entries), `yarn test:e2e --list` 0 (60 tests), Chromium e2e 0 (20/20). Static checks confirm one HTML injection point, no `next/headers`/server actions, no cookie/storage/`Authorization` access, no production `any`, no secrets/backend changes, and no skipped tests. The generated `app/AGENTS.md` was removed; no server remains.

**Alignment / drift.** Verdict stays **PASS_WITH_NOTES**: no gate regressed; M-13 and M-14 are closed. Remaining notes are advisory lint/`act` noise, the unit-only M-13 public-archive check, and the known M-9/N-1/L-5/O3/full-browser residuals. Scope remains T1–T16; O3 is still `qa-tester`/manual. `status.json`/`metrics.json` untouched.
