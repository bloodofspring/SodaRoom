# Agent team artifacts

Каталог артефактов пайплайна «команда агентов» Cursor.

## Layout

```
.cursor/team/
  active-task.json
  fixtures/                  # pipeline profile examples (feature-full, feature-light, bugfix-standard)
  tasks/
    <slug>/
      pipeline.json
      status.json
      brief.md
      decomposition.md
      debug-report.md          # fixApplied: true/false
      validation-report.md     # build-verifier: PASS | FAIL
      architecture.md
      migration-plan.md
      ci-report.md
      a11y-review.md
      perf-report.md
      security-review.md
      api-contract-review.md
      unit-test-plan.md
      documentation.md
      review.md
```

## pipeline.json schema

```json
{
  "slug": "order-history-date-filter",
  "intent": "feature",
  "summary": "Add date filter to Order History",
  "steps": [
    { "agent": "task-analyst", "label": "Clarify and decompose" },
    { "agent": "feature-developer", "label": "Implement + unit tests", "scope": "unit-in-dev" },
    { "agent": "build-verifier", "label": "Validation gate" },
    { "agent": "code-reviewer", "label": "Code review" },
    { "agent": "qa-tester", "label": "E2E", "scope": "e2e-only" }
  ],
  "humanGates": ["after:task-analyst"],
  "autoChain": true,
  "skipped": []
}
```

### Step fields

| Field | Description |
|-------|-------------|
| `agent` | kebab-case name or array when `parallel: true` |
| `label` | Human-readable step name |
| `scope` | Passed to agents (e.g. `unit-in-dev`, `e2e-only`) |
| `skipIf` | `debugger.fixed` \| `ci-investigator.resolved` |
| `parallel` | Invoke all `agent` values in one parent turn |

## status.json (pipeline mode)

```json
{
  "slug": "order-history-date-filter",
  "intent": "feature",
  "pipelineIndex": 0,
  "currentAgent": "task-analyst",
  "phase": "executing",
  "state": "in_progress",
  "awaitingHumanGate": false,
  "parallelCompleted": [],
  "retryAfterFix": null,
  "updatedAt": "2026-05-29T12:00:00.000Z"
}
```

### phase

Prefer **`executing`** for pipeline mode. Legacy: `analysis`, `development`, `review`, `testing`, `done`.

### state

| Value | Description |
|-------|-------------|
| `in_progress` | Current step running |
| `completed` | Current step finished |
| `awaiting_approval` | Human gate; use `/task-continue` |
| `changes_requested` | Reviewer requires fixes |
| `validation_failed` | build-verifier failed |
| `approved` | Legacy continue |

## Workflow entry

```bash
/task <описание задачи>
/task-continue <slug>
/technical-retro <slug>
```

Legacy: `/feature-start`, `/feature-continue`.

## Git

Commit task artifacts if you want them to survive `ai-rules clean cursor`. Or copy finished tasks to `docs/agent-workflow/tasks/<slug>/`.
