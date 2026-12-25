# Outcome — wp-blog-auth-crud

| field | value |
|---|---|
| slug | `wp-blog-auth-crud` |
| intent | `feature` |
| profile | `full` (L3 execution, OpenSpec deferred by plan rev 2) |
| state | `completed` |
| goalAchieved | **yes** |
| outcome | **satisfactory** |
| date | 2026-11-09 |
| commit | none (worktree changes unstaged/uncommitted; human commit pending) |

## Value delivered

The Next.js site now has the authenticated editorial surface for the WordPress archive: login/logout with the backend's httpOnly `bs_session` cookie, one-shot client hydration and route guard, a public published-only read path, post list/detail/create/edit/delete/restore/purge, revision list/detail/restore, conflict/expiry/error handling, Gravity UI components, and Docker/CI/env documentation for the API origin.

## Success criteria and evidence

| # | Criterion | Evidence |
|---|---|---|
| 1 | `/login` authenticates against `POST /api/v1/auth/login`, stores no credentials, redirects to the intended route | `LoginPage`, `Auth` slice/thunks, `LoginPage.spec`, `Layout` e2e `auth.spec`; 204 + `bs_session`, generic 401, 429 countdown |
| 2 | Session hydrates once via `GET /auth/me`, neutral shell, guard, no content flash, logout clears state | `SessionBootstrap`, `AuthGuard`, `BlogLayout`, `Auth.spec`, `AuthGuard.spec`, `BlogLayout.spec`, e2e auth |
| 3 | Public published-only reads; admin list/detail/editor and lifecycle actions | `PostsPage`, `PostDetailPage`, `PostEditorPage`, `Posts` slice, `public-read.spec`, `posts-crud.spec` |
| 4 | Revisions list/detail/restore, append-only +2 semantics, title preserved | `RevisionsPage`, `RevisionViewer`, `RevisionTable`, `revisions.spec`, component tests |
| 5 | Exact frozen API contract; credentialed transport; no DTO leakage into UI; `409`/`429`/`413` | `app/src/types`, `app/src/api`, `HttpClient`, `BlogApiClient`; contract key-set tests; `api-contract-review` ALIGNED_WITH_NOTES |
| 6 | Gravity UI + DOMPurify; single sanitized HTML injection; no registration/backend changes | `@gravity-ui/uikit`, `@gravity-ui/icons`, `sanitizeHtml`/`PostContent`, one `dangerouslySetInnerHTML`; security review PASS_WITH_NOTES |
| 7 | Lint, type-check, unit tests, build, e2e | `yarn lint` 0 errors (10 advisory), `yarn type-check` 0, `yarn test` 20 suites/169 tests, `yarn build` 8 routes, `yarn test:e2e --project=chromium` 20/20 |
| 8 | Deploy/config docs: `NEXT_PUBLIC_API_BASE_URL`, CORS, same-site cookie/TLS, rebuild semantics | `.docker/Dockerfile.production` builder ARG/ENV, compose/CI env, `app/README.md`, `.github/README.md` |

## Review counts

| Gate | Attempts | Final |
|---|---|---|
| `api-contract-reviewer` | 1 | ALIGNED_WITH_NOTES (8 warnings applied) |
| `build-verifier` | 3 | PASS_WITH_NOTES (post-a11y, post-review, post-minor re-validations) |
| `security-reviewer` | 1 | PASS_WITH_NOTES (3 low, 8 informational) |
| `accessibility-reviewer` | 2 | FAIL → PASS_WITH_NOTES after H-1/H-2/M-1..M-7/L-1..L-8 remediation |
| `code-reviewer` | 3 | CHANGES_REQUESTED (M-0) → APPROVED_WITH_NOTES; M-13/M-14 closed |
| `qa-tester` | 1 | PASS_WITH_NOTES — Chromium 20/20, O3 not claimed |

Open fair blockers: **none**. Remaining accepted/documented notes: M-9 DTO-shaped `RevisionViewer`/`RevisionTable` props (approved 1:1 wire/domain exception), N-1 partial dead-code leftovers, N-4 `@gravity-ui/icons` reserve.

## Deviations and limits

- **OpenSpec deferred** — plan revision 2 removed `openspec-author`; the L2 contract lives in `brief.md` + `decomposition.md` + the approved `frontend-plan.md`.
- **Mockup waiver** — no Figma; design explicitly low priority; Gravity UI + the plan are the visual source.
- **Turbopack** — Next 16 build is green under Turbopack; no `--webpack` switch.
- **Stylelint alignment** — `stylelint` aligned to the preset peer `^17.6.0`; the pre-existing `lint:css` failure was fixed, not silenced.
- **MSW e2e** — T16 runs against MSW; the real-backend O3 matrix (cookie flags, CORS/Origin 403, 409/429 headers, 413, restore +2) is not claimed.
- **Browser coverage** — Chromium 20/20; Firefox/WebKit projects are listed but not executed locally.
- **No backend/spec changes** — the Go API is frozen; no `docs/specs`/`openspec` content was created.

## Artifacts

- Task folder: `.ai.local/team/tasks/wp-blog-auth-crud/` — `brief.md`, `decomposition.md`, `implementation.md`, `validation-report.md`, `security-review.md`, `a11y-review.md`, `review.md`, `review-ledger.md`, `qa-report.md`, `outcome.md`, `pipeline.json`, `artifact-manifest.json`, `status.json`, `.memlog.md`.
- Archived review bodies: `archive/2026-11-08/`, `archive/2026-11-09/`.
- Code: `app/src/{types,api,store,ui,lib,app,components}/**`, `app/package.json`, `app/yarn.lock`, `app/jest.*`, `app/next.config.ts`, `app/playwright.config.ts`, `.docker/**`, `.github/**`, `app/README.md`, `.github/README.md`.

## How to run

```bash
# backend (separate repo)
cd ../bonesofspring-back && cp .env.example .env && make run   # :8200

# frontend
cd app
cp .env.example .env            # real API at http://localhost:8200; set MOCKING=0
yarn install
yarn dev                        # :3000
yarn test                       # unit/component
yarn test:e2e                   # Playwright, MSW
yarn build
```

For MSW-only local work, set `NEXT_PUBLIC_IS_API_MOCKING_ENABLED=1` and leave `NEXT_PUBLIC_API_BASE_URL` empty; the README documents both combinations.

## Next steps

1. Review the worktree and commit (no commit was made).
2. Run the real-backend O3 matrix and Firefox/WebKit e2e before production.
3. Configure `NEXT_PUBLIC_API_BASE_URL`/CORS/cookie/TLS on the VPS and deploy.
4. Optional: consume the remaining accepted notes (M-9 prop projection, N-1 cleanup) and run an axe/AT/contrast pass.
5. Optional: `/technical-retro wp-blog-auth-crud`.
