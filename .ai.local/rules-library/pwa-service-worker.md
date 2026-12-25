globs: app/src/lib/pwa/**/*.ts,app/src/lib/pwa/**/*.tsx,app/public/**

## Body

# PWA / service worker (team conventions template)

When touching the service worker, manifest, or offline behaviour, acknowledge: `Using .ai.local: pwa-service-worker(, …)*`.

## Rules

- Service worker and web manifest are wired through the app root / document head via one init hook; do not register a second service worker or add a competing `<link rel="manifest">`.
- Service-worker scope and asset paths are derived from `basePath` / `assetPrefix` — a hardcoded `/` breaks scoped deployments.
- A dev-only `Service-Worker-Allowed` header (or equivalent) is a dev concern; do not assume it exists in production.
- Do not introduce `next-pwa`-style tooling unless the repo already uses it; follow the existing registration path.
- Offline/caching changes are behaviour changes: update the spec / e2e / QA case that covers offline flows.
