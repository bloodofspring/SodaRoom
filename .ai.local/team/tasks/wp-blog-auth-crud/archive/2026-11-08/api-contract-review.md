# API contract review: wp-blog-auth-crud

Producer: `api-contract-reviewer` (read-only). Reviewed the **planned** frontend API layer (types, HttpClient/BlogApiClient, services, mappers/barrels, MSW, store contracts) against the frozen Go contract. No production code, `status.json`, or `metrics.json` was touched.

## Verdict

**`ALIGNED_WITH_NOTES`**

The plan is implementable end to end: every DTO field, endpoint, method, status, header, and cookie rule in the frozen contract has a planned consumer, and the deliberate v1 omission of `by-slug` is correct. No plan-level contradiction blocks implementation.

Eight warnings are implementation requirements, not contract changes; each is resolvable inside the declared write scopes:

1. classify a `409` by the frozen body literal first (`version conflict` / `slug already exists`) and use `X-Current-Version` only for the server version;
2. add a revision-restore conflict/not-found state (the planned `revisions` sub-state has no field for AC-57);
3. adopt the PUT response `version` after a successful save (otherwise a second save 409s);
4. map a create-mode `409` slug collision to the slug field, not a generic error;
5. handle `204 login` followed by a null `/me` without setting `authenticated` with a null actor;
6. set `NEXT_PUBLIC_API_BASE_URL` / the mock flag in the Jest environment, or CI unit tests will hit the intentional `ERR_CONFIG` guard;
7. add MSW branches for logout `401`, `403`, and `500` (AC-15/19/48 are not reachable with the listed default matrix);
8. define the `403` copy and the admin-only purge gate (P8 is `session + admin`).

## Contract source

| Source | Scope reviewed |
|---|---|
| `.ai.local/team/tasks/wp-blog-auth-crud/brief.md` | § Backend contract (lines 130–184), AC-1..AC-71 (190–292), § Contract seams (294–309), § Assumptions (311–323) |
| `.ai.local/team/tasks/wp-blog-auth-crud/decomposition.md` | T2–T5 (config/http, types, services, MSW; lines 10–13), T6–T7 (store; 14–15), T9/T12/T16 (auth/editor/e2e; 17, 20, 24), stage mapping (67–75) |
| `.ai.local/team/tasks/wp-blog-auth-crud/archive/2026-11-08/ux-design.md` | States (54–66), interaction notes (68–77), microcopy (79–90) — state/error UX implications only |
| `../bonesofspring-back/.ai.local/team/tasks/wp-posts-go-backend/archive/2026-11-08/architecture.md` | §4.1 endpoint table (898–918), §4.2 DTOs (920–1032), §4.3 auth (1034–1056), §4.4 posts (1058–1098), §4.5 revisions (1100–1121), §4.7 validation (1129–1136), §5.6 Origin/CORS (1207–1216), §7.2–§7.3 frontend contract (1381–1398) |
| `../bonesofspring-back/.ai.local/team/tasks/wp-posts-go-backend/archive/2026-11-08/api-contract-review.md` | Verdict + C1 (5–48), W1/W3/W5/W7 (52–67), N1/N12/N13/N15/N16 (81–111), error table (210–225), freeze checklist (227–279) |
| `../bonesofspring-back/.ai.local/team/tasks/wp-posts-go-backend/archive/2026-11-08/frontend-plan.md` | §1.1–§1.5 (15–109), §2.1–§2.5 (121–336), §3.1–§3.3 (340–436), §4.4/§4.6–§4.10 (488–578), §5.1–§5.3 (608–637), §6.1–§6.3 (671–757) |
| Backend wire implementation | `internal/adapters/http/dto/{auth,post,revision,error}.go`; `response.go` (1 MiB cap, strict JSON, error mapping); `auth_handler.go` (cookie bytes); `post_handler.go`; `revision_handler.go`; `server.go` (routes); `auth_middleware.go` (public allowlist, Origin gate); `cors.go` (`Access-Control-Expose-Headers`) |
| Live frontend repo | `app/src/config/index.ts`, `app/src/store/index.ts`, `app/src/__mocks__/{index.js,handlers.ts,server.ts}`, `app/src/components/MSWProvider.tsx`, `app/eslint.config.mjs` (115–140), `app/jest.config.mjs`, `app/jest.setup.js`, `app/package.json`, `app/tsconfig.json`, `app/environment.d.ts`, `app/.env.example` |
| Reference only | `../emedcard-toolkit-front/app/src/{api,types,lib/clients,store/slices/Auth}` — behavioral analog, not a contract source |

## Mismatches

### Critical

**None.** No endpoint, DTO, enum, header, cookie, or status in the plan contradicts the frozen wire. `by-slug` is deliberately unwired (brief non-goal line 64; frontend-plan §1.1 line 46; AC-14 line 208), which is a v1 product decision, not a contract gap.

### Warnings

**W-1 — A `409` is classified by header presence only; the frozen backend review makes the body literal authoritative.**

- Endpoints: P5 `PUT /api/v1/posts/{id}`; R3 `POST /api/v1/posts/{id}/revisions/{revisionId}/restore`.
- Expected (backend `api-contract-review.md` W1 line 52): branch on the body literal — `{"error":"version conflict"}` vs `{"error":"slug already exists"}` — and use `X-Current-Version` only to supply the server version. A stripped, empty, or unreadable header must not turn a version conflict into a slug error.
- Planned (frontend-plan §1.5 lines 101–102; §3.2 line 419; brief AC-44/45 lines 250–251): `version` if `X-Current-Version` is present, else `slug`. The real backend does emit the header only for version conflicts (`response.go` `writeUseCaseError`; Go `VersionConflictError`), so the plan is true on the happy wire — but it is weaker than the frozen-side instruction.
- Resolution: in the Posts thunk, read `error.response.data.error` first; `version conflict` → `conflict.reason='version'` + `getHeaderInt(..., 'x-current-version')`; `slug already exists` → `conflict.reason='slug'`; keep the header-presence branch as a fallback. This still satisfies AC-44/45 and the named `Posts.spec.ts` "409 with/without the header" test (brief line 300).

**W-2 — Revision-restore conflict/not-found has no state field.**

- Endpoint: R3. Expected: AC-57 (brief line 269) — a revision-restore `409` shows the conflict state with the server version and refetches; a `404` shows the not-found state.
- Planned: `TPostsState.revisions` (frontend-plan §3.2 lines 398–409) has `error: string | null` but no `conflict` or `notFound`; `editor.conflict` (line 396) is editor-scoped. A revisions-page conflict cannot carry the server version without embedding it in a string, and a 404 cannot be distinguished from a retryable error.
- Resolution: add `revisions.conflict: { currentVersion: number | null } | null` and `revisions.notFound: boolean` (or a shared `conflict`/`notFound` field consumed by both pages). Do not reuse `editor.conflict` — it would open the editor conflict UI on the revisions page.

