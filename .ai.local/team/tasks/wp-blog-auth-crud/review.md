# Code review: wp-blog-auth-crud

Using .ai.local: task-levels (root overlay; `conventions.md` has no `## Language` section).

## Verdict

**APPROVED_WITH_NOTES**

Post-remediation re-review: **M-0 is closed** (the edit page now renders a focused retryable load error, retries the fetch, and shows the error for a cached entity instead of the stale form), and M-1..M-8/M-10..M-14 are fixed; M-9 remains the accepted 1:1 wire/domain exception, and N-1 leftovers are accepted. No blocker or major finding remains, and **no fair open minor remains**. Fresh gates this turn: `yarn lint` 0 errors / 10 advisory warnings (Stylelint 0, `tsc` 0), `yarn test` 20/20 suites + **169/169** tests, `yarn build` 8 route entries; `yarn test:e2e --list` discovers **60** tests (19 T16 scenarios + smoke across 3 projects); validation records Chromium **20/20** and O3 remains unrun. Remaining non-blocking notes are the accepted M-9/N-1/N-4 items, advisory lint/`act` noise, the unit-only M-13 public-archive check, and the known a11y/security residuals (L-5, imperative `aria-modal`, L-2/L-3). The attempt-1 findings and prior re-review are preserved below; see `## Post-review minor re-review` for the latest dispositions.

**No production code was modified by this review.**

## Scope and method

- **Inputs consumed:** `brief.md` (71 ACs, frozen contract, system analysis), `decomposition.md` (T1–T16, DAG, write scopes), `implementation.md` (T1–T15, W-1..W-8, a11y remediation), `validation-report.md` (PASS_WITH_NOTES + post-a11y re-validation), `archive/2026-11-09/security-review.md` (PASS_WITH_NOTES; 3 low, 8 informational), `archive/2026-11-09/a11y-review.md` (PASS_WITH_NOTES after remediation; R-1..R-7), `archive/2026-11-08/api-contract-review.md` (8 warnings), `artifact-manifest.json`, `pipeline.json`, `.memlog.md`, `git status`/`git diff`, and the actual tree under `app/src/**`, `app/*.json`, `app/jest.*`, `app/eslint.config.mjs`, `app/tsconfig.json`, `.docker/**`, `.github/**`, `app/README.md`.
- **Reference only:** `emedcard-toolkit-front/app` Auth slice/AuthGuard/HttpClient pattern (read as a behavioural analog; Pages-Router/bearer-token parts deliberately not copied).
- **Commands run fresh this turn (from `app/` unless noted):** `yarn lint` (0 errors / 9 advisory `react-you-might-not-need-an-effect` warnings; Stylelint 0; `tsc` 0), `yarn type-check` (0), `TZ=UTC yarn jest --config ./jest.config.mjs --coverage=false --ci` (20/20 suites, 151/151 tests), `yarn build` (Next 16.4.5 Turbopack; 8 route entries `/`, `/_not-found`, `/login`, `/posts`, `/posts/[id]`, `/posts/[id]/edit`, `/posts/[id]/revisions`, `/posts/new`). Grep probes for `dangerouslySetInnerHTML`, `innerHTML`, `next/headers`, `document.cookie`, `localStorage`/`sessionStorage`, `Authorization`, `any`, `.patch(`, `by-slug`, `console.*`, `fetch(`/`XMLHttpRequest`/`eval`.
- **Not re-run in the attempt-1 baseline:** full Playwright matrix, real-backend O3, Docker image build/push. T16 e2e has since landed (validation: Chromium 20/20); Firefox/WebKit and O3 remain unrun; image build statically inspected.
- **Plan revision:** reviewed against rev 2 (mockup waiver, no OpenSpec tree, two-step purge, frozen backend).

## Findings

> **Attempt-1 record, preserved as history.** The code below describes the pre-remediation tree. Current dispositions: M-0 and M-1..M-8/M-10..M-14 **fixed**, M-9 **accepted**, N-2 **fixed**, N-3 **improved**, N-1 **partial/accepted**. See § Remediation re-review and § Post-review minor re-review.

### Blocker (must fix)

None.

### Major (must fix)

**M-0 — The edit page ignores `detail.error`; a failed `GET /posts/{id}` leaves the editor on a permanent spinner with no retry.** `confidence: high`
- **Where:** `src/ui/pages/PostEditorPage/PostEditorPage.tsx:39-45` reads `postsDetailSelector`, but the page only consumes `detail.isNotFound` (`:122-131`); the edit fetch is dispatched at `:66-70`, and the next render branch is `mode === 'edit' && !post` → `Loading` (`:133-140`). `fetchPost.rejected` stores the failure in `detail.error` (`src/store/slices/Posts/Posts.extraReducers.ts:50-61`), and nothing in `PostEditorPage` reads it. Compare `PostDetailPage.tsx:86-112`, which renders a retryable `LiveStatus` for the same state.
- **Impact:** opening `/posts/{id}/edit` directly (deep link, reload, or a cached-entity miss) while `GET /posts/{id}` returns a 5xx, a network error, or a 403 leaves the route on “Загрузка записи…” forever: no heading, no error, no retry, and no way forward except a browser reload. When an entity is cached, the failure is instead silent and the form is initialized from stale cached data; the version guard turns a later save into a 409, but the user is never told the load failed. This misses the editor's loading/error state (ux-design § States) and AC-48's generic retryable 5xx/network copy.
- **Fix direction:** before the `!post` loading branch, render the same error+retry state as the detail page when `mode === 'edit' && detail.error !== null` (a `LiveStatus` with a Retry button dispatching `fetchPost(postId)` and a back link), keeping the 404/not-found branch first. Add a component test: `GET` 500 → focused error + Retry → second `GET` 200 → form heading; also cover the cached-entity case by asserting the error is shown rather than only the stale form. Re-run `yarn test` and `yarn build`.

### Minor (non-blocking; fix before or immediately after merge)

**M-1 — Session expiry on a public page's protected action expires the store but does not redirect or show the expired notice (AC-39 partial).** `confidence: high`
- **Where:** the only 401→`/login` redirect is `AuthGuard` (`src/ui/components/AuthGuard/AuthGuard.tsx:24-31`), mounted only on `/posts/new`, `/posts/[id]/edit`, `/posts/[id]/revisions`. Public surfaces expose protected calls: `deletePost` on detail (`src/ui/pages/PostDetailPage/PostDetailPage.tsx:130-147`) and `restorePost`/`purgePost` on the list (`src/ui/pages/PostsPage/PostsPage.tsx:93-119`). The global hook correctly expires (`src/store/index.ts:22-24`, `src/store/slices/Auth/Auth.ts:124-138,237-240`), but the page is not guarded. A 401 is mapped to `server` (`src/store/slices/Posts/utils.ts:15-34`) and rendered as a generic failure.
- **Impact:** an admin whose cookie expires while on `/posts` or `/posts/[id]` clicks Delete/Restore/Purge, gets a generic failure with no `/login` redirect and no one-time expired notice, and must navigate to a guarded route to discover the logout. The session state is correct; the AC-39 navigation clause is missing on these surfaces.
- **Fix direction:** add one session-aware expiry effect at the blog shell level (e.g. watch `authenticated → unauthenticated` with `expiredNotice` and `router.replace('/login')`, recording `returnTo`), or wrap the public action surfaces in a guard-equivalent redirect. Add a test that a 401 from delete/restore/purge lands on `/login` with the notice.

