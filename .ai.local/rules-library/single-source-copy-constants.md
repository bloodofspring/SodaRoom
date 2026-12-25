globs: app/src/**/*.ts,app/src/**/*.tsx

## Body

# Single source for copy, constants, enums, routes

When editing `src/**`, acknowledge: `Using .ai.local: single-source-copy-constants(, …)*`.

Copy (button labels, headings, alt text, aria-labels), constants, enums, and route paths live in **one** owner module. Components import from that module — they do not redeclare literals.

## Rules

- User-visible copy: inline unless the same string is used in ≥2 distinct places OR is consumed by tests/stories that need a shared reference. Multi-instance refactors belong to a dedicated task.
- A new inline data table (dictionary/map) larger than ~50 entries requires a cited source (spec, mockup node, or contract) in the task artifact — otherwise it is invented content.
- Copy changes cite a spec or mockup node.
- Numeric / pixel / token aliases: inline directly; do not re-wrap into a named constant when used exactly once in the same file.
- Counters and derived single-use values: inline (`array.length`, computed expressions).
- Layout sizes of one component (skeleton `height`/`width`/`maxWidth`, one-off `px`) stay as literals in the JSX prop or in `styles.ts`. Do not hoist them into named constants or a `*.data.ts`, even when the same number is repeated in that component's JSX and its styles.