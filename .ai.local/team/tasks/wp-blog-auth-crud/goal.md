# Goal

Add the authenticated editorial surface for the WordPress archive to
`bonesofspring-main`: login, logout, session hydration and route guard, post
list/detail/editor CRUD, and revision viewing/restore, wired to the already
implemented Go backend at `../bonesofspring-back`.

## User value

The archive owner can sign in to the existing Next.js site, browse published
posts publicly, manage drafts/private posts and edits as the single
administrator, inspect historical versions, and restore a version without
losing the current body. There is no public registration.

## Success criteria

- `/login` authenticates against `POST /api/v1/auth/login` with the
  `bs_session` httpOnly cookie and redirects to the intended protected route.
- The app hydrates the session once via `GET /api/v1/auth/me`, shows a neutral
  hydration shell, guards protected routes, and redirects unauthenticated
  users to `/login` without flashing protected content.
- Logout calls `POST /api/v1/auth/logout`, clears local state even on failure,
  and returns to `/login`.
- Posts list supports public published reads and the authenticated
  status/pagination view; detail, create, edit, soft delete, restore, and purge
  are available to the administrator.
- The editor handles optimistic `version`, `409` + `X-Current-Version`
  conflicts, `429` + `Retry-After`, `400`, `404`, and `413` errors.
- Revision list/detail/restore is available; restore is explained as an
  append-only snapshot + applied pair, and the current title is preserved.
- The UI uses the existing App Router, RTK, axios, MSW, and Linaria structure,
  adding Gravity UI (`@gravity-ui/uikit`, `@gravity-ui/icons`) as the component
  kit without replacing the styling approach.
- API types match the backend contract exactly; no invented endpoints or
  fields. The client sends `credentials: 'include'` and never stores
  credentials or session secrets in JS-accessible storage.
- Lint, type-check, unit tests, and production build pass; the work plan
  includes a Playwright e2e pass for login/logout + post CRUD + restore.
- Deployment config documents `NEXT_PUBLIC_API_BASE_URL`, the API CORS origin,
  same-site cookie/TLS implications, and the Docker/CI env changes.

## Non-goals

- Public registration, password reset, user management, roles beyond the
  single bootstrap administrator.
- Media upload/management, comments, tags/categories, or WordPress feature
  parity beyond the backend contract.
- Backend changes in `bonesofspring-back`; the API is frozen for this task.
- Full visual design, Figma-driven pixel parity, or a design-system migration.
- Multi-tenant authorization or public editing.

## Result-evaluation criteria

- Every acceptance criterion in `brief.md` maps to a test, a route, or a
  documented manual check.
- A fresh `yarn dev` against the local backend lets the administrator log in,
  create/edit/delete a post, view revisions, restore one, and log out.
- The build-verifier gate and the code review pass without unresolved
  blockers; security review covers cookie/CORS/CSRF behavior.

## Derived from

`prompt.md`, the approved `frontend-plan.md` from
`../bonesofspring-back/.ai.local/team/tasks/wp-posts-go-backend/archive/2026-11-08/frontend-plan.md`,
and the backend contract in
`../bonesofspring-back/.ai.local/team/tasks/wp-posts-go-backend/archive/2026-11-08/architecture.md`.
