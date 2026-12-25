glob: always

## Body

# Storybook temp screenshot cleanup

When this rule applies, acknowledge: `Using .ai.local: storybook-cleanup-temp-screenshots(, …)*`.

## When (mandatory)

Before declaring Storybook or UI work complete, and after any browser / Figma / Playwright / Storybook MCP screenshot: delete files **this turn created** that are not product assets or vis baselines.

Leaving dump PNGs in the repo is incomplete work — same severity as red Storybook tests.

## Delete

Typical dumps (names vary):

- Repo-root images: `*-after.png`, `*-before.png`, `positive-story.png`, and any other untracked `*.png` / `*.jpg` / `*.webp` at the workspace root that you created.
- `/tmp/**` review dumps.
- Workspace copies of Figma screenshots, browser screenshots, or Playwright traces/screenshots written **into the git worktree** (not CI artifacts).

## Keep

- `storybook/__vis__/<platform>/__baselines__` — CI vis; refresh via `--update`, never `rm` to hide drift.
- `storybook/__vis__/local` — gitignored local baselines; still refresh, do not wipe.
- Product assets: `app/public/**`, component `images/`, committed mocks.
- Files the user explicitly asked to keep.

## How

1. `git status --short` (and `ls` repo root) for untracked/modified images from this turn.
2. Delete **only those paths**. No `git clean -fd`, no `git checkout` of vis baselines.
3. Confirm gone. Do not `git add` temp screenshots.

## Forbidden

- Committing verification / MCP / Playwright dump images.
- Leaving repo-root PNGs "for the user to review" unless they asked.
- Deleting vis baselines instead of `--update`.
