# Decomposition: wp-blog-auth-crud

Plan revision **2**. Stage vocabulary follows the approved `frontend-plan.md` §6.1 (F0–F8); task IDs `T1…T16` are stable for `steps[].taskIds`. Owner column names the pipeline step that executes the task — the pipeline is **linear**, so no step is marked `parallel: true`.

## Tasks

| ID | Stage | Layer | Task | Owner | dependsOn | writeScopes | AC | Verification | Done when |
|---|---|---|---|---|---|---|---|---|---|
| **T1** | F0 | deps/tooling | Add Gravity UI, icons, DOMPurify; commit the lockfile; fix the pre-existing `lint:css` drift | feature-developer | — | `app/package.json`, `app/yarn.lock`, `app/.stylelintrc`, `app/next.config.ts` | AC-1(part), AC-58(part), AC-64(part), AC-65, AC-66 | `yarn install`; `yarn lint:css`; `yarn lint`; `yarn test`; `yarn build` | Deps installed and locked; `yarn lint` exit 0 (stylelint aligned to preset peer `^17.6.0`, or escalated — not silenced); `yarn build` still green; `next.config.ts` changed **only** if Jest asks for `colors-named*` |
| **T2** | F1 | config/http | `API_BASE_URL`, env declaration/example, axios `HttpClient`, `BlogApiClient` | feature-developer | T1 | `app/src/config/index.ts`, `app/environment.d.ts`, `app/.env.example`, `app/src/lib/clients/HttpClient/**`, `app/src/api/clients/BlogApiClient.ts`, `app/src/__tests__/unit/lib/clients/**` | AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8 | Jest: credentials, headers, 204, error shape, header parsing, timeout; `yarn type-check` | Client tests green; no module-scope throw; `get/post/put/delete` only; `onUnauthorized` seam exists |
| **T3** | F2 | types | Contract wire types + `/types` barrel | feature-developer | T1 | `app/src/types/Auth.types.ts`, `app/src/types/Post.types.ts`, `app/src/types/Revision.types.ts`, `app/src/types/Error.types.ts`, `app/src/types/index.ts`, `app/src/__tests__/unit/types/**` | AC-9, AC-10, AC-11, AC-12 | Key-set tests per type; `yarn type-check`; lint deep-import probe | Every type matches `architecture.md` §4.2 field-for-field; no extra fields; barrel exports all |
| **T4** | F2 | api | Auth + Posts services, endpoint constants, `/api` barrel | feature-developer | T2, T3 | `app/src/api/services/BlogApi/Auth/**`, `app/src/api/services/BlogApi/Posts/**`, `app/src/api/index.ts`, `app/src/__tests__/unit/api/**` | AC-13, AC-14, AC-15, AC-16 | Service tests against MSW; endpoint-string assertions; `yarn type-check` | Paths/methods exact; 401→`null` only in `fetchSession`; no `by-slug`; barrel is the only external entry |
| **T5** | F2 | mocks | MSW handlers, fixtures, server lifecycle | feature-developer | T3, T4 | `app/src/__mocks__/handlers.ts`, `app/src/__mocks__/handlers/**`, `app/src/__mocks__/server.ts`, `app/src/__mocks__/fixtures/**` | AC-62(part), AC-63 | Handler tests; cookies/httpOnly caveat respected | Status matrix covered (200/201/204/400/401/404/409/413/429); `Location`, `X-Current-Version`, `Retry-After` emitted; `setupServer` exported with `resetServerMocks`; browser + Jest share `handlers` |
| **T6** | F3 | store | `Auth` slice + thunks + selectors; store wiring | feature-developer | T4, T5 | `app/src/store/slices/Auth/**`, `app/src/store/index.ts`, `app/src/__tests__/unit/store/Auth.spec.ts` | AC-17, AC-18, AC-19, AC-20, AC-21, AC-22, AC-23, AC-24, AC-25, AC-26(part) | Reducer/thunk tests; serialized-state assertion | `unknown`→settled once; 401 anonymous; 429 locked; fail-open logout; claim guard; no password in state; `setUnauthorizedHandler(() => dispatch(expireSession()))` wired |
| **T7** | F3 | store | `Posts` slice + list/detail/editor/revision thunks | feature-developer | T4, T5, T6 | `app/src/store/slices/Posts/**`, `app/src/store/index.ts`, `app/src/__tests__/unit/store/Posts.spec.ts` | AC-26, AC-34(part), AC-43(part), AC-44(part), AC-46(part), AC-49..AC-51(part), AC-56(part) | Thunk tests for every endpoint; conflict/413 mapping | Envelopes stored; entities cache; conflict distinguishes version vs slug; 404/413 mapped to serializable state; no raw error objects in state |
| **T8** | F3 | app/providers | `StoreProvider`, `SessionBootstrap`, `providers.tsx`, root layout wiring | feature-developer | T6, T7 | `app/src/components/StoreProvider/**`, `app/src/components/SessionBootstrap/**`, `app/src/app/providers.tsx`, `app/src/app/layout.tsx` | AC-17, AC-27(part), AC-58, AC-70 | Provider composition test; `yarn build`; manual dev check | Layout stays a server component; `Suspense → MSWProvider → Providers(Store → Theme → SessionBootstrap)`; Gravity CSS imported once; hydration survives StrictMode |
| **T9** | F4 | ui | `AuthGuard`, `LoginPage`, `LogoutControl`, `BlogLayout`, `/login` + `posts/layout` routes | feature-developer | T8 | `app/src/ui/components/AuthGuard/**`, `app/src/ui/pages/LoginPage/**`, `app/src/ui/components/LogoutControl/**`, `app/src/ui/layouts/BlogLayout/**`, `app/src/app/login/page.tsx`, `app/src/app/posts/layout.tsx`, `app/src/__tests__/unit/ui/{AuthGuard,LoginPage,LogoutControl}.spec.tsx` | AC-27, AC-28, AC-29, AC-30, AC-31, AC-32, AC-33, AC-60(part) | Component tests; `next/navigation` mocked | Shell/redirect/content by status; one redirect; 429 countdown; logout always lands on `/login`; header hides admin links |
| **T10** | F5 | ui | Posts list page, pagination/filter, date formatter, `globals.css` palette scope | feature-developer | T7, T9 | `app/src/app/posts/page.tsx`, `app/src/ui/pages/PostsPage/**`, `app/src/lib/format/date.ts`, `app/src/app/globals.css`, `app/src/__tests__/unit/lib/format/date.spec.ts`, `app/src/__tests__/unit/ui/PostsPage.spec.tsx` | AC-34, AC-35, AC-36, AC-37, AC-59 | Component tests; date edge cases (null, invalid) | Anonymous omits `status`; filter resets offset; empty-title fallback; distinct loading/empty/error; dark block does not leak |
| **T11** | F5 | ui | Detail page, `PostContent`, `sanitizeHtml`, 404 state | feature-developer | T7, T9 | `app/src/app/posts/[id]/page.tsx`, `app/src/ui/pages/PostDetailPage/**`, `app/src/ui/components/PostContent/**`, `app/src/lib/security/sanitizeHtml.ts`, `app/src/__tests__/unit/lib/security/sanitizeHtml.spec.ts`, `app/src/__tests__/unit/ui/{PostContent,PostDetailPage}.spec.tsx` | AC-38, AC-39, AC-40, AC-41, AC-42, AC-60(part) | XSS table tests; route-param guard test; `grep -rn dangerouslySetInnerHTML app/src` | Only `PostContent` injects HTML; allowlist enforced; 404 copy correct; admin actions gated by auth |
| **T12** | F6 | ui | Create/edit editor, payloads, 409/413/400 UX | feature-developer | T7, T9, T11 | `app/src/app/posts/new/page.tsx`, `app/src/app/posts/[id]/edit/page.tsx`, `app/src/ui/pages/PostEditorPage/**`, `app/src/__tests__/unit/ui/PostEditorPage.spec.tsx` | AC-43, AC-44, AC-45, AC-46, AC-47, AC-48, AC-60(part) | Component tests: payload shape, init-once, conflict branches, byte counter | Exact payloads; server slug displayed; conflict offers two labelled paths; 413 blocks before send |
| **T13** | F7 | ui | Revisions list, viewer, restore confirmation | feature-developer | T7, T9, T12 | `app/src/app/posts/[id]/revisions/page.tsx`, `app/src/ui/pages/RevisionsPage/**`, `app/src/__tests__/unit/ui/RevisionsPage.spec.tsx` | AC-53, AC-54, AC-55, AC-56(part), AC-57, AC-60(part) | Component tests: empty history, autosave label, restore copy, refetch intents | Metadata pagination; sanitized body; +2 copy; empty revision restorable |
| **T14** | F7 | ui | Delete → restore notice; purge two-step: dialogs, gating, list notice | feature-developer | T10, T11 | `app/src/ui/pages/PostDetailPage/**`, `app/src/ui/pages/PostsPage/**`, `app/src/__tests__/unit/ui/{PostDetailPage,PostsPage}.spec.tsx` | AC-49, AC-50, AC-51, AC-52, AC-60(part) | Component tests for dialogs and notice; 409 handling | Delete → notice → restore works; purge only for a deleted id; no trash list invented |
| **T15** | F8 | deploy/config | Docker build arg, compose note, CI env, docs, Playwright `testDir` | feature-developer | T14 | `.docker/Dockerfile.production`, `.docker/docker-compose.yml`, `.github/workflows/deploy.yml`, `.github/workflows/pr-checks.yml`, `.github/README.md`, `app/playwright.config.ts`, `app/README.md` | AC-67, AC-68, AC-69, AC-71, AC-64(part) | `docker build --build-arg …`; `yarn build` with the var; `yarn test:e2e --list` finds specs | Arg declared in the builder stage before `yarn build`; deploy passes it from `vars`; docs state rebuild semantics; `testDir` matches the real tree |
| **T16** | F8 | e2e | Playwright auth / public / CRUD / revisions suites + shared helpers | qa-tester | T14, T15 | `app/src/__tests__/e2e/auth.spec.ts`, `app/src/__tests__/e2e/public-read.spec.ts`, `app/src/__tests__/e2e/posts-crud.spec.ts`, `app/src/__tests__/e2e/revisions.spec.ts`, `app/src/__tests__/e2e/_shared/auth.ts`, `app/src/__tests__/e2e/_shared/selectors.ts` | AC-64, AC-65(part), AC-63(part) | `yarn test:e2e` (MSW), then the O3 real-backend matrix | All scenarios in § Tests green; `smoke.spec.ts` still passes |

