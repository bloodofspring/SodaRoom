# Security review: wp-blog-auth-crud

Using .ai.local: task-levels.

## Verdict

**PASS_WITH_NOTES**

No critical, high or medium issue was found in the implemented auth/CRUD surface. Every finding below is `low` or informational, so the verdict stays non-blocking and the receipt outcome is `completed`. The three low items are credential/mock hygiene and a sanitizer-contract deviation, not an exploitable path under the supported browser and deployment assumptions.

## Scope and method

Authoritative inputs consumed: `brief.md` (AC-17..AC-33, AC-38..AC-48, AC-49..AC-57, AC-67..AC-71), `decomposition.md` (T2, T6, T8, T9, T11, T15), `implementation.md`, `artifact-manifest.json`, `archive/2026-11-09/validation-report.md`, `archive/2026-11-08/api-contract-review.md` (W-1..W-8), `archive/2026-11-08/ux-design.md`, plus the scoped working tree (`git status` / `git diff`).

Reviewed code: `app/src/lib/security/sanitizeHtml.ts`, `app/src/ui/components/{PostContent,AuthGuard,LogoutControl,LinkButton}`, `app/src/store/slices/Auth/{Auth.ts,utils.ts,types.ts}`, `app/src/store/slices/Posts/{Posts.ts,Posts.thunks.ts,Posts.extraReducers.ts,utils.ts}`, `app/src/lib/clients/HttpClient/*`, `app/src/api/clients/BlogApiClient.ts`, `app/src/api/services/BlogApi/*`, `app/src/config/index.ts`, `app/src/components/{MSWProvider.tsx,SessionBootstrap,StoreProvider}`, `app/src/app/{layout.tsx,providers.tsx,login,posts}`, `app/src/ui/pages/*`, `app/src/__mocks__/**`, `app/package.json`, `app/yarn.lock`, `app/.env.example`, `app/.gitignore`, `app/next.config.ts`, `.docker/**`, `.github/**`, `app/README.md`, `.github/README.md`.

Commands / probes run in this step:

- `grep -RIn "dangerouslySetInnerHTML|innerHTML|document.cookie|localStorage|sessionStorage|window.location|location.href|eval(|new Function|NEXT_PUBLIC_.*SECRET" app/src` — one `dangerouslySetInnerHTML` (`PostContent.tsx:18`), no `innerHTML`, no client storage, no dynamic code; `document.cookie` only in an MSW comment and a test assertion.
- `grep` for `next/headers`, `cookies()`, `middleware`, `'use server'` under `app/src` — zero hits.
- `grep` for `fetch(` / `XMLHttpRequest` / `sendBeacon` / `WebSocket` outside tests/mocks — zero hits; all traffic goes through the single axios client.
- `TZ=UTC yarn jest --config ./jest.config.mjs --runTestsByPath src/__tests__/unit/lib/security/sanitizeHtml.spec.ts src/__tests__/unit/store/Auth.spec.ts src/__tests__/unit/lib/clients/HttpClient.spec.ts src/__tests__/unit/ui/LoginPage.spec.tsx --coverage=false` — 4 suites / 38 tests passed.
- DOMPurify probe: `jsdom@26.1.0` + `dompurify@3.4.17` with the exact `ALLOWED_TAGS` / `ALLOWED_ATTR` / `ALLOWED_URI_REGEXP` / `FORBID_*` / hook configuration from `sanitizeHtml.ts`, run against `javascript:` (case, tab, newline, entity, NUL), `data:`, `vbscript:`, `srcdoc`, `form/input/button`, `math`, `svg/foreignObject`, `object/embed`, `template`, `noscript` mXSS, `meta refresh`, `base`, `style`, `srcset`, `formaction`, `onerror`/`onclick`/`onpointerover`, protocol-relative and backslash URLs.
- Build-artifact check: `app/.next/BUILD_ID` present; `grep -RIl "MOCK_LOGIN|Первый пост архива|mockServiceWorker|setupWorker" app/.next/static` and `app/.next --exclude-dir=dev` → no hits; `app/.next/standalone/node_modules` has no `msw`.
- `git status --porcelain` — reviewed; no secret added by this change. The pre-existing untracked `masterhost*` / `ssh_masterhost*` files were not opened or touched.

## Critical (must fix before merge)

None.

## High

None.

## Medium

None.

## Low

### L-1 — `data:` image URIs survive sanitization despite the sanitizer's declared contract

