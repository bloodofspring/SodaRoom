# Implementation: wp-blog-auth-crud

| field | value |
|---|---|
| slug | `wp-blog-auth-crud` |
| intent | `feature` |
| plan revision | 2 |
| attempt | `wp-blog-auth-crud-1794166835458-c089a801b52f58:step-2:feature-developer:attempt-1` |
| outcome | **completed** (T1–T15; T16 deferred to `qa-tester`) |
| language | artifacts en; product copy ru |

## Task checklist

| Task | Status | Evidence |
|---|---|---|
| T1 deps/tooling | done | `@gravity-ui/uikit@8.0.0`, `@gravity-ui/icons@2.23.1`, `dompurify@3.4.17`, `jest-fixed-jsdom@0.0.11`; `stylelint` aligned `18.0.0 → 17.16.0` (preset peer `^17.6.0`); `yarn lint` green; lockfile committed by the human |
| T2 config/http | done | `API_BASE_URL`, request-time `ERR_CONFIG`, axios client, 204→null, `HttpClientError`, `getHeaderInt`, `skipUnauthorized` |
| T3 types | done | 11 exact wire types + unions; key-set tests |
| T4 services | done | Auth/Posts methods, exact paths, `@/api` barrel (client, setter, error, endpoints, types) |
| T5 MSW | done | fixtures/records/seed/mock DB; handlers for auth/posts/revisions; 401/403/500 write + logout branches |
| T6 Auth store | done | `hydrateSession`, `signIn`, `signOut`, `expireSession`, `returnTo`, claim guard, no credentials in state |
| T7 Posts store | done | list/entity/editor/revisions/conflict/lifecycle; version adoption; revision conflict/notFound |
| T8 providers | done | `StoreProvider`, `SessionBootstrap`, `providers.tsx`, root layout (server component), Gravity CSS + theme |
| T9 guard/login/chrome | done | `AuthGuard`, `LoginPage`, `LogoutControl`, `BlogLayout`, `/login`, `posts/layout.tsx` |
| T10 posts list | done | public/admin list, filter, pagination, empty/loading/error, UTC date formatter, light palette scope |
| T11 detail/content | done | positive-integer route only, 404 state, `PostContent` + DOMPurify, admin gating |
| T12 editor | done | exact create/update payloads, init-once, 409 literal-first, 413 byte pre-check, 400 form-level, version adoption |
| T13 revisions | done | metadata paging, sanitized viewer, +2 restore copy, conflict/refetch, 404 state |
| T14 delete/restore/purge | done | delete confirm → one-shot notice → restore; admin-only two-step purge; no trash list |
| T15 deploy/config | done | builder-stage `ARG`/`ENV`, deploy build-args, PR build env, compose note, docs, Playwright `testDir` |
| T16 e2e suites | **deferred** | `qa-tester`; `testDir` fixed and smoke spec discovered/passing |

## Files by layer

**Config / transport** — `app/src/config/index.ts`; `app/environment.d.ts`; `app/.env.example`; `app/src/lib/clients/HttpClient/{HttpClient.ts,HttpClient.types.ts,HttpClient.utils.ts,index.ts}`; `app/src/api/clients/BlogApiClient.ts`.

**Types** — `app/src/types/{Auth,Post,Revision,Error}.types.ts`; `app/src/types/index.ts`.

**API** — `app/src/api/services/BlogApi/Auth/{Auth.endpoints.ts,Auth.apiMethods.ts,index.ts}`; `app/src/api/services/BlogApi/Posts/{Posts.endpoints.ts,Posts.apiMethods.ts,index.ts}`; `app/src/api/index.ts`.

**MSW** — `app/src/__mocks__/fixtures/{records.ts,seed.ts,mockDb.ts}`; `app/src/__mocks__/handlers/{auth.handler.ts,posts.handler.ts,postsWrite.handler.ts,postLifecycle.handler.ts,revisions.handler.ts,posts.shared.ts,index.ts}`; `app/src/__mocks__/handlers.ts`; `app/src/__mocks__/server.ts`.