**M-2 — 403 configuration/origin copy exists only in the editor (AC-48 partial).** `confidence: high`
- **Where:** `src/ui/pages/PostEditorPage/PostEditorPage.data.ts:42-43` has the CORS/Origin copy; `src/ui/pages/PostsPage/PostsPage.tsx:173-196` and `src/ui/pages/PostDetailPage/PostDetailPage.tsx:86-108` always render the generic retry copy, even though `forbidden` is a distinct kind (`src/store/slices/Posts/utils.ts:22-24`). Login maps 403 to `network` (`src/store/slices/Auth/utils.ts:29-35`).
- **Impact:** a misconfigured `CORS_ALLOWED_ORIGINS`/Origin gate produces a misleading “service unavailable / retry” message on login, list, detail and lifecycle actions, while the editor gives the correct deployment cue.
- **Fix direction:** branch on `error.kind === 'forbidden'` on login/list/detail/lifecycle, reusing the editor copy (no retry CTA on 403). Add one component test per surface.

**M-3 — Editor server errors and the slug conflict are not cleared when the field changes.** `confidence: high`
- **Where:** `handleDraftChange` only resets `isSaved`/`contentError` (`src/ui/pages/PostEditorPage/PostEditorPage.tsx:142-146`); `clearEditorError`/`clearEditorConflict` are defined but never dispatched (`src/store/slices/Posts/Posts.ts:84-89`). A slug 409 sets `slugError` and `aria-invalid` (`src/ui/pages/PostEditorPage/PostEditorPage.tsx:277`, `.../EditorForm/EditorForm.tsx:76-82`), and the effect focuses it (`PostEditorPage.tsx:60-64`).
- **Impact:** after a slug collision the user edits the slug, but the field remains `aria-invalid` with “Укажите другой слаг.” until the next save; after a 400/5xx the old error banner remains while the user fixes the draft. Stale feedback undermines the field-level error remediation.
- **Fix direction:** clear `editor.error` on any draft change; clear the **slug** conflict when `slug` changes (keep a version conflict until reload/overwrite, since it is a decision). Use the existing actions, or narrow them to `setEditorDraft`/`setEditorSlugTouched`. Test the slug-edit and 400-edit paths.

**M-4 — Delete failure inside the dialog uses the load-error copy and is not reset when the dialog reopens.** `confidence: high`
- **Where:** `src/ui/pages/PostDetailPage/PostDetailPage.tsx:220-228` renders `POST_DETAIL_COPY.error`; that constant is `'Не удалось загрузить запись.'` (`PostDetailPage.data.ts:6`). `setIsDeleteError(false)` runs only inside `handleDelete` (`PostDetailPage.tsx:135-136`), not when the dialog opens (`:194-197`).
- **Impact:** a failed DELETE says “failed to load the post”, and after Cancel→reopen the old error is shown before the new attempt. The a11y H-2 fix (error inside the dialog) is correct; the copy/lifecycle is not.
- **Fix direction:** add `deleteError` copy (“Не удалось удалить запись. Повторите попытку.”), reset `isDeleteError` in the open handler, and assert the message in `PostDetailPage.spec.tsx`.

**M-5 — Restore-notice copy/docs claim the notice is lost on navigation, but the Redux store persists across client navigation.** `confidence: high`
- **Where:** `app/README.md:63` says the notice “is lost on navigation”; `PostDetailPage.data.ts:12-13` says restore is possible “с этой же страницы, пока вы не ушли с неё”; `PostsPage.data.ts:16-17` says “пока вы находитесь на этой странице”. `dismissRestoreNotice` exists (`src/store/slices/Posts/Posts.ts:99-102`) but is never dispatched; `pendingRestoreId` survives until restore/purge/logout/reload.
- **Impact:** the documented limitation is wrong (it is lost on a **full reload**, not on SPA navigation), and the delete-confirm copy points at a page the user is immediately navigated away from. Product copy misstates where restore is available.
- **Fix direction:** correct the README to “while the app/Redux session holds the id (lost on full reload)”; make the delete copy point to the list notice; either dispatch `dismissRestoreNotice` on a deliberate navigation or keep the persistence and document it.

**M-6 — The page clamp misses `total === 0`, so deleting all posts from page ≥2 can leave a stuck empty page.** `confidence: high`
- **Where:** `src/ui/pages/PostsPage/PostsPage.tsx:72-80`: the guard is `list.total > 0 && offset >= list.total`; with `total = 0` and `offset = 20`, the clamp never resets `offset` to 0.
- **Impact:** after deleting the last post while on page 2+, the list shows the empty state with a non-zero offset and no Pagination (`total <= limit`), so the page cannot be left via pagination. AC-37 asks for the clamp when `total` shrinks.
- **Fix direction:** clamp when `offset > 0 && (list.total === 0 || offset >= list.total)`; add a store/component test where the delete reduces `total` to 0.

**M-7 — Overlapping list requests are not sequenced or aborted; an older response can overwrite a newer filter/page.** `confidence: medium`
- **Where:** the fetch effect dispatches on each `offset`/`filter`/auth change (`src/ui/pages/PostsPage/PostsPage.tsx:66-70`); `fetchPosts` is a plain `createAsyncThunk` (`src/store/slices/Posts/Posts.thunks.ts:66-76`), and the API method accepts an `AbortSignal` that the thunk never passes (`src/store/slices/Posts/Posts.apiMethods.ts:38-50`).
- **Impact:** on a slow network, changing All→Draft→Private quickly (or paginating fast) can leave the list showing an earlier response under the newer filter/page label. The store's `list.status` is set from the last pending request, so label and items can disagree.
- **Fix direction:** pass an `AbortSignal` from the page (one controller per effect, abort on cleanup) or guard fulfilled/rejected by request identity in the slice (compare `action.meta.requestId`/arg to the latest). Add a delayed-handler test with two filters.

**M-8 — `.env.example` composes MSW-on with a non-empty API URL, while the README says to copy it and to leave the URL empty for MSW.** `confidence: high`
- **Where:** `app/.env.example:1-2` (`MOCKING=1`, `API_BASE_URL=http://localhost:8200`); `app/README.md:18` (“Copy `.env.example` to `.env`”) and `:32` (“keep …=1 and leave the API URL empty”); `jest.env.js:1-4` documents that mock mode keeps the base URL empty so relative handlers match.
- **Impact:** a new developer following the README gets MSW active with an absolute `http://localhost:8200` base; the relative MSW handlers do not match that origin and login/list calls fail against the absent API. This is a dev-onboarding defect (production is safe through CI), but it contradicts AC-68's documented setup.
- **Fix direction:** set `NEXT_PUBLIC_IS_API_MOCKING_ENABLED="0"` in `.env.example` (or omit the URL there), and document the two explicit combinations; alternatively make the client force a relative URL when `IS_API_MOCKING_ENABLED`.

**M-9 — Wire-typed DTOs are still passed as component props (AC-61 partial; known note).** `confidence: medium`
- **Where:** `RevisionViewer` takes `revision: TRevisionResponse | null` and `error: TPostsError` (`src/ui/pages/RevisionsPage/components/RevisionViewer/RevisionViewer.tsx:13-18`); `RevisionTable` takes `items: TRevisionListItem[]` (`.../RevisionTable/RevisionTable.tsx:13-16`).
- **Impact:** the UI layer is coupled to the wire shape for these two components. The approved plan deliberately has no mapper layer (wire types are the domain types, N-15), so this is not transport leakage in the same sense as an API client import, but it is a literal AC-61 deviation and a future mapper would have to touch these props.
- **Fix direction:** project the fields the components use (`content`, `createdAt`, `kind`, `source`, `title`, `size`, `id`) into local prop types, or record the deviation explicitly in the plan/README if the 1:1 wire/domain decision is intentional.

**M-10 — The conflict “overwrite” path has no in-flight guard, and the button remains clickable when the server version is unknown.** `confidence: high`
- **Where:** `src/ui/pages/PostEditorPage/components/EditorConflict/EditorConflict.tsx:46-54` sets `aria-disabled` but still calls `onOverwrite`; `PostEditorPage.tsx:226-232` sends `saveUpdate` without checking `editor.isSaving`/`conflict.currentVersion`.
- **Impact:** a double activation can send two PUTs with the same `currentVersion` (the second normally 409s); when `currentVersion === null` the control looks disabled but is a no-op with no explanation. Focus is preserved, so this is not the a11y regression; it is a duplicate-write/no-feedback edge (a11y R-7).
- **Fix direction:** guard `handleOverwrite` with `editor.isSaving` and `currentVersion !== null`; render an explicit “cannot overwrite without the server version” line when null; keep the reload path available.