## Dependency graph

```text
T1 ──┬── T2 ──┐
     └── T3 ──┴── T4 ── T5 ── T6 ── T7 ── T8 ── T9 ──┬── T10 ──┐
                                                     └── T11 ──┴── T12 ── T13 ──┐
                                                                  T10,T11 ── T14 ──┴── T15 ── T16
```

- **Edges:** `T2 ← T1`; `T3 ← T1`; `T4 ← T2, T3`; `T5 ← T3, T4`; `T6 ← T4, T5`; `T7 ← T4, T5, T6`; `T8 ← T6, T7`; `T9 ← T8`; `T10 ← T7, T9`; `T11 ← T7, T9`; `T12 ← T7, T9, T11`; `T13 ← T7, T9, T12`; `T14 ← T10, T11`; `T15 ← T14`; `T16 ← T14, T15`.
- **Acyclic check:** every edge points from a lower to a higher stage index; no back edge, no cycle.
- **Critical path (14 tasks):** `T1 → T2 → T4 → T5 → T6 → T7 → T8 → T9 → T11 → T12 → T13 → T14 → T15 → T16`. `T3` sits off-path and can finish while T4 waits.
- **Parallelizable groups (proven conflict-free):**
  - **P1 `T2 | T3`** — disjoint scopes (`config`/`lib/clients`/`api/clients` vs `types`), no producer→consumer edge, no shared file.
  - **P2 `T10 | T11`** — disjoint scopes (`app/posts/page.tsx` + `PostsPage` + `format/date` + `globals.css` vs `app/posts/[id]/page.tsx` + `PostDetailPage` + `PostContent` + `security/sanitizeHtml`), both depend only on T7/T9.
  - **P3 `T13 | T14`** — disjoint scopes (`RevisionsPage` + revisions route vs `PostDetailPage`/`PostsPage` edits), both depend on settled T10–T12.
  - The pipeline runs as one `feature-developer` step, so these pairs are an execution option, not a `parallel: true` graph flag. Every other pair shares a file (`app/src/store/index.ts`, `PostDetailPage/**`, `PostsPage/**`) and stays sequential.