**Store** — `app/src/store/slices/Auth/{Auth.ts,types.ts,utils.ts,index.ts}`; `app/src/store/slices/Posts/{Posts.ts,Posts.thunks.ts,Posts.extraReducers.ts,types.ts,utils.ts,index.ts}`; `app/src/store/index.ts`.

**Providers / app** — `app/src/components/StoreProvider/**`; `app/src/components/SessionBootstrap/**`; `app/src/app/providers.tsx`; `app/src/app/layout.tsx`.

**UI** — `app/src/ui/components/{AuthGuard,LogoutControl,LinkButton,PostContent,PostStatusLabel}/**`; `app/src/ui/layouts/BlogLayout/**`; `app/src/ui/pages/LoginPage/**`; `app/src/ui/pages/PostsPage/**` (+ `PostListRow`, `RestoreNotice`); `app/src/ui/pages/PostDetailPage/**`; `app/src/ui/pages/PostEditorPage/**` (+ `EditorForm`, `EditorConflict`, `EditorError`); `app/src/ui/pages/RevisionsPage/**` (+ `RevisionViewer`).

**Routes** — `app/src/app/login/page.tsx`; `app/src/app/posts/{layout.tsx,page.tsx,[id]/page.tsx,[id]/edit/page.tsx,[id]/revisions/page.tsx,new/page.tsx}`.

**Lib** — `app/src/lib/format/date.ts`; `app/src/lib/security/sanitizeHtml.ts`.

**Tests** — `app/src/__tests__/unit/**` (api, lib, mocks, store, types, ui) + `testUtils.tsx`; legacy `app/src/__tests__/jest/example.tsx` kept.

**Tooling** — `app/package.json`; `app/yarn.lock`; `app/jest.config.mjs`; `app/jest.env.js`; `app/jest.setup.js`; `app/next.config.ts`; `app/tsconfig.json`; `app/eslint.config.mjs`.

**Deploy/docs** — `.docker/Dockerfile.production`; `.docker/docker-compose.yml`; `.github/workflows/{deploy,pr-checks}.yml`; `.github/README.md`; `app/README.md`; `app/playwright.config.ts`.

## Commands and results (from `app/`)

| Command | Result |
|---|---|
| `yarn lint` | exit 0 (ESLint 0 errors / 9 advisory warnings; Stylelint 0; `tsc` 0) |
| `yarn test` | exit 0 — 18 suites, 125 tests |
| `yarn build` | exit 0 — routes `/`, `/login`, `/posts`, `/posts/[id]`, `/posts/[id]/edit`, `/posts/[id]/revisions`, `/posts/new`; Gravity + Linaria CSS compile under Turbopack |
| `yarn test:e2e --list` | 3 tests in `src/__tests__/e2e/smoke.spec.ts` (chromium/firefox/webkit) |
| `yarn test:e2e --project=chromium` | 1 passed (smoke) |
| temporary Playwright dev check (deleted after run) | login → list → detail → edit → new passed under MSW on `:3100` |

## Contract warnings applied (api-contract-review W-1..W-8)

| # | Applied in |
|---|---|
| W-1 | `Posts/utils.ts:55` classifies 409 by body literal first, header only as version supply/fallback |
| W-2 | `Posts/types.ts` `revisions.conflict` / `revisions.isNotFound`; `RevisionsPage` renders both |
| W-3 | `Posts.extraReducers.ts` adopts `response.version` (and server slug/title) after PUT |
| W-4 | `Posts.thunks.ts` create catch maps 409 to `editor.conflict.reason='slug'` |
| W-5 | `Auth.ts` 204 + null `/me` rejects with `network`; never authenticates with a null actor |
| W-6 | `jest.env.js` + `setupFiles` set mock flag with empty base URL; separate `ERR_CONFIG` test |
| W-7 | `auth.handler.ts` logout 401/403/500; `posts.shared.ts` write 403/500 |
| W-8 | `PostsPage` 403/lifecycle copy; purge rendered only for `actor.role === 'admin'` + deleted notice |

## Deviations from the approved plan

