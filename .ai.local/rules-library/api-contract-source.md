globs: app/src/api/**/*.ts,app/src/api/**/*.tsx,app/src/types/**/*.ts,app/src/types/**/*.tsx,app/src/mocks/**/*.ts,app/src/mocks/**/*.tsx

## Body

# API contract source is mandatory (no invented DTOs)

When changing DTOs, response types, mappers, or mocks, acknowledge: `Using .ai.local: api-contract-source(, …)*`.

## Rules

- Any new/changed DTO, response type, response mapper, or shared type **names its contract source** in the task brief: an OpenAPI path + schema (or the project's equivalent contract), or an explicit `no in-repo contract — capture is provisional` risk.
- The API-contract reviewer is **blocking** when the contract source is a capture and the DTO is new/changed → emit `changes_requested`, not advisory notes.
- Map only fields present in the contract source. Do not add a field that exists only in mockup copy or a guessed payload.
- Watch nullability / object-vs-scalar: verify against the contract schema, not a single capture (a capture cannot show absent/empty cases).
