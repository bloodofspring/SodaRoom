# Brief: WP archive — login, logout, session guard, post CRUD and revisions

| field | value |
|---|---|
| slug | `wp-blog-auth-crud` |
| intent | `feature` |
| profile | `full` |
| task level | **L3** (hybrid) — plan revision 2 keeps the L1 execution files and carries the L2 change contract **in this brief + `decomposition.md` + the approved `frontend-plan.md`**; no `openspec/` tree is created |
| language | user-facing copy **ru**; artifacts and reasoning **en** |
| plan revision | **rev 2** (openspec-author removed; mockup waiver confirmed; purge = two-step delete → purge) |
| spec mode | `consume` |
| applyReadiness | **sufficient** |
| pipeline | `task-analyst` → `api-contract-reviewer` → `feature-developer` (unit-in-dev) → `build-verifier` → `security-reviewer` → `accessibility-reviewer` → `code-reviewer` → `qa-tester` (e2e-only); human gate after this step |

## Hard rules applied

| Rule | How applied |
|---|---|
| `task-levels` | L3 sized by >10 files / multi-subsystem / session-cookie boundary. The rule's default L2 storage (`openspec/changes/**`) is **not** used: plan rev 2 records the deviation, and the L2 contract is this brief + `decomposition.md` + the approved `frontend-plan.md`. |
| `feature-delivery-workflow` | Layer order types → api → store → ui → tests → deploy; `ux-design.md` produced because required-signal fires and no `figma.com` URL exists. |
| `architecture-boundaries`, `public-imports`, `layer-barrel-exports` | UI → store → `@/api` services; `@/types` and `@/api` are the only cross-layer entry points; per-module barrels. |
| `store-rtk` | `Auth`/`Posts` slices, `createAsyncThunk` for every call, serializable error kinds only, no credentials in state. |
| `api-services`, `http-client` | One axios client in `app/src/lib/clients/HttpClient/**`, one instance in `app/src/api/clients/BlogApiClient.ts`, services in `app/src/api/services/BlogApi/**`, no `fetch` bypass. |
| `next-app-router` | Root layout stays a Server Component; all session-dependent code is client; `next/navigation` only; no `next/headers` session read. |
| `react-ui` | Arrow components, no `FC`, branchy views decomposed into children, async states rendered explicitly. |
| `reference-features` | Analog = `emedcard-toolkit-front/app` (`Auth` slice, `AuthGuard`, `LoginPage`, `HttpClient`, `ToolkitApiClient`); Pages-Router and bearer-token parts are **not** copied. |
| `package-manager` | `yarn` only (`app/yarn.lock`, Docker pins yarn 1.22.22). |
| `post-change-lint` | After every stage: `yarn lint:js`, `yarn lint:css`, `yarn type-check` from `app/`. |
| `tests-unit`, `tests-e2e-structure`, `playwright-agents` | `*.spec.ts(x)` under `app/src/__tests__/unit/**` (mirrored) and `app/src/__tests__/e2e/**` with `_shared` helpers. |
| `security-next` | httpOnly cookie, `withCredentials`, no credential persistence, stored-HTML sanitization, no server-side cookie forwarding. |
| `anti-hallucination-contract`, `anti-sycophancy-discipline` | Every repo claim below was read or executed; unverifiable third-party facts carry `VERIFY`. Plan assumptions that failed verification are listed in § System analysis → Deviations. |
| `ai-local-overlay` | `Using .ai.local: task-levels`. `conventions.md` has no `## Language` section, so `ru` comes from `prompt.md`. |
| N/A | `next-static-export` — `output: 'standalone'`, not `export`. `router-pages` — App Router only. `forms-validation` — two fields, local `useState`; the plan forbids adding RHF/yup. `mockup-review` — task-owner waiver (no Figma, design explicitly low priority). `design-guidance` — no refactor/architecture decomposition. `mcp-usage` — no new third-party API is asserted; Context7 was used only to confirm Next 16 bundler behaviour and DOMPurify allowlist semantics. |

## Compliance impact

**Affected** — surfaces: authentication session (httpOnly `bs_session` cookie, `withCredentials`, CSRF/Origin model), public read of archived content, rendering of untrusted stored HTML (XSS), error reporting (no credentials, cookie values, or post bodies in logs/Sentry breadcrumbs).

Not affected: medical/personal data beyond the single admin identity (`{id, role}`), analytics events (none added), third-party scripts (none added), SSR cookie shape (no server-side session read). `@sentry/nextjs` is a dependency but no Sentry wrapper exists in `next.config.ts`; new code must not log credentials regardless.

## Goal

Add the authenticated editorial surface for the WordPress archive to `bonesofspring-main`, wired to the frozen Go backend at `../bonesofspring-back`: login, logout, session hydration and route guard, post list/detail/editor CRUD, and revision viewing/restore.

### User value

The archive owner signs in to the existing Next.js site, browses published posts publicly, manages drafts/private posts and edits as the single administrator, inspects historical versions, and restores a version without losing the current body. There is no public registration.

### Success criteria

- `/login` authenticates against `POST /api/v1/auth/login` with the `bs_session` httpOnly cookie and redirects to the intended protected route.
- The app hydrates once via `GET /api/v1/auth/me`, shows a neutral shell, guards protected routes, and never flashes protected content.
- Logout calls `POST /api/v1/auth/logout`, clears local state even on failure, and returns to `/login`.
- Posts list supports public published reads and the authenticated status/pagination view; detail, create, edit, soft delete, restore and purge are available to the administrator.
- The editor handles optimistic `version`, `409` + `X-Current-Version`, `429` + `Retry-After`, `400`, `404`, `413`.
- Revision list/detail/restore works; restore is explained as an append-only snapshot + applied pair; the current title is preserved.
- The existing App Router / RTK / axios / MSW / Linaria structure is preserved; Gravity UI is added additively.
- Types match the backend contract exactly; `credentials: 'include'`; no credential or session secret in JS-accessible storage.
- Lint, type-check, unit tests, production build and the Playwright e2e pass.
- Deployment config documents `NEXT_PUBLIC_API_BASE_URL`, CORS origin, same-site cookie/TLS, and the Docker/CI env changes.

