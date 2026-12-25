# `.claude/hooks` (preset next)

| File | Purpose |
|------|---------|
| `chain-team-phases.sh` | Continues `/task` after a producer receipt. Reads/writes `.ai.local/team/`. Agents must not patch `status.json` / `metrics.json`. |
| `guard-shell-command.sh` | Destructive git / package-manager guard |

No `hooks.json`. Default chain and shell guard are registered in `.claude/settings.json` (see **Shipped wiring**). Cookbook scripts in `hooks/examples/` stay unwired.

## Shipped wiring (Claude Code settings)

`.claude/settings.json` `hooks` (https://code.claude.com/docs/en/hooks) registers:

- `PreToolUse` matcher `Bash` → `guard-shell-command.sh` (reads `tool_input.command`; emits `permissionDecision` `ask` or `allow`)
- `SessionStart` → `check-preset-update.mjs` (opens the reply with a level-2 heading and a blockquote naming the installed version, the latest version, and `/update` when the install is older; a registry failure stays silent)
- `SessionStart` → `list-ai-local.mjs` (prints the `.ai.local` prefix index; pass paths on later runs to limit the chain)
- `SubagentStop` → `chain-team-phases.sh` (kebab-case `agent_type` maps to `status: completed`; empty or non-kebab types are ignored; `stop_hook_active` does not recurse)

There is no `hooks.json`. Cookbook scripts under `hooks/examples/` stay unwired. A hook crash is not a deny (Cursor `failClosed` has no Claude field); `ask` is the supported review decision.