1. **Stylelint alignment (T1/AC-66).** `stylelint@18.0.0` → `^17.6.0` (resolved 17.16.0) to match `@bonesofspring/stylelint-react@0.9.1` peer. No rule silenced; `lint:css` green. `.stylelintrc` unchanged.
2. **Jest infra.** Added `jest-fixed-jsdom` dev dependency and `testMatch` for `unit/**/*.spec.ts(x)` (the helper `testUtils.tsx` is not a suite; the legacy `jest/example.tsx` still runs). Added `setupFiles: jest.env.js`, `setImmediate`/`ResizeObserver`/`matchMedia` polyfills. `next.config.ts` `transpilePackages` gained `colors-named`/`colors-named-hex` — added **only after Jest asked**, as the plan predicted.
3. **MSW path templates.** Endpoint helpers accept `number | string` so handlers reuse the same path constants with `:id`/`:revisionId` instead of duplicating strings. Service callers still pass ids.
4. **Delete 404 semantics (N-29).** `deletePost` resolves `{ id, isAlreadyDeleted }`; an already-gone post produces no restore notice (the notice would point at a non-restorable id).
5. **Gravity test hooks.** Kit components expose `qa` (`data-qa`), not `data-testid`; `data-testid` is kept only on native elements/styled wrappers. E2E (T16) should use `data-qa` for kit components.
6. **Byte formatter.** `formatByteSize` reports MB above 1 MiB so the 413/limit copy reads naturally.
7. **Warnings left advisory.** 9 `react-you-might-not-need-an-effect` warnings (effects that dispatch fetches) remain; zero lint errors. Refactoring them would move router-param data fetching out of the pages and is out of scope.
8. **Playwright chromium** was downloaded locally (`npx playwright install chromium`) only to run the smoke test; no repo change.
9. **No Figma** reference exists (mockup waiver in brief/pipeline), so no Figma-fidelity gate applies.
10. **ESLint barrel enforcement.** The two `no-restricted-imports` blocks shared `files: ['**/*']`, so the second replaced the first and a deep `@/types/*` import did **not** fail. Merged both patterns into one block with an `src/api/**` override; probes now fail for both `@/types/Post.types` and `@/api/services/...` (AC-12). Existing barrels are unaffected.
11. **Legacy Jest example.** Kept, but `initServerMocks()` moved to `beforeAll` with `afterAll(closeServerMocks)` so the MSW server does not leak. Jest still prints a worker force-exit notice after the MSW suites (exit code 0) — the same infrastructure class as the baseline `jest-haste-map` notice, not a test failure.
12. **`@/config` env inlining.** The pre-existing `config/index.ts` imported `process` from the browser polyfill, so Next did not inline `NEXT_PUBLIC_*` and MSW mode looked like `ERR_CONFIG` in a real browser (unit tests hid it because Jest sets `process.env`). Removed the import; browser verification now hydrates anonymously and login works. This is the one behavioural fix beyond the approved plan.
13. **Client-side navigation for link-actions.** Detail “Edit”/“Revisions”, the revisions back-link and editor “Cancel” were Gravity `Button href` (full reload). Replaced with `LinkButton` (Next `Link` styled as an outlined button) to keep SPA navigation, link semantics, and the in-memory MSW session. Destructive/retry actions stay `Button`.
14. **MSW reload limitation.** The mock session is a module flag (AC-63); a full page reload loses it, so a guarded route opened with `page.goto` redirects to `/login`. T16 must navigate client-side or re-login after reloads; the real backend cookie persists.
15. **Dark palette.** `globals.css` is untouched (home page unchanged); new page shells set `color-scheme: light` and Gravity light surfaces, so the dark block does not leak into `/login`, `/posts`, editors.

## AC coverage