## Ready

- **ready:** `T1`
- **blocked:** `T2` waiting_on `T1` · `T3` waiting_on `T1` · `T4` waiting_on `T2, T3` · `T5` waiting_on `T3, T4` · `T6` waiting_on `T4, T5` · `T7` waiting_on `T4, T5, T6` · `T8` waiting_on `T6, T7` · `T9` waiting_on `T8` · `T10` waiting_on `T7, T9` · `T11` waiting_on `T7, T9` · `T12` waiting_on `T7, T9, T11` · `T13` waiting_on `T7, T9, T12` · `T14` waiting_on `T10, T11` · `T15` waiting_on `T14` · `T16` waiting_on `T14, T15`

After `T1` completes the ready set becomes `T2, T3`; after `T9` it is `T10, T11`; after `T11` it is `T12, T14`; after `T12` it is `T13`; after `T14` it is `T15`; after `T15` it is `T16`.

## Execution status

| Task | Status | Note |
|---|---|---|
| T1 | done | deps + lockfile; stylelint aligned to `^17.6.0`; lint/test/build green |
| T2 | done | config, axios HttpClient, BlogApiClient, Jest env |
| T3 | done | 11 wire types + key-set tests |
| T4 | done | Auth/Posts services, endpoints, `@/api` barrel |
| T5 | done | MSW fixtures/handlers/server lifecycle, full status matrix |
| T6 | done | Auth slice, hydrate/signIn/signOut/expire, guards |
| T7 | done | Posts slice, list/detail/editor/revisions/lifecycle |
| T8 | done | StoreProvider, SessionBootstrap, providers, root layout |
| T9 | done | AuthGuard, LoginPage, LogoutControl, BlogLayout, routes |
| T10 | done | Posts list, filter/pagination, date formatter, palette scope |
| T11 | done | Detail, PostContent, sanitizeHtml, 404 |
| T12 | done | Editor, exact payloads, 409/413/400 |
| T13 | done | Revisions list/viewer/restore |
| T14 | done | Delete notice, restore, purge two-step |
| T15 | done | Docker build arg, compose note, CI env, docs, Playwright testDir |
| T16 | deferred | qa-tester e2e suites; `testDir` and smoke discovery are ready |

