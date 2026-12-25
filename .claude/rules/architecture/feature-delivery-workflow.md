---
description: End-to-end checklist for a new feature and the “layer → Cursor rule” matrix. Use when implementing features via feature-developer or feature-delivery skill.
paths: []
---

<!-- shared-core: architecture/feature-delivery-workflow.md -->

# Feature delivery (end-to-end order)

Typical feature with data and UI. Concrete directories and rule stems — in the adapter **Stack notes**.

## Checklist (abstract order)

1. **Domain / types** — Domain/types-layer entities and contracts; layer public API.
2. **Transport / DTO** — DTOs and mappers Domain ↔ transport (must not leak into UI).
3. **Services / Data** — repository / API-service implementations via the stack’s public clients.
4. **State** — store / ViewModel / use cases; no direct HTTP and no DTOs in UI.
5. **UI** — thin views/components; data via state; design system. If the prompt or `brief.md` contains a `figma.com` URL, **mockup review must complete** (or the user must continue past FAIL/`BLOCKED_MCP` via `/task-continue`) **before UI work**. When required-signal and **no** `figma.com`, **`ux-design.md` must exist** (not `INCOMPLETE`) before UI work — else blocked, hand back to analyst. Non-UI tasks no-op these gates. When a mockup contract exists for the WP, the UI step consumes it (per-node spec = the binding baseline) and a post-implementation verification gate runs against it (scope per `mockup-review` § Post-implementation gate) — screenshot / value / state / structural-parity diff plus a freeze re-check; unmapped implemented components are findings, not silent additions.
6. **Tests** — unit for mappers / non-trivial logic; e2e/UI per stack convention.
7. **Completion** — stack post-change gate (lint/build) + package/toolchain rules. When the current WP spans **more than one** layer or module, `implementation.md` includes a **Code Map** (3–8 annotated repo-relative paths) and **Suggested Review Order** (`concern | path:line | ≤15 word note`). Omit both for a single-file or single-layer WP.

## Iterative refinement loop

Every stage runs the named loop **draft → evaluate against named criteria → refine**:

- **Draft** the artifact (or work package) for the stage.
- **Evaluate** it against the stage's "done when" / exit criteria with the **named oracle** — a structural gate, a reviewer parity check, a test suite, or a human approval.
- **Refine** and re-evaluate until the oracle passes or the human re-scopes; loop back to the owning task, never forward past a failed oracle.

**Exit criteria:** a layer or stage is complete only when its named criteria hold (mapper tests green, parity check passes, gate output clean). Do not advance to the next checklist step while the current step's oracle fails; a repeatedly failing oracle triggers **plan revision**.

## Data flow (orientation)

```mermaid
flowchart LR
  DTO[DTO] --> Mappers[Mappers]
  Mappers --> Domain[Domain]
  Domain --> Service[Service / Repo]
  Service --> State[Store / VM]
  State --> UI[UI]
```

## Partial scenarios

| Task | Minimum |
|------|---------|
| API / model only | Domain + DTO + mapper + service/repo; unit for mapper |
| State only | Protocols/services; no HTTP in UI |
| UI only | Existing state; no DTOs |
| Tests only | Specs per convention; do not change production without need |

## Anti-patterns (shared)

- DTO / transport types in UI or presentation state.
- Low-level HTTP / concrete client from UI bypassing the service.
- Deep-import of another module/feature’s internal files.
- Breaking layer boundaries for brevity.
- **Ubiquitous language:** Domain/type names and boundaries reflect the feature’s subject domain — do not mix transport/framework terms into the domain without need; presentation must not dictate the model vocabulary.
- When assessing structure, smells, or pattern choice — load requestable **`design-guidance`** (not always-on); do not copy the catalog into the feature checklist.
- Do not mutate pipeline `status.json` / `metrics.json`; the orchestration hook is the single writer. Skills upsert the owned terminal receipt in `artifact-manifest.json`.

## Zone → rules matrix

Filled in the stack adapter: concrete globs/paths and `.mdc` / topic `.md` names.

## Stack notes