**M-11 — The edit-mode slug hint says a blank slug lets the server derive it; in edit mode a blank slug keeps the current slug.** `confidence: high`
- **Where:** `src/ui/pages/PostEditorPage/PostEditorPage.data.ts:10` (`slugHint`), rendered unconditionally by `EditorForm.tsx:88-90`; `buildSlugField` omits a blank slug (`PostEditorPage.tsx:148-154`), and the contract says edit-blank = keep (brief N-23).
- **Impact:** the hint is correct for create and wrong for edit; an admin who wants a new derived slug may clear the field and see the old slug return after save.
- **Fix direction:** pass `mode`/`isCreate` to `EditorForm` and use “Оставьте пустым, чтобы сохранить текущий слаг” in edit mode; keep the derive copy for create.

**M-12 — Test gaps for named AC-62/AC-48/AC-39 behaviours.** `confidence: high`
- **Where:** `HttpClient.spec.ts:122-128` has `ERR_CONFIG` but no `ERR_TIMEOUT` case (AC-62 names “timeout”); `sanitizeHtml.spec.ts:12-46` covers script/onerror/iframe/svg/style/javascript:/srcset, but not `data:`, `form`/`input`, `math`, `srcdoc` (security L-1); `RevisionsPage.spec.tsx` has no invalid-id/`isNotFound` UI case; `PostsPage.spec.tsx:185-210` covers pagination focus but not the clamp; `PostDetailPage.spec.tsx:125-160` checks the delete error role/focus but not the copy; no test exercises a 401 on a public page's delete/restore/purge.
- **Impact:** these are exactly the surfaces where M-1..M-6 occur; the suite is strong on the happy and main error paths but would not catch the listed regressions.
- **Fix direction:** add the six cases named above; keep the existing MSW status matrix. T16 remains the e2e owner.

### Nit (optional)

- **N-1 — Dead code / duplicated primitives.** `LiveStatus/styles.ts:11-21` exports an unused `VisuallyHidden`; `AuthGuard/styles.ts:11-21` and the shared `ui/components/VisuallyHidden` duplicate the same CSS; `clearEditorConflict`/`clearEditorError`/`clearRevisionsConflict`/`clearLifecycleError`/`dismissRestoreNotice`/`postsStatusFilterSelector` are unused (`Posts.ts:84-102,130-131`); `isSlugTouched` is written but never read (`Posts.ts:81-82`, `types.ts:54`); `POST_ID_PATTERN` is copied in `PostDetailPage.tsx:22`, `PostEditorPage.utils.ts:3`, `RevisionsPage.tsx:29`. Extract the regex/visually-hidden, delete or use the actions/state. `confidence: high`.
- **N-2 — The `a11y/dialog.ts` comment contradicts the implementation.** `src/ui/a11y/dialog.ts:1-5` says `filterDOMProps` forwards `aria-*` and to “spread this on every `Dialog`”; `A11yDialog` (`src/ui/a11y/A11yDialog.tsx:6-29`) sets `aria-modal` imperatively because uikit 8.0.0 filters it. Fix the comment to match the workaround (or drop the constant and keep the imperative string). `confidence: high`.
- **N-3 — The Auth slice imports the Posts slice.** `src/store/slices/Auth/Auth.ts:5,114,238` imports `postsSlice` and dispatches `postsSlice.actions.resetPosts()`, while the decomposition's store note says “no slice-to-slice imports (resets are explicit actions)” (`decomposition.md:103`). The dispatch is explicit, so behaviour is fine; import the exported action creator or move the reset to a root listener to keep Auth independent. `confidence: medium`.
- **N-4 — `@gravity-ui/icons` is added but unused.** `app/package.json:24`; no `@gravity-ui/icons` import under `src/**`. AC-58 mandates the package, so this is not a defect; either use an icon in the header/actions or note the intentional reserve. `confidence: high`.

## Depth passes

| Pass | Outcome | Evidence or reason |
|------|---------|--------------------|
| Call-site sweep | `no finding` | Grepped every changed export/route/config key: `AuthGuard`, `fetchPosts`/`fetchPost`/`createPost`/`updatePost`/`deletePost`/`restorePost`/`purgePost`/`fetchRevisions`/`fetchRevision`/`restoreRevision`, `BlogApiClient`, `setUnauthorizedHandler`, `PostContent`, `LiveStatus`, `A11yDialog`, `useFocusOnMount`, `authStatusSelector`, `setEditorSlugTouched`, `dismissRestoreNotice`. Consumers are the expected pages/store; no stale signature. The unused exports are reported as N-1, not call-site breakage. |
| Invariant check | `finding` | Invariants: (a) only an authenticated session can expire; (b) a second session never sees the first session's data; (c) a request's result matches the current filter/page. Claim guard is correct (`Auth.ts:124-138`) and `expireSession` resets posts (`:237-240`). Failure modes: anonymous boot 401 (`AuthGuard`/`skipUnauthorized` — safe); parallel 401s (`sessionExpired` idempotent — safe); a protected action 401 on a public page (M-1); an in-flight save after logout can fulfill into reset state before the next login (low-risk, not reported as a finding); overlapping list requests (M-7). |
| Trust boundary | `no finding` | Stored HTML enters only `PostContent` (`PostContent.tsx:14-18`) through `sanitizeHtml`; grep shows exactly one `dangerouslySetInnerHTML`, no `innerHTML`, no `document.cookie`, no `localStorage`/`sessionStorage`, no `Authorization`, no `console.*`, no `eval`/`new Function`. The accepted security L-1 (`data:` on `img`) is a sanitizer-contract deviation, not a new code path; recorded in Not verified. |
| Test gap | `finding` | The behaviours that would still pass every test: a failed edit-page load (M-0 — no test asserts the error state; only the happy edit load is covered), a 401 on public-page delete/restore/purge (M-1), the wrong delete copy/stale delete error (M-4), a stale slug/editor error (M-3), a `total=0` clamp (M-6), a slow overlapping list response (M-7), the login/list/detail 403 copy (M-2), the `ERR_TIMEOUT` path, and the sanitizer `data:`/form/math/srcdoc cases (M-12). |
| Half-life | `finding` | Kit-bound `aria-modal` workaround (`A11yDialog`) needs a re-check on uikit upgrade (known R-2); `NEXT_PUBLIC_API_BASE_URL` is build-time, so URL changes require an image rebuild (documented); the MSW session is a module flag, not a cookie (documented; T16 must use client-side navigation or re-login); the DTO props (M-9) and the three copies of the id regex (N-1) are future drift points; the Auth→Posts reset import (N-3) is a coupling to watch. |

## Figma parity (UI)

`N/A — no Figma URL/fileKey/node id exists in `brief.md`/`decomposition.md`, and the mockup waiver is recorded in `pipeline.json` (no `mockup-review.md`). No visual source to compare; the Gravity UI light theme + `frontend-plan.md` are the visual source.` This is not an `unable_to_compare` failure because the gate's applicability condition (a Figma reference) is absent.

## AC coverage

> Attempt-1 table preserved as history; the post-remediation delta is in § Remediation re-review and § Post-review minor re-review. AC-39/AC-48 and AC-62 are now PASS; M-14 closed the revisions 403 copy residual; T16 e2e has landed (validation: Chromium 20/20).

Statuses: PASS; PASS with note; PARTIAL (listed; blocking when stated); DEFERRED (approved plan scope).