### Non-goals

Registration, password reset, user management, roles beyond the bootstrap admin; media upload, comments, tags/categories, WordPress feature parity; backend changes (the API is frozen); full visual design / Figma parity / design-system migration; multi-tenant authorization or public editing. Also out of scope: a trash-list screen (no endpoint), a `by-slug` route, `PUBLIC_READ=false` UX beyond a documented guard variant, Sentry instrumentation.

### Result-evaluation criteria (named oracles)

| # | Oracle | Owner |
|---|---|---|
| O1 | `cd app && yarn lint:js && yarn lint:css && yarn type-check && yarn test && yarn build` — all green, no new warnings that fail a gate | `build-verifier` |
| O2 | `cd app && yarn test:e2e` — auth, public read, CRUD, 409, 413, revisions/restore suites green in MSW mode | `qa-tester` |
| O3 | Real-backend matrix (`frontend-plan.md` §6.3): cookie flags, `/auth/me`, CORS preflight, Origin gate 403, 409 + `X-Current-Version`, 429 + `Retry-After`, 413, restore +2 with the pre-restore body in `restore-snapshot` | `qa-tester` / manual |
| O4 | DTO/endpoint/header conformance to `architecture.md` §4/§7 signed off | `api-contract-reviewer` |
| O5 | No unresolved blocker from security / accessibility / code review | respective reviewers |

### Derived from

`prompt.md`; `goal.md`; the approved `../bonesofspring-back/.ai.local/team/tasks/wp-posts-go-backend/archive/2026-11-08/frontend-plan.md` (F0–F8); the frozen contract in `.../wp-posts-go-backend/archive/2026-11-08/architecture.md` §4 (endpoints/DTOs), §5 (auth/security), §7 (frontend contract).

## System analysis — live repo (`bonesofspring-main`, read 2026-11-08)

### Verified stack and structure

| Fact | Evidence |
|---|---|
| Next **16.4.5** App Router, `app/src/app/**`, `output: 'standalone'`, `images.unoptimized: true`, `compiler.removeConsole: true` | `app/package.json`, `app/next.config.ts` |
| React **19.3.1**, RTK **2.14**, react-redux 9.3, axios **1.21**, MSW **3.0.4**, Linaria **8.3**, Jest **30.5** (jsdom), Playwright **1.65**, TypeScript **6.0.3** | `app/package.json` |
| Package manager **yarn 1.22.22** (`app/yarn.lock`); Node 26.3.1 (`.nvmrc`); Docker `node:26-alpine` | `app/yarn.lock`, `app/.nvmrc`, `.docker/Dockerfile.production` |
| `@/* → ./src/*`; no `baseUrl` | `app/tsconfig.json` |
| Root layout is a Server Component; `MSWProvider` is a client component that suspends on `use(initBrowserMocks())`; `Suspense` wraps it | `app/src/app/layout.tsx`, `app/src/components/MSWProvider.tsx` |
| Store is a `configureStore` singleton with `emptySlice` only; exports `TRootState`, `TAppDispatch`, `useAppDispatch`, `useAppSelector` | `app/src/store/index.ts` |
| Config exports only `IS_API_MOCKING_ENABLED` and reads `process.env` inline (imports `process from 'process'`) | `app/src/config/index.ts` |
| `environment.d.ts` declares 5 env keys, **not** `NEXT_PUBLIC_API_BASE_URL`; `.env.example` has 3 keys | `app/environment.d.ts`, `app/.env.example` |
| Browser MSW handlers are `[]`; Jest `initServerMocks()` calls `server.listen()` and never closes | `app/src/__mocks__/{handlers.ts,server.ts}` |
| Jest jsdom, **no** `testMatch`; `testPathIgnorePatterns` excludes `src/__tests__/e2e/`; no mapper/unit dirs yet | `app/jest.config.mjs` |
| Playwright `testDir: './__tests__/e2e'` but specs live in `app/src/__tests__/e2e/**`; `webServer: yarn dev`, `reuseExistingServer: true`, `dotenv.config()` | `app/playwright.config.ts` |
| ESLint: `@/types/*` and `@/api/*` deep imports are errors; `boundaries` elements target `src/{app,pages,widgets,shared}` — none of `src/ui`, `src/store`, `src/api`, `src/lib` is patterned, and `default: 'allow'` | `app/eslint.config.mjs` |
| Existing UI: `src/ui/layouts/_shared/components/Footer` and `src/boilerplate/components/TemplateComponent` only | `app/src/ui/**` |
| Home page is a Linaria-styled quote; `globals.css` switches to dark via `prefers-color-scheme` | `app/src/app/{page.tsx,globals.css}` |
| Docker: builder copies `app/`, runs `yarn build`, **no build args**; `app-prod` uses a prebuilt `image:`; deploy builds via `docker/build-push-action` with no build args | `.docker/Dockerfile.production`, `.docker/docker-compose.yml`, `.github/workflows/deploy.yml` |
| PR CI runs `yarn lint`, `yarn test`, `yarn build` from `app/` | `.github/workflows/pr-checks.yml`, `.github/README.md` |
| `.husky/pre-commit` runs `cd app && yarn lint` | `app/.husky/pre-commit` |
| `docs/specs/INDEX.md` **exists with zero rows** (header + example comment only); no consumer page/feature spec exists | `docs/specs/INDEX.md` |
| No `openspec/` tree; no `app/src/{types,api,lib/clients,ui/{pages,components}}` directories | `find` over the repo |