- **Where:** `app/src/lib/security/sanitizeHtml.ts:26` (`ALLOWED_ATTR` includes `src`), `:28-29` (comment says “`javascript:` and `data:` are rejected”), `:96-105` (sanitize options). Consumer: `app/src/ui/components/PostContent/PostContent.tsx:14-18`.
- **Evidence:** the DOMPurify probe returns `<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+" loading="lazy" referrerpolicy="no-referrer">` and the inline-SVG variant with `onload` intact. `data:` is rejected for `href` on `<a>`, and for any tag other than `img`, because DOMPurify's built-in `DATA_URI_TAGS` deliberately allow `data:` on `img`.
- **Exploit scenario:** stored content with `<img src="data:image/svg+xml,…">`. This is **not** script execution: SVG loaded through `<img>` runs in secure static mode in the supported browser floor (Chrome/Edge/Firefox ≥111, Safari ≥15), external resources are not fetched, and `onerror`/event attributes are stripped. So this is not XSS today. It matters because the code and AC-40 narrative assert an allowlist property that does not hold; anyone later relying on “data: is stripped” for CSP/`img-src` policy, snapshot export, or a browser that re-enables scripted SVG-as-image would be relying on a false invariant.
- **Remediation:** in the existing `afterSanitizeAttributes` hook, delete `src` when the value starts with `data:` (optionally allow only `data:image/png|jpeg|gif|webp`), or add a `beforeSanitizeAttributes` guard; correct the comment. Extend `sanitizeHtml.spec.ts` with `data:`, `<form>/<input>`, `<math>`, `<object>/<embed>`, `srcdoc`, control-character schemes and the mXSS cases — today the XSS table only covers `<script>`, `onerror`, `<iframe>`, `<svg>`, `<style>`, `javascript:` and `srcset`, so the data-URI behaviour is untested.

### L-2 — Login credentials transit the Redux action stream (Redux DevTools in development)

- **Where:** `app/src/ui/pages/LoginPage/LoginPage.tsx:149` dispatches `signIn({ identifier: identifier.trim(), password })`; `app/src/store/slices/Auth/Auth.ts:65-71` declares the credential object as the thunk argument; `app/src/store/index.ts:15-18` enables `devTools` outside production.
- **Evidence:** RTK `createAsyncThunk` serializes the thunk argument into `meta.arg` on `auth/signIn/pending` and `auth/signIn/rejected`. `Auth.spec.ts:131-141` and `LoginPage.spec.tsx:62-66` only assert that the **serialized auth state** contains no password; they do not inspect the dispatched actions. State itself is clean (`TAuthState` has no password field, no `persist` middleware, no storage).
- **Exploit scenario:** in a development build (or any future build where `devTools` is left on or an action-logging/telemetry middleware is added), a browser extension/DevTools history records `auth/signIn/pending` containing the admin password and identifier. The operator typed it, so this is not remote credential theft, but it violates AC-22's literal “credentials never enter Redux” and creates a latent exfiltration path if action logging is ever introduced.
- **Remediation:** keep the password out of the action payload — read credential values from a component ref inside an argument-less thunk (or call `AuthApiMethods.signIn` from a thunk that closes over the values), or add a Redux DevTools `actionSanitizer` and serialize-check test that asserts no action carries `password`. Do not store credentials in state (already true).

### L-3 — Mock-mode footgun: `.env.example` enables MSW and `.dockerignore` does not exclude `.env`

- **Where:** `app/.env.example:1` (`NEXT_PUBLIC_IS_API_MOCKING_ENABLED="1"`), `.dockerignore:26-27` (excludes `.env.local` / `.env.*.local` only), `.docker/Dockerfile.production:20` (`COPY app/ .`) and `:24-25` (only `NEXT_PUBLIC_API_BASE_URL` is passed as a build arg), `app/README.md:18` (“Copy `.env.example` to `.env`”).
- **Evidence:** the CI/Docker path is safe — `deploy.yml` builds from a fresh git checkout (no `.env`, it is git-ignored at `app/.gitignore:34`), `Dockerfile.production` never sets the mock flag, and the local production build contains no MSW/fixture strings and no `msw` in the standalone tree. The hazard is a manual/local `docker build -f .docker/Dockerfile.production .` from a working tree where `app/.env` was copied from `.env.example`: `COPY app/ .` copies it, Next inlines `NEXT_PUBLIC_IS_API_MOCKING_ENABLED=1`, and the “production” image serves the MSW fixture API (mock `admin`/`admin`, static fixtures, or an inert `http://localhost:8200` base depending on the template contents). That is a deployment-integrity failure (fake content / broken login), not a real-data compromise, but it is exactly the “mock flag must not be enabled in production builds” invariant.
- **Remediation:** add `.env` (and `.env.*` except `.env.example`) to `.dockerignore`; fail the build when `NODE_ENV=production` and `NEXT_PUBLIC_IS_API_MOCKING_ENABLED=1` (a `next.config.ts` check or a Dockerfile `RUN test`); optionally ship a production-oriented template with the flag `0` and document “never enable mock in a production build” next to the table in `app/README.md`.

