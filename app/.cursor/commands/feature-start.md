---
name: feature-start
description: Legacy analyst-only feature intake. Prefer /task for new work because it uses router and dynamic pipeline.
---

# Feature start — legacy (analyst only)

> **Предпочтительно:** `/task <описание>` — router выберет роли и порядок автоматически.

Запуск **фазы анализа** без router. Родительский агент действует как оркестратор (см. `agent-team-orchestrator.mdc`).

## Что делать

1. Извлеки описание задачи из аргументов команды (всё после `/feature-start`).
2. Сгенерируй **slug** (kebab-case, до 48 символов) из заголовка задачи.
3. Создай каталог `.cursor/team/tasks/<slug>/` если его ещё нет.
4. Запиши `.cursor/team/active-task.json` → `{ "slug": "<slug>" }`.
5. Опционально: минимальный `pipeline.json` с фиксированными steps (analyst → developer → reviewer → qa-tester).
6. Вызови subagent **task-analyst** (Task tool) с полным описанием задачи и путём к артефактам.
7. Дождись завершения аналитика. **Не вызывай developer** на этом этапе.

## Human gate

После аналитика:

- Покажи пользователю ссылки на `brief.md` и `decomposition.md`.
- Попроси проверить и утвердить или прислать правки.
- Для продолжения: `/task-continue <slug>` или `/feature-continue <slug>`.

## Если slug уже существует

- Если `status.json` в `awaiting_approval` — предложи ревью или continue.
- Если задача в работе — спроси, продолжать или начать новый slug.
