# Hooks cookbook (examples)

Optional scripts under `hooks/examples/`. **Not** referenced from default `hooks.json` (only `guard-shell-command.sh`, `chain-team-phases.sh`, and `check-preset-update.mjs`).

| Script | Purpose |
|--------|---------|
| `secret-guard.example.sh` | Fail if staged diff looks like secrets |
| `format-edited.example.sh` | Stack formatter / linter on edited files |
| `test-on-save.example.sh` | Scoped tests for the stack |

## Wiring (Claude Code)

Default `.claude/settings.json` already registers `guard-shell-command.sh` on `PreToolUse` (matcher `Bash`) and `chain-team-phases.sh` on `SubagentStop`. Cookbook scripts are not in that default set.

Claude Code has no preset `hooks.json`; hooks are registered in `.claude/settings.json` and fire on events such as `PreToolUse`, `PostToolUse`, and `Stop`.

1. Copy an example into `hooks/` (drop `.example` suffix), e.g. `cp hooks/examples/secret-guard.example.sh hooks/secret-guard.sh`.
2. `chmod +x hooks/secret-guard.sh`.
3. Register the command in `.claude/settings.json` (see Claude Code hooks docs for event/matcher syntax).
4. Keep cookbook scripts **out** of the default preset when contributing back upstream.

Stack: **next** — recipes must stay stack-safe (no cross-stack lint/test commands).
