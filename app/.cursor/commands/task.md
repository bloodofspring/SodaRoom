---
name: task
description: Route a natural-language task through the agent-team pipeline: task-router, pipeline.json, and the first planned specialist.
---

# Task — единая точка входа (router + pipeline)

Главная команда для постановки задачи. Родительский агент = оркестратор (`agent-team-orchestrator.mdc`). Intake для work-запросов без `/task` — `agent-team-intake.mdc`.

## Аргументы

Всё после `/task` — описание задачи на естественном языке.

Примеры:

- `/task Добавить фильтр по дате в Order History`
- `/task Order History падает при пустом списке — пофикси`
- `/task CI упал на type-check в PR`
- `/task Миграция HTTP-клиента на fetch`
- `/task Проверь a11y формы логина`
- `/task Покрой unit-тестами mapper payments`
- `/task Напиши changelog для релиза фильтров`
- `/task Сделай ревью моих изменений в store/orders`
- `/task Напиши e2e для сценария оплаты`

## Алгоритм

1. **Slug** — kebab-case из описания (≤48 символов). Создай `.cursor/team/tasks/<slug>/`.
2. **Router** — вызови subagent **task-router** с описанием задачи и путём к slug.
3. **План** — покажи пользователю таблицу из `pipeline.json`: intent, steps, skipped, humanGates.
4. **Intent retro** — если `intent === "retro"`, выполни `/technical-retro` и **остановись**.
5. **Старт** — вызови subagent для `pipeline.steps[0].agent`:
   - передай slug, пути к артефактам, scope из step (если есть);
   - обнови `status.json`: `pipelineIndex: 0`, `currentAgent`, `state: in_progress`.
6. **Human gate** — если после текущего шага есть gate в `humanGates` (`after:<agent>`), после завершения агента **остановись** и попроси `/task-continue <slug>` (или `/feature-continue <slug>`).

## Не делать

- Не вызывать developer до router и (если в pipeline) analyst/architect.
- Не hardcode порядок ролей — только `pipeline.json`.
- Не пропускать human gate без явного continue.

## Если slug занят

- `awaitingHumanGate` / `state: awaiting_approval` → предложи ревью артефактов или `/task-continue <slug>`.
- `in_progress` → спроси: продолжить или новый slug.

## Legacy

`/feature-start` и `/feature-continue` остаются совместимыми; для новых задач предпочитай `/task`.
