---
description: "Create the team SQLite database when absent and project only the changed tasks."
---

## Invocation arguments

$ARGUMENTS

# Migrate tasks

Project every task under `.ai.local/team/tasks/` into the preset SQLite database.

## What to do

1. From the repository root, run:

```bash
node .ai.local/scripts/team-db.mjs migrate-tasks
```

2. Report the summary in the user's native language: `database=created|existing` and the
   inserted, updated, unchanged, absent, and failed counts. Keep the printed counters verbatim.
3. When the summary reports `database=existing`, state that only the delta was applied.
4. A `disabled by AI_RULES_TEAM_DB_DISABLE` or `node:sqlite unavailable` line on stderr means
   the files were left untouched and the database was not updated. Exit 0 is the documented
   fallback, not a failure: relay that line and stop.
5. Any other non-zero exit: quote stderr and stop.

## What the command does

- Creates `.ai.local/team/team.db` and its schema when the database is absent.
- Compares each task's content hash with the stored hash and writes only new and changed
  tasks; an immediate second run reports `inserted=0 updated=0`.
- Marks a removed task directory absent (`absent_at`) instead of deleting its history.

The files stay authoritative: the database is derived, git-ignored, and rebuildable. The
behaviour contract, exit codes, and rollback live in `docs/TEAM-DB.md` in the
`@bonesofspring/ai-rules` package.

## Do not

- Edit, move, or delete a file under `.ai.local/team/tasks/**` to make the command pass.
- Write `status.json`, `metrics.json`, or any lifecycle field.
- Run `serve` or commit `.ai.local/team/team.db*`.
