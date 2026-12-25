glob: always

## Body

# Storybook must not resolve packages from app/node_modules

When this rule applies, acknowledge: `Using .ai.local: storybook-no-app-node-modules`.

## Rule

When Storybook lives in its own package (`storybook/package.json`, `storybook/yarn.lock`, `storybook/node_modules`), it **must not** load npm dependencies from the app's `node_modules`.

Categorical. Missing a design-system package, "versions match `app/`", ESLint plugin lookup, a Vite alias, or a Docker `COPY` of `app/node_modules` do not waive it. Do not cite an existing violation as a pattern to copy.

## Forbidden

Any mechanism that makes Storybook (dev, build, test, lint, typecheck, Docker) import an installed package from `app/node_modules`:

- Vite/webpack `resolve.alias`, `resolve.modules`, `optimizeDeps`, `dedupe`, or a plugin `resolveId` aimed at `app/node_modules` / `../app/node_modules`.
- `paths` in any `storybook/**/tsconfig*.json` that point at `../app/node_modules/**`.
- `NODE_PATH`, yarn/npm/pnpm link, workspace hoisting, or a symlink from `storybook/node_modules` into `app/node_modules`.
- Docker `COPY`, volume, or bind-mount of `app/node_modules` into a Storybook stage or image.
- ESLint, Stylelint, Vitest, or another Storybook tool resolving plugins or packages from `app/node_modules`.

## Allowed

Application **source and static files**, not installed packages:

- `@/` → `app/src/**`
- `app/next.config.ts`, `app/environment.d.ts`, `app/public/**`, `app/src/assets/**`

`server.fs.allow` may include `app/` so Vite can read that source. It must not be used to import from `app/node_modules`.

## If a package is missing

Add it to `storybook/package.json`, install it into `storybook/node_modules`, and align the version with `app/package.json`. Do not alias it into `app/node_modules`.

## Known violations — do not extend

Existing aliases, `paths`, and Docker `COPY` sites that resolve through `app/node_modules` today are violations, not a pattern. A change that edits one of those sites removes that `app/node_modules` binding in the same change.
