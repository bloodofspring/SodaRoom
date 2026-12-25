# `.claude/rules` (preset next)

In Claude Code all `.md` files under `rules/` are **discovered recursively**. Bodies are **derived** from Cursor SoT; indexes are not a second SoT.

## SoT sync

| Principle | Detail |
|-----------|--------|
| **SoT** | `presets/cursor/next/rules/*.mdc` — edit here first |
| **Derive** | Claude topic `.md` = body + `paths:` (from Cursor `globs:` / requestable triggers) |
| **Drop** | Cursor-only keys (`alwaysApply`); keep short `description` |
| **Checklist** | change Cursor → update Claude twin **same PR** (**FAIL** if missing — all 11 installable stacks; see `preset-twin-sync` / build-verifier) |
| **Shared core** | `presets/_shared/core/**` — see `<!-- shared-core: … -->` markers; taxonomy in `_shared/README.md` |

## Loading strategy

- **Session start (no `paths:`):** 3–10 — `next-app-core`, `package-manager`, `code-quality`, `ai-local-overlay`
- **On-demand (`paths:` or via commands):** `post-change-lint` (**must after code edits**), `agent-team-intake`, `agent-team-orchestrator`, `code-review-mr`, `security-next`, architecture, imports, UI, tests, feature-delivery-workflow, `design-guidance`, `mcp-usage`, `interactive-questions`, `anti-sycophancy-discipline`, `react-next-anti-hallucination`, reference-features, next-app-router, react-a11y-coding, `technical-retro`, `mockup-review`, `ux-design`, `design-tokens-binding`, **preset-*** meta (paths on `packages/ai-rules/presets/**`)
- **Skills:** long workflows (`feature-delivery`, `spec-authoring`, `spec-discovery`, `code-review`, …)

### UI edit bundle (consolidated paths)

When editing `app/src/ui/**/*.tsx`, a **reduced** set loads:

| Rule | Purpose |
|------|------------|
| `ui-and-accessibility/react-ui.md` | Structure, styles, props |
| `architecture/architecture-boundaries-ui.md` | Slim UI layer boundaries |
| `ui-and-accessibility/react-a11y-coding.md` | A11y |
| `stack/navigation-router-ui.md` | Short navigation guide |

**Not loaded on a typical UI edit:** `architecture/architecture-boundaries.md` (api/store/types/lib), `architecture/layer-barrel-exports.md` (only `index.ts`), `stack/navigation-router.md` (only `app/src/app/**`). Colocated styles — in `react-ui.md` (not a separate stub).

## Cursor → Claude mapping

| Cursor `.mdc` (SoT) | Claude topic |
|---------------------|--------------|
| `next-app-core.mdc` | `stack/next-app-core.md` |
| `package-manager.mdc` | `tooling-and-review/package-manager.md` |
| `code-quality-and-refactoring.mdc` | `tooling-and-review/code-quality.md` |
| `interactive-questions.mdc` | `tooling-and-review/interactive-questions.md` |
| `ai-local-overlay.mdc` | `tooling-and-review/ai-local-overlay.md` |
| `anti-sycophancy-discipline.mdc` | `tooling-and-review/anti-sycophancy-discipline.md` |
| `anti-hallucination-contract.mdc` | `tooling-and-review/anti-hallucination-contract.md` |
| `react-next-anti-hallucination.mdc` | `anti-hallucination/react-next-anti-hallucination.md` |
| `design-guidance.mdc` | `tooling-and-review/design-guidance.md` |
| `mcp-usage.mdc` | `tooling-and-review/mcp-usage.md` |
| `next-app-router.mdc` | `stack/next-app-router.md` |
| `next-static-export.mdc` | `stack/next-static-export.md` |
| `arrow-functions.mdc` | `stack/arrow-functions.md` |
| `types-jsdoc.mdc` | `stack/types-jsdoc.md` |
| `no-type-assertion-as-import-export.mdc` | `stack/no-type-assertion.md` |
| `navigation-router-stack.mdc` | `stack/navigation-router.md` |
| `navigation-router-ui.mdc` | `stack/navigation-router-ui.md` |
| `architecture-boundaries.mdc` | `architecture/architecture-boundaries.md` |
| `architecture-boundaries-ui.mdc` | `architecture/architecture-boundaries-ui.md` |
| `feature-delivery-workflow.mdc` | `architecture/feature-delivery-workflow.md` |
| `reference-features.mdc` | `architecture/reference-features.md` |
| `product-specs.mdc` | `architecture/product-specs.md` |
| `product-specs-authoring.mdc` | `architecture/product-specs-authoring.md` | Generate/Bootstrap; requestable |
| `public-imports.mdc` | `architecture/public-imports.md` |
| `layer-barrel-exports.mdc` | `architecture/layer-barrel-exports.md` |
| `api-services.mdc` | `api-and-data/api-services.md` |
| `http-client.mdc` | `api-and-data/http-client.md` |
| `store-rtk.mdc` | `api-and-data/store-rtk.md` |
| `react-ui.mdc` | `ui-and-accessibility/react-ui.md` |
| `design-tokens-binding.mdc` | `ui-and-accessibility/design-tokens-binding.md` | Figma → repo token binding (typography/color/spacing/imagery); per-element parity + self-check |
| `component-catalog-gate.mdc` | `ui-and-accessibility/component-catalog-gate.md` | Storybook/catalog is the UI dev + visual-review surface; stories ship with the change |
| `forms-validation.mdc` | `ui-and-accessibility/forms-validation.md` | Forms via the repo form library + DS fields + shared validators |
| `react-a11y-coding.mdc` | `ui-and-accessibility/react-a11y-coding.md` |
| `no-props-spread.mdc` | `ui-and-accessibility/no-props-spread.md` |
| `css-property-order-stylelint.mdc` | `ui-and-accessibility/css-property-order.md` |
| `tests-unit.mdc` | `testing/tests-unit.md` |
| `tests-e2e-structure.mdc` | `testing/tests-e2e-structure.md` |
| `playwright-agents.mdc` | `testing/playwright-agents.md` |
| `post-change-lint.mdc` | `tooling-and-review/post-change-lint.md` |
| `code-review-mr.mdc` | `tooling-and-review/code-review-mr.md` |
| `security-next.mdc` | `tooling-and-review/security-next.md` |
| `agent-team-intake.mdc` | `tooling-and-review/agent-team-intake.md` |
| `language-policy.mdc` | `tooling-and-review/language-policy.md` |
| `agent-team-orchestrator.mdc` | `tooling-and-review/agent-team-orchestrator.md` |
| `technical-retro.mdc` | `tooling-and-review/technical-retro.md` |
| `mockup-review.mdc` | `tooling-and-review/mockup-review.md` |
| `ux-design.mdc` | `tooling-and-review/ux-design.md` |
| `preset-layering.mdc` | `tooling-and-review/preset-layering.md` |
| `preset-twin-sync.mdc` | `tooling-and-review/preset-twin-sync.md` |
| `preset-token-budget.mdc` | `tooling-and-review/preset-token-budget.md` |
| `preset-pr-checklist.mdc` | `tooling-and-review/preset-pr-checklist.md` |
| `preset-goals.mdc` | `tooling-and-review/preset-goals.md` |
| `preset-writing-style.mdc` | `tooling-and-review/preset-writing-style.md` |
| `preset-no-cross-stack-leakage.mdc` | `tooling-and-review/preset-no-cross-stack-leakage.md` |

