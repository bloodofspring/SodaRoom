---
description: "Preset authoring: forbid cross-stack agent/path leakage in hooks and agents."
paths:
  - packages/ai-rules/presets/**/*
  - packages/ai-rules/scripts/**/*
  - packages/ai-rules/docs/**/*
---

<!-- shared-core: meta/preset-no-cross-stack-leakage.md -->

# Preset no cross-stack leakage

Ban leakage of stack-specific names, paths, and handoff stems across presets.

## Principles

- `next` must not require iOS-only or Android-only agents/tooling (`xcuitest-*`, `instrumentation-test-*`, `xcodebuild` as required handoff, Keychain-only rules).
- `nuxt` must not require iOS-only or Android-only agents/tooling (`xcuitest-*`, `instrumentation-test-*`, `xcodebuild` as required handoff, Keychain-only rules).
- `svelte` must not require iOS-only or Android-only agents/tooling (`xcuitest-*`, `instrumentation-test-*`, `xcodebuild` as required handoff, Keychain-only rules).
- `ios-swift` must not ship Playwright handoffs, Android `instrumentation-test-*` handoffs, or Next lint recipes as required commands.
- `android-kotlin` must not ship Playwright, XCUITest, `xcodebuild`, or Next lint recipes as required handoffs.
- `go` / `java` / `php-hexagonal` / `php-laravel` / `mcp-ts` must not ship Playwright, XCUITest, Android instrumentation agents, Next lint recipes, or `xcodebuild`/`SwiftLint` as required handoffs.
- `mcp-ts` must not ship Go tool commands (`go test`, `go vet`, `golangci-lint`) or `integration-test-*` agents as required delivery gates.
- Shared core must not embed stack paths (`app/src/**`, `Features/**`, `playwright`, `xcodebuild`).
- Storybook / Chrome DevTools MCP must **not** be required handoffs or agent stems (`storybook-reviewer`) on backend or mobile stacks. Frontend overlay mentions in `MCP.md` / `mcp-usage` Stack notes are OK.

## Forbidden in ios-swift hooks/agents (FAIL)

In ios-swift `chain-team-phases.sh` / agent handoffs (Cursor + Claude):

- `playwright-test-`, `playwright-agents`, `playwright-e2e`, `user-playwright`
- `instrumentation-test-` as required Android handoffs
- `app/__tests__/e2e` as a required path
- Positive yarn recipes `lint:js` / `lint:css` as commands to run (negation prose alone is weak — prefer zero occurrences)

Required instead: `xcuitest-test-*` stems; build-verifier mentions `xcodebuild` or `post-change-build` / `xcode-tooling`.

## Forbidden in android-kotlin hooks/agents (FAIL)

In android-kotlin `chain-team-phases.sh` / agent handoffs (Cursor + Claude):

- `playwright-test-`, `playwright-agents`, `playwright-e2e`, `user-playwright`
- `app/__tests__/e2e` as a required path
- `xcuitest-test-`, positive `xcodebuild` / `SwiftLint` as required handoffs
- Positive yarn recipes `lint:js` / `lint:css` as commands to run

Required instead: `instrumentation-test-*` stems; build-verifier mentions `gradle-tooling` and/or `post-change-build` (Gradle wrapper discovery — not `xcodebuild` as the default gate).

## Forbidden in next hooks/agents (FAIL when present as required)

- `xcuitest-test-` / `instrumentation-test-` as handoff stems
- Requiring `xcodebuild` / SwiftLint as the default post-change gate for Next app work

## Forbidden in nuxt hooks/agents (FAIL when present as required)

- `xcuitest-test-` / `instrumentation-test-` as handoff stems
- Requiring `xcodebuild` / SwiftLint as the default post-change gate for Nuxt app work
- Frontend profile mirrors `next`: Playwright / `lint:js` / `lint:css` allowed

## Forbidden in svelte hooks/agents (FAIL when present as required)

- `xcuitest-test-` / `instrumentation-test-` as handoff stems
- Requiring `xcodebuild` / SwiftLint as the default post-change gate for SvelteKit app work
- Frontend profile mirrors `next` / `nuxt`: Playwright / `lint:js` / `lint:css` allowed

## Forbidden in go / java / php-hexagonal / php-laravel hooks/agents (FAIL)

Shared backend-stack bans (`go`, `java`, `php-hexagonal`, and `php-laravel`):

- `playwright-test-`, `playwright-e2e`, `user-playwright`, `app/__tests__/e2e`
- Positive yarn recipes `lint:js` / `lint:css`
- `xcuitest-test-`, `instrumentation-test-`, `xcodebuild`, `SwiftLint` as required handoffs
- Agent files `accessibility-reviewer`, `mockup-reviewer`, `ux-designer` (no UI surface)
- Required `skills/ux-design`, required `rules/ux-design`, or required pipeline handoff stem `ux-design`

Required instead: `integration-test-*`; build-verifier / `post-change-test` plus stack tooling — `go-tooling` (`go test`, `go vet`), `java-tooling` (`mvn test` / `./gradlew test`), or `php-tooling` (`php artisan test` / `composer test` / `vendor/bin/phpunit`).

## Forbidden in mcp-ts hooks/agents (FAIL)

Same UI/mobile bans as backend stacks, plus:

- `playwright-test-`, `playwright-agents`, `playwright-e2e`, `user-playwright`, `app/__tests__/e2e`
- Positive yarn recipes `lint:js` / `lint:css` as required gates
- `xcuitest-test-`, `instrumentation-test-`, `xcodebuild`, `SwiftLint` as required handoffs
- Go tool commands as required MCP delivery gates: `go test`, `go vet`, `golangci-lint`
- Agent files: `playwright-test-*`, `xcuitest-test-*`, `instrumentation-test-*`, `integration-test-*`, `accessibility-reviewer`, `mockup-reviewer`, `ux-designer`
- Required `skills/ux-design`, required `rules/ux-design`, or required pipeline handoff stem `ux-design`

Required instead: package-manager–discovered typecheck/test (`mcp-ts-tooling`, `post-change-test`); Phase 1 gates `build-verifier` + `security-reviewer`.

## Soft / document

- Mentioning the other stack in **docs** comparing presets is OK.

## Chain fork

`hooks/chain-team-phases.sh` must differ **byte-wise** pairwise among `next`, `nuxt`, `svelte`, `ios-swift`, `android-kotlin`, `go`, `java`, `mcp-ts`, `php-hexagonal`, and `php-laravel` (per platform). Released Mavis/OpenCode stacks must also differ from the Cursor and Claude twins of the same stack.