## Epics / stages

| id | name | tasks | exit criteria |
|---|---|---|---|
| **F0** | Dependencies, Gravity baseline, lint baseline | T1 | `@gravity-ui/uikit`, `@gravity-ui/icons`, `dompurify` in `package.json` + `yarn.lock`; `yarn lint` exit 0 (stylelint drift fixed, AC-66); `yarn test`, `yarn build` green; no visual change |
| **F1** | Config and transport | T2 | `API_BASE_URL` exported; request-time `ERR_CONFIG`; `withCredentials` on every request; 204→`null`; `HttpClientError` + `getHeaderInt`; client unit tests green |
| **F2** | Contract types, services, MSW | T3, T4, T5 | Key-set tests pass; endpoints/methods exact; `fetchSession` 401→`null`; MSW covers the full status matrix with headers and envelopes |
| **F3** | Store, providers, hydration | T6, T7, T8 | `unknown`→settled once; 401 boot anonymous; fail-closed network; locked 429; fail-open logout; claim guard; no credential in state; provider tree composes |
| **F4** | Guard, login, logout, chrome | T9 | Neutral shell, redirect + returnTo, no content flash; login 400/401/429/network; logout clears and lands on `/login`; a11y floor on forms |
| **F5** | List, detail, safe rendering | T10, T11 | Public published-only list; empty-title rule; status badge from `status`; 404 state; sanitizer XSS table green; single `dangerouslySetInnerHTML` |
| **F6** | Editor and conflict UX | T12 | Exact create/update payloads; 201→detail with server slug; 409 version vs slug; 413 byte pre-check; 400 form-level |
| **F7** | Revisions and lifecycle | T13, T14 | Metadata paging; sanitized body; restore copy (+2, content only, title preserved); delete notice → restore; purge two-step only |
| **F8** | Deploy, config, e2e gate | T15, T16 | Build arg baked into the image; CI build env; docs (CORS/cookie/TLS/rebuild); `testDir` fixed; auth + public + CRUD + revisions e2e green |