| AC | Status | Evidence / note |
|---|---|---|
| AC-1 | PASS | `config/index.ts:1-3`; `environment.d.ts`; `.env.example:2`; build with unset env by validation. |
| AC-2 | PASS | Request-time `ERR_CONFIG` (`HttpClient.ts:93-101`); build green; `HttpClient.spec.ts:122-128`. |
| AC-3..AC-8 | PASS | `withCredentials` (`BlogApiClient.ts:8-15`, `HttpClient.ts:84-89`); no `Authorization`/cookie JS; JSON headers/30 s; 204→null; error shape/lower-case headers; `getHeaderInt`; `skipUnauthorized` on all auth calls; get/post/put/delete/request, no patch; `setUnauthorizedHandler` wired in `store/index.ts:22-24`. Tests: `HttpClient.spec.ts`, `auth.spec.ts`. |
| AC-9..AC-12 | PASS | 11 exact wire types (`types/**`); key-set tests (`contract.spec.ts`); unions exact; nullability/empty string/array; deep `@/types/*` fails lint (`eslint.config.mjs:118-150`). |
| AC-13..AC-16 | PASS | `@/api` barrel exports client/setter/error/methods/endpoints/types (`api/index.ts`); exact paths (`Posts.endpoints.ts`), no `by-slug`; `fetchSession` 401→null, `signOut` 204+401; service tests. |
| AC-17..AC-26 | PASS with note | `hydrateSession` once/StrictMode (`SessionBootstrap.tsx:12-25`, `Auth.ts:49-57,163-188`); 401 anonymous/no notice; fail-closed with one notice; late hydration guard; signIn 204→`/me` (null guard); 429 `Retry-After`; no credential in state/storage (`Auth.spec.ts:131-141`; accepted security L-2 action-meta low); fail-open signOut; claim guard; `returnTo` validation; posts reset on every transition. |
| AC-27..AC-33 | PASS with note | Guard shell `aria-busy`/single main/children-only (`AuthGuard.tsx:33-46`); `recordReturnTo`+`replace`; `/login` unguarded; labelled required fields/≤200/validation; one redirect + expired notice; 429 countdown/disabled/edit-clears; logout visible authenticated, busy, lands `/login`; header hides admin links. Known L-5/R-1 residual (429 hint inside alert wrapper) is Low. |
| AC-34..AC-37 | PASS with note | Anonymous omits `status`, limit 20/offset 0; authenticated All/Published/Draft/Private, offset reset; empty-title date heading + excerpt, status badge, archive-date label; loading/empty/error+retry. **Note:** clamp edge `total=0` (M-6); list request race (M-7); both non-blocking. |
| AC-38..AC-42 | PASS with note | Positive-integer route guard in detail/editor/revisions, no slug fallback; 404 detail copy/no Forbidden; sanitizer allowlist/`rel`/`loading`/`referrerpolicy`/Gutenberg strip/escaped fallback; single `dangerouslySetInnerHTML`; admin controls/version label/no `deleted_at`. **Notes:** AC-39's 401 redirect is partial on public action surfaces (M-1); accepted security L-1 `data:` on `img`; AC-42 admin actions are authenticated-gated (purge admin-only). |
| AC-43..AC-48 | PARTIAL (AC-48; M-0, M-2) | Exact create/update payloads; 201 body id→`/posts/{id}`; server slug; init-once `loadedId`; no `slug:''`; 409 literal-first with/without header; two conflict actions; 413 `TextEncoder` pre-check + server path; 400 form-level; generic 5xx on **save**. **Notes:** the edit page's own load failure is ignored, so AC-48's retryable 5xx/network state is missing on that route (M-0, Major); 403 copy only in the editor (M-2); edit-mode slug hint (M-11); stale editor errors (M-3); overwrite in-flight (M-10). |
| AC-49..AC-52 | PASS with note | Delete confirm→204→`/posts`+one-shot notice; restore from notice/refetch/clear/409 already-live; purge only known-deleted/admin/second confirm naming the post/warns revisions; no trash list. **Note:** README/copy say the notice is lost on navigation; it persists across SPA navigation (M-5); no invented endpoint. |
| AC-53..AC-57 | PASS | Metadata list/pagination/empty/autosave label; viewer via `PostContent`; +2/content-only/title-preserved copy; entity/revisions/list refetch + snapshot body/title tests; revision 409 conflict/server version/refetch; 404 list. **Note:** viewer 404 shows a generic dialog error, not the page not-found; no UI test for revisions 404 (M-12). |
| AC-58 | PASS | Gravity UI 8.0.0/icons 2.23.1/DOMPurify 3.4.17 in `package.json`/`yarn.lock`; kit CSS imported once (`app/layout.tsx:10`); `ThemeProvider theme="light"`; Linaria remains; no second kit. `@gravity-ui/icons` unused (N-4). |
| AC-59 | PASS (static) | `app/src/app/page.tsx`/`globals.css` unchanged; new shells set `color-scheme: light` (Posts/Detail/Editor/Revisions); no visual browser run. |
| AC-60 | PASS with note | Errors/notices use `LiveStatus` roles/focus; dialogs named/aria-modal; single main; stable results; field errors; first-invalid; skip link/nav/list; in-flight `aria-busy`. **Note:** L-5/R-1 Low; R-3 cancel-during-delete, R-4 cached retry; jsdom only, no AT/axe/contrast. |
| AC-61 | PARTIAL (non-blocking) | Thin arrow components, no `any`, branchy views decomposed; **exception:** `RevisionViewer`/`RevisionTable` receive wire DTO-shaped props (M-9). |
| AC-62 | PASS with note | 20 suites/151 tests; HttpClient/auth/posts/slices/sanitizer/date/components/MSW matrix; no skips. **Notes:** no explicit `ERR_TIMEOUT`; sanitizer table lacks data:/form/math/srcdoc; revisions 404/clamp/delete-copy/expiry tests missing (M-12). |
| AC-63 | PASS | MSW module flag shared by `/login`,`/me`,`/logout` (`mockDb.ts:37-59`); no `document.cookie` for `bs_session`; handler test. |
| AC-64 | PASS (Chromium) | `testDir: './src/__tests__/e2e'`; T16 auth/public/CRUD/revisions suites landed; validation Chromium **20/20**; Firefox/WebKit and O3 remain unrun. |
| AC-65 | PASS (Chromium) | `yarn lint`, `lint:css`, `type-check`, `test` (169), `build` green; `yarn test:e2e --list` 60; validation Chromium 20/20. |
| AC-66 | PASS | `stylelint ^17.6.0` (resolved 17.16.0), `.stylelintrc` unchanged, `lint:css`/`lint` exit 0; no silencing. |
| AC-67 | PASS | Builder `ARG`/`ENV NEXT_PUBLIC_API_BASE_URL` before `yarn build` (`Dockerfile.production:24-28`); `deploy.yml` `build-args` from `vars`; `pr-checks.yml` build env; compose comment on inert runtime env. |
| AC-68 | PASS with note | `.github/README.md`/`app/README.md` cover build-time inlining, CORS origin, same-site cookie/TLS, rebuild; **note:** the MSW/URL example contradiction (M-8). |
| AC-69 | PASS | No secret in `NEXT_PUBLIC_*`; `.env` gitignored; fixtures only `admin/admin`; `.env` not tracked. Accepted security L-3 (`data:` image / Docker `.env` footgun) remains low. |
| AC-70 | PASS | No `next/headers`, middleware, route handler or `'use server'`; root layout server; hydration client-side after MSW gate (`layout.tsx:34-38`, `providers.tsx:13-19`, `SessionBootstrap`). |
| AC-71 | PASS | `git status` scope: `app/**`, `.docker/**`, `.github/**`, task folder; no backend repo change, no endpoint/field added, no `openspec/**`/`docs/specs/**` writes (grep/status). |

### Task coverage