**W-3 — A successful PUT must adopt the response `version`.**

- Endpoint: P5. Expected: `UpdatePostRequest.version` must equal the current server version (brief line 161); the `200 PostResponse` returns the incremented `version` (architecture §4.4 line 1085).
- Planned: `updatePost` (frontend-plan §3.2 line 419) says "update the entity; refetch the list", but does not say to update `editor.version` (line 392). A second save from the same editor would resend the fetched version and receive a `409`.
- Resolution: on `200`, set `editor.version = response.version` and adopt `response.slug`/`response.title`; keep the `loadedId` init-once guard. Add a test with two consecutive saves in one editor session.

**W-4 — Create-mode `409` slug collision is not mapped.**

- Endpoint: P2 `POST /api/v1/posts`. Expected: an explicit taken slug is `409 {"error":"slug already exists"}` without `X-Current-Version` (architecture §4.4 line 1071; backend review W3 line 56).
- Planned: `createPost` (frontend-plan §3.2 line 418) describes only the `201` path; the conflict mapping is described only for `updatePost` (line 419). A create collision would fall into the generic error string.
- Resolution: map a create `409` (no version header / `slug already exists`) to `editor.conflict.reason='slug'` with the same slug-field copy as update; never show version wording. Add a create-collision test.

**W-5 — `204 login` followed by a null `/me` must not produce `authenticated` with a null actor.**

- Endpoints: E1 `POST /auth/login` → E2 `GET /auth/me`. Expected: `authenticated` requires `actor: {id, role}` (brief AC-17..21; frontend-plan §3.1 lines 345–361).
- Planned: `signIn` says "204, then GET /auth/me for the actor" (line 361); `fetchSession` returns `null` on `401` (line 306). The null branch is unspecified. Cross-origin cookie rejection, a stripped `Set-Cookie`, or a CORS failure can produce `204` + `/me 401`.
- Resolution: on `204` + null `/me`, keep `unauthenticated` and surface a network/session error; never set `authenticated` with `actor: null`. Add a test.

**W-6 — The `ERR_CONFIG` guard will fire in CI unit tests unless the Jest env is set.**