| AC | Where |
|---|---|
| AC-1..AC-8 | `config/index.ts`, `HttpClient.*`, `BlogApiClient.ts`, `store/index.ts`; `HttpClient.spec.ts` |
| AC-9..AC-12 | `types/**`; `contract.spec.ts`; barrel probes fail `no-restricted-imports` (AC-12) |
| AC-13..AC-16 | `api/**`; `auth.spec.ts`, `posts.spec.ts` |
| AC-17..AC-26 | `Auth.ts`, `Auth.spec.ts` (hydrate once, 401 anonymous, fail-closed, late result, 401/429/network, no password, fail-open logout, claim guard, returnTo) |
| AC-27..AC-33 | `AuthGuard`, `LoginPage`, `LogoutControl`, `BlogLayout`, routes; `AuthGuard.spec.tsx`, `LoginPage.spec.tsx` |
| AC-34..AC-37 | `PostsPage`, `Posts.spec.ts`, `PostsPage.spec.tsx` |
| AC-38..AC-42 | `PostDetailPage`, `PostContent`, `sanitizeHtml`; `PostDetailPage.spec.tsx`, `PostContent.spec.tsx`, `sanitizeHtml.spec.ts` |
| AC-43..AC-48 | `PostEditorPage` + `Posts.thunks.ts` + `Posts/utils.ts`; `PostEditorPage.spec.tsx` |
| AC-49..AC-52 | delete/restore/purge thunks + `RestoreNotice`; `Posts.spec.ts`; README limitation |
| AC-53..AC-57 | `RevisionsPage`, revisions thunks; `RevisionsPage.spec.tsx`, `Posts.spec.ts` |
| AC-58..AC-61 | Gravity UI in layout/providers; Linaria layouts; labels/focus/alert/aria-busy; thin components; no `any` |
| AC-62..AC-63 | `src/__tests__/unit/**` (125 tests); MSW module session flag; no `document.cookie` for `bs_session` |
| AC-64 (partial) | `testDir` fixed; smoke discovered; T16 suites deferred |
| AC-65 | lint/test/build/e2e-smoke green (table above) |
| AC-66 | stylelint aligned, `yarn lint` green |
| AC-67..AC-69 | Dockerfile builder `ARG`/`ENV`; deploy `build-args`; PR build env; compose comment; docs; no secret in `NEXT_PUBLIC_*` |
| AC-70 | no `next/headers`/middleware/server action; hydration is client-side after the MSW gate |
| AC-71 | backend repo untouched; no endpoint/field added; write scopes only |

## Code Map

- `app/src/lib/clients/HttpClient/HttpClient.ts` — credentialed axios pipeline, request-time `ERR_CONFIG`, 401 hook.
- `app/src/api/services/BlogApi/Posts/Posts.apiMethods.ts` — exact endpoints and payload shapes.
- `app/src/store/slices/Auth/Auth.ts` — session state machine, returnTo, fail-open sign-out.
- `app/src/store/slices/Posts/Posts.thunks.ts` — CRUD/revision calls plus list/revision refetches.
- `app/src/store/slices/Posts/utils.ts` — error normalization and literal-first 409 classification.
- `app/src/lib/security/sanitizeHtml.ts` — single DOMPurify allowlist and link/image hardening.
- `app/src/ui/pages/PostEditorPage/PostEditorPage.tsx` — editor payloads, version adoption, conflict actions.
- `app/src/__mocks__/handlers/**` — MSW status/header matrix shared by unit and e2e.

## Suggested Review Order

- security | app/src/lib/security/sanitizeHtml.ts:3 | allowlist, schemes, hooks, escaped fallback
- transport | app/src/lib/clients/HttpClient/HttpClient.ts:92 | credentials, 204, 401 seam, config guard
- contract | app/src/api/services/BlogApi/Posts/Posts.apiMethods.ts:70 | verbs, paths, envelopes
- state machine | app/src/store/slices/Auth/Auth.ts:49 | hydrate, sign-in, fail-open sign-out, claim guard
- conflict mapping | app/src/store/slices/Posts/utils.ts:55 | body literal before header
- editor | app/src/ui/pages/PostEditorPage/PostEditorPage.tsx:163 | payloads, overwrite, 413 pre-check
- deploy | .docker/Dockerfile.production:24 | builder-stage public env before build
- mock matrix | app/src/__mocks__/handlers/postsWrite.handler.ts:27 | 201/400/409/413/403/500 branches

