# OpenCode hooks

No Cursor `hooks.json` and no TypeScript plugin in v1.

## Shipped

`chain-team-phases.sh` — manual/semi-auto runner. After a producer receipt:

```bash
printf '%s\n' '{"status":"completed","attemptId":"<runtime-attempt-id>"}' \
  | bash .opencode/hooks/chain-team-phases.sh
```

`<runtime-attempt-id>` comes from `.ai.local/team/tasks/<slug>/status.json`.
Do not invent it. Agents never write lifecycle fields in `status.json` or
`metrics.json`.

`check-preset-update.mjs` — run on the first reply: `node .opencode/hooks/check-preset-update.mjs`.
When the recorded package is older than the npm latest, open the reply with a level-2 heading and a blockquote naming the installed version, the latest version, and `/update`. Do not fold it into the task text. Not auto-registered.

`list-ai-local.mjs` — run before reading or editing paths: `node .opencode/hooks/list-ai-local.mjs`. Pass the repo-relative paths. Not auto-registered.

## Omitted

- `hooks.json` — no native registration schema in this preset
- `guard-shell-command.sh` — not wired; do not describe it as enforcement
- `hooks/examples/**` — plugin port is a follow-up
