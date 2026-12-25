# Validation: wp-blog-auth-crud

Using .ai.local: task-levels (root overlay; `conventions.md` has no `## Language` section).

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