| Task | Status | Evidence |
|---|---|---|
| T1 | done | deps + lock; stylelint aligned; lint/test/build green. |
| T2 | done | config/HttpClient/BlogApiClient; `HttpClient.spec.ts`. |
| T3 | done | 11 types + key-set tests. |
| T4 | done | Auth/Posts services, endpoints, `@/api` barrel; service tests. |
| T5 | done | MSW fixtures/handlers/server lifecycle/status matrix; handler tests. |
| T6 | done | Auth slice/thunks/selectors, store wiring; `Auth.spec.ts`. |
| T7 | done | Posts slice/list/detail/editor/revisions/lifecycle; `Posts.spec.ts`. |
| T8 | done | StoreProvider/SessionBootstrap/providers/layout; build. |
| T9 | done | AuthGuard/LoginPage/LogoutControl/BlogLayout/routes; UI tests. |
| T10 | done | PostsPage/filter/pagination/date/palette; UI/date tests. |
| T11 | done | Detail/PostContent/sanitizeHtml/404; XSS tests/grep. |
| T12 | done | Editor/payloads/conflict/413/400; editor tests. |
| T13 | done | Revisions list/viewer/restore; revisions tests. |
| T14 | done | Delete notice/restore/purge; lifecycle tests. |
| T15 | done | Docker/CI/docs/Playwright testDir; static + build evidence. |
| T16 | done | `qa-tester` e2e suites now in the tree (`auth`/`public-read`/`posts-crud`/`revisions`); validation Chromium **20/20**; Firefox/WebKit and O3 remain unrun. |

## Layer boundary check

| Boundary | Result | Evidence |
|---|---|---|
| UI → store / UI / types / lib format+security | PASS | `ui/**` imports `@/store`, `@/ui`, `@/types`, `@/lib/format`, `@/lib/security`; grep found no UI import of `@/lib/clients/**` or `@/api/services/**`. |
| UI → API direct calls | PASS | No `@/api` import from `ui/**`; all writes go through `createAsyncThunk`; reads via store. |
| Store → API / types; no UI | PASS | `store/**` imports `@/api`, `@/types`, `@/store`; grep found no `@/ui` import. `Auth.ts` cross-slice reset is N-3. |
| API → lib/clients / types; no store/UI | PASS | `api/**` imports `@/lib/clients/**`, `@/types`, internal `./`; no `@/store`/`@/ui`. |
| Types/barrels | PASS | `@/types` exports all 11; `@/api` exports contract types/endpoints/methods; deep `@/types/*` and `@/api/*` fail lint (AC-12/13). |
| Alias / relative climbs | PASS | `@/` used cross-layer; grep found no `../../..` climbs. |
| Server/client | PASS | `'use client'` on hook-bearing UI; `layout.tsx` remains server; no `next/headers`/middleware/route handler/`'use server'`; no server cookie read. |
| Public imports / DTO leakage | PASS with note | No DTO leakage through API client/service imports; `RevisionViewer`/`RevisionTable` prop shapes are the AC-61 exception (M-9). |
| No invented API surface | PASS | Endpoint list matches E1–E3/P1–P8/R1–R3; no `by-slug`, no `PATCH`, no registration/reset/user endpoints. |

## Test quality check

> Attempt-1 snapshot; **post-remediation re-run: 20/20 suites and 169/169 tests** (see § Post-review minor re-review). The original 151-test list below is retained as history.

- **Volume/state:** 20 Jest suites (19 unit + legacy `jest/example.tsx`), 151 tests, 0 skipped; 1 e2e smoke suite (3 browser projects), T16 deferred. I ran the full Jest suite and got 20/20, 151/151; the known Jest worker force-exit notice remains and exits 0.
- **Meaningful coverage:** HttpClient credentials/JSON headers/204/error shape/lower-case headers/`ERR_CONFIG`/401 skip; Auth/Posts services; both slices (hydrate, 401 anonymous, fail-closed, late hydration, signIn invalid/locked/network, null-actor guard, fail-open logout, claim guard, returnTo, 409 literal-first, 413, delete/restore/purge, revisions +2/snapshot/title); sanitizer XSS table; date edge cases; components assert payloads, focus, roles, dialog names, field errors and in-flight focus. Tests are behavioural, not tautological; manual `signIn.fulfilled` dispatches in UI tests are acceptable reducer setup.
- **MSW fidelity:** exact envelopes, `Location`, `X-Current-Version`, `Retry-After`, 204 bodies, 401/403/500 logout/write, 400 list/paging, 404 post/revision, 409 version/slug, 413; module session flag; no `document.cookie`.
- **Gaps (M-12):** `ERR_TIMEOUT`; sanitizer `data:`/form/math/srcdoc; revisions 404 UI; list clamp; delete copy; 401 expiry on public actions; no e2e T16. The happy-path MSW speed hides the list race (M-7).
- **No test-only production behaviour found:** no skipped critical test, no `.only`, no environment branch that changes app behaviour beyond `devTools`/mock gate. `data-testid`/`qa` hooks are harmless.

## Dev / build / docs check

> Attempt-1 snapshot; **post-remediation re-run: `yarn lint` 0 errors / 10 advisory, `yarn test` 20/169, `yarn build` 8 routes** (see § Post-review minor re-review). The original 9-warning/151-test record below is retained as history.

- **Toolchain:** yarn 1.22.22; Next 16.4.5 Turbopack; stylelint 17.16.0 (peer `^17.6.0`, non-silencing); `next.config.ts` only adds `colors-named`/`colors-named-hex` to `transpilePackages`; no `--webpack` switch; Jest `jest-fixed-jsdom`/`testMatch`/`jest.env.js` are infrastructure fixes, tests green.
- **Gates this turn:** `yarn lint` 0 errors (9 advisory effect warnings), `yarn type-check` 0, `yarn test` 20/151, `yarn build` 8 routes. Validation also recorded `lint:css` 0, e2e discovery, chromium smoke, and a second build with the API URL/mock-off env.
- **Deploy/env:** builder-stage `ARG`/`ENV` before `yarn build`; deploy `build-args` from `vars.NEXT_PUBLIC_API_BASE_URL`; PR build env; compose documents runtime env inert; READMEs document build-time inlining, exact CORS origin, same-site cookie/TLS and rebuild; no secret in `NEXT_PUBLIC_*`; `.env` ignored. **Only docs/config issue:** M-8 (mock+URL example contradiction).
- **Scope/hygiene:** no backend change, no `docs/specs/**`/`openspec/**`, no `status.json`/`metrics.json` edit; `masterhost*`/`ssh_masterhost*` remain pre-existing user-owned untracked files and were not opened.
- **Known accepted residuals (prior gates, not re-litigated as blockers):** security L-1 `data:` on `img`, L-2 credentials in RTK action meta in dev, L-3 `.env.example` + `.dockerignore`; a11y R-1 429 hint inside `role=alert`, R-2 imperative `aria-modal`, R-3 cancel-during-delete, R-4 cached detail retry focus, R-5 filter focus, R-6 unused `VisuallyHidden`, R-7 overwrite double-submit (M-10). None is a security or data-loss blocker under the documented deployment assumptions.

## Recommendations before merge

1. **M-0, M-13 and M-14 are closed** — no action before merge; keep the M-0 500→Retry→200/cached-entity tests, the M-13 consume/no-repeat-redirect tests, and the M-14 list/viewer/restore 403 tests.
2. **T16 is landed** — validation records Chromium 20/20; run Firefox/WebKit once the browsers are available. O3 (cookie flags, CORS preflight/Origin 403, 409 header, 429 header, 413, restore +2/snapshot) remains the real-backend gate.
3. Keep M-9 as the accepted 1:1 wire/domain exception and N-1 leftovers as half-life nits; no broad refactor.
4. Optional: silence the 8 `act(...)` warnings in `PostsPage.spec.tsx`; they are test-noise, not failures.

## Not verified

> Attempt-1 limits; the re-review's own limits are in § Remediation re-review.

