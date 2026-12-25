glob: always

## Body

# Agent pipeline gates (local overlay)

These gates are **agent-enforced** (local rules; the preset hook/router is not edited). They are hard gates. Acknowledge: `Using .ai.local: agent-pipeline-gates(, …)*`.

## Gates

- **UI scope** (`app/src/ui/**`): the pipeline MUST include `mockup-reviewer` — not only when a `figma.com` URL is present. A terminal `mockup-review.md` with verdict `PASS`/`PASS_WITH_NOTES` **and** the frozen contract `.ai.local/team/tasks/<slug>/figma-contract.json` are required before the task is complete; a Figma-referenced UI task also runs the post-implementation gate (skill `figma-fidelity`, G0..G6) with its UI-WP Definition of Done satisfied. Missing artifact = **blocked**, not a warning. (See `ui-change-review-gate`.)
- **DTO/type scope**: `api-contract-reviewer` is blocking per `api-contract-source`.
- **build-verifier**: when `storybook/**` or `app/src/ui/**` changed, run targeted storybook tests and require green **without** `--update`.
- **code-reviewer**: (a) a behaviour change under `app/src/**` without a matching `docs/qa/**` or `*.cases.md` update → WARN (REQUEST_CHANGES when AC names the case); (b) a production behaviour change made to satisfy a test → **blocker**; (c) every review artifact states the reviewed revision (sha or `working tree @ <date>`).
- **single writer**: do not rewrite a block shipped the same day without a new review artifact and an owner.

## Why local, not preset

The mechanical hook/router gate would live in the preset-managed hook + router, which `init` overwrites. Per project decision, all gate changes stay in `.ai.local` (agent-enforced).
