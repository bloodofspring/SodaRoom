---
description: Run ESLint and Stylelint after code changes. Requestable — load after app/** edits; agents must run after code edits.
paths: []
---

# Linters after code changes

**Requestable, but must run on code changes:** the rule is not always-on (saves context); after editing source files the agent **must** follow this checklist.

## When to apply

After **any** change to source files in `app/**` (TS/TSX/JS/MJS, CSS, styled/Linaria in `.ts`/`.tsx`).

Exceptions: documentation edits outside `app/`, CI configs, `.claude/rules/**`, if application executable code did not change.

**Pipeline exception:** if the task runs through the agent team and the next step is `build-verifier`, the developer may limit lint/type-check to **changed files**; full run is **`build-verifier`’s** responsibility. In single-agent mode (no pipeline) — always a full run.

**Secondary packages:** when the repo has more than one package with a manifest (e.g. `app/` + `storybook/`), run each package's own scripts from its own directory. Do not conflate runners (app unit runner vs catalog runner).

**Run the package script, not a bare runner:** prefer `yarn lint:js` / `yarn test` over `npx eslint` / `npx jest`. Scripts carry env (`TZ`), coverage, and reporters that CI depends on; a bare runner can diverge from CI.

## Required commands

Working directory — **`app/`**. Package manager — **`tooling-and-review/package-manager.md`**.

1. **`lint:js`** — full ESLint across the project.
2. **`lint:css`** — full Stylelint (`**/*.{css,ts}`).

Targeted lint on one file **does not replace** a full run before completing the task (except the pipeline exception above).

## Procedure

1. Finish code edits.
2. Run **`lint:js`** and **`lint:css`** from `app/`.
3. Analyze full output; fix errors/warnings in changed files; for Stylelint — **`lint:css --fix`** if auto-fixable.
4. Repeat until exit code 0 or record a blocker in the user response.
5. **`type-check`** when TypeScript changed. CI level: **`lint`** (= `lint:js` + `lint:css` + `type-check`).

## What to fix

- **Errors** — must fix.
- **Warnings** — must fix in task files; out of scope — mention if they block a zero exit code.

Configs: `app/eslint.config.mjs`, `app/.stylelintrc` (CSS order — `ui-and-accessibility/css-property-order.md`).
