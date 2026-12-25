---
description: Maintain and improve code quality and architecture
---

<!-- shared-core: quality/code-quality-and-refactoring.md -->

# Match existing style

- Follow existing patterns (names, structure, typing / DI / error handling); avoid drive-by formatting or renames.
- Before a new solution: find an analog and **repeat the approach**; check the design system / UI packages; go only through the **public API** (deep imports are a reason to refactor).

# Principles

- **KISS:** the simplest change in the repository’s patterns.
- **DRY + Rule of Three:** share only after the 3rd repetition (wrong abstraction costs more than duplication).
- **YAGNI:** no APIs, flags, or “for later” layers without a current requirement.
- **SOLID:** S — one reason to change; O — composition/new implementations; L — subtype contract; I — narrow ports; D — abstractions (ports), details in stack adapters.
- **CUPID:** Composable; Unix philosophy (one responsibility); Predictable; Idiomatic (repo); Domain-based.
- **Composition over inheritance;** Law of Demeter — no `a.b.c.d` chains; via public API / facade.

# Over-abstraction guardrails

- **No unnecessary constants:** do not hoist a one-off literal, string, or boolean into a named constant. Inline it, or use an existing token/enum when the value is meaningful and reused. Named constants are for shared, semantic, or repeated values.
- **No invented utilities:** do not add a `utils`/helper for a single call site or a thin pass-through wrapper. Inline it or extend the existing helper; a new shared utility is justified only after the Rule of Three.
- **Decompose over conditionals:** a unit (function, component, hook) that accumulates several branches (`if` / ternary / `switch`) should be split into smaller units with one reason to change instead of piling up conditions.

# Refactoring during changes

- Light refactor is OK if it reduces duplication, improves readability, and does not break public contracts.
- Examples: shared utility/hook/mapper/use case; narrow unsafe types; split a large module; tokens instead of “magic”; deep import → public API.
- Do not do a “big” refactor on a point task (structure/public names without a request). Break large work into minimal steps; keep the repo buildable after each step.

# Comments & prose

One rule for code comments and for everything written around the code (docs, PR/MR text, agent artifacts): **carry the meaning, cut the words.**

## Comments

- **Default: no comment.** Code shows *what*; a comment earns its place only by stating non-obvious *why*.
- Write one for a hidden constraint, a workaround (name the bug it dodges), a surprising invariant, or an external-contract quirk.
- Never: paraphrase the code; decorative banners or separators; JSDoc that only repeats types/params; commented-out code; task/review references (`added for issue X`); change logs.
- A comment that explains a bad name → fix the name instead. Delete a comment together with the code it described.
- One line beats a paragraph. API contracts live in types, not inline prose.

## Prose

- Lead with the point; drop the preamble and the wind-up.
- One idea per paragraph or bullet; prefer a table or list to a wall of text.
- Concrete over abstract: name the file, symbol, command, number.
- No filler, hedging, selling, or restating the heading. If deleting a sentence loses no instruction, delete it.
- In artifacts, report decisions and evidence (what changed, what was verified) — skip process narration.

# Agent requirement

- **Boy scout:** leave the module a bit better; do not sacrifice architecture and layers for brevity.

## Agent discipline (anti-sycophancy)

Essentials below. Full procedural set (~17 rules) → load **`anti-sycophancy-discipline`**.

- Unverifiable third-party API → if Context7 is up, load **`mcp-usage`** and query the installed major; else mark `// VERIFY: lib.symbol @ version` (or stack equivalent); never invent signatures.
- Before "is this correct?" — ≥3 failure modes (empty, boundary, concurrency/state) or name what you could not check.
- Refactor without tests → propose characterization test; if declined, label `UNTESTED`.
- Urgency/authority: name the trade-off once, then comply — no apology loops.
- Match verification to risk; report by what was **verified**, not attempted.

## Questions to the user

**Interactive first.** A decision only the user can make goes through the host's interactive question tool (OpenCode `question`, Claude Code `AskUserQuestion`, a client dialog); prose is the fallback for a host without one. Load **`interactive-questions`** for the widget format and the free-form-answer rule.

Style enforcement (formatter / linter / post-change gate) lives in the **stack toolchain** — see each adapter’s **Stack notes**.

> Stack-specific lint gates, examples, and toolchain — in the preset adapter **Stack notes** section.

## Stack notes

- Before adding a new UI control, check existing UI code and project packages.
- Public API: index/barrel files and explicitly exported entities (`architecture/public-imports.md`, `architecture/layer-barrel-exports.md`).
- Allowed examples: shared hook/utility; typing `any`/`unknown`; splitting a large component; CSS tokens instead of “magic” values.
- Lint/stylelint — only **`tooling-and-review/post-change-lint.md`**; ESLint config: `app/eslint.config.mjs`. Disabling a rule (`eslint-disable`) — only **locally** (line/small block) with a short “why” comment. Style prose in domain rules stays thin — prefer ESLint/Stylelint over duplicating formatter recipes.
