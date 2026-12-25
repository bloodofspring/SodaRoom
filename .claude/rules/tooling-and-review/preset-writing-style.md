---
description: "Preset authoring: concise, no-demagogy prose for preset rules, docs, and artifacts. Use when editing packages/ai-rules/presets/**."
paths:
  - packages/ai-rules/presets/**/*
  - packages/ai-rules/scripts/**/*
  - packages/ai-rules/docs/**/*
---

<!-- shared-core: meta/preset-writing-style.md -->

# Preset writing style

Rules for **preset authors** (`packages/ai-rules/presets/**`). Requestable; not always-on in consumer apps.

Write for two readers at once: an **agent** loading one file out of context, and a **human** scanning for the rule. State the rule, not the motivation.

## Do

- One rule per line: imperative and testable (`Do X` / `Never Y`), not "it is important that X".
- Lead with the rule; state *what* before *why*.
- Keep the *why* only when it changes behavior — a hidden constraint or the failure it prevents. Drop it when the rule already implies it.
- Be concrete: name the file, command, symbol, or counter-example.
- Prefer a table or short list to a paragraph; one idea per bullet.
- Reuse the shared vocabulary (rule stems, `always-on`, `requestable`, `must` / `should` / `may`) — see the `PRESET-ENGLISH-STYLE` glossary.
- Delete any sentence that carries no instruction.

## Don't (demagogy)

- No filler, hedging, or motivational prose.
- No restating the heading, the rule, or a sibling rule.
- No emphasis inflation — bold / `must` / `never` only for a hard gate, not the whole page.
- No selling, urgency, or self-congratulation; no "best practice" without the failure it prevents.
- No scenario storytelling, rhetorical questions, or meta-narration ("this section explains…").
- No duplicated rule text across stems — link instead.

## Size

- Shortest form that still changes behavior: if a bullet fits as a clause, make it a clause.
- 12+ undifferentiated bullets → split or rank; do not append.

## Applies to

All preset prose: `_shared/core/**`, stack rules, agents, skills, commands, hook comments, and preset-facing docs (`packages/ai-rules/docs/**`, READMEs).

## See also

- `preset-goals` — why presets exist.
- `preset-token-budget` — the caps this style keeps in range.
- `code-quality-and-refactoring` § Comments & prose — the consumer-side clause.
- `packages/ai-rules/docs/PRESET-ENGLISH-STYLE.md` — language, glossary, modality.
