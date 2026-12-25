---
description: When to call shipped Context7 and local overlay MCP — detect presence, use if the task fits, degrade.
paths: []
---

<!-- shared-core: quality/mcp-usage.md -->

# MCP usage

Requestable protocol for **shipped** and **local-overlay** MCP servers. Agents load this stem via one-liner wiring — do not copy tool schemas into prompts; discover them at runtime.

Does not replace Figma mockup-review (that checklist stays on `mockup-review`). Does not add pipeline agents or required handoff stems.

## Presence (runtime catalog is SoT)

1. Inspect the **session MCP catalog** (server names + `serverStatus`). Project `mcp.json` / `.mcp.json` is a hint, not proof the server is up (user-level and plugin servers never appear there).
2. Treat `error`, `needsAuth`, and `loading` as **unavailable**. Authenticate only when this task needs that server.
3. **Discover tool schemas before calling.** Never invent tool names or arguments from memory.
4. Match overlay servers by **documented aliases** or exact catalog ids. Prefer a ready `plugin-*` id over an unknown similarly named server; if several match, ask rather than guessing.
5. If two servers expose the same product (plugin + project entry), use the **ready** one; do not call both.

## Classes

| Class | Who adds it | Policy |
|-------|-------------|--------|
| **Shipped** | Preset `mcp.json` | Assume it should be there; call when the task fits; degrade if down (do not block unless noted below) |
| **Local overlay** | Consumer project or user MCP | Use only when present **and** the task fits. Never a required pipeline step |

Shipped in every preset: **Context7** (library docs). Other shipped servers are stack-specific — see adapter **Stack notes**.

## Context7 (shipped)

**When to call** (after lockfile / manifest + sibling files still do not confirm the symbol):

- Third-party API that would otherwise get `// VERIFY: lib.symbol @ version`
- Version-sensitive framework or SDK APIs
- Migrations / major upgrades
- Library is in the lockfile but the signature is unclear

**When not to call:** repo public API; a sibling file already imports the symbol; a trivial call already in this module.

**Flow:**

1. Discover server `context7`.
2. Resolve a library id, then query docs (read the live schema; typical names `resolve-library-id` then `query-docs`).
3. Put the **installed major** from the project manifest into the query.
4. Cap: **≤3 doc queries per question**.
5. Source priority: lockfile / sibling code **>** Context7 **>** training data. If docs disagree with the installed major, keep the installed API.
6. If Context7 is down: `// VERIFY` (or stack equivalent) and say MCP was unavailable. **Do not block** the task.

## Local overlay protocol

If a matching server is ready and a **task signal** fires → discover and use. Otherwise continue from files / native tools (`gh`, repo docs, source).

Absence of an overlay is **not** `BLOCKED` unless the user required that MCP as source of truth.

### Observability (Sentry, Datadog, similar)

**Signal:** production error, event/trace id, APM / latency, pasted dashboard or issue URL.

Use the **first ready** observability MCP. Do not invent metrics or stack traces. Do not require two observability servers.

### Tickets (Linear, Jira, Notion, similar)

**Signal:** ticket/page URL in the prompt or brief, or an explicit “pull from \<tracker\>”.

Read-only by default. Task-folder artifacts (`brief.md`, `decomposition.md`) remain SoT — do not replace them with a tracker page. Write back to the tracker **only** if the user asked.

### Component-library overlay

**Signal:** UI component public API, stories, controls, or explicit component-docs MCP.

If such a server is ready, use it for documented props/variants instead of inventing them. If it is down, read story/source files. **Block** only when the user required that MCP as SoT.

Usual aliases and runtime needs live in frontend **Stack notes**. Do not ship this server in preset `mcp.json`.

### GitHub MCP

Native `gh` / git remain SoT for PRs and checks. A GitHub MCP may be used when present; do not require it.

## Figma

Policy is stack-class-specific — see adapter **Stack notes**. If a Figma **plugin** and a project `figma` server are both present, use the ready one and do not duplicate calls.

## Forbidden

- Secrets in `mcp.json` / `.mcp.json`
- New pipeline agents or required handoffs for overlay MCP
- Treating overlay absence as blocked (except user-required SoT)
- Tracker/admin write tools without an explicit ask
- Calling overlay MCP “just in case” on unrelated tasks

## Stack notes

- **Installed Next docs first:** the installed `next` may ship version-pinned agent docs at `node_modules/next/dist/docs/` and a managed `AGENTS.md` block. Prefer them for framework APIs (they match the installed major) — reach for Context7 only when they are insufficient or absent.
- Pipeline **`mockup-reviewer`** is the only agent that reads Figma for mockup review. See `mockup-review`.
- Shipped besides Context7: browser automation MCP (`playwright` / `playwright-test` / `user-playwright`) and `chrome-devtools`.
- **Split:** Playwright MCP → e2e agents (planner/generator/healer), selector checks, spec reproduction. Chrome DevTools MCP → `debugger` / `performance-auditor` against a **running app** (console, network, traces). Not a substitute for e2e.
- **Storybook overlay** (not shipped): aliases `storybook`, `user-storybook`, `plugin-storybook`, `storybook-mcp-addon`. Needs Storybook running (often `http://localhost:6006/mcp`). Discover docs/dev/testing toolsets. If down, read story/source files. Block only if the user required Storybook MCP as SoT.
- `init` **merges** `mcpServers`: preset keys update; extra local servers are kept. User-level MCP is never touched.
- If a Figma plugin is already connected, do not also require the project `figma` server.