When the prompt or `brief.md` contains a `figma.com` URL, **mockup review** (`mockup-reviewer` / skill `mockup-review`) must complete — or the user must continue past FAIL/`BLOCKED_MCP` via `/task-continue` — **before UI implementation**. Non-UI tasks no-op this gate. When required-signal and **no** `figma.com`, **`ux-design.md`** (on the analysis manifest entry) must exist and not be `INCOMPLETE` before UI work — else **blocked**, hand back to `task-analyst`. Parallel to the mockup gate.

**UI-scope gate (no Figma).** When the scope touches `app/src/ui/**` or the component-catalog root on `feature` / `refactor`, a terminal `mockup-review.md` is required **even without** a `figma.com` URL — reviewed against the AC / `ux-design.md`. Where the repo ships a component catalog, stories ship with the UI and `build-verifier` runs the catalog suite green (`component-catalog-gate`).

**Consumer context.** When `.ai/context/**` exists, read it before deriving architecture, domain vocabulary, or test placement.

## Style discovery (mandatory)

Before writing a new file in a layer, open **1–2 analog files** in the same layer and mirror: export shape, name prefixes (`T` / `I` where the repo uses them), file suffixes (`.apiMethods.ts`, `.endpoints.ts`, `.data.ts`, `.hooks.ts`, `styles.ts`), mapper / selector / thunk naming, and barrel shape. Record the analogs in the handoff. Where this preset's examples differ from the repo, **the repo wins**.

## Figma node-link — child→component decomposition (mandatory pre-implementation)

When the prompt or `brief.md` contains a Figma URL with a node id (`?node-id=…`), `mockup-reviewer` must walk the node subtree via Figma MCP and emit **two sections** in `mockup-review.md`:

- `## Design contract` — Figma variables, text styles, components/assets used by the subtree, with the repo mapping (`@sds/tokens-colors` / `@sds/brand-colors` / `@sds/tokens-typography` / `@sds/tokens` / DS components / the project image primitive with Figma-derived `src/width/height`). This is the binding table the developer uses for typography, color, spacing, and imagery.
- `## Node decomposition` — the child→component map (with a `Bindings` column for the Figma design bindings).

`feature-developer` must **not** start UI implementation until both sections are present, and must load requestable `ui-and-accessibility/design-tokens-binding.md` to bind every value to a Figma variable / text style / repo token (raw `#…` / `px` are a finding). The full procedure and verdict rule live in the `mockup-reviewer` agent prompt and the `mockup-review` Stack notes.

## UI work with a Figma reference

- **Implementation:** bind every value per `design-tokens-binding`; before the implementation receipt, run skill `figma-fidelity` as a self-check against `.ai.local/team/tasks/<slug>/figma-contract.json` and record it in `implementation.md`.
- **Review:** `code-reviewer` runs the same skill as the parity gate (`## Figma parity (UI)` in `review.md`); Storybook visual baselines are not a substitute. Missing or `unable_to_compare` parity → `REQUEST_CHANGES`.

Typical feature with backend data and shared state. Layer details — `architecture/architecture-boundaries.md`, `stack/next-app-core.md`.

## Checklist (work order)

1. **Domain types** — `app/src/types/**`, export via barrel (`architecture/public-imports.md`, **`architecture/layer-barrel-exports.md`**); JSDoc — `stack/types-jsdoc.md`.
2. **API contract** — DTOs where the repo uses them; domain types in `@/types`.
3. **Mappers** — DTO → domain in `*responseMappers.ts` (`api-and-data/api-services.md`).
4. **Services** — clients `app/src/api/clients/**`, barrel `@/api` (`api-and-data/api-services.md`, `api-and-data/http-client.md`, **`architecture/layer-barrel-exports.md`**). No `fetch` from UI/store.
5. **State** — `createSlice` / `createAsyncThunk` (`api-and-data/store-rtk.md`); thunk → services from `@/api`.
6. **UI** — types from `@/types`, no DTOs (`ui-and-accessibility/react-ui.md`, `architecture/architecture-boundaries-ui.md`, `ui-and-accessibility/no-props-spread.md`).
7. **Mocks** — per repo layout; register in `app/src/mocks/handlers.ts` (see below).
8. **Tests** — unit for mappers (`testing/tests-unit.md`); e2e from `*.cases.md` (`testing/tests-e2e-structure.md`, `testing/playwright-agents.md`).
9. **Completion** — **`tooling-and-review/post-change-lint.md`**: `lint:js` + `lint:css` + `type-check`; package manager — `tooling-and-review/package-manager.md`. When the current WP spans **more than one** layer or module, `implementation.md` includes a **Code Map** (3–8 annotated paths) and **Suggested Review Order** (`concern | path:line | ≤15 word note`). Omit both for a single-file or single-layer WP.

