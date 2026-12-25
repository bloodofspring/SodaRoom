# Next.js stack — Cursor agent team

Краткая точка входа для Cursor. Подробные правила — `.cursor/rules/*.mdc`; сценарии — `.cursor/skills/**`.

See `.cursor/rules/README.md` for the full catalog and loading strategy.

## Quick start

| Задача | Куда смотреть |
|--------|----------------|
| Любая новая work-задача | `/task` → `commands/task.md` + `agent-team-orchestrator.mdc` (+ `agent-team-intake.mdc` on-demand) |
| Новая фича end-to-end | skill `feature-delivery` + `feature-delivery-workflow.mdc` |
| Стек и слои | `next-app-core.mdc` |
| Эталонные фичи | `reference-features.mdc` (заполнить пути в репо) |
| После правок кода | `post-change-lint.mdc` |
| Code review MR | skill `code-review` + `code-review-mr.mdc` |
| Валидация перед review | agent `build-verifier` |
| Техническое ретро | `/technical-retro` + skill `technical-retro` |

## Когда использовать `/task`

- Реализация, багфикс, миграция, тесты, ревью MR, CI-fix — **предпочтительно через `/task`**.
- Простой one-liner без архитектурного риска — можно без pipeline, если пользователь явно просит.
- Вопросы «как работает X» — ответ без `/task`.

## Pipeline routing

Intent detection, profiles (`full` / `standard` / `light`), and default steps — **only** in `agents/task-router.md`. Schema and examples — `agents/README.md`.

## Install

```bash
npx @bonesofspring/ai-rules init cursor --preset next
```

Копирует rules, commands, agents, hooks, skills, team, `hooks.json`, `BUGBOT.md`, `AGENTS.md`.