## UI self-check vs Figma

- Scope: n/a — no Figma URL/reference; mockup waiver recorded in `brief.md` / `pipeline.json`.
- MCP / app status: not applicable (no design source to compare).
- Deviations fixed: none.
- Remaining gaps / known limits: visual parity, spacing and motion are out of scope; Gravity light theme + Linaria layout are the visual source.

## Gaps for build-verifier / reviewers / qa-tester

- **T16** e2e suites are not written; `yarn test:e2e --list` and the smoke spec are ready. Guarded routes need client-side navigation (or a re-login) in MSW mode because the mock session flag is in-memory.
- **O3 real-backend matrix** not executed here (no API/database running): cookie flags, preflight, Origin 403, 409 header, 429 header, 413, restore +2 and pre-restore snapshot body.
- 405 renders the generic server-error copy (N-14); no dedicated screen.
- `PUBLIC_READ=false` is documented, not implemented as a second mode.
- Production hosts/TLS remain deploy-time facts.
- Component tests mock `next/navigation`/`next/link`; T16 covers real routing.

## Self-review

**Goal/AC coverage.** Every T1–T15 write scope is implemented, and every AC group has code plus at least one named test or an explicit deferral (T16/O3). The eight API-contract warnings are applied at the file level. No registration, backend change, media upload, `by-slug` route, mapper layer, `PATCH`, or trash list was added.

**Evidence.** Fresh same-turn results: the temporary browser check passed login → list → detail → edit → new under MSW on `:3100` (spec deleted); `yarn lint` exit 0, `yarn test` 18/18 suites and 125/125 tests, `yarn build` exit 0 with all seven routes, `yarn test:e2e --list` 3 smoke tests, `yarn test:e2e --project=chromium` 1 passed. `grep` confirms a single `dangerouslySetInnerHTML` (PostContent) and no `innerHTML` assignment; `document.cookie` appears only in the MSW caveat/test.

**Alignment / drift.** Scope stayed inside `app/**`, `.docker/**`, `.github/**`; `status.json`/`metrics.json` and the backend repo were not touched. The two plan deviations (stylelint drift, Jest/jsdom+MSW environment) were resolved with the smallest reversible changes and recorded. Advisory `react-you-might-not-need-an-effect` warnings are named rather than hidden.

## A11y remediation

Accessibility review verdict **FAIL** (H-1, H-2; M-1..M-7; L-1..L-8) was remediated in the frontend only. Behaviour, copy and visual design are unchanged; no backend, manifest, `status.json` or `metrics.json` edits.

