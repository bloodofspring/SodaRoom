# `.cursor/agents` (preset next)

Ролевые subagents для командного пайплайна Cursor.

## Planning and routing

| Agent | Файл | Production-код |
|-------|------|----------------|
| Router | `task-router.md` | no |
| Аналитик | `task-analyst.md` | no |
| Архитектор | `solution-architect.md` | no |
| Migration planner | `migration-specialist.md` | no |
| API contract reviewer | `api-contract-reviewer.md` | no |

## Implementation and CI

| Agent | Файл | Production-код |
|-------|------|----------------|
| Debugger | `debugger.md` | minimal fix only |
| CI investigator | `ci-investigator.md` | minimal CI fix only |
| Build verifier | `build-verifier.md` | no |
| Разработчик | `feature-developer.md` | yes |

## Review specialists

| Agent | Файл | Production-код |
|-------|------|----------------|
| Ревьюер | `code-reviewer.md` | no |
| A11y reviewer | `accessibility-reviewer.md` | no |
| Security reviewer | `security-reviewer.md` | no |
| Performance auditor | `performance-auditor.md` | no |

## Testing

| Agent | Файл | Production-код |
|-------|------|----------------|
| QA | `qa-tester.md` | tests only |
| Unit planner | `unit-test-planner.md` | no |
| Unit generator | `unit-test-generator.md` | tests only |
| Unit healer | `unit-test-healer.md` | tests only |
| Playwright planner | `playwright-test-planner.md` | e2e plans only |
| Playwright generator | `playwright-test-generator.md` | e2e tests only |
| Playwright healer | `playwright-test-healer.md` | e2e fixes only |

## Documentation

| Agent | Файл | Production-код |
|-------|------|----------------|
| Tech writer | `tech-writer.md` | docs only |

Копируется в `.cursor/agents/` при `ai-rules init cursor --preset next`.

## Оркестрация

| Command | Назначение |
|---------|------------|
| `/task <desc>` | Router → dynamic pipeline → первый agent |
| `/task-continue <slug>` | После human gate |
| `/feature-start`, `/feature-continue` | Legacy (совместимость) |

Правило: `agent-team-orchestrator.mdc`. План: `pipeline.json` в `.cursor/team/tasks/<slug>/`.

## Pipeline routing

**Source of truth:** intent table, profiles (`full` / `standard` / `light`), and default steps — **`task-router.md`** only. Do not duplicate intent→pipeline tables in entry docs.

## pipeline.json reference

### Top-level fields

| Field | Required | Description |
|-------|----------|-------------|
| `slug` | yes | Task identifier |
| `intent` | yes | From router intent detection |
| `profile` | no | `full` \| `standard` \| `light` — see `task-router.md` § Pipeline profiles |
| `summary` | yes | One-line task summary |
| `steps` | yes | Ordered agent steps |
| `humanGates` | no | e.g. `["after:task-analyst"]` |
| `autoChain` | no | Default `true` |
| `skipped` | no | Roles skipped with reason |

### Step fields

| Field | Required | Description |
|-------|----------|-------------|
| `agent` | yes | Subagent name (kebab-case) or array for `parallel: true` |
| `label` | yes | Short human-readable step name |
| `scope` | no | e.g. `unit-in-dev`, `e2e-only`, `regression`, `full` |
| `skipIf` | no | `debugger.fixed` \| `ci-investigator.resolved` |
| `parallel` | no | When `true` and `agent` is array — invoke all in one turn |

### Minimal template

```json
{
  "slug": "<slug>",
  "intent": "feature",
  "summary": "One-line task summary",
  "steps": [
    { "agent": "task-analyst", "label": "Clarify and decompose" },
    { "agent": "feature-developer", "label": "Implement + unit tests", "scope": "unit-in-dev" },
    { "agent": "build-verifier", "label": "Lint, type-check, unit smoke" },
    { "agent": "code-reviewer", "label": "Code review" }
  ],
  "humanGates": ["after:task-analyst"],
  "autoChain": true,
  "skipped": []
}
```

### Example: parallel reviewers

```json
{
  "intent": "feature",
  "steps": [
    { "agent": "task-analyst", "label": "Clarify" },
    { "agent": "feature-developer", "label": "Implement", "scope": "unit-in-dev" },
    { "agent": "build-verifier", "label": "Validation gate" },
    {
      "agent": ["accessibility-reviewer", "security-reviewer"],
      "parallel": true,
      "label": "A11y and security"
    },
    { "agent": "code-reviewer", "label": "Review" }
  ],
  "humanGates": ["after:task-analyst"]
}
```

### Example: bugfix skipIf

```json
{
  "intent": "bugfix",
  "steps": [
    { "agent": "debugger", "label": "Root cause" },
    { "agent": "feature-developer", "label": "Fix if needed", "skipIf": "debugger.fixed" },
    { "agent": "build-verifier", "label": "Validation" },
    { "agent": "code-reviewer", "label": "Review" }
  ],
  "humanGates": []
}
```

### Initial status.json

```json
{
  "slug": "<slug>",
  "intent": "<intent>",
  "pipelineIndex": 0,
  "currentAgent": "<steps[0].agent>",
  "phase": "executing",
  "state": "in_progress",
  "awaitingHumanGate": false,
  "updatedAt": "<ISO8601>"
}
```