- Endpoints: all, via `BlogApiClient`. Expected: AC-2 (brief line 193) — request-time `ERR_CONFIG` only when mocking is off and `API_BASE_URL` is empty; the runtime guard must stay.
- Planned: `BlogApiClient` is initialized at module scope with `API_BASE_URL` (frontend-plan §2.1 lines 137–144; §2.2 lines 187–197). `app/jest.setup.js` sets no API env; `pr-checks.yml` runs `yarn test` before `yarn build`; `app/.env` is gitignored. On CI, `NEXT_PUBLIC_IS_API_MOCKING_ENABLED` is unset and `NEXT_PUBLIC_API_BASE_URL` is empty, so the first service test rejects `ERR_CONFIG`.
- Resolution: in a Jest `setupFiles` entry **before** importing `@/config`, set `NEXT_PUBLIC_IS_API_MOCKING_ENABLED='1'` and leave `API_BASE_URL` empty so requests stay relative and match the relative MSW handlers (the plan's MSW mode). If a non-empty test base URL is used instead, give the MSW handlers absolute URLs; a relative handler resolves against the jsdom `location` (`http://localhost/`) and will not match `http://localhost:8200/...`. Add a dedicated test asserting `ERR_CONFIG` with both unset; do not weaken the runtime rule.

**W-7 — The default MSW matrix misses logout `401`, `403`, and `500`.**

- Endpoints: E3, P2/P5/P6/P7/P8/R3, any 5xx. Expected: AC-15 (`signOut` resolves on 204 **and** 401), AC-19 (non-401 hydration failure), AC-48 (403/5xx copy); AC-62 (brief line 280) says handlers reproduce the exact envelopes/headers.
- Planned: `auth.handler.ts` (frontend-plan §2.5 line 329) returns 204 on logout and does not say 401 when the flag is false; `posts.handler.ts` (line 330) says "Include 400/404/413"; T5 (decomposition line 13) lists 200/201/204/400/401/404/409/413/429 — no 403/500.
- Resolution: add a `401 {"error":"invalid credentials"}` logout branch when `mockSession` is false; add `403 {"error":"forbidden"}` and `500 {"error":"internal error"}` fixtures (default or `server.use` per test). Keep them envelope-exact and header-free where the wire is header-free.

**W-8 — `403` copy and the admin-only purge gate are not explicit.**

- Endpoints: E3, P2, P5, P6, P7, P8, R3. Expected: AC-48 (brief line 254) — `403` shows configuration/origin copy, not a generic retry or an access-denied screen; P8 is `session + admin` (brief line 146; architecture §4.4 line 1098).
- Planned: frontend-plan §1.5 (lines 95–107) has 401/404/409/429/413/400/405/500, and `403` appears only in the "404 not 403" row and §5.3; §4.10 says purge is "Admin-only" but the UI gate is described only as "deleted context". `AuthGuard` gates on `authenticated`, not `actor.role`.
- Resolution: add a `403` branch to the thunk error normalizer (e.g., `'forbidden'`) rendered as configuration/origin copy without a retry CTA; render purge only when `actor.role === 'admin'` **and** the post is known deleted; handle a `403` on purge with the same copy. The bootstrap admin is the only expected actor, but the type allows `user`.

### Notes

**N-1 — `TRevisionListResponse` is correct and must stay.** Architecture §4.2 does not name the envelope, but `internal/adapters/http/dto/revision.go` defines `RevisionListResponse` and R1 returns it. The plan's `{items,total,limit,offset}` (frontend-plan §2.3 lines 279–284) is the actual wire shape, not an invention.

**N-2 — `ErrorResponse.error` must be `string`, not a literal union.** The brief's list (line 165) is a sample; the frozen set also includes `invalid request body`, `revision not found`, `method not allowed`, `not found`, `internal error`, `storage is unavailable`, and field messages (`dto/error.go`; backend review line 229). The plan's `{error: string}` (line 287) is correct; a union of the nine brief literals would fail on `revision not found`/`invalid request body`.

**N-3 — Prefer `body.id` over `Location` for create navigation.** `Location` is relative (`/api/v1/posts/{id}`, `post_handler.go`) and readable only when `Access-Control-Expose-Headers` survives (backend `cors.go`; backend review N13 line 105). The plan's "response/`Location` id" (frontend-plan §4.8 line 547) is fine if `body.id` is the primary source and `Location` is a fallback.

**N-4 — The 1 MiB pre-check measures `content`, not the whole JSON body.** `maxBodyBytes = 1 << 20` applies to the request body (`response.go`); JSON quoting/escaping and the other fields add bytes. Keep the server `413` path and a small margin around the `TextEncoder` pre-check (AC-46 line 252). The pre-check is a UX guard, not the authority.

**N-5 — Auth endpoints must stay `skipUnauthorized`.** A `401` from `/auth/me` during boot is `null`, not a session-expiry event (AC-18 line 215); `/auth/login` `401` is an inline credential error; `/auth/logout` `401` is success. The plan says this (frontend-plan §2.2 line 165; §2.4 line 306); keep it when wiring `setUnauthorizedHandler`.

**N-6 — `204` responses resolve to `null`; never parse a body.** Applies to E1/E3/P6/P8 (brief line 173). `createPost` (201), `updatePost` (200), `restorePost` (200), `restoreRevision` (200) return `PostResponse`; `fetchPosts`/`fetchRevisions` return envelopes; `fetchSession` returns `SessionResponse | null`.

**N-7 — Writes are strict JSON; exact keys only.** `decodeJSONBody` uses `DisallowUnknownFields` (`response.go`). `LoginRequest` sends only `{identifier,password}`; `CreatePostRequest` only `{title?,content,status?,slug?}`; `UpdatePostRequest` only `{title,content,status,slug?,version}`. Do not send `id`, `version` on create, `published_at`, `created_at`, `updated_at`, `deleted_at`, `excerpt`, or UI-only fields — any extra key is a `400 invalid request body`.

**N-8 — Field-prefixed `400`s are messages, not a schema.** Actual literals include `title: is required`, `content: is required`, `status: is required`, `version: must be a positive integer`, `title: must be at most 500 characters`, `content: must not be empty`, `slug: must not be empty`, `slug: must be between 1 and 200 characters...`, `status: must be published, draft, or private`, `limit: must be between 1 and 100`, `offset: must be a non-negative integer`, `id: must be a positive integer`, `revisionId: must be a positive integer` (`post_handler.go`, `ports.go`, `usecase/posts.go`). AC-47 (line 253) says show the message at form level and optionally map prefixes; do not assume a field-map.

**N-9 — `published_at` is not the publication state.** Imported drafts/private keep historical `published_at` (brief line 184; backend review W2 line 54). Badge and editability use `status`; `published_at` is the archive date. A null value is possible for never-published drafts; see the heading-fallback note (N-10).

**N-10 — Define the empty-title heading fallback when `published_at` is null.** AC-36 (brief line 239) requires a date heading plus the excerpt; `published_at` is nullable (brief line 157). The plan says "title or date heading" and "published_at (archive date)" (frontend-plan §4.6 line 514) but does not name a fallback for null. Use `published_at ?? created_at` (or a localized "no date" label) and test null/invalid; keep the badge from `status`.

**N-11 — `deleted_at` is always null on reads.** Deleted posts are `404` for everyone (backend review N15 line 109). Keep the field in `TPostResponse` for parity; never render it (AC-42 line 245).

**N-12 — `excerpt` is plain text; `size` is bytes.** `excerpt` is stripped of tags/Gutenberg comments (architecture §4.2 lines 980–981) — render as text, not HTML. `size` is the byte length of `content`; `0` is a valid, restorable empty revision (architecture §4.5 line 1108). The plan's "empty"/bytes labels (frontend-plan §4.9 line 563) are correct.

**N-13 — Restore is append-only.** R3 adds exactly two rows (`restore-snapshot` + `restore`), content-only, title preserved (architecture §4.5 lines 1112–1120). The plan's copy and "+2" test (frontend-plan §4.9 lines 565–566; brief AC-55/56) match. A status/slug-only PUT still increments `version` but appends no revision (architecture §4.4 line 1085).

**N-14 — No `PATCH`; `405` is a client bug.** The client exposes `get/post/put/delete/request` only (frontend-plan §2.2 line 164; AC-8). `405` should be a generic error, never rendered from `{"error":"method not allowed"}` or the `Allow` header (frontend-plan §1.5 line 106; brief line 181).

**N-15 — No mapper layer is a deliberate, approved choice.** Wire types are the domain types 1:1 (frontend-plan §2.4 line 321). The binding constraints are AC-61 (no DTO/transport objects as props) and no UI import of `@/lib/clients/**` or `@/api/services/**`. If a view model is added later, add one mapper per resource with tests.

**N-16 — The `@/api` barrel must export the contract types.** AC-13 (brief line 207) names "contract types" among the barrel's exports; the plan's "or re-export from `@/types`; choose one source" (frontend-plan §2.4 line 319) is acceptable only if `app/src/api/index.ts` actually re-exports them. `@/types` and `@/api` deep imports already fail lint (`eslint.config.mjs` lines 115–140); do not relax them.

**N-17 — `by-slug` stays unwired.** No service method, route, or MSW handler is required (brief line 64; frontend-plan §1.1 line 46; AC-14 line 208). The backend path remains available for a later product decision. The backend architecture §7.4 mentions an MSW handler for it; the approved v1 plan deliberately omits it because nothing calls it.

**N-18 — CORS header exposure is a deployment prerequisite, not a client workaround.** The backend exposes `X-Current-Version, Retry-After, Location` for allowlisted origins (`cors.go`; backend review C1). If a proxy strips `Access-Control-Expose-Headers`, conflict/lockout UX degrades; fix the proxy and verify in O3 (frontend-plan §5.3 line 637). Do not add a client-side fallback that guesses the version.

**N-19 — Cookie/credentials rules are transport-level.** `withCredentials: true` on every request; no `Authorization`; no JS `document.cookie` read/write; `bs_session` is httpOnly, host-only, `SameSite=Lax`, `Secure` in prod (brief AC-3; architecture §4.3 line 1044). MSW cannot emulate httpOnly; the module-level `mockSession` flag is the only mock session state (frontend-plan §2.5 line 334; AC-63).

**N-20 — Jest/jsdom + MSW does not prove cookie/CORS behavior.** Keep the O3 real-backend matrix for cookie flags, `/auth/me`, preflight, Origin `403`, `409` + header, `429` + header, `413`, and restore `+2` (brief line 72; frontend-plan §6.3). MSW proves UI flows only.

**N-21 — Timestamps are RFC3339 UTC `Z` strings.** Keep `created_at`/`updated_at`/`published_at` as `string`; format in UTC (`lib/format/date.ts`); do not assume fractional seconds or local timezone (architecture §3.9; backend review W10). The backend truncates to seconds.

**N-22 — List items never carry `content`, `version`, or `deleted_at`.** The editor must `GET /posts/{id}` before `PUT` (backend review N12 line 103; architecture §4.2 line 981). The plan's `TPostListItem` and edit-first flow match.

**N-23 — Slug rules differ by method.** Create: absent/empty → derive (title, `post-<id>` fallback, `-2` suffix); update: absent = keep, empty = `400` (backend review W3 line 56; architecture §4.2 lines 993, 1001). The editor must omit `slug` when blank; never send `slug: ''` on PUT. Do not predict the server-derived slug; display the response value (AC-43 line 246).

**N-24 — `POST /posts` is not idempotent.** There is no idempotency key (backend review N16 line 111). Disable the save control while `saving` and guard the thunk to prevent double creates; the plan's `saving` state (frontend-plan §3.2 line 394) is the right place.

**N-25 — Create content is trim-checked; update content may be empty.** `Create` rejects `strings.TrimSpace(content) == ""` (`usecase/posts.go:96`); `Update` allows an explicitly empty content. The editor's create-mode required check should trim or rely on the `400`; the edit mode may warn before saving empty (frontend-plan §4.8 line 540).

**N-26 — The "All" filter is an omitted `status`.** A session list without `status` returns all live statuses; a requested `draft`/`private` from an anonymous caller is ignored, and `status=bogus` is `400` even anonymously (architecture §4.4 line 1063; backend review W7 line 67). The plan's filter state (frontend-plan §4.6 line 513) matches; keep the enum values exact.

**N-27 — Anonymous `/posts/{id}` with a non-integer segment never reaches the UI fetch.** The backend returns `400` for a session and `401` anonymous because the public matcher accepts only a positive integer (architecture §4.4 line 1076). The `/^[1-9]\d*$/` route guard (AC-38 line 241; frontend-plan §4.7 line 524) prevents both; do not add a slug fallback.

**N-28 — Out of scope for this API review.** `yarn lint:css` red (stylelint 18 vs preset peer 17), the Turbopack build behavior, Gravity UI export names, and the Playwright `testDir` mismatch are implementation/tooling items (brief § Deviations 1–5). They do not change the endpoint/DTO contract and must not be "fixed" by weakening the contract or the gates.

**N-29 — Delete `404` means already deleted; define the transition.** Endpoint P6. A second delete is `404` (architecture §4.4 line 1090). The plan says "404 means already gone" (frontend-plan §3.2 line 420) but does not say what the UI does. Resolution: refresh the list, drop the local entity, and show the same one-shot notice (or no notice); never an error dialog. Add a test.

**N-30 — `expireSession` vs `sessionExpired` naming is inconsistent in the plan.** `setUnauthorizedHandler(() => store.dispatch(expireSession()))` (frontend-plan §2.2 line 199; AC-8 line 199) uses `expireSession`, while the thunk table names `sessionExpired()` (plan §3.1 line 363; AC-24 line 221). Resolution: export one thunk and use it in both places. Prefer `expireSession` because AC-8 and the store wiring name it; if the team keeps `sessionExpired`, update AC-8 and the wiring text together. This is a naming decision, not a wire change.

**N-31 — `Content-Type` on bodyless requests is harmless but adds preflights.** The reference client sets `Content-Type: application/json` globally; on GET/DELETE it triggers a CORS preflight (backend `Access-Control-Allow-Headers` includes `Content-Type`, and `OPTIONS` is answered 204 before auth, `cors.go`). It is safe; set the JSON headers only for requests with a JSON body if preflight count matters. Do not drop `Content-Type` on login/create/update — the backend requires it (`decodeJSONBody`).

## AC coverage (contract-visible)

| AC | Contract-visible requirement | Plan evidence | Verdict |
|---|---|---|---|
| AC-1 | `API_BASE_URL` from `NEXT_PUBLIC_API_BASE_URL`; env decl/example | frontend-plan §2.1 lines 123–146; decomposition T2 | Aligned |
| AC-2 | No module-scope throw; request-time `ERR_CONFIG` when mocking off + empty URL | frontend-plan §2.1 lines 144; T2 | Aligned — W-6 (Jest env) |
| AC-3 | `withCredentials` on every request; no `Authorization`; no JS cookie access | frontend-plan §2.2 lines 161–185; T2 | Aligned |
| AC-4 | JSON headers; 30 s timeout; no write retry | frontend-plan §2.2 line 161–164 | Aligned |
| AC-5 | 204 → `null`; non-2xx `HttpClientError` with data/status/statusText/lowercased headers | frontend-plan §2.2 lines 163–180 | Aligned |
| AC-6 | `getHeaderInt('retry-after'\|'x-current-version')` → non-negative int or null | frontend-plan §2.2 line 183 | Aligned — parse arrays/undefined; reject negative/non-finite/absent |
| AC-7 | 401 calls `onUnauthorized` only without `skipUnauthorized`; auth endpoints set it | frontend-plan §2.2 line 165; §2.4 line 306 | Aligned |
| AC-8 | get/post/put/delete/request; no patch; handler wired in store to `expireSession()` | frontend-plan §2.2 lines 164, 199; §3.1 line 369 | Aligned — naming note: plan also says `sessionExpired()` (line 363); pick one (`expireSession` per AC-8) |
| AC-9 | Key-set tests for 11 wire types, exact §4.2 fields | frontend-plan §2.3 lines 205–288; decomposition T3 | Aligned — N-1/N-2 |
| AC-10 | Exact unions `PostStatus`, `RevisionKind`, `RevisionSource`, `AuthRole`; no extra fields | frontend-plan §2.3 lines 207–263 | Aligned |
| AC-11 | `published_at`/`deleted_at` nullable; `title: ""`; `items` non-null; `size` numeric; `excerpt` string | frontend-plan §2.3 lines 290–297 | Aligned |
| AC-12 | Types only from `@/types`; deep import fails lint | `eslint.config.mjs` lines 115–130 | Aligned |
| AC-13 | API only from `@/api`; client, setter, `HttpClientError`, both method objects, endpoints, contract types | frontend-plan §2.4 lines 314–321 | Aligned — N-16 (types re-export) |
| AC-14 | Exact endpoint constants; id helpers; no `by-slug` | frontend-plan §2.4 lines 305–312 | Aligned — N-17 |
| AC-15 | `signIn` 204; `fetchSession` 401→null/rethrow; `signOut` 204+401 | frontend-plan §2.4 line 306 | Aligned — W-5/W-7 |
| AC-16 | List/detail/create/update/delete/restore/purge/revision list/detail/restore | frontend-plan §2.4 line 309 | Aligned |
| AC-17 | Status starts `unknown`; hydrate once after MSW gate; StrictMode-safe | frontend-plan §3.1 line 360; §3.3 lines 429–436 | Aligned |
| AC-18 | `/auth/me` 401 → `unauthenticated`, no notice | frontend-plan §3.1 line 360; §2.4 line 306 | Aligned |
| AC-19 | Non-401 hydration failure fails closed + one network notice | frontend-plan §3.1 line 360 | Aligned — W-7 (MSW 500) |
| AC-20 | Late hydration never overwrites sign-in/out | frontend-plan §3.1 line 360 | Aligned |
| AC-21 | 204→`/me` + actor; 400/401 invalid; 429 locked + `Retry-After`; network/5xx network | frontend-plan §3.1 line 361 | Aligned — W-5 (null actor) |
| AC-22 | No credentials in Redux/storage/cookies/logs; serialized state has no password; password cleared | frontend-plan §3.1 line 361; §4.4 line 493 | Aligned |
| AC-23 | Logout clears on 204/401 and network/5xx; residual documented | frontend-plan §3.1 line 362; §4.5 line 504 | Aligned |
| AC-24 | `sessionExpired` only from authenticated; collapse parallel 401s; one `expiredNotice`; anonymous no-op | frontend-plan §3.1 line 363 | Aligned |
| AC-25 | `returnTo` bare internal path; reject `//`, `/\`, `/login` | frontend-plan §3.1 line 364; §4.3 line 484 | Aligned |
| AC-26 | Auth transitions reset posts state | frontend-plan §3.1 lines 361–367 | Aligned |
| AC-27..33 | Guard shell/redirect/returnTo; login 400/401/429/network + countdown; logout; header gating | frontend-plan §4.3–§4.5; T9 | Aligned — login 401/429 map to W-5/W-7/W-8; guard/copy has no endpoint change |
| AC-34 | Anonymous list omits `status`, `limit=20&offset=0`, published only | frontend-plan §4.6 lines 512–515 | Aligned |
| AC-35 | Auth filter All/Published/Draft/Private; reset offset; envelope pagination | frontend-plan §4.6 lines 513–516 | Aligned |
| AC-36 | Empty title → date heading + excerpt; badge from `status`; archive date | frontend-plan §4.6 lines 514–515 | Aligned — N-10 (null date) |
| AC-37 | Loading/empty/error+retry; clamp page when total shrinks | frontend-plan §4.6 line 517 | Aligned |
| AC-38 | `/posts/[id]` positive integer only; no slug fallback | frontend-plan §4.7 line 524 | Aligned |
| AC-39 | 404 detail not-found; never 403; 401 expires | frontend-plan §4.7 line 526; §3.2 line 417 | Aligned |
| AC-40 | Sanitizer allowlist; only `PostContent` injects HTML | frontend-plan §1.4 lines 79–93; §4.7 line 525 | Aligned (display policy; `content` byte-faithful) |
| AC-41 | Only `PostContent` uses `dangerouslySetInnerHTML`; no `innerHTML` | frontend-plan §1.4 lines 83, 90 | Aligned |
| AC-42 | Admin controls only when authenticated; version label; no `deleted_at` | frontend-plan §4.7 line 527 | Aligned — N-11 |
| AC-43 | Create/update payloads; 201 id → detail; server slug; init once; no `slug: ''` | frontend-plan §4.8 lines 535–549 | Aligned — W-3/W-4/N-23 |
| AC-44 | PUT/R3 409 + header → version conflict; reload/overwrite; no silent overwrite | frontend-plan §4.8 line 551; §4.9 line 566 | Aligned — W-1 |
| AC-45 | 409 without header → slug field, no version wording | frontend-plan §4.8 line 552 | Aligned — W-1/W-4 |
| AC-46 | 413 byte-size error; `TextEncoder` pre-check; no retry | frontend-plan §4.8 line 553 | Aligned — N-4 |
| AC-47 | 400 `{error}` form-level; optional prefix hints; no field-map | frontend-plan §4.8 line 550 | Aligned — N-8 |
| AC-48 | 5xx/network generic retryable; 403 configuration/origin; no internals/credentials | frontend-plan §1.5 lines 100–107 | Aligned — W-8 |
| AC-49 | Delete confirm; 204 → `/posts` + one-shot restore notice; disappears from list | frontend-plan §4.10 line 574 | Aligned |
| AC-50 | Restore from notice; refetch; clear; 409 `post is not deleted` as already live | frontend-plan §4.10 line 575 | Aligned |
| AC-51 | Purge only for known deleted; second confirm; never live | frontend-plan §4.10 line 576 | Aligned — W-8 (role gate) |
| AC-52 | No trash list; limitation documented | frontend-plan §4.10 line 578 | Aligned |
| AC-53 | Revision metadata; `limit=20&offset=0`; empty history valid; autosave label | frontend-plan §4.9 lines 562–563 | Aligned |
| AC-54 | Full body via `PostContent`; empty revision readable/restorable | frontend-plan §4.9 line 564 | Aligned |
| AC-55 | Restore copy: +2, snapshot, nothing deleted, content-only, title preserved | frontend-plan §4.9 line 565 | Aligned |
| AC-56 | After restore: entity/revisions/list refreshed; count +2; snapshot body; title unchanged | frontend-plan §4.9 line 566 | Aligned |
| AC-57 | R3 409 conflict + server version + refetch; 404 not-found | frontend-plan §4.9 line 566 | Aligned — W-2 (state gap) |
| AC-58..61 | Gravity UI, fonts, a11y, thin components, no `any` | frontend-plan §4.11–§4.12 | Not API contract; no blocker |
| AC-62..66 | Jest/MSW matrix, Playwright e2e, gates, stylelint alignment | frontend-plan §2.5, §6.2–§6.3; decomposition T1/T15/T16 | Aligned — W-6/W-7; lint:css is tooling, not API |
| AC-67..71 | Docker build arg, CI build env, docs, no secrets, no server cookie read, backend untouched | frontend-plan §5.1–§5.3; decomposition T15 | Aligned |

## DTO / mapper / consumer table

No mapper layer is planned: wire types are the domain types 1:1 (frontend-plan §2.4 line 321). The "consumer" column names the first layer that owns the type; UI components receive fields, not DTO objects (AC-61).

### Auth

| Backend field (Go type) | Frontend type | Null/optional | Consumer | Notes |
|---|---|---|---|---|
| `LoginRequest.identifier` (`string`) | `TLoginRequest.identifier: string` | required | `AuthApiMethods.signIn` | 1..200; server trims/lowercases; UI trims before send (frontend-plan §4.4 line 493) |
| `LoginRequest.password` (`string`) | `TLoginRequest.password: string` | required | `AuthApiMethods.signIn` | 1..200; never stored/logged; cleared on `invalid` |
| `SessionResponse.id` (`int64`) | `TSessionResponse.id: number` | required | `fetchSession` → Auth slice `actor` | JSON number; ids are small |
| `SessionResponse.role` (`string` enum `user,admin`) | `TSessionResponse.role: TAuthRole` | required | `fetchSession` → Auth slice `actor` | Exact union; bootstrap actor is `admin` |
| `ErrorResponse.error` (`string`) | `TErrorResponse.error: string` | required | services/thunks | Keep `string`, not a literal union (N-2) |

### Posts

| Backend field (Go type) | Frontend type | Null/optional | Consumer | Notes |
|---|---|---|---|---|
| `PostResponse.id` (`int64`) | `TPostResponse.id: number` | required | Posts slice `entities`, detail/editor | Entity key |
| `PostResponse.title` (`string`) | `TPostResponse.title: string` | required; may be `""` | detail/editor | Render as text; empty-title fallback |
| `PostResponse.content` (`string`) | `TPostResponse.content: string` | required | `PostContent` via `sanitizeHtml` | Untrusted byte-faithful HTML |
| `PostResponse.slug` (`string`) | `TPostResponse.slug: string` | required | detail/editor display | Server-derived; never predicted |
| `PostResponse.status` (`string` enum) | `TPostResponse.status: TPostStatus` | required | badge/editor | `published\|draft\|private` |
| `PostResponse.version` (`int64`) | `TPostResponse.version: number` | required | editor payload/conflict | Adopt response version after PUT (W-3) |
| `PostResponse.published_at` (`*time.Time`) | `TPostResponse.published_at: string \| null` | nullable | detail/list formatting | Imported drafts may be non-null; not the badge |
| `PostResponse.created_at` (`time.Time`) | `TPostResponse.created_at: string` | required | date formatting | RFC3339 UTC |
| `PostResponse.updated_at` (`time.Time`) | `TPostResponse.updated_at: string` | required | date formatting | RFC3339 UTC |
| `PostResponse.deleted_at` (`*time.Time`) | `TPostResponse.deleted_at: string \| null` | nullable | none (never rendered) | Always null on reads (N-11) |
| `PostListItem.id` (`int64`) | `TPostListItem.id: number` | required | Posts list | Row key/link |
| `PostListItem.title` (`string`) | `TPostListItem.title: string` | required; may be `""` | PostsPage | Empty → date heading |
| `PostListItem.slug` (`string`) | `TPostListItem.slug: string` | required | PostsPage | Read-only metadata |
| `PostListItem.status` (`string` enum) | `TPostListItem.status: TPostStatus` | required | PostsPage badge | Drives the badge, not `published_at` |
| `PostListItem.published_at` (`*time.Time`) | `TPostListItem.published_at: string \| null` | nullable | PostsPage date | Archive date; null fallback (N-10) |
| `PostListItem.created_at` (`time.Time`) | `TPostListItem.created_at: string` | required | PostsPage date | Fallback candidate for empty title |
| `PostListItem.updated_at` (`time.Time`) | `TPostListItem.updated_at: string` | required | PostsPage date | — |
| `PostListItem.excerpt` (`string`) | `TPostListItem.excerpt: string` | required | PostsPage | Plain text; render as text |
| `PostListResponse.items` (`[]PostListItem`) | `TPostListResponse.items: TPostListItem[]` | always array | Posts slice `list` | Never `null` |
| `PostListResponse.total` (`int64`) | `TPostListResponse.total: number` | required | pagination | Unpaginated count |
| `PostListResponse.limit` (`int`) | `TPostListResponse.limit: number` | required | pagination | Echo of request |
| `PostListResponse.offset` (`int`) | `TPostListResponse.offset: number` | required | pagination | Echo of request |
| `CreatePostRequest.title` (`string`, absent→`""`) | `TCreatePostRequest.title?: string` | optional | `createPost` | ≤500; omit or empty both accepted |
| `CreatePostRequest.content` (`string`) | `TCreatePostRequest.content: string` | required | `createPost` | Non-empty after trim |
| `CreatePostRequest.status` (`*string`, default draft) | `TCreatePostRequest.status?: TPostStatus` | optional | `createPost` | Default `draft` |
| `CreatePostRequest.slug` (`*string`, absent/empty→derive) | `TCreatePostRequest.slug?: string` | optional | `createPost` | Omit to derive |
| `UpdatePostRequest.title` (`*string`, required) | `TUpdatePostRequest.title: string` | required as present | `updatePost` | Empty allowed |
| `UpdatePostRequest.content` (`*string`, required) | `TUpdatePostRequest.content: string` | required as present | `updatePost` | Empty allowed |
| `UpdatePostRequest.status` (`*string`, required) | `TUpdatePostRequest.status: TPostStatus` | required as present | `updatePost` | Enum exact |
| `UpdatePostRequest.slug` (`*string`, absent=keep, empty=400) | `TUpdatePostRequest.slug?: string` | optional | `updatePost` | Omit when unchanged/blank |
| `UpdatePostRequest.version` (`int64`, ≥1) | `TUpdatePostRequest.version: number` | required | `updatePost` | Fetched detail version; adopt response |

### Revisions

| Backend field (Go type) | Frontend type | Null/optional | Consumer | Notes |
|---|---|---|---|---|
| `RevisionListItem.id` (`int64`) | `TRevisionListItem.id: number` | required | RevisionsPage | Local surrogate id |
| `RevisionListItem.created_at` (`time.Time`) | `TRevisionListItem.created_at: string` | required | RevisionsPage | Newest-first |
| `RevisionListItem.kind` (`string` enum `revision,autosave`) | `TRevisionListItem.kind: TRevisionKind` | required | RevisionsPage | Label autosave |
| `RevisionListItem.source` (`string` enum `import,edit,restore,restore-snapshot`) | `TRevisionListItem.source: TRevisionSource` | required | RevisionsPage | Show source |
| `RevisionListItem.title` (`string`) | `TRevisionListItem.title: string` | required; may be `""` | RevisionsPage | "no title" |
| `RevisionListItem.size` (`int`, bytes) | `TRevisionListItem.size: number` | required, `0` allowed | RevisionsPage | "empty" |
| `RevisionResponse.post_id` (`int64`) | `TRevisionResponse.post_id: number` | required | revision viewer | Detail only |
| `RevisionResponse.content` (`string`) | `TRevisionResponse.content: string` | required; may be `""` | revision viewer → `PostContent` | Sanitize; empty restorable |
| `RevisionListResponse.items` (`[]RevisionListItem`) | `TRevisionListResponse.items: TRevisionListItem[]` | always array | Posts slice `revisions` | Empty history valid |
| `RevisionListResponse.total` (`int64`) | `TRevisionListResponse.total: number` | required | pagination | — |
| `RevisionListResponse.limit` (`int`) | `TRevisionListResponse.limit: number` | required | pagination | — |
| `RevisionListResponse.offset` (`int`) | `TRevisionListResponse.offset: number` | required | pagination | — |

### Mapper coverage

| Endpoint | Mapper | Status |
|---|---|---|
| E1–E3 (`/auth/login`, `/auth/me`, `/auth/logout`) | None — `TLoginRequest` / `TSessionResponse` / `null` are the wire types | Accepted 1:1 (frontend-plan §2.4 line 321) |
| P1–P8 (`/posts`, `/posts/{id}`, restore/purge) | None — `TPostResponse` / `TPostListItem` / envelopes are the wire types | Accepted 1:1; UI takes fields, not DTO props (AC-61) |
| R1–R3 (`/revisions`, revision detail/restore) | None — `TRevisionListItem` / `TRevisionResponse` / envelope are the wire types | Accepted 1:1 |
| Error envelope | None — `TErrorResponse` is `{error: string}` | Accepted 1:1; no error-code mapper |

No mapper is missing because the approved plan deliberately makes the wire types the domain types. If a camelCase view model is introduced later, add one mapper per resource with key-set tests; do not add a second shape silently.

## Contract freeze checklist for the implementer

### Endpoints and methods

- [ ] `AUTH_LOGIN_ENDPOINT = '/api/v1/auth/login'` — `POST` JSON `{identifier,password}`, `skipUnauthorized`, expect `204`.
- [ ] `AUTH_ME_ENDPOINT = '/api/v1/auth/me'` — `GET`, `skipUnauthorized`, `200 SessionResponse` / `401 → null`; other errors rethrow.
- [ ] `AUTH_LOGOUT_ENDPOINT = '/api/v1/auth/logout'` — `POST`, `skipUnauthorized`, `204` and `401` both resolve.
- [ ] `POSTS_ENDPOINT = '/api/v1/posts'` — `GET` list with optional `status`, `limit`, `offset`; `POST` create.
- [ ] `postEndpoint(id) = '/api/v1/posts/{id}'` — `GET` detail; `PUT` update; `DELETE` soft delete.
- [ ] `postRestoreEndpoint(id) = '/api/v1/posts/{id}/restore'` — `POST`.
- [ ] `postPurgeEndpoint(id) = '/api/v1/posts/{id}/purge'` — `DELETE`.
- [ ] `postRevisionsEndpoint(id) = '/api/v1/posts/{id}/revisions'` — `GET` with `limit`, `offset`.
- [ ] `postRevisionEndpoint(id, revisionId) = '/api/v1/posts/{id}/revisions/{revisionId}'` — `GET`.
- [ ] `postRevisionRestoreEndpoint(id, revisionId) = '/api/v1/posts/{id}/revisions/{revisionId}/restore'` — `POST`.
- [ ] No `by-slug` method, route, or test; no `PATCH`; no registration/reset/user endpoints.

### Payloads (strict JSON; `DisallowUnknownFields`)

- [ ] Login: exactly `{identifier, password}`; identifier trimmed, ≤200; password cleared after `invalid`.
- [ ] Create: exactly `{title?, content, status?, slug?}`; content non-empty after trim; status defaults to `draft`; slug absent/empty derives.
- [ ] Update: exactly `{title, content, status, slug?, version}`; title/content/status present; `version` ≥1; omit `slug` when blank/unchanged; never send `slug: ''`.
- [ ] No `id`, `version` on create, `published_at`, `created_at`, `updated_at`, `deleted_at`, `excerpt`, or UI-only keys in any write.

### Status, header, and body matrix

- [ ] `200` detail/list/revision envelopes; `201 + Location + PostResponse` create; `204` login/logout/delete/purge with no body; `200 PostResponse` restore/restore-revision/update.
- [ ] `400 {"error": "<message>"}` — form-level; no field-map; use the actual field-prefixed literals (N-8).
- [ ] `401 {"error":"invalid credentials"}` — login generic; `/me` boot → null; logout → success; other 401 → expire only if authenticated.
- [ ] `403 {"error":"forbidden"}` — configuration/origin copy; no credentials retry; purge admin gate.
- [ ] `404 {"error":"post not found"|"revision not found"|"not found"}` — not-found state, never "Forbidden".
- [ ] `405 {"error":"method not allowed"}` + `Allow` — generic error only; never rendered.
- [ ] `409 {"error":"version conflict"}` + `X-Current-Version` — conflict; literal-first (W-1).
- [ ] `409 {"error":"slug already exists"}` — slug field error; no version wording; includes create mode (W-4).
- [ ] `409 {"error":"post is not deleted"}` — restore: already live; purge: delete first; refresh.
- [ ] `413 {"error":"request body too large"}` — byte-size error; no retry; server authoritative (N-4).
- [ ] `429 {"error":"too many login attempts"}` + `Retry-After` (seconds) — locked countdown; login only.
- [ ] `500 {"error":"internal error"}` — generic retry; no raw body/credentials/logs.
- [ ] `X-Current-Version`, `Retry-After`, `Location` read only when exposed; `getHeaderInt` rejects negative/non-finite/absent.

### Cookie, credentials, CORS, config

- [ ] `withCredentials: true` on every request; no `Authorization`; no `document.cookie` for `bs_session`.
- [ ] Cookie `bs_session` httpOnly, host-only, `SameSite=Lax`, `Secure` in prod; hydration via `GET /auth/me`.
- [ ] `API_BASE_URL` from `NEXT_PUBLIC_API_BASE_URL`; no module-scope throw; request-time `ERR_CONFIG` when mocking off + empty.
- [ ] `NEXT_PUBLIC_API_BASE_URL` is build-time inlined; Docker builder `ARG`/`ENV` before `yarn build`; deploy `build-args` from `vars`; docs state rebuild semantics.
- [ ] No secret in `NEXT_PUBLIC_*`; `app/.env` gitignored; no server cookie read (`next/headers`/middleware/server action).
- [ ] Jest env sets the mock flag with an empty base URL (or absolute MSW handler URLs if a base URL is set) before `@/config`; test `ERR_CONFIG` with both unset (W-6).

### Types, barrels, boundaries

- [ ] All 11 wire types exact; `items` never null; `published_at`/`deleted_at` nullable; `title` may be `""`.
- [ ] Unions exact: `TPostStatus`, `TRevisionKind`, `TRevisionSource`, `TAuthRole`.
- [ ] `@/types` barrel exports every type; `@/api` barrel exports client, setter, `HttpClientError`, `AuthApiMethods`, `PostsApiMethods`, endpoint constants, and contract types (N-16).
- [ ] No deep `@/types/*` or `@/api/*` imports; no UI import of `@/lib/clients/**` or `@/api/services/**`; no `any`; no DTO/transport objects as props.
- [ ] Store → API direction only; `setUnauthorizedHandler(() => store.dispatch(expireSession()))` after store creation; API never imports the store.

### Store and UX mapping

- [ ] Auth: `unknown|authenticated|unauthenticated`; actor `{id,role}`; no password/session; `returnTo` internal-only; `sessionExpired` claim guard; null `/me` after 204 keeps unauthenticated (W-5).
- [ ] Posts: list envelope; entity cache; detail not-found; editor payload/version/slugTouched/conflict; adopt response version after PUT (W-3).
- [ ] Revisions: metadata/add `conflict`/`notFound` state; viewer body; restore refetch entity + revisions + list; +2 copy (W-2).
- [ ] 409 version: server version label; "Reload latest" / "Save mine over" with `currentVersion`; no silent overwrite.
- [ ] 429: `mm:ss` countdown from `Retry-After`; submit disabled; edit clears the client error.
- [ ] 403: configuration/origin copy; no retry; purge only when `actor.role === 'admin'` and deleted (W-8).
- [ ] 404: "Post not found"/"Revision not found" with a link back; never "Forbidden".
- [ ] 413: byte counter + server 413 path; no retry.
- [ ] `published_at` is the archive date; badge from `status`; null-date heading fallback (N-10).
- [ ] Empty title → date heading + excerpt; no slug-derived title.
- [ ] title/content/slug/status/version fields in the editor; `slug` server-derived and displayed, never predicted.
- [ ] Restore copy: +2 revisions, snapshot, nothing deleted, content-only, title preserved.
- [ ] Delete 404 as already deleted; one-shot notice; no trash list; purge two-step only.

### MSW

- [ ] Fixtures use the exact DTO field sets and envelopes; no mock-only fields.
- [ ] Auth: login 204/400/401/429; `/me` 200/401; logout 204 **and 401** when the flag is false (W-7).
- [ ] Posts/revisions: 200/201/204/400/401/403/404/409/413/429/500 available; `Location`, `X-Current-Version`, `Retry-After` exact.
- [ ] 409 version vs slug bodies are distinct; header only on version conflict.
- [ ] Session is a module-level flag shared by login/me/logout; no `document.cookie` for `bs_session`; httpOnly caveat documented.
- [ ] `handlers.ts` re-export keeps the existing `MSWProvider`/`initBrowserMocks` import path; `server.ts` exports lifecycle (`setupServer`, `resetServerMocks`) and keeps `initServerMocks` for the legacy test.
- [ ] Jest `setupFiles`/`setupFilesAfterEnv` does not close the server incorrectly; `beforeAll/afterEach/afterAll` per suite.

## Recommendations (ordered, before code)

1. **Freeze the error-classification table first.** Write a single `HttpClientError` → domain error mapping with `400/401/403/404/405/409/413/429/500`; make `409` literal-first, header-second (W-1), and `403` a distinct non-retryable kind (W-8). Put it in `Posts.utils.ts`/`Auth.utils.ts` and test it independently of the UI.
2. **Set the Jest env before importing `@/config`.** Add `NEXT_PUBLIC_API_BASE_URL` (or the mock flag) to a `setupFiles` entry; keep the `ERR_CONFIG` runtime test. Without this, T2/T4/T6/T7 service tests fail on a clean CI checkout (W-6).
3. **Implement types and key-set tests before services.** Use `string` for `TErrorResponse.error`; keep the 11 exact types; add a compile-time/readonly-key test per type. Do not add a mapper; enforce AC-61 at the component boundary (N-2, N-15).
4. **Implement services with path + verb assertions.** The T4 "endpoint-string assertions" should assert the method too (GET/POST/PUT/DELETE), not only the path. Use `body.id` for create navigation (N-3).
5. **Implement the MSW matrix before the store tests.** Add logout `401`, `403`, `500`, and distinct `409` version/slug fixtures; keep envelopes/headers exact (W-7).
6. **Implement the Auth slice with the null-actor guard.** `204` + `/me null` must not authenticate; boot `401` is anonymous; logout `401` is success; `sessionExpired` only from `authenticated` (W-5, N-5).
7. **Implement the Posts slice with the revision state additions.** Add `revisions.conflict`/`revisions.notFound`; adopt the PUT response version; map create `409` slug; define delete `404` (W-2, W-3, W-4).
8. **Implement the editor conflict UX exactly.** Two labelled actions: "Reload latest" (refetch, replace draft after confirmation) and "Save mine over the server version" (resubmit with `currentVersion`); never silently overwrite; repeat `409` re-enters the conflict state. This is AC-44's core.
9. **Implement the 403/404/413/429 copy from the freeze table.** No raw `response.data` for 5xx/403; no `Allow`/`method not allowed`; no "Forbidden" for posts; no thresholds in 429 copy.
10. **Run the O3 real-backend matrix before declaring the API layer green.** Cookie flags, `/auth/me`, preflight, Origin `403`, `409` + header, `429` + header, `413`, restore `+2`, and pre-restore snapshot body. MSW proves UI flows only (N-20).
11. **Do not add `by-slug`, a mapper layer, `PATCH`, a trash list, or a posts-specific 429 lockout.** All are out of scope or deliberate v1 omissions (N-15, N-17, N-14).
12. **Keep `lint:css` and Turbopack out of the contract verdict.** They are tooling/deploy items (brief § Deviations); do not weaken the API contract or the gates to make them disappear (N-28).

## Self-review

**Evidence.** Every DTO field above was checked against the Go structs (`dto/auth.go`, `dto/post.go`, `dto/revision.go`, `dto/error.go`) and the handlers (`response.go`, `auth_handler.go`, `post_handler.go`, `revision_handler.go`), not only against prose. Endpoint paths/methods were checked against `server.go` routes and the plan's constants. Header behavior was checked in `cors.go` (`Access-Control-Expose-Headers`) and `response.go` (`writeUseCaseError`); cookie bytes in `auth_handler.go` (`sessionCookieHeader`). The frontend plan was read at §1.1–§1.5, §2.1–§2.5, §3.1–§3.3, §4.4, §4.6–§4.10, §5.1–§5.3, §6.1–§6.3. The live repo was read at `config`, `store`, `__mocks__`, `jest`, `eslint`, `environment.d.ts`, `.env.example`, `package.json`, and `MSWProvider`; no production code was changed.

**Coverage.** All contract-visible ACs are traced in the table: AC-1..AC-16, the API-visible parts of AC-17..AC-57, and AC-62..AC-71. AC-27..AC-33 and AC-58..AC-61 are UI/a11y items marked "no API contract change" where they do not alter the wire; AC-27..AC-33 still consume the 401/429 mapping. No AC is silently dropped. The DTO table covers every field of all 11 named types, including nullability and the list/detail split. The freeze checklist covers paths, verbs, payloads, statuses, headers, cookie/credentials, error literals, conflict/retry semantics, barrels, store, MSW, and deploy config.

**Alignment.** The verdict is `ALIGNED_WITH_NOTES`: the plan's wire shapes are byte-compatible with the frozen DTOs, and the eight warnings are implementation gaps (state fields, one branch, test env, MSW coverage, copy) that can be resolved inside the declared write scopes without a backend or contract change. The two deliberate deviations — no mapper layer and `by-slug` unwired — are approved in the plan/brief and are not treated as defects. `yarn lint:css` red and the Turbopack build behavior are tooling items and do not affect this verdict (N-28). No `status.json`/`metrics.json` field was written.

## Terminal receipt

- outcome: `completed`
- attempt: `wp-blog-auth-crud-1794166835458-c089a801b52f58:step-1:api-contract-reviewer:attempt-1`
- ACs covered: AC-1..AC-16, AC-17..AC-26 (contract-visible), AC-34..AC-57 (contract-visible), AC-62..AC-71 (contract-visible); AC-27..AC-33 and AC-58..AC-61 reviewed as consumers with no API-contract change.
- tasks covered: T2, T3, T4, T5, T6, T7, T9, T12, T16.
- evidence paths: `brief.md`, `decomposition.md`, `archive/2026-11-08/ux-design.md`, `../bonesofspring-back/.ai.local/team/tasks/wp-posts-go-backend/archive/2026-11-08/{architecture.md,api-contract-review.md,frontend-plan.md}`, `../bonesofspring-back/internal/adapters/http/**`, `app/src/{config,store,__mocks__,__tests__}/**`, `app/{package.json,tsconfig.json,environment.d.ts,.env.example,jest.config.mjs,jest.setup.js,eslint.config.mjs}`.