| Finding | Status | Files / tests |
|---|---|---|
| **H-1** silent errors/notices, no focus | **fixed** | Shared `ui/components/LiveStatus` (role `alert`/`status`, `aria-live`, `aria-atomic`, `tabIndex=-1`, deferred focus via `ui/hooks/useFocusOnMount`). Used by editor error/content/saved/slug/version conflict, list/lifecycle error, restore notice, detail load/delete error, revisions restored/conflict/error, revision viewer error. Tests assert `getByRole('alert'|'status')` + `toHaveFocus` across editor, list, detail, revisions. |
| **H-2** delete failure behind modal | **fixed** | Error moved into `Dialog.Body` as a focused `LiveStatus` (`post-delete-error`); dialog stays open with retry/cancel. Test covers 500 + focus + no data loss. |
| **M-1** unnamed dialogs / no `aria-modal` | **fixed** | `ui/a11y/A11yDialog` wraps every Gravity dialog with `aria-label` per call site; `aria-modal` is not forwarded by uikit 8.0.0 (`filterDOMProps` whitelists only label props), so it is applied imperatively on open (`VERIFY: uikit 8.0.0`). Tests assert names for delete/purge/conflict-reload/restore/viewer and `aria-modal="true"`. |
| **M-2** nested `<main>` | **fixed** | `AuthGuard` hydration shell is a `div`; `BlogLayout` owns the only `main` (`id="app-content"`). Test asserts no `main` in the hydration shell. |
| **M-3** unstable results / lost focus / silence | **fixed** | Stable results containers with `aria-busy` + focusable `role="status"` (`posts-results`, `revisions-results`) announce loading/count/empty/error; Retry and Pagination move focus to the status region; detail loading is `role="status"` with retry focus and a loaded announcement. Tests cover retry focus and pagination focus. |
| **M-4** editor field errors | **fixed** | Title/content/slug use Gravity `errorMessage` + `validationState` (`aria-invalid`/`aria-describedby`); empty content focuses the textarea; slug 409 focuses and marks the slug input; title limit copy rendered; 413 shows “Превышен лимит 1 МиБ — сохранить нельзя.”; disabled Save has `aria-describedby="editor-save-reason"`. Tests assert accessible descriptions, focus and limit copy. |
| **M-5** login focus | **fixed** | Identifier focus only when identifier invalid; otherwise password focus (`passwordRef`). Test covers both branches. |
| **M-6** invisible links | **fixed** | `BodyLink` (link token + underline) for detail/revisions/back/list links; `LinkButton` remains for button-like navigation; list/revision action accessible names include the row context. |
| **M-7** focus lost on in-flight disable | **fixed** | No native `disabled`/`loading` while the request runs for login, logout, save, delete, restore, purge, revision restore; `aria-busy`/`aria-disabled` + handler entry guards. Tests cover login, logout, editor save, delete (buttons stay focusable, `aria-busy`). |
| **L-1** bypass/nav/current | **fixed** | Skip link on `BlogLayout`, `main` target focusable, `<nav>` only when authenticated, `aria-current` on “Архив”/“Новая запись”. `BlogLayout.spec.tsx`. |
| **L-2** list semantics | **fixed** | Posts list is `ul`/`li`; test asserts list items. |
| **L-3** repeated action names | **fixed** | Revision `aria-label` includes date/ID; list edit link includes the heading. Tests assert the names. |
| **L-4** missing image alt | **fixed** | Sanitizer hook sets `alt=""` when absent; `PostContent.spec.tsx` covers it. |
| **L-5** per-second live countdown | **fixed** | The 429 hint is no longer a live region; the locked alert announces once. Test asserts no `aria-live` on the hint. |
| **L-6** edit-mode entry focus | **fixed** | Heading focus re-runs when the edited post or not-found state settles; not-found `h1` is focusable. Test covers both. |
| **L-7** required login fields | **fixed** | `required` + `aria-required` on both login fields; test asserts `toBeRequired()`. |
| **L-8** silent revision loader | **fixed** | Viewer loader wrapper has `aria-busy` + visually hidden “Загрузка версии…”; test asserts it. |

### Commands / results (from `app/`)

| Command | Result |
|---|---|
| `yarn lint` | exit 0 — ESLint 0 errors (9 advisory effect warnings), Stylelint 0, `tsc` 0 |
| `yarn test` | exit 0 — 20 suites, 151 tests |
| `yarn build` | exit 0 |
| `yarn test:e2e --list` | 3 smoke tests discovered |
| `yarn test:e2e --project=chromium` | 1 passed (existing smoke) |

### Residual / VERIFY

- `aria-modal` is not forwarded by `@gravity-ui/uikit@8.0.0`; `A11yDialog` sets it imperatively on the last open `[role="dialog"]`. Re-check on a kit upgrade; the attribute is asserted in tests.
- Announcements/focus are verified in jsdom; no screen-reader, axe or rendered-contrast run was performed (reviewer/qa scope).
- `LiveStatus` focus is deferred by a tick so route-heading focus and dialog focus-return cannot steal it; this is kit/route-order dependent and is covered by tests.
- The purge confirmation closes before the request settles by design; focus returns to the still-mounted trigger and then to the results status. No control is disabled mid-flight.

## Code-review remediation