### Missing today (all to be created)

`app/src/types/**`, `app/src/api/**`, `app/src/lib/clients/HttpClient/**`, `app/src/lib/{security,format}/**`, `app/src/store/slices/{Auth,Posts}/**`, `app/src/components/{StoreProvider,SessionBootstrap}/**`, `app/src/app/providers.tsx`, `app/src/app/{login,posts}/**` routes, `app/src/ui/{components,pages}/**`; Gravity UI, icons and DOMPurify; MSW fixtures/handlers; unit test tree; e2e auth/CRUD/revision specs.

### Measured baseline (executed, not assumed)

| Command (from `app/`) | Result | Note |
|---|---|---|
| `yarn build` | **green**, 37 s | Next 16.4.5 prints `(Turbopack)`; the `webpack` key in `next.config.ts` does **not** fail the build. Linaria output is real: `.next/static/chunks/3_4b1h9_2fqko.css` contains `.c1bdmy7h{…min-height:100vh…}` / `font-family:Fira Code` and the HTML links it. No `--webpack` flag is needed. |
| `yarn lint:js` | **green** (54 s) | Warnings only: `eslint-plugin-boundaries` deprecations, stale `caniuse-lite`. |
| `yarn type-check` | **green** | — |
| `yarn test` | **green** (1 suite) | `jest-haste-map` collision warning: `package.json` vs `.next/standalone/package.json`. |
| `yarn lint:css` | **RED — exit 2** | `Unknown rule declaration-block-single-line-max-declarations` in `src/boilerplate/components/TemplateComponent/styles.ts:4` and `src/ui/layouts/_shared/components/Footer/styles.ts:4`. |
| `yarn lint` (= lint:js + lint:css + type-check) | **RED** | The `lint:css` failure propagates; `.husky/pre-commit` and `pr-checks.yml` both run it. |
| GitHub state | `git status` clean except this task folder and untracked local `.bin`/`.sh` files (ignored — not ours) | No production file changed by this analysis. |

### Deviations from the approved plan (verified, must be absorbed by F0/F8)

1. **`yarn lint` is red before any change.** Root cause: the app pins `stylelint@18.0.0`, while `@bonesofspring/stylelint-react@0.9.1` declares peer `stylelint: ^17.6.0` and that rule is unknown to 18. A consumer-level `null` override does **not** silence it (probed with a temporary config). The plan's F0/F8 gate "`yarn lint` green" cannot hold until the version drift is fixed. Default fix: align `stylelint` to the preset peer `^17.6.0` and re-run `yarn lint:css`; if the rule is still unknown, stop and escalate — do **not** silence a real rule.
2. **`docs/specs/INDEX.md` exists** (empty). The brief still cites it as a consumable INDEX with no matching row, so product behaviour has no spec source and the approved `frontend-plan.md` is the behaviour source. No INDEX edit is part of this task (`specMode: consume`, author mode not triggered).
3. **Next 16 runs Turbopack for build and dev**, yet the existing `webpack`/`next-global-css`/`next-with-linaria` path still produces correct Linaria CSS. Consequence: adding Gravity UI CSS to the root layout is the *native* App Router global-CSS path and needs no `--webpack` change; the reference repo's `--webpack` scripts are **not** copied. If the Gravity CSS import breaks the build, fix the import site — do not switch the whole app to webpack as a drive-by.
4. **ESLint enforces only the two barrels.** `boundaries` patterns describe a different (FSD) tree; layer discipline for `src/{ui,store,api,lib}` rests on `public-imports.md` + code review, not on a lint rule. Do not "fix" `eslint.config.mjs` patterns in this task.
5. **`app/src/__tests__/jest/example.tsx` mocks `next/router`** (Pages Router) in an App Router app. New component tests must mock `next/navigation`; the legacy example is left alone (no drive-by deletion).

## Backend contract (frozen) — what the UI consumes

### Endpoints

| ID | Method + path | Auth | Success | Errors the UI must map |
|---|---|---|---|---|
| E1 | `POST /api/v1/auth/login` | public | 204 + `Set-Cookie` | 400, 401, 429, 500 |
| E2 | `GET /api/v1/auth/me` | session | 200 `SessionResponse` | 401, 500 |
| E3 | `POST /api/v1/auth/logout` | session | 204 + `Max-Age=0` | 401, 403, 500 |
| P1 | `GET /api/v1/posts?limit&offset&status` | public (published) / session (all live) | 200 `PostListResponse` | 400, 401 (only if `PUBLIC_READ=false`), 500 |
| P2 | `POST /api/v1/posts` | session | 201 + `Location` + `PostResponse` | 400, 401, 403, 409, 413, 500 |
| P3 | `GET /api/v1/posts/{id}` | public / session | 200 `PostResponse` | 400, 401 (if off), 404, 500 |
| P4 | `GET /api/v1/posts/by-slug/{slug}` | public / session | 200 `PostResponse` | 401 (if off), 404, 500 — **not wired in v1** |
| P5 | `PUT /api/v1/posts/{id}` | session | 200 `PostResponse` | 400, 401, 403, 404, 409, 413, 500 |
| P6 | `DELETE /api/v1/posts/{id}` | session | 204 | 400, 401, 403, 404, 500 |
| P7 | `POST /api/v1/posts/{id}/restore` | session | 200 `PostResponse` | 400, 401, 403, 404, 409, 500 |
| P8 | `DELETE /api/v1/posts/{id}/purge` | session + admin | 204 | 400, 401, 403, 404, 409, 500 |
| R1 | `GET /api/v1/posts/{id}/revisions?limit&offset` | session | 200 `RevisionListResponse` | 400, 401, 404, 500 |
| R2 | `GET /api/v1/posts/{id}/revisions/{revisionId}` | session | 200 `RevisionResponse` | 400, 401, 404, 500 |
| R3 | `POST /api/v1/posts/{id}/revisions/{revisionId}/restore` | session | 200 `PostResponse` | 400, 401, 403, 404, 409, 500 |

