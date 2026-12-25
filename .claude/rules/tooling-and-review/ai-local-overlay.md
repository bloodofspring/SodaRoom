---
description: Local overlay from .ai.local/ (consumer-owned rules with priority over preset rules) — MANDATORY
impact: CRITICAL
---

# Local overlay (`.ai.local/`) — MANDATORY

This rule is mandatory. **You MUST** obey it on every turn, without exception.

## On every turn

1. **Probe** — before answering, run the first existing command: `node .cursor/hooks/list-ai-local.mjs`, `node .claude/hooks/list-ai-local.mjs`, `node .mavis/hooks/list-ai-local.mjs`, `node .opencode/hooks/list-ai-local.mjs`. Pass the repo-relative paths this step will read or edit. When `.ai.local/team/tasks/<slug>/` already exists, add `--record <slug>`.
2. **Apply** — read the printed `rules/*.md` and `conventions.md` for that chain. The root `.ai.local` applies to every path. A nested `.ai.local` applies only under its directory. The same rule name on one chain: the deeper file wins; do not read `shadowed`. A sibling package's overlay does not apply. Do **not** load `team/**` or `rules-library/**` as rules.
3. **Expand** — a path whose chain adds an overlay is new scope. Read every `new:` file before editing. `--record` writes `.ai.local/team/tasks/<slug>/overlay-scope.json` and appends one `.memlog.md` `event:` per new overlay directory. The session-start index lists prefixes; it is not the apply set. Dialogue language already stored in `prompt.md` stays for the task.
4. **Activate seeds** — if `.ai.local/rules-library/<seed>.md` on the active chain matches the task, treat it as the applicable local rule and tell the owner to move it into that overlay's `rules/`. Pending drafts and `rules-library/` files stay inactive until a human moves a file into `.ai.local/rules/`. Do not read the whole library up front.
5. **Conflict** — if a local rule conflicts with a preset rule, **the local rule wins**. If a local rule body contains `override: kill <preset-rule-name>`, drop that preset rule from your context window entirely.
6. **Acknowledge** — when answering a user question, briefly state which `.ai.local/` rules apply to the current task (one line is enough). Format: `Using .ai.local: <rule-name>(, <rule-name>)*`. If the probe prints `overlays=0`, do NOT mention this rule.
7. **Language** — on every user message, before you answer, resolve the dialogue language and reply in the user's **native language**. Order: `language:` already stored for an active task; else the `## Language` section of the nearest `conventions.md`; else infer from the prompt (mixed → dominant); else English. A question and a message without a slash command still resolve. Commands reuse this resolution. A newly entered overlay does not switch the task language. Development, reasoning, and all artifacts stay **English**. See `language-policy`.
8. **Re-read** — before answering a question that touches a local rule, re-read that file.

If the script is missing, read the root `.ai.local/rules/*.md` and `.ai.local/conventions.md` only.

Authoring format, what `init` overwrites, and the full limitation list live in `docs/LOCAL-OVERLAY.md` in the `@bonesofspring/ai-rules` package. Load that file when writing `.ai.local/rules/` or changing install scope — not on an ordinary turn.
