# UX design: wp-blog-auth-crud

## Mode
synthesize

## Verdict
PASS_WITH_NOTES

Notes: primary flows and the empty/error/loading matrix are complete for every surface. Verdict is driven by behaviour only — no visual, spacing, colour or design-system claim is made (mockup waiver confirmed in `pipeline.json` rev 2). Exact Russian strings are authored in `*.data.ts` during implementation, not fixed here.

## Scope
- Form factor: **web** (Next.js App Router, responsive shell, pointer + keyboard)
- Figma present: **no** (no `figma.com` URL; design explicitly low priority in `prompt.md`)
- Required-signal: **ac-requires-flows-states** (CRUD, session, conflict, destructive and restore flows)
- Visual source of truth: Gravity UI 8 light theme + approved `frontend-plan.md`; Linaria for layout
- Out of scope: visual-regression, pixel parity, design tokens, motion, dark theme

## Information architecture

```text
/                       public    existing quote page (unchanged) + optional link to /posts
/login                  public    centered auth card, outside the blog chrome
/posts                  public    blog chrome: archive list, status filter (auth), pagination
/posts/[id]             public    post detail; admin actions when authenticated
/posts/new              guarded   editor, mode=create
/posts/[id]/edit        guarded   editor, mode=edit
/posts/[id]/revisions   guarded   history list, revision viewer, restore
```

Access: `/posts` and `/posts/[id]` are public-read (published only); the three write/revision routes are wrapped in `AuthGuard`. `/login` is never guarded. Depth is one level under `/posts`; every detail/revision screen offers a "back to list/post" path.

## Entry / actors

| Actor | Entry | Sees |
|---|---|---|
| Anonymous visitor | `/`, `/posts`, `/posts/{id}`, direct link to a guarded URL | published posts only; a guarded URL lands on `/login` after hydration and returns to the intended path |
| Administrator (single bootstrap account) | `/login` | all live statuses, editor, revisions, destructive actions |

There is no registration, reset, invite or role UI. The admin identity is `{id, role}` and is never shown as a profile screen.

## Primary flows

| ID | Flow | Steps | Success |
|---|---|---|---|
| F-a | Public read | `/posts` → page/filter (auth only) → row → `/posts/{id}` | list + sanitized detail; empty title falls back to the date |
| F-b | Login with return | guarded URL → neutral shell → `/login` → credentials → redirect | lands on the originally requested path, once |
| F-c | Session expiry | protected call → 401 → expire | `/login` with a one-time "session expired" notice; no duplicate redirects |
| F-d | Create | `/posts/new` → title/content/status(optional)/slug(optional) → save | detail of the new post with the server-derived slug |
| F-e | Edit + conflict | `/posts/{id}/edit` → change → save → 409 | conflict state: reload latest, or explicit overwrite with the server version |
| F-f | Delete → restore / purge | detail → delete → confirm → list notice → restore **or** purge → second confirm | restored post back in the list, or history removed permanently |
| F-g | Revisions → restore | detail → revisions → row → view body → restore → confirm | post body replaced, history +2, snapshot holds the previous body, title unchanged |
| F-h | Logout | header control | `/login`; local state cleared even if the server call fails |

## States

| Surface | Loading | Empty | Error | Success / settled |
|---|---|---|---|---|
| App shell / guard | neutral hydration shell (`aria-busy`, Loader) | — | hydration failure → anonymous + one notice | children |
| `/login` | submit pending (disabled, busy) | — | invalid (generic), locked (429 countdown), network retry | redirecting (Loader, form hidden) |
| `/posts` | list skeleton | "no posts" vs "no posts for this filter" | error + retry | rows, pagination, one-shot delete notice |
| `/posts/{id}` | detail skeleton | — | 404 not-found state; 5xx retry | sanitized body + admin actions |
| editor | detail load (edit) | empty title allowed; empty content confirmed on edit, rejected on create | 400 form-level; 409 version; 409 slug; 413 size; network | saved → detail |
| revisions list | table skeleton | "no revisions yet" (valid) | error + retry | rows + pagination |
| revision viewer | body loading | "empty revision" (restorable) | 404 not-found | sanitized body |
| destructive dialogs | busy on the confirming button | — | 404 already gone; 409 wrong state | closed + refreshed list |
| logout | control busy | — | network failure still clears locally | `/login` |

