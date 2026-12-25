---
description: Static-export / SPA Next.js (output 'export') — no server runtime; what is unavailable and what to use instead
paths:
  - app/next.config.*
  - app/src/pages/**/*
  - app/src/pages/_*.tsx
impact: HIGH
---

# Static export (Next.js `output: 'export'`)

Detect the deployment model **before** writing data-fetching or routing code: read `output` in `next.config.*`. With `output: 'export'` the build produces a static SPA — there is no server runtime at request time.

## Unavailable

- `getServerSideProps`, `getInitialProps`.
- API routes (`pages/api/**`, App Router `route.ts`), `middleware.ts`, and `proxy.ts`.
- Server Actions; server `cookies()` / `headers()`.
- ISR / `revalidate` / `dynamic = 'force-dynamic'`.
- The image optimizer when `images.unoptimized: true` (`next/image` `loader` / `sizes` buy nothing).

## Available / preferred

- `getStaticProps` / `getStaticPaths` run at **build** time only.
- Runtime data comes from the browser: store thunk → `@/api` service (`api-and-data/store-rtk.md`, `api-and-data/api-services.md`).
- Auth / session are enforced by the BFF plus a client route guard — not by a Next server.
- `basePath` / `assetPrefix`: build local links and asset URLs from those values; never hardcode `/`.

## Agent requirement

- Copy the data-fetch and navigation pattern from a sibling page under `app/src/pages/**`; do not port SSR/RSC examples from docs or blogs into a static-export repo.
- If a requested feature implies a server runtime, mark it **N/A — static export** and propose the client/BFF alternative instead of writing server code.

## Related

- `anti-hallucination/react-next-anti-hallucination.md` — phantom-import banlist for this deployment model.
- `stack/navigation-router.md` — Pages Router vs App Router.

## Incorrect

```tsx
export async function getServerSideProps() {
  return { props: {} }
}
```

## Correct

```tsx
export const loadOrders = () => async (dispatch) => {
  dispatch(setOrders(await ordersApi.getOrders()))
}
```
