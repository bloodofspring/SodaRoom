---
name: write-adr
description: "Author an Architecture Decision Record (ADR) with Context, Decision, Consequences, and Links. Use when capturing a durable technical choice for the team."
---


<!-- shared-core: quality/anti-hallucination-load-line.md -->

Load `anti-hallucination-contract` before asserting code, APIs, schemas, tool behavior, or task status.

# Write ADR

On-demand skill for durable architecture decisions. Stack-agnostic sections — fill with project-specific paths and links.

## When to use

- Choosing between non-trivial alternatives (storage, layering, library, API shape).
- Recording a decision that future agents/humans should not silently reverse.
- User asks for an ADR, decision log, or “why did we pick X”.

## Template

Create (or append) a short markdown ADR in the repo’s agreed location (e.g. `docs/adr/`, `.ai.local/team/`, wiki). Suggested filename: `NNNN-short-title.md`.

```markdown
# ADR NNNN: <Title>

## Context
What problem / constraint / force requires a decision?

## Decision
What we chose (one clear option). Include rejected alternatives briefly if useful.

## Consequences
Positive and negative outcomes; follow-up work; what becomes harder.

## Links
Related PRs, issues, rules, prior ADRs, diagrams.
```

## Guidelines

- Prefer one decision per ADR.
- Keep Context factual; Decision imperative and short.
- Link living gotchas to `.ai.local/conventions.md` when the decision becomes a recurring local pattern.
- Do not put ADR bodies only in root `AGENTS.md` (overwrite on init).