- **Real backend O3:** cookie flags (`HttpOnly`/`Secure`/`SameSite`), CORS preflight/Origin 403, `409` + `X-Current-Version`, `429` + `Retry-After`, `413`, restore +2/pre-restore snapshot were not exercised (no API/DB on `:8200`); MSW proves UI flows only.
- **T16 e2e:** now landed (`auth.spec.ts`, `public-read.spec.ts`, `posts-crud.spec.ts`, `revisions.spec.ts` + smoke); `yarn test:e2e --list` here shows 60 tests, and validation records Chromium **20/20**. Firefox/WebKit and the O3 real-backend matrix remain unrun; M-13's public-archive return is unit-verified, not a dedicated e2e scenario.
- **Browser/AT:** no real browser run, axe, Lighthouse, screen reader or contrast measurement; a11y evidence is jsdom + Gravity 8.0.0 source. Firefox/WebKit e2e not run. The `aria-modal` workaround is kit-version-bound.
- **Docker/deploy:** image build/push and VPS deploy not run; the build arg/CI wiring is statically verified. The local `docker build` footgun (`.env` copied + mock flag) is the accepted L-3 low.
- **Race repro:** the list request race (M-7) was reasoned from the absence of abort/identity guards, not reproduced under a throttled browser; the stale-draft-on-param-change edge was not reproduced (no finding claimed). M-0 was verified by tracing `postsDetailSelector` into `PostEditorPage` and the `fetchPost.rejected` reducer, not by a browser run; the proposed 500→Retry test is the confirmation step.
- **Security L-1 browser behaviour:** `data:` SVG-as-image scripting was reasoned from the browser floor and a prior DOMPurify probe, not re-executed in all three engines.
- **Reports consumed, not re-derived:** the detailed security/a11y/api-contract analyses (file:line evidence in the archived reports) were checked against the code at the cited locations; their probe results were not all re-run.

## Remediation re-review

> Snapshot after the M-0..M-12 remediation. **M-13/M-14 were subsequently closed and T16 e2e landed; see § Post-review minor re-review.** This section is preserved as history; its command counts (165 tests) and its M-13/M-14/T16 rows are superseded there.

Re-review of the feature-developer remediation after the attempt-1 **CHANGES_REQUESTED** verdict (M-0 Major; M-1..M-12 minors; N-1..N-4 nits). Method: read the changed code and tests, not the implementer's summary; run the gate fresh; check the original findings one by one. No production code was edited by this step.

### Commands (fresh, from `app/`)

| Command | Result |
|---|---|
| `yarn lint` | **exit 0** — ESLint 0 errors / **10** advisory `react-you-might-not-need-an-effect` warnings; Stylelint 0; `tsc --noEmit` 0 (58 s) |
| `yarn test` | **exit 0** — 20/20 suites, **165/165** tests, 0 skipped (22.6 s); Jest prints the known worker force-exit notice and 8 `act(...)` warnings from `PostsPage.spec.tsx` (all pass) |
| `yarn build` | **exit 0** — Next 16.4.5 Turbopack; 8 route entries `/`, `/_not-found`, `/login`, `/posts`, `/posts/[id]`, `/posts/[id]/edit`, `/posts/[id]/revisions`, `/posts/new` (13.3 s) |
| `yarn type-check` | **exit 0** (included in `yarn lint`; validation also ran it separately) |
| e2e | Not re-run here; validation records `yarn test:e2e --list` (3 smoke) and chromium smoke pass; T16 suites remain deferred |

### Finding dispositions

| Finding | Status | Evidence |
|---|---|---|
| **M-0** edit-load dead-end | **fixed** | `PostEditorPage.tsx:145-171` renders the focused `EditorError` (`testId="editor-load-error"`) with Retry after the 404 branch and **before** the `!post` loading branch (`:173-180`); `retryLoad` (`:86-93`) re-dispatches `fetchPost`. Tests: 500→Retry→200 heading (`PostEditorPage.spec.tsx:56-92`) and cached entity + 500 shows the error, no edit heading (`:94-112`). Both pass in the 165-test run. |
| **M-1** public-shell expiry | **fixed** | `BlogLayout.tsx:28-38` redirects on `!isGuardedRoute && status==='unauthenticated' && expiredNotice`, records `pathname` and `router.replace('/login')`; guarded routes stay with `AuthGuard`. `createTestStore` wires the handler (`testUtils.tsx:16-27`). Test: 401 `DELETE` from `/posts` → `/login`, `expiredNotice`, `returnTo='/posts'` (`BlogLayout.spec.tsx:124-156`). |
| **M-2** 403 copy | **fixed on named surfaces** | Login 403→`forbidden` (`Auth/utils.ts:34-36`, `LoginPage.tsx:206-213`); list 403 no Retry (`PostsPage.tsx:47-48,139-145,192-204`); detail 403 no Retry (`PostDetailPage.tsx:93-117`); lifecycle/delete 403 (`PostsPage.tsx:139-145`, `PostDetailPage.tsx:234-243`). Tests: `LoginPage.spec.tsx:155-173`, `PostsPage.spec.tsx:122-154`, `PostDetailPage.spec.tsx:170-183`. |
| **M-3** stale editor/slug errors | **fixed** | `PostEditorPage.tsx:182-191` clears `editor.error` on any draft change and the slug conflict when `slug` changes; `clearEditorError`/`clearEditorConflict` are now used (`Posts.ts:85-90`). Tests: slug edit clears field conflict/`aria-invalid` (`PostEditorPage.spec.tsx:278-282`), 400 clears on edit (`:284-304`). |
| **M-4** delete copy/reset | **fixed** | `PostDetailPage.tsx:202-209` resets `isDeleteError` on open; `:234-243` uses `deleteError` (`PostDetailPage.data.ts:16`). Test asserts the copy and reopening after Cancel clears it (`PostDetailPage.spec.tsx:153-167`). |
| **M-5** restore-notice copy/docs | **fixed** | `README.md:70` and both copies now say the notice survives in-app navigation and is lost on a full reload (`PostDetailPage.data.ts:14-16`, `PostsPage.data.ts:19-20`). |
| **M-6** `total===0` clamp | **fixed** | `PostsPage.tsx:80-88` uses `offset > 0 && (total === 0 || offset >= total)`; test deletes to total 0 and asserts offset 0 + empty state (`PostsPage.spec.tsx:219-265`). |
| **M-7** list request race | **fixed** | The page aborts its effect request (`PostsPage.tsx:68-78`); the thunk passes its `signal` to the API (`Posts.thunks.ts:66-76`, `Posts.apiMethods.ts:38-50`); the slice stores `list.requestId` and ignores older/aborted fulfilled/rejected (`Posts.extraReducers.ts:25-51`). Test with delayed filters (`Posts.spec.ts:51-88`). |
| **M-8** `.env.example` contradiction | **fixed** | `.env.example:1-2` now uses the real API (`MOCKING=0`, URL `:8200`); `README.md:18,22-23` documents both MSW/real combinations; `jest.env.js` remains mock-on/empty. |
| **M-9** DTO-shaped props | **accepted** | `RevisionViewer.tsx:13-18` / `RevisionTable.tsx:13-16` remain the approved 1:1 wire/domain shape (N-15; no mapper layer); AC-61 exception recorded, no refactor. |
| **M-10** overwrite guard | **fixed** | `PostEditorPage.tsx:271-281` guards `isSaving` and `currentVersion !== null`; `EditorConflict.tsx:46-71` shows the unknown-version line while Reload stays available. Test: 409 without header, overwrite sends no second PUT (`PostEditorPage.spec.tsx:306-339`). |
| **M-11** edit slug hint | **fixed** | `PostEditorPage.data.ts:10-11` split hints; `EditorForm.tsx:90-92` uses `isCreate`; tests assert both (`PostEditorPage.spec.tsx:132-135,184`). |
| **M-12** test gaps | **fixed** | `ERR_TIMEOUT` via the optional `timeoutMs` seam (`HttpClient.ts:25,84`, test `HttpClient.spec.ts:114-133`); sanitizer `data:`/form/math/srcdoc (`sanitizeHtml.spec.ts:48-62`; hook removes `data:` images, `sanitizeHtml.ts:61-85`); revisions 404 (`RevisionsPage.spec.tsx:55-65`); clamp (`PostsPage.spec.tsx:219-265`); delete copy (`PostDetailPage.spec.tsx:153-167`); public 401 (`BlogLayout.spec.tsx:124-156`); edit-load (`PostEditorPage.spec.tsx:56-112`). |
| **N-1** dead code | **partial / accepted** | Unused `LiveStatus/styles` `VisuallyHidden` removed; remaining unused `clearRevisionsConflict`/`clearLifecycleError`/`dismissRestoreNotice`/`postsStatusFilterSelector`, write-only `isSlugTouched`, and three `POST_ID_PATTERN` copies (`PostDetailPage.tsx:28`, `PostEditorPage.utils.ts:3`, `RevisionsPage.tsx:29`) are half-life nits, not functional risks. |
| **N-2** dialog comment | **fixed** | `ui/a11y/dialog.ts:1-4` now states uikit drops `aria-modal` and `A11yDialog` applies it imperatively. |
| **N-3** Auth→Posts reset | **improved / accepted** | `Auth.ts:5` imports the exported `resetPosts` action creator instead of the slice object; the explicit reset dispatch (`:97,114,238`) remains. Low coupling nit, no behaviour change. |
| **N-4** unused icons | **noted / accepted** | `@gravity-ui/icons` is the AC-58 dependency reserve; no visual change. |

