---
description: "Reinstall the preset recorded for each tool that is already installed."
---

## Invocation arguments

$ARGUMENTS

# Update

Reinstall every tool that already has an install manifest, using the `preset` recorded in that manifest.

## What to do

1. From the repository root, run:

```bash
npx @bonesofspring/ai-rules update
```

2. Report the CLI summary to the user in their native language. It names each tool and the preset it kept.
3. State the outcome in plain words. Exit code 0 means the update finished successfully. Any other exit means it did not finish successfully: quote stderr and stop.
4. Do not report the numeric exit code.

## Record

`init` writes `platform` and `preset` into `<tool>/.ai-rules-install.json`:

- `.cursor/.ai-rules-install.json`
- `.claude/.ai-rules-install.json`
- `.mavis/.ai-rules-install.json`
- `.opencode/.ai-rules-install.json`

`update` reads those files. A tool without that file stays uninstalled. Report the result in the user's native language (`language-policy`).

## Version check

See `## Preset version` in `REPO_AGENTS.md`. That check opens with a level-2 heading and a blockquote naming the installed version, the latest version, and this command.

## Do not

- Pass `--preset` or a tool name. To switch preset, run `init <tool> --preset <name>`.
- Delete `.ai.local/`.
