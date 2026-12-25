---
description: "Preset authoring: Cursor SoT → Claude twin same PR. Use when editing preset rules."
paths:
  - packages/ai-rules/presets/**/*
  - packages/ai-rules/scripts/**/*
  - packages/ai-rules/docs/**/*
---

<!-- shared-core: meta/preset-twin-sync.md -->

# Preset twin sync

Cursor `.mdc` is the **SoT per stack**; every other platform tree is derived in the **same PR**.

## Derivations

| Target | From | Command / rule |
|--------|------|----------------|
| **Claude twin** | `cursor/<stack>/rules/*.mdc` | `generate-claude.mjs --stack <stack>`; destination row **required** in `claude/<stack>/rules/README.md` |
| **Mavis** | `cursor/<stack>/**` | `generate-mavis.mjs --stack <stack>`; manifest `adapter-map.json` required |
| **OpenCode** | `cursor/<stack>/**` | `generate-opencode.mjs --stack <stack>`; manifest `adapter-map.json` required |

Every stack directory under `packages/ai-rules/presets/cursor/` is a twin source; do not hardcode the stack count. Mavis and OpenCode are **platform adapters**, not Claude-style topic twins; never derive OpenCode from Claude.

```text
_shared/core → cursor/<stack> → { claude/<stack>, mavis/<stack>, opencode/<stack> }
```

Validate: `check-mavis-adapter-map.mjs`, `check-opencode-adapter-map.mjs`, `check-shared-core-drift.sh`.

## Same-PR checklist

1. Edit the Cursor rule first (body + frontmatter).
2. Add or update the Claude README mapping row when the stem/path changed, then run `generate-claude.mjs --stack <stack>`.
3. Core changed → sync every `<!-- shared-core: … -->` consumer (`sync-shared-core-embeds.sh`).
4. Cursor source changed → run `yarn fix:generated` to regenerate Claude, Mavis, and OpenCode and recapture required CLI goldens.

## Twin depth

- **Domain** rules: ≥15 body lines (FAIL if thin without a documented alias reason).
- **Thin aliases** (`agent-team-intake`, `technical-retro`): may be shorter (soft) if they only point to a command/skill.
- **Slim-companion rules** (UI-edit bundle, slim app-cores, slim tooling): may be shorter only if the body is a pointer into shared-core / stack prose. `check-preset-token-budget.sh` enforces this via `SLIM_COMPANION_ALLOWLIST` and the 5-line floor; 6–14-line stems outside the allow-list are slim violations.

## Severity (`check:preset-structure`)

- Missing or stale generated Claude twin for a changed Cursor rule → **FAIL** (every stack under `presets/cursor/`; mapping table required).
- `cursor/<stack>` mapped source changed without mavis / opencode regeneration, or with `adapter-map.json` `sourceRevision` drift → **FAIL**.

Dogfood: sync packages → root `.cursor/` after Cursor SoT changes (never the reverse): `sync-dogfood-cursor.sh`.