### Exact wire types (source of truth: `architecture.md` §4.2)

| Type | Fields (exact) |
|---|---|
| `LoginRequest` | `identifier: string` (1..200, trimmed/lowercased server-side), `password: string` (1..200) |
| `SessionResponse` | `id: number`, `role: 'user' \| 'admin'` |
| `PostResponse` | `id: number`, `title: string`, `content: string`, `slug: string`, `status: 'published' \| 'draft' \| 'private'`, `version: number`, `published_at: string \| null`, `created_at: string`, `updated_at: string`, `deleted_at: string \| null` |
| `PostListItem` | `id`, `title`, `slug`, `status`, `published_at: string \| null`, `created_at`, `updated_at`, `excerpt: string` — **no** `content`, `version`, `deleted_at` |
| `PostListResponse` | `items: PostListItem[]`, `total: number`, `limit: number`, `offset: number` |
| `CreatePostRequest` | `title?: string` (≤500), `content: string` (required, non-empty), `status?: PostStatus` (default `draft`), `slug?: string` |
| `UpdatePostRequest` | `title: string`, `content: string`, `status: PostStatus`, `slug?: string`, `version: number` (≥1) — title/content/status must be **present** |
| `RevisionListItem` | `id: number`, `created_at: string`, `kind: 'revision' \| 'autosave'`, `source: 'import' \| 'edit' \| 'restore' \| 'restore-snapshot'`, `title: string`, `size: number` |
| `RevisionResponse` | `RevisionListItem` + `post_id: number`, `content: string` |
| `RevisionListResponse` | `items: RevisionListItem[]`, `total`, `limit`, `offset` |
| `ErrorResponse` | `{ error: string }` — fixed literals only (`invalid credentials`, `post not found`, `version conflict`, `slug already exists`, `post is not deleted`, `request body too large`, `too many login attempts`, `forbidden`, field-prefixed 400s) |

No `author`, `tags`, `categories`, `featured_image`, `comment_count`, `wp_*`, `source_*` fields exist. Do not invent them.

### Transport signals

| Signal | Behaviour in the UI |
|---|---|
| 204 on E1/E3/P6/P8 | No body; the client returns `null` and never parses JSON. |
| 401 generic | One copy for unknown identifier / wrong password / disabled / expired. Boot 401 = anonymous. A protected-call 401 after authentication = session expired + redirect + one notice. |
| 404 not 403 | Anonymous draft/private/deleted post and unknown id → "Post not found"; never an access-denied screen; 403 is reserved for the Origin gate/role. |
| 409 + `X-Current-Version` | Version conflict on `PUT` and revision restore; show the server version; reload or explicit overwrite. |
| 409 without the header | Slug collision (`slug already exists`) — field error, not a version conflict. |
| 409 `post is not deleted` | Restore/purge target state is wrong; treat as already live. |
| 429 + `Retry-After` | Login lock only; seconds, integer; countdown and disabled submit. |
| 413 | Body >1 MiB UTF-8 bytes; measure with `TextEncoder`, show a size error, no retry. |
| 400 | `{error: string}` form-level message; no per-field schema. |
| Cookie | `bs_session`, httpOnly, host-only, `SameSite=Lax`, `Secure` in prod; JS cannot read it; hydration via E2. |

`published_at` is **not** the publication state (imported drafts keep historical dates); status badges and editability use `status`. `content` is **untrusted** byte-faithful HTML; the UI owns sanitization.

## Requirements (acceptance criteria)

Every criterion is testable and maps to a task in `decomposition.md`.

### A. Config and transport (AC-1..AC-8)

- [ ] **AC-1** `API_BASE_URL` is exported from `@/config` from `NEXT_PUBLIC_API_BASE_URL`; the key is declared in `app/environment.d.ts` and present in `app/.env.example` with dev value `http://localhost:8200`; no trailing slash is required or added.
- [ ] **AC-2** No module-scope throw: `yarn build` succeeds with the variable unset; with mocking off and an empty base URL, the first request rejects with `HttpClientError` code `ERR_CONFIG`.
- [ ] **AC-3** Every request is sent with `withCredentials: true`; no `Authorization` header is ever set; no JS code reads or writes the session cookie.
- [ ] **AC-4** JSON requests send `Content-Type: application/json` and `Accept: application/json`; the client timeout is 30 000 ms; writes are never auto-retried.
- [ ] **AC-5** A 204 response resolves to `null` without body parsing; a non-2xx response rejects with `HttpClientError` exposing `response.{data,status,statusText,headers}` and lower-cased header keys.
- [ ] **AC-6** `getHeaderInt(headers, 'retry-after')` and `getHeaderInt(headers, 'x-current-version')` return a non-negative integer or `null`, and reject negative/non-finite/absent values.
- [ ] **AC-7** A 401 invokes the single `onUnauthorized` callback only when the call did **not** set `skipUnauthorized`; `/auth/login`, `/auth/me`, `/auth/logout` all set it.
- [ ] **AC-8** The client exposes `get`, `post`, `put`, `delete`, `request` and no `patch`; `setUnauthorizedHandler` is wired in `app/src/store/index.ts` to `expireSession()`; `@/api` never imports the store.