### New non-blocking findings

**M-13 — `expiredNotice` is never consumed, so public routes keep redirecting an unauthenticated ex-admin until login or full reload.** `confidence: high`
- **Where:** `BlogLayout.tsx:31-38` redirects whenever `status === 'unauthenticated' && error.expiredNotice` on a non-guarded route; `LoginPage.tsx:170-177` displays the notice but never clears it; the only clears are `signIn.pending` (`Auth.ts:189-192`), `signOut.fulfilled` (`:216-221`) and a full store reset. There is no `clearExpiredNotice`/consume action.
- **Impact:** after an admin's session expires on `/posts`, the 401 redirects to `/login` with the notice (correct). If the admin chooses not to log in and navigates back to `/posts`/`/posts/{id}`, the shell redirects again until a full reload; the public archive is effectively gated for that user. One-time-notice semantics (AC-24/AC-31) are not met.
- **Fix direction:** consume the notice once the login page has rendered it (dispatch a `clearExpiredNotice` on mount / after render) or drive the redirect from a one-shot transition flag; keep `returnTo`. Add a test: expiry → `/login` notice → navigate to `/posts` → public list stays (no second redirect). Minor, not a blocker.

**M-14 — Revisions pages still use generic copy for a 403 (AC-48 residual on a non-named surface).** `confidence: high`
- **Where:** `RevisionsPage.tsx:178-200` renders `REVISIONS_PAGE_COPY.error` for any `revisions.error`, including `kind === 'forbidden'`; `RevisionViewer.tsx:41-47` renders `viewerError` for any `selectedError`; `REVISIONS_PAGE_COPY` has no forbidden string (`RevisionsPage.data.ts:7,18`), although `mapPostsError` produces the kind (`Posts/utils.ts:22-24`).
- **Impact:** a misconfigured Origin gate on the revisions list/viewer/restore shows “Не удалось загрузить…” with a Retry that cannot succeed, instead of the deployment cue now used on login/list/detail/editor. The named M-2 surfaces are fixed; this is the remaining AC-48 copy gap.
- **Fix direction:** branch on `forbidden` on the revisions list, viewer and restore error states, reuse the CORS/Origin copy, omit Retry; add one test. Minor.

### Layer / security / a11y spot-check (no new major)

- **One HTML injection:** `grep` finds exactly one `dangerouslySetInnerHTML` (`PostContent.tsx:18`), no `innerHTML`; the sanitizer now removes `data:` images (`sanitizeHtml.ts:71-77`) and keeps normal images hardened.
- **Boundaries:** no UI import of `@/lib/clients/**`/`@/api/services/**`; no store/UI import from API; no `next/headers`, middleware, route handler or `'use server'`; no `document.cookie`/storage/`Authorization`/production `any`; no new endpoint/`by-slug`/`PATCH`. The only store coupling nit is N-3.
- **a11y:** M-0 error is a focused `LiveStatus` with Retry/back link; M-4 error focused inside the dialog; M-1 redirect; no new focus/live-region regression observed. M-9 DTO props remain the accepted exception.
- **Security:** L-1 (`data:` on img) is closed by the hook; L-2 (credentials in RTK action meta in dev) and L-3 (`.dockerignore`/.env footgun) remain accepted lows, not regressions; no secrets added.
- **Tests:** 165/165 pass; 10 advisory lint warnings, 8 `act` warnings, known worker force-exit; no skipped critical test. T16/O3 deferred.

### AC delta (supersedes the attempt-1 table where they differ)

| AC | Status | Note |
|---|---|---|
| AC-39 | **PASS** | Public-shell 401 expiry redirect + notice + returnTo (M-1); M-13 notice-consumption residual is Minor. |
| AC-43..AC-48 | **PASS with note** | M-0 load retry, M-2 403 copy, M-3 stale-error clearing, M-4 delete copy, M-10 overwrite guard, M-11 slug hint; M-14 revisions copy residual. |
| AC-61 | **PASS with accepted exception** | M-9 1:1 wire/domain props. |
| AC-62 | **PASS** | 20/165; timeout/sanitizer `data:`/revisions 404/clamp/delete copy/public 401/edit-load covered. |
| AC-24/AC-31 | **PASS with note** | Notice shown/once per expiry; M-13 is the lifetime edge. |
| AC-64/AC-65 | **PASS (Chromium)** | T16 e2e landed (19 scenarios + smoke); validation Chromium 20/20; Firefox/WebKit and O3 remain. |
| AC-1..AC-38, AC-49..AC-60, AC-63, AC-66..AC-71 | **No regression** | Prior evidence + fresh 165-test/build; no scope change. |

**Re-review verdict: APPROVED_WITH_NOTES.** No blocker/major remains; M-13/M-14 are non-blocking minors, M-9/N-1 are accepted/documented, T16/O3 are deferred by plan.

### Attempt-1 self-review (preserved)

**Goal/AC coverage.** All 71 ACs are represented in the coverage table (groups name every ID; individual rows for the load-bearing ones) and all T1–T16 are accounted for, with T16/O3 explicitly deferred by plan. The review stays inside the reviewed diff and its one-hop consumers; no product behaviour is invented. The findings are `path:line`-backed and ranked: **M-0 (Major)** is the edit page's ignored load error and is the reason the verdict is `CHANGES_REQUESTED`; the AC-39/AC-48-copy/AC-61/AC-62 partials are reported as Minor with their spec lines, not hidden as “notes”. No finding was downgraded to keep the pipeline moving. The three security lows and a11y R-1..R-7 are recorded as accepted residuals per the prior gates, not re-litigated as blockers.

**Evidence.** Fresh this turn: `yarn lint` (0 errors/9 advisory), `yarn type-check` (0), `yarn test` (20/20, 151/151), `yarn build` (Turbopack, 8 routes), plus the grep probes and file reads cited above. The validation/security/a11y/api-contract reports were consumed as inputs and spot-checked at their cited code; their O3/e2e/AT limits are carried into `## Not verified`. M-0 was found by tracing `postsDetailSelector` into `PostEditorPage` and checking every `!post` branch, not taken from a report. No production code, `status.json` or `metrics.json` was modified by this review.