## Core → stack mapping

| Shared core | Cursor adapter | Notes |
|-------------|----------------|-------|
| `quality/code-quality-and-refactoring.md` | `code-quality-and-refactoring.mdc` / `code-quality.md` | + Stack notes (ESLint/CSS) |
| `quality/interactive-questions.md` | `interactive-questions.mdc` / `interactive-questions.md` | requestable interactive question format |
| `quality/anti-sycophancy-discipline.md` | `anti-sycophancy-discipline.mdc` / `anti-sycophancy-discipline.md` | requestable full VERIFY/discipline set |
| `quality/design-guidance.md` | `design-guidance.mdc` / `design-guidance.md` | requestable smells/GoF |
| `quality/mcp-usage.md` | `mcp-usage.mdc` / `mcp-usage.md` | requestable Context7 + overlay MCP |
| `agent-team/agent-team-orchestrator.md` | `agent-team-orchestrator.mdc` | Roles in Stack notes |
| `agent-team/agent-team-intake.md` | `agent-team-intake.mdc` | thin alias |
| `architecture/feature-delivery-workflow.md` | `feature-delivery-workflow.mdc` | Next layer checklist in Stack notes |
| `architecture/reference-features.template.md` | `reference-features.mdc` | path table in Stack notes |
| `architecture/product-specs.md` | `product-specs.mdc` | INDEX discovery; Stack notes |
| `review/code-review-mr.md` | `code-review-mr.mdc` | Next checklist refs |
| `review/technical-retro.md` | `technical-retro.mdc` | thin alias |
| `review/mockup-review.md` | `mockup-review.mdc` | Stack notes breakpoints; on-demand |
| `review/ux-design.md` | `ux-design.mdc` | Stack notes form-factor; on-demand |
| `meta/preset-*.md` | `preset-*.mdc` | author globs only |
| `quality/self-review-and-context-hygiene.md` | — (agent-consumed; no dedicated rule) | consumed by the producer agent prompts (`task-analyst`, `feature-developer`, `build-verifier`, `debugger`, `code-reviewer`); requestable lineage |

## Folders

| Folder | About |
|-------|--------|
| `stack/` | Next core, router, conventions |
| `architecture/` | Boundaries, feature-delivery, reference-features, imports |
| `api-and-data/` | HTTP, services, store |
| `anti-hallucination/` | Next/React/RTK phantom-import banlists |
| `testing/` | Unit, e2e, Playwright |
| `ui-and-accessibility/` | React UI, a11y, props |
| `tooling-and-review/` | Quality, review, lint, agent-team, retro, **preset meta** |

**Collisions:** type and API imports — **`architecture/public-imports.md`**.

## Metrics policy mapping

| Shared core | Runtime integration | Loading |
|-------------|---------------------|---------|
| `agent-team/agent-task-metrics.md` | `agent-team-orchestrator` + `hooks/chain-team-phases.sh` | requestable/on-demand; never session-start |