### B. Types and services (AC-9..AC-16)

- [ ] **AC-9** Each wire type has a key-set test asserting exactly the §4.2 fields: `LoginRequest`, `SessionResponse`, `PostResponse`, `PostListItem`, `PostListResponse`, `CreatePostRequest`, `UpdatePostRequest`, `RevisionListItem`, `RevisionResponse`, `RevisionListResponse`, `ErrorResponse`.
- [ ] **AC-10** Unions are exact: `PostStatus`, `RevisionKind`, `RevisionSource`, `AuthRole`; no extra resource fields exist.
- [ ] **AC-11** Nullability and emptiness are modelled: `published_at`/`deleted_at` nullable, `title` may be `""`, `items` never `null`, `size` numeric, `excerpt` a string.
- [ ] **AC-12** External code imports types only from `@/types`; a deep `@/types/*` import fails `yarn lint:js`.
- [ ] **AC-13** External code imports API symbols only from `@/api`; the barrel exposes the client, the unauthorized setter, `HttpClientError`, both method objects, endpoint constants and contract types.
- [ ] **AC-14** Endpoint constants match the wire paths exactly; id helpers build `/api/v1/posts/{id}`, `/restore`, `/purge`, `/revisions`, `/revisions/{revisionId}`, `/revisions/{revisionId}/restore`; no `by-slug` method is added.
- [ ] **AC-15** `AuthApiMethods`: `signIn` posts JSON and expects 204; `fetchSession` returns `TSessionResponse | null` (401 → `null`, other errors rethrow); `signOut` resolves on 204 **and** 401.
- [ ] **AC-16** `PostsApiMethods` implements list (optional `status`, `limit`, `offset`), detail, create, update, delete, restore, purge, revision list, revision detail, revision restore with the exact methods and paths.

### C. Auth store and hydration (AC-17..AC-26)