## Informational

### I-1 — 403 copy is only implemented in the editor (AC-48 gap, no security impact)

`app/src/ui/pages/PostsPage/PostsPage.tsx:132-156` and `app/src/ui/pages/PostDetailPage/PostDetailPage.tsx:72-96` render one generic retryable message regardless of `error.kind`; `app/src/store/slices/Auth/utils.ts:29-35` maps a login 403 to `network`. Only `app/src/ui/pages/PostEditorPage/PostEditorPage.data.ts:37-40` has the configuration/Origin copy. The error is never swallowed as 401 (the 401 hook in `HttpClient.ts:122-124` is status-exact), no credentials or internals leak, and the server remains authoritative. Already flagged by validation; fix by branching on `kind === 'forbidden'` on list/detail/login. Security severity: informational.

### I-2 — Body-less state-changing POSTs are CORS-simple requests

`Auth.apiMethods.ts:48` (logout), `Posts.apiMethods.ts:74-78` (restore) and `:102-108` (revision restore) send `undefined` data, so `HttpClient.ts:109-112` omits `Content-Type` and no preflight is forced; `DELETE`/`PUT` and JSON POSTs do preflight. CSRF protection therefore rests on the backend Origin/403 check plus the documented `SameSite=Lax` host-only cookie (`app/README.md:43`). Not exploitable under that cookie policy; harden by sending `{}` (JSON) or a non-safelisted header on every state-changing call so the browser always preflights.

### I-3 — No CSP or security headers

`app/next.config.ts:61-80` adds `Service-Worker-Allowed` only in dev; there is no CSP, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy` or HSTS. Pre-existing, and `frame-ancestors` has limited value while the session cookie is `SameSite=Lax` (the admin frame would not be authenticated), but a CSP is the natural second layer behind the single sanitizer. Out of this change's scope; recommend a follow-up.

### I-4 — `public/mockServiceWorker.js` ships in the production image

`app/public/mockServiceWorker.js` is a static asset even though `MSWProvider.tsx:5-12` only starts MSW when the build-time flag is `1`, and the production bundle contains no MSW. The file is inert without a page-initiated registration (which would already require same-origin JS execution). Remove it from the production image or build to reduce surface and avoid confusion; `msw` is also still in `dependencies` (pre-existing) although unused at runtime.

### I-5 — `isInternalReturnPath` has no explicit control-character reject

`app/src/store/slices/Auth/utils.ts:13-20` rejects absolute URLs, `//`, `/\`, and `/login*`, and all three tests in `Auth.spec.ts:269-292` pass. It does not reject tabs/newlines/other C0 controls. Today the only writer is `AuthGuard.tsx:29` with `usePathname()`, whose value is percent-encoded and cannot supply raw control characters, so no open redirect is reachable; `/\t/evil` could only come from a non-router source. Add a `/[\u0000-\u001F\u007F]/` reject as defense in depth and a test for it.

### I-6 — Env-file ignore coverage is narrower than Next's convention

`app/.gitignore:34` ignores `.env` but not `.env.local` / `.env.production` (pre-existing). The same files are the ones `.dockerignore` partially excludes. Add `.env*.local` and `.env.*` (except `.env.example`) so a developer who follows Next's local-override convention cannot commit or bake secrets. No secret is committed today (`git ls-files` shows only `.env.example`).

### I-7 — Pre-existing key-shaped untracked files at repo root (out of scope, not touched)

`git status` lists `masterhost.bin`, `masterhost_without_passphrase.bin`, `ssh_masterhost.sh`, `ssh_masterhost_nopass.sh`. They are untracked, not git-ignored, and predate this change; I did not open them, per the task constraint. `git add -A` would stage them — if they contain SSH key material, move them outside the repo and/or add an ignore rule before any broad staging.

### I-8 — Third-party image/link loading is inherent to stored content

`sanitizeHtml.ts:61-73` sets `loading="lazy"`, `referrerpolicy="no-referrer"` on `img` and `rel="noopener noreferrer"` on `a`, which is correct. Sanitized posts can still reference arbitrary `https:` image/link hosts (content is admin-authored/imported), so reader IPs are exposed to those hosts and links can point off-site; that is expected for an archive. A stricter `img` host allowlist or proxy is a product decision, not a defect.