### Stage → pipeline mapping

| Pipeline step | Consumes | Gate |
|---|---|---|
| `api-contract-reviewer` | `brief.md` § Backend contract, `decomposition.md` T3–T5 | DTO/endpoint/header conformance to `architecture.md` §4/§7 (O4) |
| `feature-developer` (unit-in-dev) | T1–T15 | Unit tests written with each stage; F0–F8 exit criteria |
| `build-verifier` | T1–T15 | O1: lint, lint:css, type-check, test, build |
| `security-reviewer` | T2, T6, T8, T9, T11 | Cookie/CORS/CSRF, no credential persistence, sanitizer, 401/409 paths |
| `accessibility-reviewer` | T9, T10, T11, T12, T13, T14 | Form labels, focus, announcements, dialogs |
| `code-reviewer` | T1–T15 | Layers, barrels, DTO leakage, plan conformance |
| `qa-tester` (e2e-only) | T16 | O2 + O3 |

## Layer order

1. **deps/tooling** (T1) — nothing imports the new packages yet; the build stays green.
2. **config/transport** (T2) and **types** (T3) — allowed in either order; no service may precede T3.
3. **api services + mocks** (T4, T5) — services depend on the client and the types; handlers depend on endpoint constants.
4. **store** (T6, T7) — thunks call `@/api`; no HTTP in slices; no slice-to-slice imports (resets are explicit actions).
5. **app/providers** (T8) — client boundary; layout remains a server component.
6. **ui** (T9 → T10/T11 → T12 → T13/T14) — guard/login before any protected screen; detail before editor (editor reuses the entity and route conventions).
7. **tests** — unit per stage; e2e last (T16) because it needs stable routes, fixed `testDir` and MSW fixtures.
8. **deploy** (T15) — docs must describe the finished routes, so it lands after the UI.

Boundary rules enforced by review (ESLint covers only the two barrels — see brief § Deviations 4): UI → store → `@/api`; UI never imports `@/lib/clients/**` or `@/api/services/**`; store never imports UI; `@/types` and `@/api` are the only cross-layer entries; per-module `index.ts` barrels.

## Routes

| Route | File | Server/Client | Access | Data | Notes |
|---|---|---|---|---|---|
| `/` | `app/src/app/page.tsx` (existing) | server | public | static | unchanged; optional link to `/posts` |
| `/login` | `app/src/app/login/page.tsx` | server shell + client `LoginPage` | public | `POST /auth/login`, `GET /auth/me` | outside `posts/layout`; redirects when authenticated |
| `/posts` | `app/src/app/posts/page.tsx` | server shell + client `PostsPage` | public read / session | `GET /posts` | `posts/layout.tsx` renders `BlogLayout` (header, nav, logout) |
| `/posts/[id]` | `app/src/app/posts/[id]/page.tsx` | server shell + client `PostDetailPage` | public read / session | `GET /posts/{id}` | positive-integer only; not-found state inside the page |
| `/posts/new` | `app/src/app/posts/new/page.tsx` | client under `AuthGuard` | guarded | `POST /posts` | create mode; redirect to detail on 201 |
| `/posts/[id]/edit` | `app/src/app/posts/[id]/edit/page.tsx` | client under `AuthGuard` | guarded | `GET /posts/{id}` then `PUT` | edit mode; `version` from the fetch |
| `/posts/[id]/revisions` | `app/src/app/posts/[id]/revisions/page.tsx` | client under `AuthGuard` | guarded | `GET /posts/{id}/revisions` | list + viewer + restore |

