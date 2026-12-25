---
description: Core principles, stack, and architecture of a Next.js application (preset)
impact: HIGH
---

# Stack and environment

Concrete versions come **from `package.json` and configs of the target repository**. Preset frame: Next.js, React, TypeScript; runner/e2e/mocks/UI/APM — as established in the repo.

# Project structure

- `app/` — Next.js root; `app/src/**` — code; `app/__tests__/e2e/**` — e2e.
- `app/tsconfig.json`: `paths: { "@/*": ["./src/*"] }` (`baseUrl` may be absent with TS ≥5 / `moduleResolution: bundler` — check the file, do not add it blindly).
- **Requirement:** `@/*` instead of relative imports that climb the tree.
- **Router mode:** detect from the repo before adding routes — App Router (`app/src/app/**`, `page.tsx`) vs Pages Router (`app/src/pages/**`, `_app.tsx`). Do **not** assume App Router; follow the mode already in use (`stack/next-app-router.md`, `stack/navigation-router.md`).
- **Deployment model:** read `output` in `next.config.*`. With `output: 'export'` the app is a static SPA — no server runtime, no API routes / middleware / SSR (`stack/next-static-export.md`).
- **Consumer context:** when `.ai/context/**` exists, read it for the repo's compressed architecture, domain glossary, and test-placement conventions before deriving them yourself.
- **Env access:** `NEXT_PUBLIC_*` in `.env*` is inlined at build and is read through the repo's config module (e.g. `@/config`); `next.config.*` `env` is optional and used only when the repo already does.
- **Server/client env:** Server Components may read server-only env; Client Components never read `process.env` — import a server-only module or pass the value down as a prop.

# Architectural layers

- UI `app/src/ui/**` · Store `app/src/store/**` · API `app/src/api/**` · HTTP `app/src/lib/clients/**` / `app/src/api/clients/**` · Types `app/src/types/**` · Mocks `app/src/mocks/**`.
- Boundaries, ports/adapters, UI→API — `architecture/architecture-boundaries.md`; `@/types` / `@/api` imports — `architecture/public-imports.md`.

# Agent work

- Architecture and imports — `architecture/architecture-boundaries.md`, `architecture/public-imports.md`; features — `architecture/feature-delivery-workflow.md` + skill `feature-delivery`.
- After edits: **invoke** `tooling-and-review/post-change-lint.md` (requestable, required after code edits); package manager: `tooling-and-review/package-manager.md`.
- Copy patterns from neighboring files in the target layer; do not use `any` (prefer `unknown` + narrowing).
- **Language:** resolve the dialogue language on every user message and reply in the user's **native language** (`tooling-and-review/language-policy.md`); development, reasoning, and artifacts stay **English**.

## Incorrect

```tsx
const apiUrl = process.env.NEXT_PUBLIC_API_URL
```

## Correct

```tsx
const apiUrl = publicConfig.apiUrl // from the repo config module
```
