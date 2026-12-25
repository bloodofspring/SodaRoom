---
description: Next.js frontend security — secrets, auth, XSS, Server Actions, env
paths:
  - "**/*Auth*.{ts,tsx}"
  - "**/*Session*.{ts,tsx}"
  - "**/auth*.{ts,tsx}"
  - "**/session*.{ts,tsx}"
  - "**/.env*"
  - "app/**/middleware.ts"
  - "app/src/**/*middleware*.{ts,tsx}"
  - "app/**/proxy.ts"
  - "app/src/**/proxy*.{ts,tsx}"
  - "app/src/**/*action*.{ts,tsx}"
impact: CRITICAL
---

# Security (Next.js)

Coding-time checklist. Full audit → agent `security-reviewer` + skill `code-review`.

**Deployment model first.** Read `output` in `next.config.*`. With `output: 'export'` there is **no server tier**: the Server Actions / route handlers / middleware items below are **N/A**. The applicable subset is Secrets & env, XSS, redirects, data exposure, and third-party scripts — and auth/session are enforced by the BFF plus a client route guard.

## Secrets and env

- Never put service / secret keys in `NEXT_PUBLIC_*` or client bundles (`sk_`, private API keys, DB URLs).
- Do not commit `.env*` with real secrets; use CI / secret manager patterns already in the repo.
- Prefer server-only modules for privileged clients; do not import them into Client Components.

## Auth and session

- Enforce auth on the **server** — in the page, Server Action, route handler, or data-access function that reads the data. That server check is the boundary.
- Token refresh may live in `middleware` or `proxy` (Next 16 renamed the `middleware` convention to `proxy`); neither is an authorisation boundary on its own.
- A layout-only check is not a reliable boundary: layouts do not guard route handlers or actions on their own — verify in the page, action, or data-access function.
- Prefer httpOnly secure cookies over `localStorage` for tokens when the repo pattern allows.
- Never trust client-only session claims without a server verify step used by the project.
- **Static-export / SPA repos:** there is no server session verify — use the repo's client route guard plus BFF-issued httpOnly cookies; do not invent a server verifier.

## Mutations and input

- Server Actions / route handlers: validate untrusted input at the edge (Zod or the repo’s schema pattern).
- Prefer an explicit success/error response shape over throwing opaque errors to the client.
- CSRF / origin checks — follow existing repo middleware and form patterns for state-changing requests.

## XSS and output

- Avoid `dangerouslySetInnerHTML` unless sanitized and unavoidable; prefer text nodes / safe components.
- Sanitize or encode user-generated HTML/markdown before render.
- Open redirects: validate redirect targets against an allowlist or same-origin paths.

## Data exposure

- Do not log tokens, passwords, or full PII in client or server logs.
- Do not return full privileged records to the client — map to the minimum domain fields the UI needs.

## Anti-hallucination

| ❌ Avoid | ✅ Prefer |
|---------|----------|
| Invented auth helpers not in `package.json` / codebase | Copy patterns from existing auth routes |
| Putting secrets in `NEXT_PUBLIC_*` | Server-only env + server modules |
| Auth only in `middleware` / `proxy` | Server `getUser` / session verify in the page, action, or data-access function |
| Server session verifier / Server Action in a static-export repo | Client route guard + BFF-issued httpOnly cookie |

## Compliance / personal data (regulated apps)

For apps that ship medical or personal data (e.g. GDPR / local data-protection law):

- Logs, traces, analytics payloads, error reports, and third-party scripts must **not** carry PD, full record text, raw auth tokens, or full URL search params.
- Flag every new third-party script and every change to the SSR/cookie payload shape for review.
- Any change touching PD, medical data, analytics, or third-party scripts declares a **compliance impact** block (None | Affected) in its L2+ artifact; when unclear, default to Affected and block.

## Agent requirement

On auth, forms, payments, or env changes — load this rule and `tooling-and-review/code-review-mr.md`. Route sensitive features through `security-reviewer`.

## Incorrect

```tsx
const key = process.env.SECRET_KEY
```

## Correct

```tsx
// Secret stays on the BFF. The client reads only NEXT_PUBLIC_* through the repo config module.
const apiUrl = publicConfig.apiUrl
```

## Incorrect

```tsx
// proxy.ts — treated as the only auth check
export function proxy(request: NextRequest) {
  if (!request.cookies.has('session')) return NextResponse.redirect(new URL('/login', request.url))
  return NextResponse.next()
}
```

## Correct

```tsx
// app/orders/page.tsx — the server check that reads the data is the boundary
export default async function OrdersPage() {
  const user = await requireUser()
  return <OrdersTable orders={await ordersFor(user.id)} />
}
```
