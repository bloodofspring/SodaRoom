---
description: Choose navigation API by project stack (Next.js vs React Router)
paths:
  - app/src/app/**/*
  - app/**/app/**/*
  - app/src/pages/**/*
impact: HIGH
---

# Navigation and routing: project stack first

**For any task involving navigation, page transitions, URLs, redirects, breadcrumbs, protected routes, or programmatic route changes** — before proposing code or imports you **must not** default to “typical React”. **Explicitly verify the target repo stack** and use **one** mechanism consistent with the project.

## Dependencies: what to check first

1. **`package.json`** at the app root (e.g. `app/package.json` in a monorepo — the package that is actually built and deployed). Check **`dependencies`** and if needed **`peerDependencies`**:
   - **`next`** — Next.js; version matters for API nuances (cross-check docs for that major).
   - **`react-router-dom`**, **`@remix-run/*`**, **`@tanstack/react-router`**, etc. — separate routing; do not substitute their API with Next calls without verifying that stack is actually used.
   - **`next`** and **`react-router-dom`** together — possible legacy or hybrid; **do not** pick API by default — see “Implementation in code” below.

2. **Monorepo / workspaces** — routing may live outside the root `package.json`. Open the **`package.json` of the workspace** where pages and `next.config.*` / SPA entry live.

3. **Actual installation** — when in doubt, check the lockfile (`bun.lock`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`) or `node_modules` for the relevant package: confirm the declared package is installed, not only documented.

## Routing implementation in the project (code and structure)

Before proposing a navigation pattern **align with how the repo already does it**:

1. **Route tree**
   - Next **App Router**: **`app/`** (or `src/app/`) with `layout.tsx`, `page.tsx`, segments `[id]`, etc.
   - Next **Pages Router**: **`pages/`** with `_app`, dynamic `[slug].tsx`.
   - Both **`app/`** and **`pages/`** present — clarify via `next.config` and project docs which layer is primary.

2. **Entry points and wrappers**
   - Code search for imports: **`from 'next/navigation'`**, **`from 'next/router'`**, **`from 'next/link'`**, **`from 'react-router-dom'`**, **`createBrowserRouter`**, **`RouterProvider`**, **`BrowserRouter`**.
   - Where routes are declared (Next file structure vs SPA route config / `routes.tsx`).

3. **Project abstractions**
   - Link wrappers (`@/ui/...`, design-system `Link`), path helpers, route constants — **use them**, do not duplicate raw router.

4. **Neighboring feature files**
   - New navigation code — same style as pages/hooks in that area (`next/navigation` vs `react-router-dom` as in neighboring imports).

## How to decide what to use (summary)

1. **Dependencies** — see above; they define the allowed package set.
2. **Structure** — App Router vs Pages vs SPA by directories and config.
3. **Actual code** — which imports and wrappers dominate in the app.

## What to use (quick matrix)

| Stack | Programmatic navigation / path read | Links |
|------|-------------------------------------|--------|
| **Next.js App Router** | `next/navigation` (`useRouter`, `usePathname`, `useSearchParams`, `redirect`, etc. per Next docs for your version) | `next/link` |
| **Next.js Pages Router** | `next/router` | `next/link` |
| **SPA + React Router** | `react-router-dom` (`useNavigate`, `useParams`, `useLocation`, …) | `<Link>` from `react-router-dom` |

**Do not:** add `react-router-dom` to a Next.js project “by habit”; import hooks from `next/router` in App Router components without checking; mix two routers in one app without an explicit architectural reason in the codebase.

## Agent requirement

- Before generating or reviewing navigation code **briefly record the conclusion** (e.g. “dependencies: `next` without `react-router-dom`; code uses `next/navigation` everywhere → use the same”) and follow it.
- **Mandatory check:** current **`dependencies`** in the relevant workspace `package.json` + **how routes and imports are already implemented** (repo search, neighboring files). Do not rely on a single signal alone (e.g. only the presence of an `app/` folder).
- If the stack is unclear (two routers in dependencies, hybrid) — **cross-check lockfile / installed packages** and **dominant imports** in `src`/`app`, then choose the API.
- Detect router mode and deployment model first (**`stack/next-app-core.md`**); App Router guidance (`next/navigation`) applies only when the repo uses App Router.

## Incorrect

```tsx
import { useRouter } from 'next/navigation' // in a Pages Router page
```

## Correct

```tsx
import { useRouter } from 'next/router' // Pages Router
```
