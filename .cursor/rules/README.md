# `.cursor/rules` (preset next)

`.mdc` is a Cursor rule: YAML frontmatter (`description`, `globs`, `alwaysApply`) plus markdown. Plain `.md` in this folder is documentation only.

## Starting a new task

- **Agent team:** `/task <description>` → router → roles; after a human gate `/task-continue <slug>`. See `agent-team-orchestrator.mdc` and `.ai.local/team/README.md`.
- **Layer checklist (developer):** `feature-delivery-workflow.mdc`.

### Loading strategy

- **`alwaysApply: true`** (Cursor) / **without `paths:`** (Claude) — base invariants (Cursor/Claude 3–10):
  - Cursor: `next-app-core`, `package-manager`, `code-quality-and-refactoring`, `ai-local-overlay`
  - Claude: `next-app-core`, `package-manager`, `code-quality` (`code-quality-and-refactoring`), `ai-local-overlay`
- **On-demand / requestable** — `post-change-lint` (**required after code edits**, not always-on), `agent-team-intake` (via orchestrator/commands), `agent-team-orchestrator`, architecture, imports, UI, tests, feature-delivery-workflow, `design-guidance`, `mcp-usage`, `anti-sycophancy-discipline`, `interactive-questions`, `anti-hallucination-contract`, `react-next-anti-hallucination`, reference-features, product-specs, product-specs-authoring, next-app-router, next-static-export, `security-next`, react-a11y-coding, component-catalog-gate, forms-validation, `technical-retro`, `mockup-review`, `ux-design`, `design-tokens-binding`
- **Preset author meta** (globs `packages/ai-rules/presets/**`, never alwaysApply): `preset-goals`, `preset-writing-style`, `preset-layering`, `preset-twin-sync`, `preset-token-budget`, `preset-pr-checklist`, `preset-no-cross-stack-leakage`
- **Skills** — long procedures (`feature-delivery`, `spec-authoring`, `spec-discovery`, `code-review`, …)

### Shared core → stack mapping

SoT prose: `packages/ai-rules/presets/_shared/core/**` (see `_shared/README.md`). Adapters carry `<!-- shared-core: … -->`.

| Shared core | This stack adapter | Delta |
|-------------|--------------------|-------|
| `quality/code-quality-and-refactoring.md` | `code-quality-and-refactoring.mdc` | Stack notes: ESLint/stylelint, CSS tokens |
| `quality/interactive-questions.md` | `interactive-questions.mdc` | requestable interactive question format |
| `quality/anti-sycophancy-discipline.md` | `anti-sycophancy-discipline.mdc` | requestable full VERIFY/discipline set; no source globs |
| `quality/anti-hallucination-contract.md` | `anti-hallucination-contract.mdc` | requestable contract; no globs |
| `quality/design-guidance.md` | `design-guidance.mdc` | requestable smells/GoF; no source globs |
| `quality/mcp-usage.md` | `mcp-usage.mdc` | requestable Context7 + overlay MCP |
| `agent-team/agent-team-orchestrator.md` | `agent-team-orchestrator.mdc` | Roles (Playwright trio); preset PR pointer |
| `agent-team/agent-team-intake.md` | `agent-team-intake.mdc` | thin |
| `agent-team/language-policy.md` | `language-policy.mdc` | native dialogue; English dev/artifacts |
| `architecture/feature-delivery-workflow.md` | `feature-delivery-workflow.mdc` | Next layer checklist |
| `architecture/reference-features.template.md` | `reference-features.mdc` | requestable path table; no source globs |
| `architecture/product-specs.md` | `product-specs.mdc` | INDEX discovery; Stack notes field semantics |
| `architecture/product-specs-authoring.md` | `product-specs-authoring.mdc` | Generate/Bootstrap contract; requestable |
| `review/code-review-mr.md` | `code-review-mr.mdc` | Next checklist refs |
| `review/technical-retro.md` | `technical-retro.mdc` | thin alias |
| `review/mockup-review.md` | `mockup-review.mdc` | Stack notes breakpoints; requestable |
| `review/ux-design.md` | `ux-design.mdc` | Stack notes form-factor; requestable |
| `meta/preset-*.md` | `preset-*.mdc` | author-only globs |
| `testing/testing-principles.md` | `tests-unit.mdc` | Stack notes: `@testing-library/react`, `userEvent`, DOM matchers, `app/eslint.config.mjs` `jest/valid-title`, `app/src/mocks/**`, `app/src/lib/clients/**` |
| `testing/testing-principles.md` | `tests-e2e-structure.mdc` | Stack notes: Playwright, `*.cases.md`, `_shared` folder, `{parent}__{element}` data-testid, `PREFIX-XXX` |
| `quality/self-review-and-context-hygiene.md` | — (agent-consumed; no dedicated rule) | consumed by the producer agent prompts (`task-analyst`, `feature-developer`, `build-verifier`, `debugger`, `code-reviewer`); requestable lineage |

Claude twins + Cursor→Claude map: `presets/claude/next/rules/README.md`.

### UI edit bundle (consolidated globs)

When editing `app/src/ui/**/*.tsx`, a **reduced** set loads (not all of `app/src/**`):

