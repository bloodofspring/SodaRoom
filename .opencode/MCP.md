# MCP (preset `next`, OpenCode)

Merged into project `opencode.json` `mcp` on `ai-rules init opencode --preset next`.

## Servers

| Name | Package | Purpose |
|------|---------|---------|
| `context7` | `@upstash/context7-mcp` | Up-to-date Next/React/TS and library docs (fewer stale APIs in agent answers) |
| `playwright` | `@playwright/mcp` | Browser automation for e2e agents (`playwright-test-*`) and selector checks |
| `chrome-devtools` | `chrome-devtools-mcp` | Live DOM/network/performance when debugging UI |
| `figma` | desktop `http://127.0.0.1:3845/mcp` | Design context → code (layouts, tokens, Code Connect); local desktop server (enable in Figma Desktop, Dev/Full seat) |

Do not put secrets in the file. Optional: `CONTEXT7_API_KEY` in the environment — higher Context7 rate limits. Figma — local desktop server (enable in Figma Desktop, Dev/Full seat).

## Managed pack (GitLab, Yandex Tracker, Yandex Wiki)

Not shipped by `init`: a credential-less server would fail in every consumer.
Run `npx -y @bonesofspring/ai-rules mcp setup <gitlab|yandex>` once per provider.
It stores credentials under `.ai-rules/mcp/` (ignored, `0600`), registers installed clients, and runs a doctor.
Guide: `docs/MCP-SETUP.md` in the package.
Remove with `npx -y @bonesofspring/ai-rules mcp remove <provider>`.

## Pin policy

- Pins live in `mcp.json` (Cursor, Claude) and in the generated `mcp` block of `opencode.json` — never in rule prose.
- Bump by reading the registry (`npm view <package> version`), editing `presets/cursor/next/mcp.json` and `presets/claude/next/mcp.json`, then running `yarn fix:generated` followed by `node scripts/test-cli-mcp-merge.mjs`, `node scripts/test-cli-init-clean.mjs`, and `node scripts/check-generated-drift.mjs`.
- Never write `@latest`. A package that fails to resolve, or that breaks the merge test, keeps its last working pin; record the exact command and the failure in the change that attempted the bump.
- A bumped pin changes the CLI goldens — recapture with `node scripts/capture-cli-golden.mjs <tool> next`; never edit a golden by hand.

## Agent usage

Load requestable rule `mcp-usage`. The **session MCP catalog** is source of truth (this file and `mcp.json` are hints). Discover tool schemas before calling; never invent them.

**Context7 (shipped):** query docs when a third-party API is not confirmed by lockfile + sibling files. Use the installed major. Cap ≤3 doc queries per question. If Context7 is down, mark `// VERIFY` and continue — do not block.

## Local overlay (not shipped)

`init` **merges** `mcpServers`: preset keys are updated; extra local servers are kept. User-level MCP is never touched. Prefer user-level MCP if you do not want overlay servers in the project file.

Use an overlay only when it is **ready** (`serverStatus` not `error` / `needsAuth` / `loading`) **and** the task fits. Absence is not a blocker unless the user required that MCP as source of truth.

| Kind | Typical aliases | When |
|------|-----------------|------|
| Observability | `sentry`, `datadog`, `plugin-datadog-*` | production error, event/trace id, APM |
| Tickets | `linear`, `jira`, `notion`, `plugin-notion-*` | ticket/page URL; read-only; task-folder artifacts remain SoT |
| GitHub MCP | `github` | optional; native `gh` remains SoT for PRs and checks |
| Storybook | `storybook`, `user-storybook`, `plugin-storybook`, `storybook-mcp-addon` | component docs/stories/controls; needs Storybook running; not shipped |

**Browser split (this preset):** Playwright MCP → e2e agents and selectors. Chrome DevTools MCP → `debugger` / `performance-auditor` against a running app. Not interchangeable.
