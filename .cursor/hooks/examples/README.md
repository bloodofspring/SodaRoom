# Hooks cookbook (examples)

Optional scripts under `hooks/examples/`. **Not** referenced from default `hooks.json` (only `guard-shell-command.sh`, `chain-team-phases.sh`, and `check-preset-update.mjs`).

| Script | Purpose |
|--------|---------|
| `secret-guard.example.sh` | Fail if staged diff looks like secrets |
| `format-edited.example.sh` | Stack formatter / linter on edited files |
| `test-on-save.example.sh` | Scoped tests for the stack |

## Wiring (Cursor)

1. Copy an example into `hooks/` (drop `.example` suffix), e.g. `cp hooks/examples/secret-guard.example.sh hooks/secret-guard.sh`.
2. `chmod +x hooks/secret-guard.sh`.
3. Add a hook entry in `.cursor/hooks.json` (e.g. `beforeShellExecution` or `afterFileEdit` — see Cursor hooks docs).
4. Keep cookbook scripts **out** of the default preset `hooks.json` when contributing back upstream.

Stack: **next** — recipes must stay stack-safe (no cross-stack lint/test commands).
