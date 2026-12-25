---
name: technical-retro
description: Facilitates technical retrospectives for tasks, sprints, incidents, releases, and agent-team pipelines. Use when the user asks for retro, postmortem, process review, or action items after delivery.
---

# Technical Retro

## Inputs

Ask for missing period, focus, task slug, participants, or format constraints. If a slug is provided, read `.cursor/team/tasks/<slug>/` artifacts and local git status/diff. Do not invent facts not present in artifacts or the user's message.

## Facilitation Principles

- Focus on process and system behavior, not blame.
- Separate facts, interpretations, and proposed actions.
- Balance what worked with what slowed delivery.
- Keep action items concrete, owned, and measurable.

## Default Structure

1. Goal and scope.
2. Timeline or factual observations.
3. What worked.
4. What hurt quality, speed, or confidence.
5. Root causes for the top one or two issues.
6. Experiments and action items.

## Agent Team Block

For `/task` pipelines, include router, analyst, developer, **build-verifier**, reviewer, QA/e2e, hooks, and rules.

## Preset feedback loop

If the same issue appeared in 2+ tasks, add section **Preset updates**:

- Proposed change to `.cursor/rules/`, `.cursor/agents/`, or `.cursor/skills/`
- One concrete diff or file path to update
- Whether it belongs in always-on rules vs globs vs skill

Do not apply preset changes without user approval.
