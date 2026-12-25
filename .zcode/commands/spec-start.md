---
description: "Bootstrap or generate docs/specs (INDEX + page/feature) via task-analyst author mode. Optional docs-only path with human gate."
---

## Invocation arguments

$ARGUMENTS

# Spec start — generate / bootstrap product specs

Routes intent **`spec-gen`** (or bootstrap) → **task-analyst** in **author mode** → human gate (`after:task-analyst`) → stop, or continue to feature-developer if the user asked to implement after.

## What to do

1. Extract description from arguments after `/spec-start` (domain, page/feature ids, sources).
2. Generate a **slug** (kebab-case, ≤48 chars), e.g. `spec-<domain>-<id>`.
3. Ensure `.ai.local/team/tasks/<slug>/` exists (Write artifacts; not Shell mkdir).
4. Write `.ai.local/team/active-task.json` → `{ "slug": "<slug>" }`.
5. Write minimal `pipeline.json`: task-analyst → (optional stop) → feature-developer only if user asked implement-after. **No separate spec-author agent.**
6. Invoke **task-analyst** with: author mode; load **`product-specs`** + **`product-specs-authoring`** + skill **`spec-authoring`**; Bootstrap if `docs/specs/` absent, else Generate. Optional: if arguments/AC ask research-before-spec, also load skill **`spec-discovery`** (not default).
7. Wait for analyst. **Do not** invoke feature-developer until human gate passes.

## Human gate

- Show created/updated spec paths and INDEX diff.
- Ask user to approve drafts (`status: draft` → promote) or send edits.
- Continue: `/task-continue <slug>` only after approval when implementation follows; otherwise stop after docs.

## Notes

- Greenfield invent of INDEX is allowed **only** via this command, explicit ask, or AC bootstrap language.
- mcp-ts: analyst-only author/sync (no tech-writer).