`review.md` verdict **CHANGES_REQUESTED** (M-0 Major; M-1..M-12 minors; N-1..N-4 nits) was remediated in the frontend only. Approved behaviour, design, Gravity UI, `LiveStatus`/`A11yDialog` patterns and layer boundaries are preserved; no backend, manifest, `status.json` or `metrics.json` edits.

| Finding | Status | Files / tests |
|---|---|---|
| **M-0** edit load failure dead-end | **fixed** | `PostEditorPage` now renders a focused retryable `LiveStatus` (`editor-load-error`) with Retry (`fetchPost(postId)`) and a back link after the 404 branch and **before** the loading branch; cached-entity failures also show the error instead of the stale form. Loading is a focusable `role=status`; retry focuses it. Tests: 500→focused error→Retry→form heading; cached entity + 500 shows error, not the form. |
| **M-1** expiry on public actions | **fixed** | `BlogLayout` watches `authenticated → unauthenticated` + `expiredNotice` on public routes, records `returnTo` and `router.replace('/login')`; guarded routes stay with `AuthGuard`. `createTestStore` now wires `setUnauthorizedHandler` like production. Test: a 401 `DELETE` from a public shell redirects to `/login`, sets the notice and `returnTo='/posts'`; anonymous boot does not redirect. |
| **M-2** 403 copy on all surfaces | **fixed** | Login maps 403 to `forbidden` and shows the CORS/Origin copy; list/detail/lifecycle branch on `kind === 'forbidden'` with no Retry CTA. Tests: login 403, list 403 (no Retry), detail load 403 (no Retry), lifecycle restore 403; the detail delete dialog also uses the forbidden copy. |
| **M-3** stale editor/slug errors | **fixed** | `handleDraftChange` dispatches `clearEditorError` on every edit and `clearEditorConflict` when the slug changes with a slug conflict; version conflicts remain. Tests: slug edit clears field conflict/`aria-invalid`; 400 error clears on the next edit. |
| **M-4** delete copy/reset | **fixed** | Added `deleteError` (“Не удалось удалить запись. Повторите попытку.”); the error resets when the dialog opens. Test asserts the copy inside the dialog and that reopening after Cancel clears it. |
| **M-5** restore-notice copy/docs | **fixed** | README and both copies now state the notice persists across SPA navigation and is lost on a full reload; persistence is kept (`dismissRestoreNotice` still unused). |
| **M-6** `total === 0` clamp | **fixed** | Clamp guard is `offset > 0 && (total === 0 || offset >= total)`; component test deletes until total=0 and asserts offset returns to 0 and the empty state renders. |
| **M-7** overlapping list requests | **fixed** | Page passes an abort signal via thunk `signal` and aborts on effect cleanup; the slice stores `list.requestId` and ignores fulfilled/rejected from older request ids (and aborted rejections). Store test with two delayed filters asserts the newest request wins. |
| **M-8** `.env.example` contradiction | **fixed** | `.env.example` now defaults to the real API (`MOCKING=0` + URL `:8200`); README documents the two explicit combinations (MSW: `1` + empty URL; real API: `0` + URL). Jest env remains mock-on/empty. |
| **M-9** DTO-shaped UI props | **accepted / documented** | `RevisionViewer`/`RevisionTable` keep the approved 1:1 wire/domain prop shape (N-15: no mapper layer). Recorded here rather than refactored; AC-61 exception remains. |
| **M-10** overwrite guard | **fixed** | `handleOverwrite` guards `isSaving` and `currentVersion !== null`; the conflict shows an explicit “Серверная версия неизвестна — загрузите последнюю версию.” line while Reload stays available. Test: 409 without header, overwrite click sends no second PUT, reload visible. |
| **M-11** edit slug hint | **fixed** | `EditorForm` receives `isCreate`; create shows the derive hint, edit shows “Оставьте пустым, чтобы сохранить текущий слаг.” Tests assert both. |
| **M-12** test gaps | **fixed** | Added `ERR_TIMEOUT` (via a default-preserving `timeoutMs` test hook), sanitizer `data:`/`form`/`input`/`math`/`srcdoc` table, revisions 404 UI, `total===0` clamp, delete copy, public-action 401 expiry, and both edit-load cases. Existing MSW matrix unchanged. |
| **N-1** dead code | **partial** | Removed the unused `LiveStatus/styles` `VisuallyHidden`; remaining unused actions/selector, `isSlugTouched`, and the three `POST_ID_PATTERN` copies are recorded as half-life nits (no big refactor). |
| **N-2** dialog comment | **fixed** | `ui/a11y/dialog.ts` now states that uikit drops `aria-modal` and `A11yDialog` applies it imperatively. |
| **N-3** Auth→Posts reset | **improved** | Auth imports the exported `resetPosts` action creator instead of the `postsSlice` object; explicit reset dispatch stays. |
| **N-4** unused icons | **noted** | `@gravity-ui/icons` is an AC-58 dependency reserve; no icon was added to avoid a visual change. |

