---
description: Navigation in UI components — short guide (full stack audit — stack/navigation-router.md)
paths:
  - app/src/ui/**/*.tsx
---

# Navigation in UI components

Before links, programmatic navigation, or URL work in UI:

1. **`package.json`** of the app workspace — `next` vs `react-router-dom`.
2. **Neighboring imports** in the same feature (`next/navigation`, `next/link` vs `react-router-dom`).
3. **Project wrappers** (`@/ui/...` Link) — preferred over raw router API.
4. **No preset default:** detect router mode and deployment model first (`stack/next-app-core.md`). App Router → `next/navigation` + `next/link` (`stack/next-app-router.md`); Pages Router → `next/router` + `next/link`.

Full audit (route tree, hybrids, lockfile): **`stack/navigation-router.md`** — when editing `app/src/app/**`.
