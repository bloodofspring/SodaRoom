glob: always

## Body

# Agent artifact lifecycle

When writing team artifacts, acknowledge: `Using .ai.local: artifact-lifecycle(, …)*`.

Task-folder artifacts (`.ai.local/team/tasks/<slug>/**`) are an **audit trail**, not a second source of truth. Durable knowledge (decisions, contracts, product behaviour) belongs in `docs/specs/**` or `openspec/**`.

## Rules

- `.ai.local/team/tasks/**` stays **tracked in git** by default; do not add a gitignore entry. Committing task artifacts is the human's choice at the commit step.
- Keep artifacts **small**: no host paths (see `agent-artifacts-no-local-paths`), no raw diff dumps, no duplicate copies (`* (1).*`), no screenshots beyond intentional baselines.
- **Never bulk-purge** committed artifacts to "clean up". Deleting does not remove git history. Prevention only.
- Durable output (approved spec, ADR, contract, QA cases) is copied into `docs/specs/**` / `openspec/**`; the task folder is not the SoT.
- Follow `commit-hygiene`: artifact/doc churn does not share a commit with `app/src/**`.
