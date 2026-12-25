glob: always

## Body

# Commit hygiene

When committing or preparing a commit, acknowledge: `Using .ai.local: commit-hygiene(, …)*`.

Agents do not run `git commit`/`git push`. This rule constrains the **human commit step** and the agent's end-of-turn commit guidance.

## Rules

- **One area per commit.** Do not mix unrelated feature areas or layers in one commit. A commit that spans more than one area tag (or >~40 files) must be split, or the split must be justified in the message.
- **Never mix trees.** Do not put `src/**` (or any product path) in the same commit as `**/team/tasks/**`, `openspec/**`, `docs/**`, storybook baselines, or config. Artifact/doc churn and source changes go in separate commits.
- **Owning slug required.** Every commit touching `src/**` names its task slug or ticket id in the subject/body. "cleanup", "restore", "rename", "fix review comments" are not exemptions.
- **No debug residue.** Do not commit `= true` debug flags, commented-out blocks, or unused exports.
- **Spike ≠ ship.** A `spike`/`research` task does not commit `src/**` behaviour.