## Verified controls (positive evidence)

- **Session/auth:** cookie is only used via axios `withCredentials: true` (`HttpClient.ts:84-89`, `BlogApiClient.ts:8-15`); no `document.cookie`, no `Authorization` header, no token/password in state, storage or URLs. Login 204 + null `/me` rejects with `network` and never authenticates (`Auth.ts:85-95`); `/me` and login/logout mark 401 as expected (`Auth.apiMethods.ts:17-22,27-41,46-56`), so boot 401 is anonymous and does not loop; `sessionExpired` is claim-guarded from `authenticated` and idempotent (`Auth.ts:124-138`, `expireSession` at `:237-240`); `signOut` clears auth+posts on 204/401/network/5xx (`Auth.ts:107-115`, `:216-227`); hydration is client-only after the MSW gate (`layout.tsx:34-38`, `providers.tsx:13-19`, `SessionBootstrap.tsx:12-25`) and there is no `next/headers`, middleware or server action.
- **Redirect:** `returnTo` accepts only internal paths, rejects `//`, `/\`, `/login*` and absolutes (`Auth.utils.ts:13-20`); the guard and logout use the constant `/login` (`AuthGuard.tsx:30`, `LogoutControl.tsx:32`); the login redirect uses `returnTo ?? '/posts'` once (`LoginPage.tsx:53-63`). No user-controlled `window.location`, `router.push` or `Link` target was found.
- **XSS:** exactly one `dangerouslySetInnerHTML`, in `PostContent` (`PostContent.tsx:18`); title, excerpt, slug and status are React-escaped; all post and revision bodies go through `sanitizeHtml`; the probe stripped `script`, `iframe`, `object`, `embed`, `form/input/button`, `svg/foreignObject`, `math`, `template`, `noscript` mXSS, `meta refresh`, `base`, `style`, `srcdoc`, `onerror`/`onclick`/`onpointerover`, `srcset`, `javascript:`/`vbscript:` in case, tab, newline, entity and NUL forms, and hardened `a`/`img` (`target` removed, `rel`/`loading`/`referrerpolicy` set).
- **Errors/conflicts:** 401 login is one generic message (`LoginPage.data.ts:6`); 403 is distinct from 401; 409 is classified by the frozen body literal first with `X-Current-Version` only as the version supply/fallback (`Posts/utils.ts:55-74`); 409 version conflict requires an explicit “save mine” and never silently overwrites (`PostEditorPage.tsx:227-233`, `EditorConflict.tsx`); 413 is pre-checked with `TextEncoder` and also mapped server-side; 5xx/network copy is generic. No stack, SQL, raw body or secret is rendered or logged (no `console.*`, no Sentry/OTel init; `next.config` also strips console in production).
- **Config/deploy:** `NEXT_PUBLIC_API_BASE_URL` is a public origin, not a secret; `.env.example` has placeholders only; the Docker builder declares `ARG`/`ENV` before `yarn build`; `deploy.yml` passes the repository variable; `pr-checks.yml` sets a local value; compose documents that runtime env is inert; both READMEs document build-time inlining, exact CORS origin, same-site cookie and TLS/`COOKIE_SECURE=true`; no secret is placed in a `NEXT_PUBLIC_*` variable; the CI checkout has no `.env`.
- **Dependencies/mocks:** Gravity UI 8.0.0, icons 2.23.1, DOMPurify 3.4.17 (current on the registry at review time) and `jest-fixed-jsdom`; no auth/form/crypto library added; the lockfile adds only expected transitive UI/DOMPurify/stylelint packages. MSW's mock session is a module-level in-memory flag (`mockDb.ts`), fixtures contain only `admin`/`admin` mock data, and none of it is in the production bundle.

## AC / threat coverage

| Area | ACs / tasks | Status | Notes |
|------|-------------|--------|-------|
| Session lifecycle, 204+null `/me`, 401 no-loop, logout fail-open, claim guard | AC-17..AC-24, AC-26; T6, T8 | PASS | Client-only hydration, `skipUnauthorized` on the three auth calls, claim-guarded expiry, posts reset on every auth transition. |
| Auth UI (guard shell, login, logout, chrome) | AC-27..AC-33; T9 | PASS | No login/protected flash; constant `/login`; password only in component state; 429 countdown and lock; logout visible only when authenticated. |
| CSRF / CORS / Origin | AC-3, AC-48, AC-67..AC-69 | PASS_WITH_NOTE | Credentials on all calls, exact-origin docs, no wildcard assumption, 403 not treated as 401. Body-less restore/logout POSTs do not force preflight (I-2). |
| Stored HTML / XSS | AC-40..AC-42, AC-54; T11 | PASS_WITH_NOTE | Single sanitized injection point; allowlist probe clean except `data:` on `img` (L-1); test table does not cover data:/form/math/srcdoc. |
| Open redirect / navigation | AC-25, AC-28, AC-31, AC-38; T9 | PASS | Only internal paths; `//`, `/\`, `/login*`, absolute URLs rejected; all link targets are constants or numeric ids. |
| Credentials / client storage | AC-22, AC-26, AC-70; T6 | PASS_WITH_NOTE | No cookie read, no storage, no persisted state, no URL PII; password is present in the RTK action meta in dev (L-2). |
| Error / conflict leakage | AC-39, AC-44..AC-48, AC-57; T7, T12, T13 | PASS_WITH_NOTE | No raw internals; 409 literal-first; 403 copy only in the editor (I-1). |
| Config / secrets | AC-1, AC-67..AC-69; T2, T15 | PASS_WITH_NOTE | No secret in `NEXT_PUBLIC_*`; builder-stage arg; docs correct. `.dockerignore` does not exclude `.env` (L-3), `.gitignore` misses `.env.local` (I-6). |
| Dependencies | AC-58, AC-66; T1 | PASS | Expected packages only; DOMPurify current; no auth/form library. |
| Mock / test safety | AC-62, AC-63; T5 | PASS | MSW not in the production bundle; mock session in-memory; fixtures are fake; no security assertion skipped. |
| Deploy | AC-67..AC-71; T15 | PASS_WITH_NOTE | Build arg/CORS/cookie docs and `testDir` correct; local image-build footgun L-3. |

