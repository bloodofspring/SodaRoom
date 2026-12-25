---
name: react-performance
description: "Next.js React performance checklist for implementers — bundle, RSC/client boundaries, memoization discipline, data-fetch waterfalls, Core Web Vitals. Use while coding a next feature; not a substitute for the performance-auditor agent when the user asks for an audit report."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.

# React performance (next)

On-demand checklist for **implementers** shipping Next.js UI. For a formal diff audit report, use the **`performance-auditor`** agent instead — this skill does not replace it.

## Bundle

- Prefer route-level and component-level code splitting for heavy UI (charts, editors).
- Avoid importing large libraries into shared layouts; keep client entry points small.
- Check that barrel files do not re-export heavy modules into every consumer.

## RSC / client boundaries

- Detect router mode and deployment model first (`next-app-core`). Server Components apply only with App Router and a server runtime (not `output: 'export'`); there, add `"use client"` only when hooks, browser APIs, or interactivity require it.
- Keep client leaves small; pass serializable props from server parents.
- Do not pull server-only modules (secrets, Node APIs) into client components.

## Memoization discipline

- Do **not** add `useMemo` / `useCallback` by default — follow the repo’s React Compiler / team guidance.
- Memoize when profiling shows unstable props causing expensive subtree re-renders, or when an existing pattern already does.
- Prefer fixing state placement and list keys over blanket memo wrappers.

## Data-fetch waterfalls

- Avoid sequential awaits that could be parallel (`Promise.all`) when independent.
- Lift shared fetches to a layout/parent when multiple children need the same data.
- Prefer store/thunk or server fetch patterns already used in the feature’s reference slice — do not invent a second data layer.

## Core Web Vitals (quick)

| Metric | Implementer checks |
|--------|--------------------|
| LCP | Hero/media not blocked by unnecessary client JS; sensible image sizing |
| INP | Click handlers lean; avoid long sync work on the main thread |
| CLS | Reserve space for images/skeleton; stable fonts |

## Handoff

If the user asks for a **performance audit report** of a diff/deliverable, route to **`performance-auditor`** (readonly `perf-report.md`), not this skill alone.
