glob: always

## Body

# Agent artifacts: no local machine paths

When this rule applies, acknowledge: `Using .ai.local: agent-artifacts-no-local-paths(, …)*`.

Committed agent artifacts leak into git history. Absolute host paths (`/Users/<username>/…`) expose the developer machine layout even if the file is deleted in a later MR.

## Scope (mandatory)

Every agent-written file that may be committed, especially:

- `.ai.local/team/tasks/<slug>/pipeline.json`
- `.ai.local/team/tasks/<slug>/artifact-manifest.json` (`authoritativePaths`, `evidencePaths`, any path array)
- `.ai.local/team/**` markdown (`brief.md`, `decomposition.md`, `implementation.md`, `review.md`, `validation-report.md`, …)
- `.ai.local/team/active-task.json` and other team JSON

Same ban for any other agent-authored committed path (`openspec/**`, `docs/**`).

## Forbidden

Do **not** write host-absolute paths, including:

- `/Users/<username>/…` (macOS)
- `/home/<username>/…` (Linux)
- `C:\Users\<username>\…` and `C:/Users/<username>\…` (Windows)
- Any other absolute checkout root (`/Users/…/<workspace>/<repo>`, `~/…` expanded)

Do **not** put those strings in `instructions[]`, config values, summaries, or `authoritativePaths` / `evidencePaths`.

## Required instead

- This repo: repo-relative path from the repo root (`app/src/…`, `.ai.local/team/tasks/<slug>/pipeline.json`).
- Task-local artifacts: basename is enough (`pipeline.json`, `brief.md`) when the file lives in the same task directory — match `.ai.local/team/fixtures/artifact-manifest.example.json`.
- Sibling / other repo: **repo name** + repo-relative path. Never the filesystem location of that checkout.

```jsonc
// ❌ BAD — a receipt in artifact-manifest.json leaking the host path
{
  "receipt": {
    "evidencePaths": [
      "/Users/<username>/<workspace>/other-repo/app/src/modules/health-tracking/"
    ]
  }
}

// ✅ GOOD — repo-relative; another repo is prefixed by its name
{
  "receipt": {
    "evidencePaths": [
      "other-repo:app/src/modules/health-tracking/"
    ]
  }
}
```

Prose: `other-repo` `app/src/modules/health-tracking/` — not a `/Users/…` prefix.

## Gate before finishing a write

After writing or editing a team artifact, scan the file (and the JSON you are about to write) for `/Users/`, `/home/`, `C:\Users`, `C:/Users`. If any match, rewrite to repo-relative **before** considering the step done. Do not `git add` until clean.

Deleting a leaked file later does **not** remove it from git history — prevention is the only fix.

## Allowed (not this ban)

- Repo-relative paths, `@/` aliases, URL paths (`/api/…`).
- Public URLs (`https://…`, `figma.com/…`).
- Ephemeral local logs that are **not** committed (e.g. `/tmp/….log`). Do not copy those absolute paths into committed artifacts; cite the command or a repo-relative copy instead.
