# `.opencode/skills` (preset next)

Long workflows stay here, not in always-on rules. Same skill set as the Claude twin.

| Skill | When to use |
|-------|-------------|
| `feature-delivery` | End-to-end feature work across types, API, store, UI, tests |
| `spec-authoring` | Author or bootstrap docs/specs (INDEX, page/feature templates); `/spec-start` / analyst author mode |
| `spec-discovery` | Opt-in research-before-spec in analyst author mode (claim ledger; not default `/task` consume) |
| `mockup-review` | Figma mockup review: DS, coverage, viewports (standalone or embedded) |
| `figma-fidelity` | Post-implementation Figma-fidelity gate (G0..G6: screenshot/value/state/structural diffs + freeze) + UI-WP Definition of Done |
| `ux-design` | Behavioral UX synthesis/review via task-analyst (standalone or embedded; no Figma MCP) |
| `code-review` | MR/diff review using project architecture and test standards |
| `debug-investigation` | Reproducing and fixing bugs with root-cause evidence |
| `ci-investigation` | Diagnosing and fixing failing CI checks on PRs/branches |
| `unit-testing` | Planning, generating, or healing unit test coverage |
| `playwright-e2e` | Planning, generating, or healing Playwright e2e coverage |
| `technical-retro` | Technical retrospective for a task, sprint, incident, or agent pipeline |
| `write-adr` | Author an Architecture Decision Record (context / decision / consequences) |
| `react-performance` | Implementer checklist: bundle, RSC/client, memo, waterfalls, CWV (not a perf audit agent) |

Skills are copied to `.opencode/skills/` by `ai-rules init opencode --preset next`.
