# Navigation in UI components

Before links, programmatic navigation, or URL work in UI:

1. **`package.json`** of the app workspace — `next` vs `react-router-dom`.
2. **Neighboring imports** in the same feature (`next/navigation`, `next/link` vs `react-router-dom`).
3. **Project wrappers** (`@/ui/...` Link) — preferred over raw router API.
4. **No preset default:** detect router mode and deployment model first (`next-app-core.md`). App Router → `next/navigation` + `next/link` (`next-app-router.md`); Pages Router → `next/router` + `next/link`.

Full audit (route tree, hybrids, lockfile): **`navigation-router-stack.md`** — when editing `app/src/app/**`.