## Not verified / assumptions

- **Real backend O3 was not available** (no API on `:8200`): cookie flags (`HttpOnly`/`Secure`/`SameSite=Lax`), CORS preflight/`Origin` 403, `409` + `X-Current-Version`, `429` + `Retry-After`, `413`, and revision restore `+2`/pre-restore snapshot were verified only through MSW envelopes and static code, not a live backend. The backend remains authoritative for all of it.
- **Browser-level `data:` SVG behaviour** was reasoned from the spec/browser floor, not executed in Chrome/Firefox/WebKit in this step; the DOMPurify probe was run in jsdom. The claim “scripting is disabled in `<img>` loaded SVG” is the basis for L-1 being low rather than medium.
- **Production bundle check** used the local `.next` build (`BUILD_ID` present) and the standalone tree; the CI Docker image itself was not built/pushed in this step. The mock flag is absent from Docker/CI config by inspection.
- **No e2e security suites exist yet** (T16 deferred); guard/redirect tests are component-level with mocked `next/navigation`, so real-router redirect behaviour is covered only by the manual smoke noted in `implementation.md`.
- **No telemetry is wired** (Sentry/OTel packages are dependencies but never initialized); if added later, action/error capture must be re-reviewed for the L-2 credential-in-action path.
- The pre-existing `masterhost*` / `ssh_masterhost*` files were deliberately not opened or modified; their content is unknown.

## Self-review

**Coverage.** Every requested area was checked against code and evidence: session/auth (L-2 plus the positive controls), open redirect (I-5 plus positive), XSS (L-1 plus the probe), CSRF/CORS (I-2), error/conflict leakage (I-1), config/secrets (L-3, I-6), dependencies, client storage/telemetry, mock/test safety, and deploy. The AC table maps each group to the files and tests that support it.

**Severity discipline.** No medium/high/blocker was found. L-1 is a contract/defense-in-depth deviation that is not script execution in the supported browsers; L-2 is a dev-only action-history exposure; L-3 needs a manual local image build with an ignored `.env`. None was downgraded to keep the pipeline moving — the exploitability reasoning is stated for each, and the receipt is `completed` accordingly. If the team treats “data: on img” or “credentials in any Redux action” as non-negotiable, L-1/L-2 can be promoted in a follow-up without changing this assessment of the current diff.

**Limits of this review.** This was a client-side review; the backend's Origin/CORS/cookie enforcement was taken from the frozen contract and READMEs, not exercised. The `204`/401/409 paths were verified through the store/service tests and MSW handlers, which prove UI flows, not cookie/CORS semantics. No production code, `status.json` or `metrics.json` was modified by this step.