- [ ] **AC-17** `status` starts as `unknown`; `hydrateSession()` runs once after the MSW gate, is StrictMode-safe (ref + `status !== 'unknown'` short-circuit) and never repeats after a settled state.
- [ ] **AC-18** A 401 from `/auth/me` sets `unauthenticated` with no error notice.
- [ ] **AC-19** A non-401 hydration failure fails closed to `unauthenticated`, surfaces exactly one network notice and does not loop.
- [ ] **AC-20** A late hydration result never overwrites a completed sign-in or sign-out.
- [ ] **AC-21** `signIn`: 204 then `/me` → `authenticated` + actor; 400/401 → `kind: 'invalid'`; 429 → `kind: 'locked'` with `retryAfterSeconds`; network/5xx → `kind: 'network'`.
- [ ] **AC-22** Credentials never enter Redux, `localStorage`, `sessionStorage`, cookies or logs; the serialized auth state has no password field; the login form clears the password after `invalid`.
- [ ] **AC-23** `signOut` clears auth and posts state on 204, on 401 and on network/5xx failure; the residual server-side session until expiry is documented.
- [ ] **AC-24** `sessionExpired` only claims from `authenticated`; parallel 401s collapse into one transition; it clears the actor and sets a one-time `expiredNotice`; an anonymous boot 401 is a no-op.
- [ ] **AC-25** `returnTo` accepts only a bare internal path — starts with `/`, not `//` or `/\`, not `/login` or `/login?...`; absolute URLs are rejected; it is cleared after the single redirect.
- [ ] **AC-26** Auth transitions reset posts state (list, entities, editor, revisions, pending restore) so a second session never sees the first session's data.

### D. Guard, login, logout, chrome (AC-27..AC-33)

- [ ] **AC-27** `AuthGuard` renders a neutral hydration shell (`aria-busy="true"`, Gravity `Loader`) for `unknown` — no login flash, no protected content flash.
- [ ] **AC-28** `AuthGuard` for `unauthenticated` records the internal `returnTo`, calls `router.replace('/login')` and renders `null` until navigation; children are never rendered.
- [ ] **AC-29** `AuthGuard` renders children only for `authenticated`; `/login` is never wrapped and can never be a `returnTo`.
- [ ] **AC-30** `/login` has labelled `identifier`/`password` fields, required + ≤200 character validation before the request, and keeps the password only in component state.
- [ ] **AC-31** A successful login redirects exactly once to `returnTo ?? '/posts'`; visiting `/login` while authenticated redirects; `expiredNotice` renders once.
- [ ] **AC-32** Login 429 shows a `mm:ss` countdown from `Retry-After`, disables submit until zero, and editing a field clears the client error; 400/401 share one generic message.
- [ ] **AC-33** Logout is rendered only when authenticated, sets `aria-busy`/disabled while running, always lands on `/login`, and the header hides "New post"/edit affordances when anonymous.

### E. Posts list, detail, editor (AC-34..AC-43)

- [ ] **AC-34** Anonymous `/posts` omits `status`, defaults to `limit=20&offset=0`, and shows only published posts as returned by the server.
- [ ] **AC-35** Authenticated `/posts` offers All/Published/Draft/Private; changing the filter resets `offset` to 0; pagination uses `total`, `limit`, `offset` from the envelope.
- [ ] **AC-36** An empty `title` renders the formatted date as the heading plus the `excerpt`; no title is invented from the slug; the status badge is driven by `status`; `published_at` is labelled as the archive date.
- [ ] **AC-37** The list renders distinct loading, empty (filter-aware) and error+retry states, and clamps the page when `total` shrinks after a delete.
- [ ] **AC-38** `/posts/[id]` accepts only `/^[1-9]\d*$/`; any other segment renders the not-found state; there is no slug fallback.
- [ ] **AC-39** A 404 detail renders "Post not found" with a link back; it never renders "Forbidden"; a 401 on a settled authenticated session expires the session and redirects.
- [ ] **AC-40** Post content is rendered only through `PostContent` → `sanitizeHtml` with the plan's allowlist; `<script>`, event handlers, `<iframe>`, `<svg>`, `<style>`, `javascript:` URLs, `srcset` are stripped; `a` gets `rel="noopener noreferrer"` and loses `target`; `img` gets `loading="lazy"` and `referrerpolicy="no-referrer"`; Gutenberg comments are stripped; sanitizer failure falls back to escaped text.
- [ ] **AC-41** `dangerouslySetInnerHTML` appears only in `PostContent`; no `innerHTML` assignment exists in `app/src/**`.
- [ ] **AC-42** Detail admin controls (Edit, Revisions, Delete) render only when authenticated; the version is shown as a small label; `deleted_at` is not surfaced for a live post.
- [ ] **AC-43** Create sends `{title?, content, status?, slug?}` and on 201 uses the response/`Location` id to `router.replace('/posts/{id}')`; the server-derived slug is displayed, never predicted. Edit sends `{title, content, status, slug?, version}`, initializes the form once (`loadedId` ref) and never sends `slug: ''`.

### F. Conflicts and error UX (AC-44..AC-48)

- [ ] **AC-44** A `PUT`/revision-restore 409 **with** `X-Current-Version` renders a version-conflict state naming the server version and offers "Reload latest" and an explicit "Save mine over the server version"; no silent overwrite.
- [ ] **AC-45** A 409 **without** the header is treated as a slug conflict on the slug field, with no version wording.
- [ ] **AC-46** A 413 shows a byte-size error; the editor pre-checks `new TextEncoder().encode(content).length` and disables save above 1 MiB; no retry.
- [ ] **AC-47** A 400 shows the `{error}` message at form level; optional prefix hints (`title:`, `content:`, `slug:`, `status:`, `version:`) may be mapped, but no field-map schema is assumed.
- [ ] **AC-48** 5xx/network failures show a generic retryable message; 403 shows configuration/origin copy; no server internals, credentials or bodies are rendered or logged.

### G. Soft delete, restore, purge (AC-49..AC-52)

- [ ] **AC-49** Soft delete asks for confirmation, sends `DELETE`, and on 204 navigates to `/posts` with a one-shot "deleted — Restore" notice for that id; the post disappears from the list.
- [ ] **AC-50** Restore from the notice sends `POST /restore`, refetches the list, clears the notice, and treats `409 post is not deleted` as already live.
- [ ] **AC-51** Purge is offered only for a post known to be deleted, behind a second confirmation that names the post and warns revisions are removed; it is never offered for a live post (the API would answer 409).
- [ ] **AC-52** No client-side trash list and no invented endpoint; the "restore only while the id is known" limitation is documented in `app/README.md` or the deployment notes.

### H. Revisions (AC-53..AC-57)

- [ ] **AC-53** The revisions page lists metadata (`id`, `created_at`, `kind`, `source`, `title`, `size`) with `limit=20&offset=0` and pagination; an empty history is a valid state; autosaves are labelled "Autosave".
- [ ] **AC-54** Viewing a revision fetches the full body and renders it through `PostContent`; an empty revision is readable and restorable.
- [ ] **AC-55** The restore confirmation states: two new revisions (a snapshot of the current body and the applied body), nothing is deleted, only content is restored, the current title is preserved.
- [ ] **AC-56** After a restore, the post entity, the revision list (count +2) and the post list are refreshed; the `restore-snapshot` body equals the pre-restore content; the title is unchanged.
- [ ] **AC-57** A revision-restore 409 shows the conflict state with the server version and refetches; a 404 shows the not-found state.

### I. Gravity UI and accessibility (AC-58..AC-61)

- [ ] **AC-58** `@gravity-ui/uikit`, `@gravity-ui/icons`, `dompurify` are added with a committed `yarn.lock`; the kit CSS is imported once in the root layout; `ThemeProvider theme="light"`; Linaria remains for layout/page styling; no second UI kit.
- [ ] **AC-59** The existing home page and `next/font` Geist fonts are unchanged; the `prefers-color-scheme: dark` block does not leak into the new pages.
- [ ] **AC-60** Accessibility floor: every control has a label; errors use `role="alert"`/`aria-live`; focus moves to the heading on entry and to the error on failure; dialogs trap focus; forms submit with Enter; status is conveyed by text; navigation uses real links and buttons.
- [ ] **AC-61** Components are thin arrow components with no `any`; branchy views are decomposed into children; no DTOs or transport objects are passed as props.

### J. Tests and gates (AC-62..AC-66)

- [ ] **AC-62** Jest covers HttpClient (credentials/headers/204/error/headers/timeout), auth and posts services, both slices (hydrate, signIn 401/429/network, signOut fail-open, expire claim guard, returnTo validation, 409 version vs slug, 413), the sanitizer XSS table and the key components; MSW handlers reproduce the exact envelopes, `Location`, `X-Current-Version` and `Retry-After`.
- [ ] **AC-63** MSW models the session as a module-level flag shared by `/login`, `/me`, `/logout`; no attempt to read or write `document.cookie` for `bs_session`.
- [ ] **AC-64** Playwright `testDir` points at `./src/__tests__/e2e`; suites cover guard + returnTo, login failure/429, login/logout, public list/detail/404, create/edit, 409, 413, revisions/restore (+2) and delete/restore/purge.
- [ ] **AC-65** From `app/`: `yarn lint:js`, `yarn lint:css`, `yarn type-check`, `yarn test`, `yarn build`, `yarn test:e2e` all exit 0.
- [ ] **AC-66** The pre-existing `lint:css` failure is resolved by aligning `stylelint` with the preset peer (`^17.6.0`) or an equivalent non-silencing fix, and `yarn lint` is green before F4 starts.

### K. Deploy and configuration (AC-67..AC-71)

- [ ] **AC-67** `.docker/Dockerfile.production` declares `ARG`/`ENV NEXT_PUBLIC_API_BASE_URL` in the **builder** stage before `yarn build`; `deploy.yml` passes `build-args` from a repository variable; `pr-checks.yml` sets a build-time value; `docker-compose.yml` either passes the build arg or documents that `image:` builds cannot take runtime env.
- [ ] **AC-68** `.github/README.md` and `app/README.md` document the variable, its build-time inlining, the CORS pairing (`http://localhost:3000` dev, production site origin), same-site cookie/TLS requirements, and that changing the URL requires a new image.
- [ ] **AC-69** No secret (bootstrap password, cookie value, SSH/Docker/Telegram token) is placed in a `NEXT_PUBLIC_*` variable or committed; `app/.env` stays git-ignored.
- [ ] **AC-70** No Server Component, route handler, server action or middleware reads the API session; `next/headers` is not used for auth; hydration stays client-side after the MSW gate.
- [ ] **AC-71** The backend repo is untouched; no endpoint or field is added; no `openspec/**` or `docs/specs/**` content is created; only the declared write scopes change.

## Contract seams and their named tests

| Seam | Frozen side | UI side | Named test |
|---|---|---|---|
| status filter | `?status=` enum | list filter state | `Posts.logic.spec.ts` — invalid/absent status, filter reset |
| optimistic version | `UpdatePostRequest.version` / `PostResponse.version` | editor `version` | `PostEditorPage.spec.tsx` — payload includes the fetched version |
| conflict header | `X-Current-Version` | `editor.conflict.currentVersion` | `Posts.spec.ts` — 409 with/without the header |
| login throttle | `Retry-After` seconds | `error.retryAfterSeconds` + countdown | `Auth.spec.ts`, `LoginPage.spec.tsx`, `auth.spec.ts` |
| nullable date | `published_at: string \| null` | date formatter + "not published" | `date.spec.ts`, `PostsPage.spec.tsx` |
| empty title | `title: ""` allowed | date heading fallback | `PostsPage.spec.tsx` |
| untrusted HTML | `content` byte-faithful | sanitizer allowlist | `sanitizeHtml.spec.ts` XSS table |
| revision size | `size` bytes | "empty"/bytes label | `RevisionsPage.spec.tsx` |
| create location | `201 + Location` + body id | post-create navigation | `PostEditorPage.spec.tsx` |
| empty body | 204 on E1/E3/P6/P8 | `null` | `HttpClient.spec.ts` |
| pagination envelope | `{items,total,limit,offset}` | page/offset mapping | `PostsPage.spec.tsx` |
| deleted state | 409 `post is not deleted` | purge gating | `Posts.spec.ts`, `posts.handler.ts` |

## Assumptions

1. **Production hosts/TLS** are an F8 deployment fact: `NEXT_PUBLIC_API_BASE_URL` is supplied as a CI repository variable and build arg at deploy time; dev uses `http://localhost:8200` (API) and `http://localhost:3000` (UI). No production host is invented in code or docs.
2. **Same registrable domain**: production API and site are `api.<domain>` / `<domain>` (optionally `www.`), so `SameSite=Lax` cookies are sent. Preview hosts on another registrable domain are explicitly unsupported without a backend change.
3. **`PUBLIC_READ=true`** in every environment; the `PUBLIC_READ=false` guard variant is documented, not implemented as a second mode.
4. **Display timezone is UTC**, centralized in `lib/format/date.ts`.
5. **Product copy is Russian**, centralized in `*.data.ts` files; identifiers and code stay English.
6. **No trash list** in v1; restore works only while the UI still holds the id (one-shot notice).
7. **Purge is two-step** (delete → purge) with two confirmations; the API rejects purging a live post.
8. **Backend is frozen**: no endpoint, field, header or status change; a missing capability is a separate backend task.
9. **Gravity UI 8.x is React 19 compatible** — verified: the reference install is `@gravity-ui/uikit@8.0.0` with peers `react ^18 || ^19`; `@gravity-ui/icons` is already at 2.23.0 there. Exact export names and `dompurify`'s bundled types are `VERIFY` at install.
10. **No new form library**: two login fields and one editor form use local state; RHF/yup stay out of the bundle.
11. **Stylelint alignment** to the preset peer `^17.6.0` is the preferred fix for AC-66; if that does not clear the unknown rule, the task stops and escalates instead of weakening the gate.

## Risks and dependencies

| Risk | Impact | Mitigation |
|---|---|---|
| `yarn lint` is red today (`lint:css` unknown rule) | High — blocks the F0/F8 gate, `.husky/pre-commit`, and `pr-checks.yml` | T1 fixes the stylelint/preset drift before any UI work; AC-66 |
| Stored HTML is byte-faithful and unsanitized by the backend | High — XSS with the admin session | Single sanitizer + single `PostContent`; XSS unit table; `dangerouslySetInnerHTML` grep test |
| API/UI on different registrable domains | High — cookie never sent | Same-site deployment enforced in docs; no client workaround |
| CORS origin mismatch (`localhost` vs `127.0.0.1`, apex vs `www`) | High — login fails, writes 403 | Exact origins documented; preflight check in O3 |
| App Router boundary mistakes (server cookie read, server action proxy) | High — silent auth breakage | Client-only hydration; no `next/headers`; AC-70 and code review |
| MSW cannot emulate an httpOnly cookie | Medium — false confidence | Module flag session; real-backend matrix O3 |
| `NEXT_PUBLIC_*` is build-time | Medium — runtime env changes do nothing | Builder-stage `ARG`/`ENV`; CI build args; docs state rebuild requirement |
| `published_at` non-null for imported drafts | Medium — wrong badge | Badge/editability from `status`; archive-date label |
| Numeric-only slugs look like ids | Medium — wrong post opens | Positive-integer route only; no slug fallback |
| 409 slug vs version conflict ambiguity | Medium — misleading copy | Header presence decides; AC-44/AC-45 |
| Restore count/body assumptions | Medium — wrong history UX | Assert +2 and snapshot body equality against the real backend (O3) |
| 1 MiB is bytes, not characters | Low — Cyrillic hits it sooner | `TextEncoder` byte counter near the limit |
| Gravity CSS / Jest ESM friction | Low — build/test friction | CSS in root layout only; add `colors-named*` to `transpilePackages` **only if Jest asks** |
| Dark-mode `globals.css` vs Gravity light theme | Low — mixed palettes | Scope/neutralize the dark block; contrast check |
| Playwright `testDir` mismatch | Low — e2e silently finds nothing | Fixed in T15 before e2e specs |
| Reviewers contend on the manifest lock if parallelized | Low — pipeline stalls | Pipeline stays linear; no `parallel: true` |

Dependencies: frozen backend availability for O3; yarn registry access for F0; a bootstrap admin + imported DB for the real-backend e2e; production hosts unknown until deploy (F8).

## Open questions (non-blocking; defaults applied)

1. **Production hosts/TLS** — exact `<domain>`, `api.<domain>`, `www` and whether the VPS proxy already terminates TLS. Default: supplied at deploy time via `vars.NEXT_PUBLIC_API_BASE_URL`; no host is hardcoded.
2. **Stylelint drift fix** — align `stylelint` to `^17.6.0` (preset peer) vs upgrade `@bonesofspring/stylelint-react`. Default: align the app version (smallest reversible change).
3. **`PUBLIC_READ=false` variant** — whether the archive will ever be session-only. Default: not implemented; guarded list/detail documented.
4. **`by-slug` route** — whether a public slug URL is wanted later. Default: not wired (numeric-slug ambiguity).

No unresolved-clarification marker remains: all four have an approved default and none blocks implementation.

## Related specs

- `docs/specs/INDEX.md` exists but has **zero rows** — no page/feature spec for `/posts`, `/posts/[id]`, `/login`, `/posts/new`, `/posts/[id]/edit`, `/posts/[id]/revisions`.
- Soft-fail per `product-specs` consume mode: no approved consumer spec is cited; the behaviour source is the approved `frontend-plan.md` + `architecture.md` §4/§7. No spec row is invented.

## Spec gaps / generation requested

- [x] none — `specMode: consume`; author mode was not requested (`/spec-start` / router `spec-gen` absent). Future page specs for the six routes can be generated from `ux-design.md` via `spec-authoring` after delivery.

## UX design

`ux-design.md` is produced in this folder (mode `synthesize`, verdict `PASS_WITH_NOTES`) because `feature-delivery-workflow` requires it when required-signal fires and no `figma.com` URL exists. It contains no visual or design-system claims; Gravity UI + the plan are the visual source under the confirmed mockup waiver.

## Self-review

**Goal/AC coverage.** All 71 criteria trace to the goal frame: config/transport (AC-1..8), contract (9..16), auth state (17..26), guard/login/logout (27..33), posts (34..43), conflicts (44..48), delete/restore/purge (49..52), revisions (53..57), Gravity/a11y (58..61), tests/gates (62..66), deploy (67..71). Every success criterion in `goal.md` has at least one AC; non-goals are restated and none is smuggled into a task. Every frozen seam has a named test (§ Contract seams).

**Evidence.** All repo facts above come from reading or executing files in `bonesofspring-main` on 2026-11-08: `package.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `jest.config.mjs`, `playwright.config.ts`, `environment.d.ts`, `.env.example`, `.stylelintrc`, `.stylelintignore`, `layout.tsx`, `page.tsx`, `globals.css`, `config/index.ts`, `store/index.ts`, `MSWProvider.tsx`, `__mocks__/**`, `__tests__/**`, `docs/specs/INDEX.md`, `.docker/**`, `.github/**`, `.husky/pre-commit`. `yarn build`, `yarn lint:js`, `yarn lint:css`, `yarn type-check`, `yarn test` were executed; the lint:css failure and the Turbopack/Linaria behaviour are observed, not inferred. Contract fields and statuses come from `architecture.md` §4.1–§4.9 and §5; no endpoint, field, header or literal was invented. Third-party facts not locally verifiable carry `VERIFY` (Gravity export names, `dompurify` bundled types).

**Alignment / drift.** The decomposition follows the approved F0–F8 order and the confirmed rev-2 decisions (no OpenSpec, mockup waiver, two-step purge, build-time env, frozen backend). Two plan assumptions were falsified by the live repo — `yarn lint` is red (stylelint/preset drift) and Next 16 builds with Turbopack despite the webpack key — and both are absorbed as T1 scope and an explicit "do not switch to `--webpack`" instruction rather than silently ignored. Scope stays within `app/**`, `.docker/**`, `.github/**`; no backend or spec edits.
