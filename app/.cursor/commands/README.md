# Cursor commands (next preset)

Slash-команды копируются в `.cursor/commands/` при `ai-rules init cursor --preset next`.

## Команда агентов

| Command | Назначение |
|---------|------------|
| **`/task <описание>`** | **Главная точка входа:** router → pipeline.json → нужные роли по порядку |
| `/task-continue <slug>` | После human gate или паузы |
| `/feature-start <описание>` | Legacy: только analyst (без router) |
| `/feature-continue <slug>` | Alias task-continue |
| `/technical-retro [slug]` | Ретро; с slug — блок «Работа агентов» |

## Примеры `/task`

```
/task Добавить фильтр по дате в Order History
→ analyst → developer → reviewer → QA

/task Order History падает при пустом списке
→ debugger → developer → reviewer → QA (regression)

/task CI упал на lint в PR #142
→ ci-investigator → developer → reviewer

/task Миграция на Next.js 15
→ analyst → migration-specialist → developer → reviewer → QA

/task Проверь доступность модалки оплаты
→ analyst → developer → a11y-reviewer → code-reviewer

/task Покрой unit-тестами mapper orders
→ unit-planner → unit-generator

/task Напиши README для новой фичи фильтров
→ analyst → tech-writer

/task Сделай ревью изменений в store/orders
→ reviewer only
```

## Связанные файлы

- Subagents: `../agents/` (20 ролей, включая `task-router.md`)
- Оркестратор: `../rules/agent-team-orchestrator.mdc`
- Skills: `../skills/` (`feature-delivery`, `code-review`, `debug-investigation`, `ci-investigation`, `unit-testing`, `playwright-e2e`, `technical-retro`)
- Артефакты: `../team/README.md` (`pipeline.json`, `status.json`)
- Hooks: `../hooks.json`, `../hooks/chain-team-phases.sh`

Создавать и редактировать команды можно через `/commands` в Cursor или напрямую в этой папке пресета.
