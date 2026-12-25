---
description: "Preset authoring: 3–10 always-on / session-start; meta rules never alwaysApply."
paths:
  - packages/ai-rules/presets/**/*
  - packages/ai-rules/scripts/**/*
  - packages/ai-rules/docs/**/*
---

<!-- shared-core: meta/preset-token-budget.md -->

# Preset token budget

Invariants for rule loading in an **installed** preset (consumer app).

## Hard caps

| Platform | Always-on | Cap |
|----------|-----------|-----|
| Cursor | `alwaysApply: true` | **3–10** |
| Claude | rules **without** `paths:` | **3–10** |
| Mavis | `adapter-map` rules with `loadMode: root-entry` | **3–10** |
| OpenCode | `adapter-map` rules with `loadMode: root-entry` | **3–10** |

Caps are **aligned** across platforms: minimum **3** (base invariants), maximum **10**. Slots beyond the base invariants are reserved for `ai-local-overlay` (consumer-owned `.ai.local/` rules). If you do not need local overlay, demote that rule to `globs: ["**/.ai.local/**"]` / Claude `paths:`, or a non-root load mode on Mavis / OpenCode.

**Claude Option A (README exclusion):** when counting Claude rules without `paths:` / session-start, **exclude `**/README.md`** (topic indexes are not session-start rules). Body budget sums only the intended session-start rules (≤10).

Session-start body budget:
- Claude session-start: ≤4000 lines total.
- Cursor always-on: ≤4000 lines total.
- Mavis / OpenCode: ≤10 root-entry rule files; combined root `AGENTS.md` + platform entry ≤4000 nonempty lines. Do not dump the full rule catalog into `AGENTS.md`.

## Meta / author rules

Rules for preset authors (`preset-layering`, `preset-twin-sync`, …):

- **Never** `alwaysApply: true` on consumer installs.
- Cursor `globs` / Claude `paths:` limited to ai-rules repo paths: `packages/ai-rules/presets/**`, `packages/ai-rules/scripts/**`, `packages/ai-rules/docs/**`. No consumer paths (`.cursor/**`, `.claude/**`, `.ai.local/**`) — they would attach to ordinary pipeline work.

## Heavy workflows

Orchestrator, feature-delivery, code-review, post-change gates, domain globs — **requestable / paths**, not always-on.

## Verifier

`check-preset-token-budget.sh` FAILs if Cursor `alwaysApply` count or Claude session-start count is outside **3–10** (Claude count **excludes `**/README.md`**), or if a `preset-*` meta rule is marked always-on.
