---
name: task-continue
description: Continue an agent-team task after a human gate, pause, or review changes request using pipeline.json and status.json.
---

# Task continue — после human gate или паузы

Продолжение пайплайна из `pipeline.json`. Алиас по смыслу: `/feature-continue`.

## Аргументы

`<slug>` — идентификатор задачи.

## Preconditions

1. Прочитай `.cursor/team/tasks/<slug>/pipeline.json` и `status.json`.
2. Продолжай если:
   - `awaitingHumanGate: true` или `state: awaiting_approval`, **или**
   - `state: changes_requested` (после review), **или**
   - задача прервана и нужно возобновить с `pipelineIndex`.

## Алгоритм

1. Запиши `.cursor/team/active-task.json` → `{ "slug": "<slug>" }`.
2. Сбрось gate: `awaitingHumanGate: false`.
3. Определи **следующий шаг**:
   - После approval analyst/architect: `pipelineIndex + 1` → следующий agent в `steps`.
   - После `changes_requested`: снова **feature-developer** (тот же index или найди developer в steps).
4. Обнови `status.json`:
   ```json
   {
     "pipelineIndex": <n>,
     "currentAgent": "<steps[n].agent>",
     "phase": "executing",
     "state": "in_progress",
     "awaitingHumanGate": false
   }
   ```
5. Вызови subagent для `currentAgent` с контекстом slug и артефактов.
6. Hook `chain-team-phases.sh` продолжит цепочку по `pipeline.json`, если `autoChain: true`.

## Артефакты для handoff

| Agent | Прочитать |
|-------|-----------|
| feature-developer | brief.md, decomposition.md, validation-report.md (if retry), review.md (if retry), architecture.md |
| build-verifier | git diff, decomposition.md |
| code-reviewer | brief.md, validation-report.md, git diff |
| qa-tester | brief.md, decomposition.md, scope from pipeline step |
