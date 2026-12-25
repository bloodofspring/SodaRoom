override: kill next-app-router
globs: app/src/pages/**/*.ts,app/src/pages/**/*.tsx,app/src/ui/**/*.ts,app/src/ui/**/*.tsx,app/next.config.ts

## Body

# Routing — Pages Router (not App Router)

When doing routing / page / navigation work, acknowledge: `Using .ai.local: router-pages(, …)*`.

This rule drops the preset's `next-app-router` rule from context for repos using the **Next.js Pages Router**. Enable by moving this file into `.ai.local/rules/` (it is staged-inactive in `.ai.local/rules-library/` by default).

## Rules

- Route files live in `src/pages/<route>/index.tsx` (or `<route>.tsx`), thin wrappers.
- Domain UI lives in `src/ui/pages/<Name>Page`; route files do not contain layout/business logic.
- Navigation: `next/router` (`useRouter`) and `next/link`. **Never** `next/navigation`.
- `_app.tsx` / `_document.tsx` stay in `src/pages/`.
- Dynamic routes: the dynamic segment is **last**, `[id].tsx` → `[id].html`; do **not** add catch-all `[...slug]` routes. Read a dynamic param only after the router is ready (`useRouterReady()` analog) and parse it with the repo's slug helper; push `/404` when it is invalid.

## Forbidden

- Creating App Router files (`src/app/**`, `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `route.ts`).
- Importing `next/navigation` or App Router server APIs (`cookies()`, `headers()`, `redirect()`).
- `getServerSideProps` / `getStaticProps` — the app is a client-rendered static export; data goes through the store/`@/api`.
- Reading `router.query` before `router.isReady` (cold-load crash); non-integer / non-final dynamic segments (nginx serves only integer slugs at the end).