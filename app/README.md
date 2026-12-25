# bonesofspring archive UI

Next.js App Router frontend for the WordPress archive: public post reading, administrator login, post CRUD and revision history. The API is a separate Go service (frozen `/api/v1` contract).

## Requirements

- Node.js from `.nvmrc`
- yarn 1.22 (`corepack` or the Docker images)

## Environment

| Variable | Build/runtime | Dev value | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | build-time (inlined) | `http://localhost:8200` | API origin, no trailing slash. Empty only in MSW mode (relative requests). |
| `NEXT_PUBLIC_IS_API_MOCKING_ENABLED` | build-time | `0` | `0` calls the real API; `1` starts MSW (requires an empty API URL). |
| `NEXT_PUBLIC_APP_ENV` | build-time | `dev` | Existing flag; not auth-specific. |

Copy `.env.example` to `.env` for local work; `.env` is gitignored. The example is the **real API** combination (`NEXT_PUBLIC_IS_API_MOCKING_ENABLED=0`, `NEXT_PUBLIC_API_BASE_URL=http://localhost:8200`).

Two explicit combinations are supported:

- **MSW (no backend):** `NEXT_PUBLIC_IS_API_MOCKING_ENABLED=1` and `NEXT_PUBLIC_API_BASE_URL=` (empty — handlers are relative).
- **Real API:** `NEXT_PUBLIC_IS_API_MOCKING_ENABLED=0` and `NEXT_PUBLIC_API_BASE_URL=http://localhost:8200` (or the container/prod URL).

Never put a secret (bootstrap password, cookie value, tokens) into a `NEXT_PUBLIC_*` variable — those values ship in the browser bundle.

### Build-time inlining

`NEXT_PUBLIC_*` is read by `next build` and inlined into the client bundle. Changing `NEXT_PUBLIC_API_BASE_URL` at runtime does nothing: rebuild the image (the Docker builder stage takes `ARG NEXT_PUBLIC_API_BASE_URL`; deploy passes `vars.NEXT_PUBLIC_API_BASE_URL`).

## Local development

```bash
cd app
yarn install --frozen-lockfile
yarn dev            # http://localhost:3000
```

MSW mode needs no backend: set `NEXT_PUBLIC_IS_API_MOCKING_ENABLED=1` and leave `NEXT_PUBLIC_API_BASE_URL` empty. The mock session is a module flag; MSW cannot emulate an httpOnly cookie, so cookie/CORS behavior is verified against the real API.

Real API:

```bash
cd app
NEXT_PUBLIC_IS_API_MOCKING_ENABLED=0 \
NEXT_PUBLIC_API_BASE_URL=http://localhost:8200 \
yarn dev
```

Backend prerequisites: `CORS_ALLOWED_ORIGINS` must contain the exact UI origin (`http://localhost:3000`, not `127.0.0.1`), `PUBLIC_READ=true`, and a bootstrap administrator. Production also needs `COOKIE_SECURE=true` and HTTPS on both hosts; `NEXT_PUBLIC_API_BASE_URL` and the site must share a registrable domain (`api.<domain>` + `<domain>`), because the session cookie is host-only `SameSite=Lax`.

If a dev server is already running, Playwright `reuseExistingServer: true` reuses it and ignores shell env overrides — stop it before a real-backend e2e run.

## Routes

| Route | Access | Data |
|---|---|---|
| `/` | public | existing quote page |
| `/login` | public | `POST /auth/login`, `GET /auth/me` |
| `/posts` | public (published only) / session (all live statuses) | `GET /posts` |
| `/posts/[id]` | public / session | `GET /posts/{id}` |
| `/posts/new` | session | `POST /posts` |
| `/posts/[id]/edit` | session | `GET /posts/{id}`, `PUT /posts/{id}` |
| `/posts/[id]/revisions` | session | revisions list/view/restore |

`/posts/[id]` accepts a positive integer only; there is no slug route in v1. Drafts, private and deleted posts answer `404` (never a "forbidden" page). Stored HTML is rendered through one sanitizer (`src/lib/security/sanitizeHtml.ts`) and one component (`PostContent`).

## Restore and purge limitations

- Soft delete hides a post and keeps its revisions. The list shows a one-shot "restore" notice for the deleted id; it persists across in-app navigation and is lost on a full reload because the API has no deleted-posts list. There is no trash screen.
- Purge is a second step from that notice, admin-only, and works only for a deleted post (the API rejects a live post with `409 post is not deleted`).

## Scripts

```bash
yarn lint          # ESLint + Stylelint + tsc --noEmit
yarn lint:js
yarn lint:css
yarn type-check
yarn test          # Jest (jsdom + MSW), TZ=UTC
yarn build
yarn test:e2e      # Playwright, MSW mode, dev server on :3000
yarn test:e2e:ui
yarn test:e2e:debug
```

E2E specs live in `src/__tests__/e2e/**`; Playwright `testDir` points there. Real-backend e2e requires the API on `:8200`, the imported database, a bootstrap admin, and `NEXT_PUBLIC_IS_API_MOCKING_ENABLED=0 NEXT_PUBLIC_API_BASE_URL=http://localhost:8200`.
