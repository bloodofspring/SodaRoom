# `.cursor/hooks` (preset next)

| File | Purpose |
|------|---------|
| `chain-team-phases.sh` | Continues pipeline after subagent completes; supports `skipIf`, parallel steps, `validation_failed`, `retryAfterFix` |
| `guard-shell-command.sh` | Blocks/asks on destructive git commands and package-manager mismatches (`failClosed: true`) |

`hooks.json`: `loop_limit: 15` for long pipelines (build-verifier + parallel reviewers + e2e).