No `loading.tsx`/`error.tsx` files: every route is a static shell whose data is fetched client-side, so loading/error/empty states live inside the page components (the App Router rule's sibling-file requirement targets server-data routes; adding empty files would be noise). No custom 404 route; each client page renders its own not-found state.

## Auth flow

```text
boot
 └─ MSWProvider suspends until the worker is active (mocking on)
     └─ Providers: Redux → Gravity ThemeProvider(light) → SessionBootstrap
         └─ SessionBootstrap effect (ref-guarded) → hydrateSession()
             ├─ status !== 'unknown' → return (idempotent, StrictMode-safe)
             ├─ GET /auth/me 200  → authenticated + actor
             ├─ GET /auth/me 401  → unauthenticated (normal anonymous, no notice)
             └─ network/5xx       → unauthenticated + one notice (fail closed)
```

| Situation | Behaviour |
|---|---|
| Guard, `unknown` | Neutral shell (`aria-busy`, Loader); children not mounted |
| Guard, `unauthenticated` | `recordReturnTo(pathname)` if internal → `router.replace('/login')` → render `null` |
| Guard, `authenticated` | Children |
| Login 204 | `GET /auth/me` → actor → `authenticated` → single redirect to `returnTo ?? '/posts'` |
| Login 400/401 | `invalid` generic copy; password cleared; identifier kept |
| Login 429 | `locked` + `retryAfterSeconds`; countdown; submit disabled; field edit clears the client error |
| Login network/5xx | `network` retryable copy |
| Protected call 401 | `onUnauthorized` → `sessionExpired()` only from `authenticated`; parallel 401s collapse; `/login` + one notice |
| Logout | `POST /auth/logout`; 204/401/network all clear auth + posts; `router.replace('/login')` |
| Hydration race | Late hydration result ignored once status is settled (AC-20) |

Return path validation: bare `/…`, not `//`, not `/\`, not `/login` or `/login?...`. Query strings are dropped from `returnTo` in v1 (`usePathname` only) to avoid a `useSearchParams` Suspense constraint; documented in code.

## Posts, revisions, lifecycle

- **List:** `limit=20`, `offset=0`; anonymous omits `status`; authenticated filter All/Published/Draft/Private; page = `offset/limit + 1`; clamp when `total` shrinks. Row = status `Label`, date-or-title heading, `excerpt` as text, archive date, link to detail; auth adds an edit link.
- **Detail:** `useParams` → `/^[1-9]\d*$/`; fetch via thunk; 404 → not-found state; content via `PostContent` (sanitizer); admin actions Edit/Revisions/Delete; `version` shown as a small label.
- **Editor:** create `{title?, content, status?, slug?}`; update `{title, content, status, slug?, version}` where `slug` is sent only when non-empty and changed; `loadedId` ref prevents refetch overwrite; 201 reads `Location`/body id; 400/409/413/network mapped per AC-44..AC-48; `beforeunload` guard; UTF-8 byte counter.
- **Delete → restore → purge:** delete confirm → 204 → `/posts` + one-shot notice (`pendingRestoreId`); restore from the notice; purge only from a deleted context with a second confirmation naming the post. A live post never offers purge (API 409). No trash list.
- **Revisions:** metadata list (newest-first as returned), viewer dialog with sanitized body, restore confirm with the +2 / content-only / title-preserved copy; after 200 refetch entity + revisions + list; 409 → conflict + refetch.

## Gravity UI integration

- Add `@gravity-ui/uikit` 8.x and `@gravity-ui/icons` 2.x plus `dompurify` 3.x; commit `yarn.lock` (Docker uses `--frozen-lockfile`).
- Root layout imports app globals first, then `@gravity-ui/uikit/styles/styles.css`; no kit font CSS (Geist stays).
- `ThemeProvider theme="light"` in `providers.tsx`; `configure({ lang: 'ru' })` only if built-in kit strings surface.
- Components: `Button`, `Card`, `Text`, `TextInput`, `PasswordInput`, `TextArea`, `Select`, `Label`, `Alert`, `Loader`, `Pagination`, `Dialog`. Linaria stays for page shells, grids, spacing and header layout; no CSS Modules, no kit fork, no second UI kit.
- `next.config.ts`: add `colors-named`/`colors-named-hex` to `transpilePackages` **only** if Jest fails on ESM; never pre-emptively.
- Do **not** add `--webpack` to `dev`/`build`: the measured baseline builds correctly with Turbopack and extracts Linaria CSS (brief § Deviations 3).

## Tests

### Unit / component (Jest + MSW, `app/src/__tests__/unit/**`)

| Area | Cases |
|---|---|
| `lib/clients/HttpClient` | credentials on every verb; JSON headers; 204→`null`; error shape + lower-case headers; `skipUnauthorized`; timeout/network codes; `Retry-After`/`X-Current-Version` parsing; no `Authorization` |
| `api` services | login 204/400/401/429; `fetchSession` 401→`null`, network→throw; logout 204/401; endpoint strings; post/revision methods |
| `types` | key-set assertions per type against §4.2 |
| `store/Auth` | hydrate from unknown; 401 anonymous; network fail-closed; late hydration ignored; signIn success/locked/invalid/network; signOut fail-open; expire claim guard; returnTo validation; serialized state has no password |
| `store/Posts` | list filter/pagination; entities; create/update/delete/restore/purge; 409 version vs slug; revision list/detail/restore; +2 refetch intent; 404/413 mapping |
| components | `AuthGuard` three states; `LoginPage` invalid/locked/network/countdown/password cleared; `PostEditorPage` payloads/init-once/409/413; `PostContent` + `sanitizeHtml` XSS table; `PostsPage` empty-title/states; `RevisionsPage` empty/restore copy; delete/purge dialogs |
| mocks | DTO shapes, envelopes, `Location`, `X-Current-Version`, `Retry-After`, 204 bodies, session flag consistency |

### E2E (Playwright, `app/src/__tests__/e2e/**`, `testDir: './src/__tests__/e2e'`)

| Spec | Scenarios |
|---|---|
| `auth.spec.ts` | anonymous guard → shell → `/login` → returnTo; invalid login copy; 429 countdown and disabled submit; login → header logout → protected route redirects again; session-expired notice |
| `public-read.spec.ts` | published-only list; empty title → date; draft id → 404 (no "Forbidden"); pagination |
| `posts-crud.spec.ts` | create 201 → detail with server slug; edit 200 → version+1 → list excerpt; 413 oversize; 409 two-tab conflict (reload + overwrite paths) |
| `revisions.spec.ts` | metadata list; body view; restore → count +2, snapshot body = pre-restore, title unchanged; delete → notice → restore; purge after delete only |

Commands (exact, from `app/package.json`): `yarn dev`, `yarn build`, `yarn start`, `yarn lint`, `yarn lint:js`, `yarn lint:css`, `yarn type-check`, `yarn test`, `yarn test:e2e`, `yarn test:e2e:ui`, `yarn test:e2e:debug`. Real-backend e2e needs the API on `:8200`, the imported DB, a bootstrap admin, `CORS_ALLOWED_ORIGINS=http://localhost:3000`, `NEXT_PUBLIC_IS_API_MOCKING_ENABLED=0`, `NEXT_PUBLIC_API_BASE_URL=http://localhost:8200`, and no already-running dev server (`reuseExistingServer: true` + `dotenv.config()` would otherwise mask shell overrides).

## Deploy and configuration

| Surface | Change |
|---|---|
| `app/.env.example` | add `NEXT_PUBLIC_API_BASE_URL="http://localhost:8200"` |
| `app/environment.d.ts` | declare `NEXT_PUBLIC_API_BASE_URL: string` |
| `.docker/Dockerfile.production` | `ARG NEXT_PUBLIC_API_BASE_URL` + `ENV …` in the **builder** stage before `yarn build` |
| `.docker/docker-compose.yml` | build arg for `app-dev`, or a comment that `app-prod` uses a CI-built image so runtime `environment` for `NEXT_PUBLIC_*` is inert |
| `.github/workflows/deploy.yml` | `build-args: NEXT_PUBLIC_API_BASE_URL=${{ vars.NEXT_PUBLIC_API_BASE_URL }}` |
| `.github/workflows/pr-checks.yml` | build-time `NEXT_PUBLIC_API_BASE_URL=http://localhost:8200` for `yarn build` |
| `.github/README.md`, `app/README.md` | variable, build-time inlining, CORS pairing, cookie/TLS, rebuild requirement, local dev/test commands, restore limitation |
| Backend env (not edited here) | `CORS_ALLOWED_ORIGINS` exact origin, `COOKIE_SECURE=true` in prod, `TRUSTED_PROXIES`, `PUBLIC_READ=true` |

No secret goes into a `NEXT_PUBLIC_*` variable; `app/.env` stays git-ignored.

## Risks and open questions

Risks are carried from `brief.md` § Risks and dependencies. The decomposition adds four execution risks:

1. **T1 can stall the whole plan** if the stylelint alignment does not clear the unknown rule — escalate, do not silence the rule and do not delete the two `styles.ts` files.
2. **T8 touches the root layout after T1's dependency install**; a Gravity CSS import failure must be fixed at the import site, never by switching the app to webpack.
3. **T12/T14 both edit `PostDetailPage`**; T14 must rebase on T12's conflict UI and must not re-implement the entity fetch.
4. **T16 depends on a fixed `testDir`** (T15) and on stable selectors; add `data-testid` hooks in T9–T14 rather than retrofitting them in T16.

Open questions: same four non-blocking items as `brief.md` (production hosts/TLS; stylelint fix path; `PUBLIC_READ=false`; `by-slug`). None is an unresolved-clarification marker; all have an approved default.

## Plan revision

rev: 2 — `decision: replan rev 1 → rev 2` is already recorded in `.memlog.md` (openspec-author removed, mockup waiver confirmed, purge two-step, F8 host assumption). This decomposition is the rev-2 execution graph; any later change is `decision: replan rev 2 → rev 3` in `.memlog.md` followed by a re-gate.

## Self-review

**AC coverage.** AC-1..AC-71 are each assigned to at least one task (T1: 1/58/64/65/66; T2: 1–8; T3: 9–12; T4: 13–16; T5: 62–63; T6: 17–26; T7: 26/34/43–46/49–51/56; T8: 17/27/58/70; T9: 27–33/60; T10: 34–37/59; T11: 38–42/60; T12: 43–48/60; T13: 53–57; T14: 49–52; T15: 64/67–69/71; T16: 63–65). No AC is orphaned and no task exists without an AC.

**Graph.** 16 nodes, 19 edges, every edge increases the stage index → DAG. One ready task (`T1`), explicit `waiting_on` for the other 15. Three parallel pairs are conflict-free by file scope; the pipeline itself stays linear.

**Alignment / drift.** Stage order matches the approved F0–F8 plan; the two falsified plan assumptions (red `lint`, Turbopack build) are folded into T1 and an explicit no-`--webpack` instruction. Write scopes stay within `app/**`, `.docker/**`, `.github/**`; no backend, `openspec/` or `docs/specs/` writes. `ux-design.md` exists and is not `INCOMPLETE`, so the UI gate in `feature-delivery-workflow` is satisfied without a design-system gate.
