---
description: Next.js App Router — Server/Client Components, data fetching, loading and error UI
paths:
  - app/src/app/**/*
  - app/**/app/**/*
impact: HIGH
---

# Next.js App Router

Apply when working with `app/src/app/**` or App Router routes in the target repo.

## Server vs Client

- **Server Components by default** — no `'use client'` unless hooks, browser APIs, or event handlers are required.
- **`'use client'`** — only for interactivity, `useState`/`useEffect`, and browser-only APIs.
- Do not pull store/RTK and heavy client state into Server Components without need.

## Data fetching

- Prefer fetch/data-loader on the **server** (RSC, route handlers, server actions — per the repo’s established pattern).
- **Do not duplicate** the same request in RSC and client without reason.
- Cache and revalidate — match existing pages in the repo (`fetch` options, `revalidate`, tags).

## Routes and UX

- For async data routes, sibling **`loading.tsx`** and **`error.tsx`** are **required** (and `not-found.tsx` where appropriate) — follow neighboring routes.
- **Suspense** — for slow client/server sections; fallback aligned with the design system.
- Navigation — `stack/navigation-router.md` + project router/link patterns.

## Layer boundaries

- RSC/route handlers **must not import UI components with client-only dependencies** directly into the server tree without a `'use client'` boundary.
- Domain types — `@/types`; backend calls — via `@/api` / services, not raw `fetch` from `page.tsx` without an API layer.

## Anti-hallucination (App Router)

Less guessed code is better than more. Cross-check APIs against the Next version in `package.json` and neighboring routes.

| ❌ Avoid | ✅ Prefer |
|---------|----------|
| Sync `params` / `searchParams` / `cookies()` / `headers()` when the installed Next treats them as async | `await params` / `await cookies()` / patterns from existing pages |
| Invented `getSession()`-only server auth without project verify | Server session verify used by the repo (`tooling-and-review/security-next.md`) |
| Auth enforcement only in `middleware` / `proxy` | Layout/page/Server Action checks + `middleware`/`proxy` token refresh if present |
| New App Router APIs not in the installed Next major | Copy from a sibling route; mark `VERIFY` if unsure |
| Client `fetch` in `page.tsx` bypassing `@/api` | Services via `@/api` / established data loaders |

See also: **`react-next-anti-hallucination`** — broader React / RTK / Next phantom-import banlist (requestable).

## Reference

Look at an existing route of similar complexity in `app/src/app/**` and repeat its structure (`architecture/reference-features.md`).

## Incorrect

```tsx
'use client'; export const metadata = { title: 'Order' }
```

## Correct

```tsx
export const metadata = { title: 'Order' } // server page.tsx or layout.tsx
```

Metadata cannot be exported from a `'use client'` file: keep it in a server `layout.tsx` / `page.tsx` or a separate server wrapper.
