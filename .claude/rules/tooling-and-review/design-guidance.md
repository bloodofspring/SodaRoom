---
description: Design smells (Fowler) and curated GoF patterns for agents. Load when assessing structure, smells, or pattern fit.
paths: []
---

<!-- shared-core: quality/design-guidance.md -->

# Design guidance (smells & patterns)

Glossary of **code smells** (Fowler) and **design patterns** (GoF) for agents during implement / review / debug.

Apply only within the task or MR scope. Light refactor — yes; a “big” rewrite without an explicit request — no.

Name a pattern **only if** the repository already does it that way or the match is minimal. Otherwise — extract/split/move without a GoF label.

Does not replace always-on Principles in `code-quality-and-refactoring` (KISS, DRY + Rule of Three, YAGNI, SOLID, CUPID, composition, Demeter).

## When to load

- **Feature delivery / implement** — assess module structure, boundaries, and duplication.
- **Code review** — smells and pattern fit **in the MR diff**, not across the whole repo.
- **Debug** — root cause looks like wrong abstraction, Feature Envy, Message Chains, Shotgun Surgery.
- **Light refactor only** — improvements within boy-scout / MR scope; do not expand the task for the catalog.

Agents and skills load this stem via one-liner wiring — do not copy this catalog into the agent prompt.

## How to use (agent rules of thumb)

1. First check against Principles (always-on): is the solution simpler, is there no premature abstraction, is the public API respected.
2. Then mark smells **in the changed files** of the task/MR; propose a fix only if it fits a light refactor.
3. A GoF pattern is an optional label after the structure is already clear; do not start design by picking a pattern.
4. If a smell or pattern conflicts with stack layer boundaries — stack boundaries and existing repo patterns win.
5. Do not require renaming “for GoF” if behavior is already correct and readable.

## Code smells (Fowler, curated ≤12)

Table: smell → detect hint → fix hint (one line each). No mechanical refactoring menus.

| # | Smell | Detect | Fix hint |
|---|-------|--------|----------|
| 1 | Duplicate Code | same logic in ≥2 places | dedupe after Rule of Three |
| 2 | Long Method / Long Module | unit does too much | extract within scope; no big rewrite |
| 3 | Feature Envy | method touches foreign data more than its own | move logic toward the data / public API |
| 4 | Data Clumps | the same argument groups travel together | group into a type / value object |
| 5 | Primitive Obsession | raw string/int instead of domain concepts | typed ids / value objects when the domain needs them |
| 6 | Speculative Generality | unused hooks, flags, “for later” abstractions | remove (YAGNI) |
| 7 | Message Chains | `a.b.c.d` chains | Demeter; facade / module public API |
| 8 | Middle Man | class almost only forwards calls | remove pass-through **or** keep as a boundary |
| 9 | Divergent Change | one module changes for different reasons | split by reasons to change |
| 10 | Shotgun Surgery | one semantic change spreads across many files | consolidate responsibility |
| 11 | Inappropriate Intimacy | access to foreign internals / private details | public API / ports / facades only |
| 12 | Refused Bequest / Parallel Inheritance | subtype ignores base; mirrored class hierarchies | composition; do not grow parallel trees |

**Skip Fowler (not in core):** Lazy Class, Incomplete Library Class, Comments-as-smell dogma, full 70+ catalog, step-by-step recipe menus.

Smell conflict priority: Inappropriate Intimacy and Message Chains (module boundaries) > Duplicate Code (after Rule of Three) > Long Method inside an already correct module.

## Design patterns (GoF, curated ≤8)

Suggest only when repo already uses the shape or the match is minimal. Prefer extract-function over naming Strategy for the label alone.

Patterns below are the **allowed minimum** for agents; the rest of GoF is Skip by default.

| Pattern | When to suggest | Anti-trigger |
|---------|-----------------|--------------|
| Strategy | interchangeable algorithms already (or clearly soon) chosen by policy | one algorithm with no policy branching |
| Adapter | wrap external / foreign API under a local port | extra wrapper around your own API |
| Facade | simplify a multi-step subsystem behind a public API | facade turns into a god-object |
| Factory Method | polymorphic creation already accepted in repo style | factory for every trivial `new` |
| Decorator | additive behavior without exploding subclass hierarchies | decorator “for layers” with no real need |
| Observer | events / subscriptions already exist in the architecture | homemade pub/sub with no repo precedent |
| Template Method | shared algorithm skeleton + variable hooks | inheritance for a couple of differing lines |
| Composite | tree of homogeneous nodes (UI/domain), as already in the repo | Composite on a flat list with no hierarchy |

If unsure between two patterns — choose the simpler extract/compose without a name; the label may be added on review if the repo already speaks that way.

## Skip / avoid by default

| Catalog | Skip |
|---------|------|
| GoF | Singleton, Abstract Factory, Flyweight, Memento, Interpreter, Visitor, Bridge, Prototype |
| GoF (conditional) | Command, Chain of Responsibility, State — mention **only if** the repo already uses them |
| Fowler | everything beyond the 12 smells above |
| DDD | Aggregates, bounded-context maps, event sourcing, CQRS — **not in core** |
| DDD (pointer) | ubiquitous language anti-pattern — expand in `feature-delivery-workflow`, not here |
| GRASP | Larman list as separate rules — skip (covered by SOLID/CUPID) |
| Clean Code dogma | hard caps on function lines / “exactly one assert” — skip |

Do not introduce a second stem (`refactoring-smells` / `design-patterns-for-agents`) — one catalog: `design-guidance`.

## Out of scope for this stem

- Full GoF (23) and full Fowler catalog.
- Stack-specific recipes (module paths, lint commands) — only in the adapter **Stack notes**.
- Security, a11y, perf — separate review rules; here only structural smells/patterns.
- A fourth always-on rule — forbidden; this stem is requestable / agent-load only.

## Cross-refs

- Always-on Principles: `code-quality-and-refactoring`.
- DIP / ports vs adapters: stack `architecture-boundaries` (stack details — in adapter Stack notes).
- Ubiquitous language: `feature-delivery-workflow` (lineage).
- MR checklist (smells in scope; pattern name only if repo uses it): `code-review-mr`.
- Token / twin policy for authors: `preset-token-budget`, `preset-twin-sync` (meta, not consumer always-on).

## Stack notes

- Prefer hooks/mappers over HOC or new pattern names when the repo already extracts that way.
- Suggest Strategy/Adapter only when ports or policy branching already exist in `app/src/**`.
