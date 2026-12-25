glob: always

## Body

# Pre-PR checklist

Before opening a PR / finishing a branch, acknowledge: `Using .ai.local: pre-pr-checklist(, …)*`.

## Checklist

- [ ] Commits split: source / artifacts / docs; one area each; no mixed trees
- [ ] `git status` clean of temp dumps, `* (1).*` copies, debug flags
- [ ] Lint + type-check + targeted unit + storybook vitest green
- [ ] e2e plan executed for user-flow AC; mock-path regexes match ≥1 route
- [ ] L2/L3 `proposal.md` claims reconcile with the shipped diff
- [ ] Review artifacts cite the reviewed revision (sha)