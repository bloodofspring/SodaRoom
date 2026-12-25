globs: app/src/ui/**

## Body

# MCP access gate for UI layout work (strict)

Before **any** markup/layout implementation or refactor under `src/ui/**` (JSX structure, Linaria/styled-components, breakpoints, spacing, alignment, CTA placement, card/panel geometry), the agent MUST verify the **session MCP catalog** — it is the source of truth, not this file, not `opencode.json`, not `.opencode/MCP.md`.

Acknowledge: `Using .ai.local: mcp-required-for-ui-layout(, …)*`.

## Categorical ban — layout implementation without Figma MCP **and** Storybook MCP

Implementing or refactoring UI markup/layout is **FORBIDDEN** unless BOTH servers are fully available and usable **in the current session**:

1. **Figma MCP** — can read the real design node: `get_design_context` / `get_metadata` / `get_screenshot` / `get_variable_defs` for the target frame(s). A static image, exported PNG, or someone's description is **not** full access.
2. **Storybook MCP** — can read story instructions and run the visual/test gate. With `@storybook/addon-mcp` (served by the running dev server at `/mcp`) the real tools are: `get-storybook-story-instructions`, `stories-preview`, `test-run` (docs: `docs-list` / `docs-show`). Tool names differ per MCP implementation — discover them from the session catalog; do not assume names.

If either server is missing, `error`, `needsAuth`, or `loading`:

- **STOP.** Do not edit layout/markup/styles. Do not "approximate from memory".
- Report exactly: `Blocked: <figma|storybook> MCP unavailable — layout implementation banned (mcp-required-for-ui-layout).`
- Ask the operator to configure/authenticate the MCP, or to **explicitly change this rule**. The agent MUST NOT self-waive.

A running Storybook dev server (e.g. `localhost:6006`) reached through a browser MCP (chrome-devtools / Playwright) is **not** a substitute for Storybook MCP tooling.

## Playwright MCP — mandatory warning + confirmation

If Playwright MCP is unavailable during UI work:

- Emit a **visible warning** in the turn output (do not bury it).
- Do **not** start layout work or its verification until the operator confirms (`yes` / `no`).
- Rationale: Playwright is the fallback for composed-frame, breakpoint, and interaction checks that Storybook MCP cannot cover.

## Scope

- **Banned:** writing/editing layout, markup, styles, breakpoints, spacing, alignment, CTA placement under `src/ui/**`.
- **Allowed without the gate:** read-only investigation, comparing an existing implementation against a mockup, writing review artifacts (`mockup-review.md`, `perf-report.md`, …). The ban is on implementation, not on analysis.

## Frozen contract precondition + degradation markers

For a node-link task, UI implementation reads the frozen contract `.ai.local/team/tasks/<slug>/figma-contract.json` (`figmaContractVersion: 1`) as the binding baseline, and the post-implementation gate (requestable skill `figma-fidelity`, G0..G6) diffs the built UI against it. When Figma MCP is down the contract cannot be produced → `blocked: figma-contract.json unavailable (Figma MCP down)`. When a browser MCP is down, emit a named `degraded:` marker and cap the verdict at `PASS_WITH_NOTES`. A mandatory check is never silently skipped and is never reported as a fabricated fidelity claim.

## Reference

Project strict rule: `.ai.local/rules/00-strict-rules.md`. Adapt the path for your repo (this seed uses `.ai.local`).