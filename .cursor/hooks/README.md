# `.cursor/hooks` (preset next)

| File | Purpose |
|------|---------|
| `chain-team-phases.sh` | Continues `/task` after a subagent stop. Reads/writes `.ai.local/team/` (`skipIf`, parallel, `validation_failed`, human gates). Agents must not patch `status.json` / `metrics.json`. |
| `guard-shell-command.sh` | Destructive git and package-manager mismatch (`failClosed: true`) |

`hooks.json`: `loop_limit: 15`. Optional cookbook: `hooks/examples/` (not wired by default).

Optional `.ai.local/pipeline-gates.json` key `requireArtifacts` (array of artifact ids). When the pipeline would otherwise finish, a missing completed receipt for any listed id blocks completion. Absent file: no change. `light` UI work does not schedule `mockup-reviewer` unless the prompt contains a `figma.com` URL or required-signal UX AC; put `"requireArtifacts": ["mockup-review"]` here to require that receipt on every completion, including `light`.

## Preset version

`check-preset-update.mjs` is on `sessionStart`. `list-ai-local.mjs` is on `sessionStart` and prints the `.ai.local` prefix index. Pass paths on later runs to limit the chain. When the recorded `packageVersion` is older than the npm latest, open the reply with a level-2 heading and a blockquote naming the installed version, the latest version, and `/update`. Do not fold it into the task text. A registry failure stays silent.
