# ZCode hooks

No Cursor `hooks.json`, no config `hooks` key. This preset ships hook
**scripts as files** (`projectHooks: manual`): the root `AGENTS.md` ZCode
host section instructs the update check and the per-turn overlay probe, and the
team pipeline docs carry the chain-runner invocation; writing hook declarations
into `.zcode/config.json` is a probe-gated follow-up, never done by this preset.

## Shipped

`chain-team-phases.sh` — manual runner. After a producer receipt:

```bash
printf '%s\n' '{"status":"completed","attemptId":"<runtime-attempt-id>"}' \
  | bash .zcode/hooks/chain-team-phases.sh
```

`<runtime-attempt-id>` comes from `.ai.local/team/tasks/<slug>/status.json`.
Do not invent it. Agents never write lifecycle fields in `status.json` or
`metrics.json`.

`check-preset-update.mjs` — run on the first reply: `node .zcode/hooks/check-preset-update.mjs`.
When the recorded package is older than the npm latest, open the reply with a level-2 heading and a blockquote naming the installed version, the latest version, and `/update`. Do not fold it into the task text. Not auto-registered.

`list-ai-local.mjs` — run before reading or editing paths: `node .zcode/hooks/list-ai-local.mjs`. Pass the repo-relative paths. Not auto-registered.

## Omitted

- `hooks.json` — no config write in this preset (`projectHooks: manual`)
- `guard-shell-command.sh` — not wired; do not describe it as enforcement
- `hooks/examples/**` — config-hook port is a probe-gated follow-up
