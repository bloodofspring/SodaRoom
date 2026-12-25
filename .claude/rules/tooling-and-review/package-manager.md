---
description: Before terminal commands, detect the repository package manager and use only that one
---

# Package manager (terminal)

Before **`npm install` / `yarn` / `pnpm` / `bun`** and **`… run …`**, detect the repository package manager and **use only that one**.

## How to detect

1. **`packageManager`** in `package.json` (root or `app/package.json`).
2. **Lockfile** nearby: `yarn.lock` → yarn; `pnpm-lock.yaml` → pnpm; `package-lock.json` → npm; `bun.lock(b)` → bun.
3. If ambiguous — where `node_modules` lives and which lockfile CI uses.

Working directory for scripts — **`app/`**. Examples: `yarn lint`, `pnpm run test`. Do not guess — check the files.
