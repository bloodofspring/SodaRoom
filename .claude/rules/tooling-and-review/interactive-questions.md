---
description: Interactive questions — put a user-only decision through the host's question tool. Load when the answer blocks the work.
paths: []
---

<!-- shared-core: quality/interactive-questions.md -->

# Interactive questions (requestable)

How to put a user-only decision to the user. Load when the answer blocks the work and the host offers an interactive question tool. The always-on quality rule keeps the short preference; this file carries the full contract.

## When to ask

1. **Interactive first.** Ask through the host's interactive question tool and structure the question for that tool. Plain prose is the fallback for a host without one, a headless run, or an answer that cannot be enumerated.
2. **One decision per question.** Independent decisions go into separate entries so the host walks them as steps.
3. **Ask before the dependent work.** Never a screening question per option, and never a question the repository already answers.

## Widget format

4. **Header** → a short label. Stay inside the host schema's length limit.
5. **Option label** → a few words, in the user's terms, inside the host schema's label limit.
6. **Option description** → the consequence or the trade-off, not a restatement of the label.
7. **Option count** → the host schema's range. Put the option you recommend first and justify it in its description; do not pad the list with options you cannot defend.
8. **Multi-select** only when the choices are not mutually exclusive. A free-form entry the host adds itself does not count toward the range.

## Free-form is a property of the host

9. Use the host's free-form channel. When that channel already accepts typed text, do not add an option labeled "Other": a plain option returns its label, and the typed text belongs in the host's free-form field.
10. A host with no free-form channel (an enum that returns only the selected label, a headless run) needs an explicit "Other" whose selection opens a text prompt — or prose when the answer cannot be enumerated.

## Fallback

11. **Prose.** With no question tool, ask in plain language with the same shape: the decision, the options, and the trade-off each option carries. One decision per message.
12. **Do not block.** When the answer is not needed for the next step, state the assumption, continue, and name what a different answer would change.