### Commands / results (from `app/`)

| Command | Result |
|---|---|
| `yarn lint` | exit 0 — ESLint 0 errors (10 advisory effect warnings), Stylelint 0, `tsc` 0 |
| `yarn test` | exit 0 — 20 suites, 165 tests |
| `yarn build` | exit 0 |
| `yarn test:e2e --list` | 3 smoke tests discovered |
| `yarn test:e2e --project=chromium` | 1 passed (existing smoke) |

### Residual / VERIFY

- **M-9** remains an accepted AC-61 exception under the approved 1:1 wire/domain decision; a future mapper would touch `RevisionViewer`/`RevisionTable` props.
- **N-1** leftovers: unused `clearRevisionsConflict`/`clearLifecycleError`/`dismissRestoreNotice`/`postsStatusFilterSelector`, write-only `isSlugTouched`, and three id-regex copies; no functional risk, no broad refactor.
- Sanitizer now removes `data:` image nodes entirely (resolves the accepted security L-1 residual); ordinary images keep `alt=""`/lazy/no-referrer.
- List abort/identity guarding is unit-verified; real-browser throttling and the real-backend O3 matrix remain with `qa-tester`.
- T16 e2e suites remain deferred; `testDir`/smoke are green.

## Post-review minor remediation

The two remaining review-ledger minors were fixed in the frontend only. No backend, layer or design changes; manifest/`status.json`/`metrics.json` untouched.

| Finding | Status | Files / tests |
|---|---|---|
| **M-13** `expiredNotice` never consumed | **fixed** | Added `consumeExpiredNotice` to the Auth slice and barrel. `LoginPage` keeps a local `isExpiredNoticeVisible` flag initialized from the store, renders the notice, then dispatches `consumeExpiredNotice` in an effect after the render (StrictMode-safe, one-shot). `BlogLayout` now sees `expiredNotice: false` when the user returns to `/posts`, so the public list renders without another redirect. `signIn.pending`/`resetAuth` still clear the flag normally. Tests: LoginPage notice remains visible while the store flag is consumed; BlogLayout does not redirect after consumption; the M-1 expiry/returnTo test stays green. |
| **M-14** revisions 403 generic copy | **fixed** | `REVISIONS_PAGE_COPY.forbidden` reuses the CORS/Origin copy. The revisions list/restore error branches on `forbidden` and drops the Retry action; `RevisionViewer` shows the forbidden copy for a 403 body fetch. Tests: list 403 (no Retry), viewer 403 copy, restore 403 (no Retry). |

### Commands / results (from `app/`)

| Command | Result |
|---|---|
| `yarn lint` | exit 0 — 0 errors, 10 advisory effect warnings |
| `yarn test` | exit 0 — 20 suites, 169 tests |
| `yarn build` | exit 0 |
| `yarn test:e2e --list` | e2e specs discovered |
| `yarn test:e2e --project=chromium` | 20 passed (includes the qa-tester T16 suites now in the tree; smoke included) |

### Residual

- `expiredNotice` is consumed on the `/login` page session; the notice stays visible there while the store flag is already false, so a later anonymous return to public routes does not redirect. A full reload resets the in-memory store as before.
- M-9/N-1/N-4 residuals from the prior remediation remain unchanged and documented above.
