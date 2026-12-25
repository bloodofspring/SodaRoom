### Разница .mdc и .md в .cursor/rules

#### .md
Обычный markdown‑файл. Cursor видит его как документацию/контент, но не как правило, которое нужно автоматически применять.

#### .mdc
Специальный формат Cursor Rule:
- сверху обязателен YAML‑frontmatter с полями вроде description, globs, alwaysApply;
- файл лежит в .cursor/rules/;
- Cursor интерпретирует его как конфигурацию поведения ассистента для этого репо (автоматически подмешивает содержимое в контекст, когда правило подходит).

- То есть .mdc = “markdown + config для Cursor”, .md = просто текст без управляющего смысла для ассистента.

### С чего начать новую задачу

- **Команда агентов (рекомендуется):** `/task <описание>` — router выберет роли и порядок; при human gate — `/task-continue <slug>`. См. **`agent-team-orchestrator.mdc`** и `.cursor/team/README.md`.
- **Legacy:** `/feature-start` → `/feature-continue`.
- **Сквозной чеклист слоёв (для developer):** **`feature-delivery-workflow.mdc`**.

### Loading strategy

- **`alwaysApply: true`** (Cursor) / **без `paths:`** (Claude) — только базовые инварианты:
  - `next-app-core`, `post-change-lint`, `package-manager`, `code-quality-and-refactoring`
- **On-demand** — `agent-team-intake` (через orchestrator/commands), `agent-team-orchestrator`, architecture, imports, UI, tests, feature-delivery-workflow, reference-features, next-app-router, react-a11y-coding
- **Skills** — длинные процедуры (`feature-delivery`, `code-review`, …)

### UI edit bundle (consolidated globs)

При правке `app/src/ui/**/*.tsx` подгружается **уменьшенный** набор (не весь `app/src/**`):

| Rule | Globs | Назначение |
|------|-------|------------|
| `react-ui.mdc` | `app/src/ui/**` | Структура, стили, пропсы |
| `architecture-boundaries-ui.mdc` | `app/src/ui/**` | Slim границы UI-слоя |
| `react-a11y-coding.mdc` | `app/src/ui/**` | A11y |
| `navigation-router-ui.mdc` | `app/src/ui/**/*.tsx` | Краткий ориентир навигации |
| `no-props-spread.mdc` | `app/src/**/*.tsx` | Явные пропсы |
| `arrow-functions.mdc` | `app/src/**` | Синтаксис |

**Не грузятся на типичный UI edit:** `architecture-boundaries` (api/store/types/lib), `layer-barrel-exports` (только `index.ts`), `navigation-router-stack` (только `app/src/app/**`), `no-cross-component-styles-import` (consolidated в `react-ui`).

`css-property-order-stylelint.mdc` — только на `styles.ts` / `.css`.

### Эталонные фичи

Заполните **`reference-features.mdc`** (TBD → реальные пути) после `init` в целевом репо.

### Каталог ключевых правил

| Файл | Назначение |
|------|------------|
| `reference-features.mdc` | Эталонные пути UI/store/API/types/tests |
| `next-app-router.mdc` | App Router, RSC, loading/error |
| `react-a11y-coding.mdc` | A11y при написании UI |
| `feature-delivery-workflow.mdc` | Сквозной чеклист (on-demand, не always-on) |
| `agent-team-intake.mdc` | Подсказка `/task` при work-запросе (on-demand, через orchestrator) |
| `package-manager.mdc` | Перед `install` / `run` в терминале определить менеджер пакетов репо (lockfile, `packageManager`) и использовать только его |
| `agent-team-orchestrator.mdc` | `/task`, router, `pipeline.json`, build-verifier, parallel steps |
| `next-app-core.mdc` | Стек, слои, карта каталогов (alwaysApply) |
| `post-change-lint.mdc` | **Обязательный** прогон ESLint + Stylelint после любых изменений кода |
| `architecture-boundaries-ui.mdc` | Slim границы UI при правках компонентов |
| `architecture-boundaries.mdc` | Полная карта UI / store / API (api, store, types, lib) |
| `navigation-router-ui.mdc` | Навигация в UI-компонентах (slim) |
| `navigation-router-stack.mdc` | Полный аудит стека навигации (App Router / SPA) |
| `http-client.mdc` | Один HTTP‑стек, контракты из `@/types`, без разбросанного низкоуровневого API |
| `api-services.mdc` | Сервисы, мапперы, вызовы через прикладные API‑клиенты |
| `store-rtk.mdc` | Redux Toolkit, thunk’и, типизация ошибок/ответов как в коде репо |
| `public-imports.mdc` | Импорты `@/types`, `@/types/enums`, `@/api` (вне `app/src/api/**`); stubs: `types-public-imports.mdc`, `api-public-imports.mdc` |
| `layer-barrel-exports.mdc` | Двухуровневые barrel для слоёв с public API (`@/api`, `@/types`, `@/core`, …) |
| `types-jsdoc.mdc` | JSDoc для типов в `app/src/types` (русский текст, `[computed]`, без `@param`/`@returns`) |
| `no-type-assertion-as-import-export.mdc` | Ограничение `as`, в т.ч. `instanceof` для ошибок транспорта в `catch` |
| `code-review-mr.mdc` | Чеклист ревью MR, в т.ч. HTTP‑клиент и тесты |
| `tests-unit.mdc` | Unit‑тесты и behavior‑тесты HTTP‑клиента |
| `playwright-agents.mdc`, `tests-e2e-structure.mdc` | E2E |
| `react-ui.mdc` | React/Next UI: структура компонентов, соседние `ComponentName.data.ts` / `.utils.ts`, стили, пропсы |

**Коллизии формулировок:** импорт типов и API — источник правды **`public-imports.mdc`**; дублирует ESLint `no-restricted-imports` в `app/eslint.config.mjs`.

Задачи на **сеть, замену HTTP‑библиотеки, новые эндпоинты**: опираться на **`http-client.mdc`** + **`api-services.mdc`** + **`store-rtk.mdc`**.
