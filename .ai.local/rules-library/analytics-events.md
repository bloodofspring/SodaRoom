globs: app/src/analytics/**/*.ts,app/src/analytics/**/*.tsx,app/src/ui/**/*.ts,app/src/ui/**/*.tsx

## Body

# Analytics / telemetry events (team conventions template)

When emitting or changing an analytics/telemetry event, acknowledge: `Using .ai.local: analytics-events(, …)*`.

Events go through one owned module per domain — not scattered `pushEvent` / `track` calls in components.

## Rules

- Event modules live under `app/src/analytics/events/<domain>/` and expose `logX(...)` functions wrapping the analytics client (`pushEvent` or repo equivalent); payload types live in a sibling `*.types.ts`.
- Components emit events via a hook or store slice (`_complexSlices/Analytics` analog), not by importing the analytics client directly.
- Respect the repo's gating flag (e.g. `NEXT_PUBLIC_*_ANALYTICS_DISABLED`) and the init in the app root; do not initialize adapters twice.
- Deduplicate repeated events with the repo's cache idiom when it exists.
- **Never** put PD, medical/record text, raw auth tokens, or full URL search params into a payload. See the security rule's compliance section.
- Analytics is a side effect: cross-slice event emission belongs in listener middleware, not in a reducer (see `store-rtk`).
