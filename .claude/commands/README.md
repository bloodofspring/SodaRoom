# `.claude/commands` (preset next)

Slash-command definitions and on-demand scenarios. Copied to `.claude/commands/` on `ai-rules init claude --preset next`.

| File | Purpose |
|------|---------|
| `task.md` | Single entry: router → dynamic pipeline → first agent |
| `task-evil.md` | Autonomous pipeline: no plan confirmation, no human gates, no questions; recommended assumptions in `decisions.md`; hard blockers only |
| `task-continue.md` | Resume after human gate / pause via `pipeline.json` |
| `technical-retro.md` | Technical retro facilitation, including the “Agent work” block |
| `update.md` | Reinstall each installed tool with the preset recorded at init |
| `migrate-tasks.md` | Create or reconcile `.ai.local/team/team.db`; writes only the delta |

`/task-evil` is intentionally autonomous: no plan confirmation, no human gates, no questions; recommended assumptions are recorded in `decisions.md`, and only hard blockers stop the run. On OpenCode, the command selects the `task-evil` primary agent with a hard `question: deny`, broad shell access except `git commit`/`git push` (and `npx jest*`), and edits limited to `.ai.local/team/**`.

See also the preset root `README.md`. Artifacts: `.ai.local/team/README.md`.
