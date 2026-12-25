---
name: feature-continue
description: Legacy alias for /task-continue that resumes a feature pipeline after human approval or pause.
---

# Feature continue — legacy alias

> **Предпочтительно:** `/task-continue <slug>` — то же поведение, учитывает `pipeline.json`.

Продолжение после human gate. Полная логика — в **`task-continue.md`**.

## Кратко

1. Прочитай `pipeline.json` (если есть) и `status.json`.
2. Сбрось `awaitingHumanGate`; определи следующий step по `pipelineIndex`.
3. Вызови subagent для `currentAgent`.
4. Hook продолжит цепочку при `autoChain: true`.

См. `task-continue.md` для деталей и таблицы handoff.
