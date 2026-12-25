---
description: "Native-language dialogue policy: development/reasoning/artifacts stay English; every user-facing message, including one without a command, uses the user's native language, resolved on every turn from .ai.local."
paths:
  - .ai.local/**/*
  - AGENTS.md
  - .claude/**/*
---

<!-- shared-core: agent-team/language-policy.md -->

# Language policy

Behavior contract for **every agent in any consumer repo** — stack-agnostic. Not a
preset-authoring meta rule. Resolve the dialogue language on every user message from the
always-on surfaces (`ai-local-overlay`, the stack app-core, root `AGENTS.md`). This file
is the detailed reference. A slash command does not gate resolution.

## Two halves (mandatory)

1. **Development and reasoning are English.** Thinking, planning, code, identifiers, comments, commits,
   hooks, and **all artifacts** (`brief.md`, `decomposition.md`, `architecture.md`, `implementation.md`,
   `review.md`, `validation-report.md`, plan/receipts, preset prose) are written in English. Never translate
   code, identifiers, logs, or artifacts.
2. **Every user-facing interaction is in the user's native language.** Clarifying questions, plan /
   human-gate prompts, `/task-continue` prompts, status answers, plan/progress summaries, and error
   escalations are written in the resolved language. Every such message — a question, a one-liner, or a
   slash command — no exception.

## Resolution (every user message)

Resolve on every user message, before you answer. Do not wait for `/task`, `/update`, or any other
command. Those commands reuse the language this step already resolved.

1. **Active task tag** — when a task is in progress, the `language:` value already stored in that task's
   `prompt.md`.
2. **Explicit `.ai.local` setting** — the `## Language` section of `.ai.local/conventions.md`. The
   **nearest** `.ai.local` wins in a monorepo.
3. Otherwise **infer from the prompt language**. A mixed-language prompt uses the **dominant** language of
   the request.
4. Otherwise **English** (English-only / ambiguous prompt).

The `.ai.local` setting **wins over** a later prompt in another language. On a disagreement, follow the
setting and surface the mismatch **once in one sentence** — never block, and **never ask a
language-confirmation question**. A message with no task still resolves on this turn.

## Per-task persistence

When a task artifact is created, record the language already resolved above and reuse it for the whole
task — every pipeline agent and every `/task-continue`. Persist the BCP-47 tag in the `prompt.md` header
(`language: <BCP-47>`) and an append-only `.memlog.md` `event:` checkpoint. A later correction is an
append-only memlog event (the fenced verbatim block is frozen). Never store it in `status.json`,
`metrics.json`, or an `artifacts[]` body.

## See also

- `ai-local-overlay` — always-on; resolves the language on every user message.
- `agent-team-intake` — persists the already-resolved language when a work request starts.
- `agent-team-orchestrator` — carries the resolved language across steps.
- `agent-artifact-contracts` — the `prompt.md` header contract.