**Alignment / drift.** The implementation follows `brief.md` rev 2 and `decomposition.md` T1–T15: layer direction and the no-`--webpack`/no-backend/no-spec constraints hold; the stylelint and Jest infrastructure deviations are recorded and verified; the remaining drift is the editor load error (M-0), AC-39 redirect, AC-48 copy, AC-61 DTO props and AC-62 test gaps listed above. No replan or re-anchor is needed: `goal.md` exists, the plan graph is intact, and the review did not drift into optional product scope. `review-ledger.md` records the findings with `disposition: open`; no self-review defect changed the output.

## Post-review minor re-review

Closed the last two review-ledger minors (**M-13** expired-notice consumption, **M-14** revisions 403 copy). Re-read the changed code/tests and re-ran the gate; no production code was edited by this step.

### Commands (fresh, from `app/`)

| Command | Result |
|---|---|
| `yarn lint` | **exit 0** — ESLint 0 errors / **10** advisory `react-you-might-not-need-an-effect` warnings; Stylelint 0; `tsc --noEmit` 0 |
| `yarn test` | **exit 0** — 20/20 suites, **169/169** tests, 0 skipped; known worker force-exit + 8 `act(...)` warnings from `PostsPage.spec.tsx`, all non-failing |
| `yarn build` | **exit 0** — Next 16.4.5 Turbopack; 8 route entries |
| `yarn test:e2e --list` | **exit 0** — **60 tests in 5 files** (19 T16 scenarios + smoke × chromium/firefox/webkit) |
| `yarn test:e2e --project=chromium` | Not re-run here; validation records **20/20** on a fresh `:3100` server; Firefox/WebKit and O3 not run |

### M-13 — expired notice consumed once, no repeat redirect

| Check | Result | Evidence |
|---|---|---|
| Consume action exists | PASS | `consumeExpiredNotice` resets `error.expiredNotice` (`Auth.ts:160-165`) and is exported in the Auth barrel (`Auth/index.ts:10`). |
| Login renders then consumes | PASS | `LoginPage.tsx:44` initializes local `isExpiredNoticeVisible` from the store; the notice renders from the local flag (`:181-188`); the effect (`:74-81`) dispatches `consumeExpiredNotice` after render. The notice remains visible while the store flag becomes false (`LoginPage.spec.tsx:207-226`). |
| No repeat redirect | PASS | `BlogLayout.tsx:31-38` redirects only while `expiredNotice` is true; after consumption the public shell renders. Test: `BlogLayout.spec.tsx:158-173`; the M-1 401→`/login`/`returnTo` test (`:124-156`) is still green in the 169-test run. |
| StrictMode-safe | PASS (code reasoning) | The effect is idempotent: a second mount/effect run dispatches a no-op after `expiredNotice` is false; the local visible flag is already true, so the notice is not lost. No StrictMode-specific test exists, but there is no loop or duplicate navigation. |
| Public archive after consumption | PASS (unit) | The consumed-store `BlogLayout` test renders public children with `mockReplace` not called; validation notes there is no dedicated Playwright scenario for the return-to-`/posts` step. |

### M-14 — revisions 403 copy with no Retry

| Check | Result | Evidence |
|---|---|---|
| List 403 | PASS | `isRevisionsForbidden` (`RevisionsPage.tsx:122`) selects `REVISIONS_PAGE_COPY.forbidden` (`:199`) and omits the Retry action (`:182-198`); copy at `RevisionsPage.data.ts:9-10`. Test `RevisionsPage.spec.tsx:90-106` asserts CORS/Origin text and no `Повторить`. |
| Viewer 403 | PASS | `RevisionViewer.tsx:41-50` selects the forbidden copy for `error.kind === 'forbidden'`; the footer has only Close. Test `RevisionsPage.spec.tsx:108-128`. |
| Restore 403 | PASS | A restore 403 lands in `revisions.error`; the same list branch renders forbidden/no Retry. Test `RevisionsPage.spec.tsx:130-150`. |
| Generic retry preserved | PASS | Non-forbidden list errors still render the Retry action and `REVISIONS_PAGE_COPY.error`; the viewer’s non-forbidden error keeps `viewerError` (`RevisionViewer.tsx:43-47`). |

### Regression / invariants

- **M-0/M-1/M-2:** the edit-load retry tests, public-shell expiry/returnTo test and login/list/detail/lifecycle 403 tests are all in the 169 passing suite; no behavior on those paths changed.
- **Layers/DTO:** no UI→`@/lib/clients/**`/`@/api/services/**` import; no store/API→UI; M-9 remains the accepted 1:1 wire/domain prop exception; N-1 leftovers remain accepted.
- **Security/a11y:** one `dangerouslySetInnerHTML` (`PostContent.tsx:18`), no `innerHTML`, no `next/headers`/server actions, no `document.cookie`/storage/`Authorization`, no production `any`; M-13 notice is `role="status"`, M-14 errors are focused `LiveStatus`s; no new blocker/regression. L-2/L-3 and L-5/`aria-modal` remain accepted residuals.
- **T16:** 19 scenarios + smoke landed; `--list` 60; validation Chromium 20/20; Firefox/WebKit and O3 remain unrun.
- **Test noise:** 10 advisory effect warnings and 8 `act(...)` warnings; no errors/skips.

### Latest disposition

**M-13 fixed; M-14 fixed.** No open fair blocker or major; the verdict stays **APPROVED_WITH_NOTES** for the accepted M-9/N-1/N-4, O3/full-browser and advisory test-noise items only.

## Self-review

**Goal/AC coverage.** The full remediation chain is covered: M-0 (edit-load error + retry + cached entity) by code and two tests; M-1 (public-shell expiry) by `BlogLayout` + test; M-2 (403 copy) on login/list/detail/lifecycle/editor by code + tests; M-3..M-8/M-10..M-12 by code + named tests; **M-13 fixed** by `consumeExpiredNotice` + `LoginPage` local-visible/consume effect + `BlogLayout` no-repeat-redirect test; **M-14 fixed** by revisions list/viewer/restore forbidden copy/no Retry + three tests. M-9 is accepted under the approved 1:1 wire/domain rule; N-1 partial and N-3 improved, both accepted; N-2 fixed; N-4 noted. All 71 ACs remain represented (attempt-1 table + re-review AC delta); T1–T16 are accounted for, with **T16 now landed** (19 scenarios + smoke; validation Chromium 20/20) and only O3/full-browser remaining. No product behaviour is invented and no implementation task was edited.

**Evidence.** Fresh this turn from `app/`: `yarn lint` 0 errors / 10 advisory, `yarn test` 20/20 suites + **169/169** tests, `yarn build` 8 routes; `yarn test:e2e --list` 60; `yarn type-check` 0 (included in lint, also recorded by validation). Grep/review evidence: one `dangerouslySetInnerHTML`, no `innerHTML`/`next/headers`/`document.cookie`/storage/`Authorization`/production `any`, no `by-slug`/`PATCH`; `data:` image removal in `sanitizeHtml`; exact endpoints/barrels unchanged. Validation records the Chromium e2e 20/20 and the O3 gap; I did not re-run the browser suite or the real backend. The attempt-1 findings, self-review and evidence are preserved above; no production code, `status.json` or `metrics.json` was modified by this re-review.

**Alignment / drift.** The remediation stays inside the approved rev-2 plan and the original write scopes: no backend change, no `docs/specs/**`/`openspec/**`, no new endpoint/field, no mapper layer, no `--webpack` change. M-13's consume is idempotent and StrictMode-safe (the second effect run is a no-op; the local visible flag remains true); its public-archive return is unit-verified, not a dedicated e2e scenario. M-9 is explicitly accepted, N-1 leftovers are half-life nits, and M-13/M-14 are closed, not scope creep. No replan or re-anchor is needed: `goal.md` exists, the plan graph is intact, and the review did not expand beyond the remediation diff. `review-ledger.md` records `fixed`/`accepted` evidence with no open blocker or major; the verdict remains **APPROVED_WITH_NOTES** for the accepted M-9/N-1/N-4, O3/full-browser and advisory test-noise items only.
