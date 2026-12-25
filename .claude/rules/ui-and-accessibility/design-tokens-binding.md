---
description: Bind UI to Figma design tokens — typography, color, spacing, imagery. No raw design values when a token exists.
paths:
  - app/src/ui/**/*.ts
  - app/src/ui/**/*.tsx
  - app/src/ui/**/*.css
  - app/src/styles/**/*.css
  - app/src/styles/**/*.ts
  - app/src/styles/**/*.tsx
impact: HIGH
---

# Design-token binding (Figma → repo)

The implementation must mirror the Figma mockup token-for-token. Raw design values where a token exists are a finding. This rule is the web-stack discipline; the reporter (`mockup-reviewer`) emits the bindings, the implementer (`feature-developer`) binds, the reviewer (`code-reviewer`) blocks on unbound raw values.

## QA baseline

The **binding baseline** is the frozen contract `.ai.local/team/tasks/<slug>/figma-contract.json` (its `nodes[].variables` / `variables{}`) and its `mockup-review.md` projection `## Per-node spec` — **not** a Storybook vis-baseline and not memory. Bind the implementation to the contract; the same contract is the expected side of the post-implementation value diff. If the contract is missing on a UI WP with a Figma reference, bind from the `## Design contract` projection and record the gap — never invent values.

## Typography

- Bind to the Figma **text style** used by the node — extract via Figma MCP `get_design_context` / `get_variable_defs` and the node metadata. Do not invent `font-size: 14px; line-height: 20px;` when a Figma text style exists.
- Repo mapping when the repo ships this stack's DS: font family, size, line-height, weight, letter-spacing → `@sds/tokens-typography`; otherwise the project token module. In Linaria / styled: `font: var(--font-body-m, …)` / equivalent token.
- Prefer a typography variant / DS text component that already binds the token (e.g. `Text variant="body-m"`) over a styled wrapper with raw values.

## Color

- Bind to the Figma **fill / stroke variable** (`get_variable_defs`). Do not write raw `#…` or `rgb(…)`.
- Repo mapping when present: `@sds/tokens-colors`, `@sds/brand-colors`, else the project token module (`color: var(--text-primary, …)`).
- A raw value is allowed only with an inline `// token-pending: <Figma-variable-name>` comment and a follow-up to bind it. The reviewer treats unbound raw values as a finding.

## Spacing / radius / shadow

- Bind to Figma **spacing / radius / effect variables** or the repo spacing scale. Do not write raw `padding: 16px; gap: 12px;` if a token exists.
- Repo mapping when present: spacing tokens from `@sds/tokens`, else the project scale; Linaria `css\`…\`` uses `var(--space-…, …)`.
- **Auto-layout intent:** respect Figma auto-layout (direction, gap, padding, alignment). Switching to absolute positioning for a region that is the only responsive evidence is a finding. `display: flex` with the same gap/padding is the safe mirror; do not reflow to a different layout without a reason in the brief.

## Imagery & icons

- **Images:** use the Figma asset source from `get_design_context` / the node’s image fill. Repo: **the project’s image primitive** — check the nearest component in the same layer (often a plain `<img>` or a DS image component; `next/image` only where the config keeps the optimizer enabled). Derive `src`, `width`, `height` from Figma. Do not use a placeholder, do not invent a URL, do not change aspect ratio.
- **Icons:** use the `@sds/icon` (or the repo DS, e.g. `@sds/*`) symbol name from the Figma component instance / metadata. Do not invent icon names. The Figma node’s component name (e.g. `Icon / chevron-right`) maps to the DS symbol.
- `alt` text from the Figma node name when meaningful; otherwise from the design context copy.

## Font, effect, and asset availability

- **Font availability:** every Figma font family resolves to a repo-shipped font or a declared fallback; an unshipped family with a visual difference → `mockup-change-requested`, otherwise a documented fallback note.
- **Effects and assets:** every effect maps to a DS token (or is filed non-exportable); every image fill / icon maps to a concrete export (format + dimensions) or a DS symbol; `asset.repoRef` resolves. A placeholder or invented URL where the mockup has a real asset → finding.

## Self-check before handoff

For UI WPs with a Figma reference, run skill `figma-fidelity` (value / geometry diff against this contract, scope rules, degradation markers) and record it in `implementation.md` before the implementation receipt.

## Reviewer contract

The `code-reviewer` UI / Figma parity gate enforces this. A UI-touching MR with a Figma reference and unbound raw values where tokens exist → `blocker` (user-visible) or `important` (latent). Missing self-check on a UI WP with a Figma reference → `important`.