## Data flow (orientation)

```mermaid
flowchart LR
  subgraph transport [Transport]
    HttpClient[HttpClient]
  end
  DTO[DTO] --> Mappers[Mappers]
  Mappers --> Domain[Domain types]
  Domain --> Service[API service]
  Service --> HttpClient
  Service --> Thunk[Thunk]
  Thunk --> Store[Store]
  Store --> UI[UI]
```

## Registration by layer

1. **Types** — `app/src/types/**`; domain model is the source of truth for UI and store.
2. **API** — `app/src/api/services/<ServiceRoot>/<Segment>/`; public exports (incl. **path constants** for mocks) → **`app/src/api/index.ts`**.
3. **Mocks (MSW)** — `app/src/mocks/data/<feature>/`; handlers in **`app/src/mocks/handlers.ts`**. Paths from `@/api`; do not duplicate URL strings. Check browser worker and Node `setupServer` if both are used.
4. **Store** — `app/src/store/slices/<FeatureName>/`; reducer in **`app/src/store/reducers.ts`**. Middleware → `app/src/store/middleware/**`, register in **`app/src/store/index.ts`**.
5. **UI** — `app/src/ui/pages/<FeatureName>Page/**` and/or `components/**`; data via store/hooks.
6. **Unit** — `*.spec.ts(x)`; mappers and non-trivial logic are required.
7. **E2E** — `app/__tests__/e2e/<Area>/<plan>.cases.md` + `*.spec.ts`.

## Partial scenarios

| Task | Minimum actions |
|------|-----------------|
| API + types only | Types, service, mappers, `@/api` barrel; unit for mapper. |
| Mocks only | Path in `@/api`; handlers + `mocks/handlers.ts`. |
| Store only | Thunk via `@/api`; slice + `reducers.ts`. |
| UI only | Store state; no HTTP/DTO. |
| E2E only | `*.cases.md` + spec; page object. |

## Anti-patterns

- DTO in UI or untyped store.
- HTTP client from a component/thunk bypassing the service.
- Deep-import `@/api/services/**` from UI/store.
- `{...props}` into components — `ui-and-accessibility/no-props-spread.md`.
- **Ubiquitous language:** Domain/type names reflect the feature’s subject domain — do not mix transport/framework terms into the domain without need.
- Load `design-guidance` (rule stem) when assessing structure, smells, or pattern fit.
- Do not mutate pipeline `status.json` / `metrics.json`; the orchestration hook is the single writer. Skills upsert the owned terminal receipt in `artifact-manifest.json`.

## Matrix: zone → rules

| Zone | Rules |
|------|-------|
| `app/src/api/clients/**`, `app/src/lib/clients/**` | `api-and-data/http-client.md`, `testing/tests-unit.md` (behavior) |
| `app/src/api/services/**` | `api-and-data/api-services.md`, `architecture/layer-barrel-exports.md`, `api-and-data/http-client.md` |
| `app/src/store/**` | `api-and-data/store-rtk.md`, `architecture/architecture-boundaries.md`, `architecture/public-imports.md` |
| `app/src/ui/**` | `ui-and-accessibility/react-ui.md`, `ui-and-accessibility/no-props-spread.md`, `architecture/public-imports.md` |
| `app/src/types/**` | `architecture/public-imports.md`, `stack/types-jsdoc.md`, `architecture/layer-barrel-exports.md` |
| `app/__tests__/e2e/**` | `testing/tests-e2e-structure.md`, `testing/playwright-agents.md` |

When adding or extending a feature, **walk the checklist** and the rules from the table for affected zones.

## Iterative refinement loop

Every stage runs the named loop **draft → evaluate against named criteria → refine** with a named oracle (structural gate, reviewer parity check, test suite, or human approval). **Exit criteria:** a layer or stage is complete only when its named criteria hold; do not advance past a failing oracle. A repeatedly failing oracle triggers **plan revision**.

## Related

- Product behavior discovery: requestable **`product-specs`** (`docs/specs/INDEX.md`) — do not paste the discovery algorithm here.
