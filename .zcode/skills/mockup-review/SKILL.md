---
name: mockup-review
description: "Reviews a Figma mockup for design-system compliance, feature coverage, and viewport matrix via Figma MCP. Use for standalone mockup-review intent or when a feature/refactor/spike/spec-gen task includes a figma.com URL."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.

# Mockup review

Requestable procedure for agent `mockup-reviewer`. Checklist lives in rule `mockup-review` — do not duplicate it here.

## When to run

- Standalone `/task` intent `mockup-review` (report-only; profile `light`; steps only `mockup-reviewer`).
- Embedded: `feature` / `refactor` / `spike` / `spec-gen` whose prompt or `brief.md` contains a `figma.com` URL on a UI stack — after `task-analyst` (when present), before architect and developer.

## MCP OAuth preflight

Confirm Figma MCP is configured (see `MCP.md`). Do not ship secrets. If MCP is down or auth fails, write `mockup-review.md` with verdict `BLOCKED_MCP` and receipt `blocked`. Do not invent DS claims. Embedded skip-forward is `/task-continue` (explicit «proceed without MCP»).

## Plugin skills

If plugin skills `figma-design-to-code` / `figma-use` are installed, load them for MCP invocation recipes; do not paste their bodies; do not run design-to-code. Preset owns the checklist, agent, and routing; plugin owns MCP recipes.

## Load the checklist

Load requestable rule `mockup-review` and follow its review dimensions, node caps, and report headings.

## Contract write

For a node-link input, write the machine-readable **`figma-contract.json`** (`.ai.local/team/tasks/<slug>/`, `figmaContractVersion: 1`) **first**, then render the `mockup-review.md` projections (`## Design contract`, `## Node decomposition`, `## Per-node spec`, `## State matrix`, `## Design-source defect taxonomy`, `## Mockup change requests`, `## Contract freeze`) from it.

Record `specChecksum` + `sourceRevision`. Register `figma-contract.json` on the existing `mockup-review` manifest entry `authoritativePaths`. A defect whose fix belongs in Figma → verdict `mockup-change-requested` (never a silent approximation). See the `mockup-reviewer` agent for the schema.

## Output

Write `.ai.local/team/tasks/<slug>/figma-contract.json` and `.ai.local/team/tasks/<slug>/mockup-review.md` and upsert manifest entry id `mockup-review` (producer `mockup-reviewer`). Receipt mapping is in the agent prompt.