| Rule | Globs | Purpose |
|------|-------|---------|
| `react-ui.mdc` | `app/src/ui/**` | Structure, styles, props |
| `architecture-boundaries-ui.mdc` | `app/src/ui/**` | Slim UI layer boundaries |
| `react-a11y-coding.mdc` | `app/src/ui/**` | A11y |
| `navigation-router-ui.mdc` | `app/src/ui/**/*.tsx` | Brief navigation guide |
| `no-props-spread.mdc` | `app/src/**/*.tsx` | Explicit props |
| `design-tokens-binding.mdc` | `app/src/ui/**/*.{ts,tsx,css}`, `app/src/styles/**` | Figma → repo token binding (typography/color/spacing/imagery); no raw values where a token exists |
| `component-catalog-gate.mdc` | `app/src/ui/**`, `storybook/**` | Stories ship with the UI; catalog tests green |
| `forms-validation.mdc` | `app/src/**/*Form*.tsx`, `app/src/**/*Modal*.tsx` | Repo form library + DS fields + shared validators |
| `next-static-export.mdc` | `app/src/pages/**`, `app/next.config.*` | No server runtime; what to use instead |

`security-next` attaches only when its globs match (auth, session, env, middleware, action files), not on a typical UI page. `react-next-anti-hallucination` attaches on `app/**/*.{ts,tsx}`; App Router / RSC rows live in `next-app-router`, which attaches only on `app/src/app/**`.

**Not loaded on typical UI edit:** `architecture-boundaries` (api/store/types/lib), `layer-barrel-exports` (only `index.ts`), `navigation-router-stack` (only `app/src/app/**`), `security-next` (auth, session, env, middleware, action), `arrow-functions` (ESLint; requestable), `design-guidance`, `anti-sycophancy-discipline`, `reference-features` (requestable — no source globs). Colocated styles — in `react-ui.mdc` (deprecated stub `no-cross-component-styles-import` removed). Token binding — `design-tokens-binding.mdc`, not restated in `react-ui.mdc`.

`css-property-order-stylelint.mdc` — on `styles.ts` / `.css`: property order and declaration hygiene (no initial or no-op value, integer `px`). The same checks are named from `react-ui.mdc`.

### Reference features

Fill **`reference-features.mdc`** (TBD → real paths) after `init` in the target repo.

### Key rules catalog

| File | Purpose |
|------|---------|
| `reference-features.mdc` | Reference paths UI/store/API/types/tests |
| `next-app-router.mdc` | App Router, RSC, loading/error, focused anti-hallucination banlist |
| `react-next-anti-hallucination.mdc` | Requestable Next/React/RTK phantom-import banlist (≥15 ❌/✅ rows) |
| `security-next.mdc` | Secrets, auth, XSS, Server Actions (coding-time) |
| `react-a11y-coding.mdc` | A11y when writing UI |
| `feature-delivery-workflow.mdc` | End-to-end checklist (on-demand, not always-on) |
| `agent-team-intake.mdc` | `/task` hint on work requests (on-demand, via orchestrator) |
| `package-manager.mdc` | Before `install` / `run` in terminal, detect repo package manager (lockfile, `packageManager`) and use only that |
| `agent-team-orchestrator.mdc` | `/task`, router, `pipeline.json`, build-verifier, parallel steps |
| `preset-pr-checklist.mdc` (+ sibling `preset-*`) | Preset author PR checklist (twin, budget, leakage) |
| `next-app-core.mdc` | Stack, layers, directory map (alwaysApply) |
| `post-change-lint.mdc` | ESLint + Stylelint after code changes (**requestable**, required after code edits) |
| `architecture-boundaries-ui.mdc` | Slim UI boundaries when editing components |
| `architecture-boundaries.mdc` | Full UI / store / API map (api, store, types, lib) |
| `navigation-router-ui.mdc` | Navigation in UI components (slim) |
| `navigation-router-stack.mdc` | Full stack navigation audit (App Router / SPA) |
| `http-client.mdc` | Single HTTP stack, contracts from `@/types`, no scattered low-level API |
| `api-services.mdc` | Services, mappers, calls via application API clients |
| `store-rtk.mdc` | Redux Toolkit, thunks, error/response typing as in repo code |
| `public-imports.mdc` | Imports `@/types`, `@/types/enums`, `@/api` (outside `app/src/api/**`) |
| `layer-barrel-exports.mdc` | Two-level barrels for layers with public API (`@/api`, `@/types`, `@/core`, …) |
| `types-jsdoc.mdc` | JSDoc for types in `app/src/types` (locale text per project, `[computed]`, no `@param`/`@returns`) |
| `no-type-assertion-as-import-export.mdc` | Limit `as`, including `instanceof` for transport errors in `catch` |
| `code-review-mr.mdc` | MR review checklist + output contract (`path:line`, severity, verdict) |
| `tests-unit.mdc` | Unit tests and HTTP client behavior tests |
| `playwright-agents.mdc`, `tests-e2e-structure.mdc` | E2E |
| `react-ui.mdc` | React/Next UI: component structure, adjacent `ComponentName.data.ts` / `.utils.ts`, styles, props |
| `design-tokens-binding.mdc` | Figma → repo token binding (typography/color/spacing/imagery); per-element parity + self-check discipline; referenced by `feature-developer` and `code-reviewer` |

**Wording collisions:** type and API imports — source of truth **`public-imports.mdc`**; duplicates ESLint `no-restricted-imports` in `app/eslint.config.mjs`.

Tasks involving **network, HTTP library replacement, new endpoints**: rely on **`http-client.mdc`** + **`api-services.mdc`** + **`store-rtk.mdc`**.

## Metrics policy mapping

| Shared core | Runtime integration | Loading |
|-------------|---------------------|---------|
| `agent-team/agent-task-metrics.md` | `agent-team-orchestrator` + `hooks/chain-team-phases.sh` | requestable/on-demand; never session-start |
