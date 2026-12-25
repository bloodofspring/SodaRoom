---
description: "Preset authoring: Core → Stack → Platform layering. Use when editing packages/ai-rules/presets/**."
paths:
  - packages/ai-rules/presets/**/*
  - packages/ai-rules/scripts/**/*
  - packages/ai-rules/docs/**/*
---

<!-- shared-core: meta/preset-layering.md -->

# Preset layering

Rules for **preset authors** (`packages/ai-rules/presets/**`). Not always-on in consumer apps.

## Layers

| Layer | Where | What to put |
|-------|-------|-------------|
| **Core** | `presets/_shared/core/**` | Stack-agnostic prose + checklists; no frontmatter; no paths `app/**`, `Features/**`, Playwright, xcodebuild |
| **Stack** | `presets/{cursor\|claude\|mavis\|opencode}/<stack>/` | Domain/tooling, stack always-on set (3–10), stack examples in **Stack notes** |
| **Platform** | Cursor `.mdc` / Claude `.md` / Mavis `.md` / OpenCode `.md` | Frontmatter (`alwaysApply`/`globs` vs `paths:` vs OpenCode `mode`/`permission`), platform-only (`BUGBOT.md`, `CLAUDE.md`) |

## Where to put a new rule

1. Shared principles for all stacks → **core** + adapters with `<!-- shared-core: … -->`.
2. Only one of the installable stacks (`next` / `nuxt` / `svelte` / `ios-swift` / `android-kotlin` / `go` / `java` / `mcp-ts` / `php-hexagonal` / `php-laravel`) → **stack-specific** (not in `_shared`).
3. Only Cursor, Claude, Mavis, or OpenCode packaging → platform artifact / frontmatter; do not duplicate semantics.

## SoT

- Packages path — SoT; root `.cursor/` — dogfood sync.
- Per stack: **Cursor** `presets/cursor/<stack>/` → Claude twin same PR.
- `_shared` is **not** a `--preset` and is not copied by CLI `init`.

See also: `preset-goals`, `preset-twin-sync`, `preset-token-budget`, `preset-pr-checklist`, `preset-no-cross-stack-leakage`.