## Interaction notes

- **No flash.** The guard renders the neutral shell for `unknown`; protected children never mount before `authenticated`. `/login` shows a Loader, never the form, once authenticated and before the redirect.
- **One redirect per transition.** `returnTo` is consumed before navigation; a ref prevents a second redirect when the store clears it.
- **Filter and pagination are explicit.** Changing status resets `offset`; auth state changes reset the list.
- **Destructive actions are dialogs**, never inline one-click. Delete copy says the post is hidden, history kept. Purge copy says revisions are removed and cannot be undone; purge is unreachable for a live post.
- **Conflict is a decision, not a toast.** The version conflict exposes the server revision and two labelled actions; the form is never silently overwritten.
- **Restore is explained before it happens.** The confirmation names the two new revisions, states that nothing is deleted, and states that only content is restored.
- **Unsaved changes**: `beforeunload` warning only; in-app navigation blocking is documented as unavailable in this stack.
- **Public pages stay usable**: session hydration never blocks `/posts` or `/posts/{id}`.

## Microcopy direction

- Russian, product voice, no backend jargon, no identifiers or thresholds leaked (no "IP limiter", no "5 attempts").
- 401 login: one generic "invalid credentials" message — never "user not found".
- 429: "too many attempts, try again in mm:ss"; the countdown is announced, not shouted.
- 409 version: "the post changed in another tab (revision N)"; actions "reload latest" / "save mine over".
- 409 slug: points at the slug field, suggests changing it.
- 413: states the size limit in MiB and that nothing was saved.
- 404 post: "post not found" with a link back — never "access denied".
- Restore: "adds two revisions: a snapshot of the current text and the restored text; nothing is deleted; the title stays".
- Purge: names the post and says revisions will be removed permanently.
- All strings live in `LoginPage.data.ts` / `PostEditorPage.data.ts` and shared copy modules, not inline in JSX.

## Accessibility floor (behavioral)

- Every input has a visible label; `aria-invalid`/`aria-describedby` on field errors.
- Error regions use `role="alert"` or `aria-live="polite"`; focus moves to the heading on route entry and to the error on failure.
- Dialogs trap focus and restore it on close; confirm buttons are keyboard reachable; Enter submits forms.
- Async regions carry `aria-busy`; the hydration shell never announces "login required".
- Status is conveyed by text (`Published`/`Draft`/`Private`, `Autosave`, `Empty revision`), not colour alone.
- Links are links, buttons are buttons; no hover-only affordance.

## Spec feed

| Heading | Feeds |
|---|---|
| Scope + Information architecture | page spec **Overview** for `/posts`, `/posts/{id}`, `/login`, editor, revisions |
| Entry / actors | page spec **Entry / actors** |
| Primary flows | page spec **Primary flows**; shared restore/purge constraints as feature-level constraints |
| States | page spec **States** |
| Interaction notes + Microcopy direction | page spec **Acceptance criteria**; leftovers → **Edge cases** |
| Accessibility floor | testable AC without pixels |

No `docs/specs` file is written by this step (`specMode: consume`, INDEX has zero rows).

## Open probes

1. Production hosts/TLS and the exact CORS origin — deploy-time fact, does not change flows.
2. `PUBLIC_READ=false` variant would add a guarded list/detail and a login CTA on `/`; not designed in v1.
3. `by-slug` public route would add a second detail URL; excluded to avoid numeric-slug ambiguity.
4. Trash screen: would need a backend list-deleted endpoint; v1 keeps the one-shot restore notice.
5. Exact Russian strings and the empty-title date format are authored in implementation; no probe blocks the flows.
