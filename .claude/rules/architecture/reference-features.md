---
description: Repository reference features — copy structure when implementing new tasks. Fill paths after init in the target repo.
paths: []
---

<!-- shared-core: architecture/reference-features.template.md -->

# Reference features

Before implementing, find a feature of the same type and **mirror its structure**; do not invent a new file organization.

## Reference table

Replace placeholders with **real** paths after `ai-rules init` / team agreement:

| Layer | Reference | What to copy |
|-------|-----------|--------------|
| UI / Presentation | **TBD** | components, styles/data helpers, barrel |
| State / ViewModel | **TBD** | slice/VM, selectors, types |
| API / Data | **TBD** | service/repo, mappers, barrel |
| Domain / Types | **TBD** | domain types, public export |
| Unit tests | **TBD** | `*.spec` / XCTest naming |
| E2E / UI tests | **TBD** | cases/plans, page objects / accessibility IDs |

## How to use

1. Identify affected layers from `decomposition.md` or the task.
2. Open the reference from the table (after paths are filled).
3. Mirror naming, file order, import patterns, and tests.
4. If there is no reference — pick the **closest** existing feature of the same layer and record the choice in the handoff.

## Living conventions

After init the team maintains **local** gotchas, patterns, and decisions in a consumer-owned store (not in shared core and not only in root `AGENTS.md`):

| Section | What to record |
|---------|----------------|
| Gotchas | Recurring traps, fragile spots, “do not do X in this repo” |
| Patterns | Local patterns beyond the reference table |
| Decisions | Short ADR links / product decisions that affect code |

Path pointer and stack tables — in the preset adapter (`.ai.local/conventions.md`). The file is **not** always-on.

## Related rules

- `code-quality-and-refactoring` — repeat patterns, no deep-import.
- `feature-delivery-workflow` — layer order.
- skill `feature-delivery` — end-to-end scenario.

> Concrete path tables, globs, and dogfood checklists live in the stack adapter **Stack notes**.

## Stack notes

Before implementing, find a feature of the same type and **mirror its structure**; do not invent a new file organization.

The preset source tree and the contribution guide are not installed in a consumer repo; copy patterns from your own codebase.

## Reference table

Replace **TBD** with real paths after team agreement (or on `ai-rules init` in the target repo):

| Layer | Reference | What to copy |
|-------|-----------|--------------|
| UI page | **TBD** `app/src/ui/pages/<Example>/` | `components/`, `*.data.ts`, `styles.ts`, barrel |
| Store slice | **TBD** `app/src/store/slices/<example>/` | slice, thunks, selectors, types |
| API service | **TBD** `app/src/api/services/<example>/` | service, mappers, barrel |
| Types module | **TBD** `app/src/types/<example>/` | domain types, JSDoc, barrel export |
| Unit tests | **TBD** mirrored under `app/__tests__/unit/<rel>` | `*.spec.ts`, describe/it naming |
| E2E area | **TBD** `app/__tests__/e2e/<Area>/` | `*.cases.md`, page objects, `_shared/` |
| Scaffold | **TBD** `app/src/boilerplate/**` | new-component skeleton (copy, then rename) |
| Global singletons | **TBD** `app/src/ui/components/_singletons/**` | app-root-mounted containers (modals, sync, flags) |
| Layout / guard | **TBD** `app/src/ui/layouts/**`, `app/src/ui/guards/**` | route wrapping (auth, chrome) |
| Cross-feature hooks | **TBD** `app/src/core/**` | reusable feature hooks used across pages |
| Internal slices | **TBD** `app/src/store/slices/_complexSlices/**`, `_utilsSlices/**` | cross-slice orchestration / pure helpers — **no** direct slice→slice imports |

## How to use

1. Identify affected layers from `decomposition.md` or the task.
2. Open the reference from the table (after paths are filled).
3. Mirror naming, file order, import patterns, and tests.
4. If there is no reference — pick the **closest** existing feature of the same layer and record the choice in the handoff.

## Living conventions

Post-init gotchas / patterns / decisions: **`.ai.local/conventions.md`** (shared across tools; `.ai.local/team/**` is pipeline artifacts, not rules). Consumer-owned; not always-on. See root `AGENTS.md` § Living conventions.

## Related rules

- `tooling-and-review/code-quality.md` — repeat patterns, no deep-import.
- `architecture/feature-delivery-workflow.md` — layer order.
- skill `feature-delivery` — end-to-end scenario.
