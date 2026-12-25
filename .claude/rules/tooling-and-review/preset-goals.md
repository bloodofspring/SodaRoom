---
description: "Preset authoring: the presets' primary goal — autonomous simple AND complex execution, maximum quality, project specifics. Use when editing packages/ai-rules/presets/**."
paths:
  - packages/ai-rules/presets/**/*
  - packages/ai-rules/scripts/**/*
  - packages/ai-rules/docs/**/*
---

<!-- shared-core: meta/preset-goals.md -->

# Preset goals

Rules for **preset authors** (`packages/ai-rules/presets/**`). Requestable; not always-on in consumer apps.

## Primary goal

Presets exist so agents can run **simple and complex tasks autonomously**, at **maximum quality**, respecting each **project's specifics**. Every rule, agent, command, hook, and generated artifact must serve that — or not be merged.

- **Simple tasks** — fast and frictionless: no new ceremony, no extra mandatory steps.
- **Complex tasks** — fully supported: never trade away capability, gates, or safety for a smaller diff.
- **Maximum quality** — prefer the better outcome; never regress a standard.
- **Project specifics** — stay adaptable; never hard-code one project's paths or tools into shared prose.

## Priority

1. This goal — highest.
2. The task's explicit goal — achieved *through* (1), never against it.
3. The sibling meta-rules — mechanics that keep (1) true.

A task goal that conflicts with (1) is a **blocker**: reconcile before merging.

## See also

- `preset-writing-style` — concise, no-demagogy prose.
- `preset-layering` — where a change belongs (core → stack → platform).
- `preset-twin-sync` — SoT, same-PR twins, generated trees.
- `preset-token-budget` — always-on caps; meta rules stay requestable.
- `preset-pr-checklist` — the merge checklist.
- `preset-no-cross-stack-leakage` — stack-agnostic wording.
