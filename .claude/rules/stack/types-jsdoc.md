---
description: JSDoc style for domain and transport types in app/src/types
paths:
  - app/src/types/**/*.ts
---

# Type documentation in `app/src/types`

When adding or substantially changing types in this layer, follow the JSDoc convention already used in the repo — read neighbouring `*.types.ts` files first.

## Language and form

- Comment text in the project locale (as enforced by repo lint/conventions; default English), brief: what the type or field means in the domain or API contract.
- Plain text in `/** … */`; tags like `@param`, `@returns`, `@see` are not needed for type descriptions.

## Exported `type` / `interface`

- A `/** … */` block directly before the declaration when the purpose is not obvious from the name.
- Data source, constraints, or other non-obvious details — a second paragraph in the same block.
- Nested object types in the same file get their own block above their declaration.

## Fields

- Follow the repo's existing JSDoc convention; document only non-obvious meaning (units, invariants, formats, domain terms). Do not restate the field name or type.
- A field that does not come from the backend as-is but is computed or enriched on the frontend (mapper, selector, UI) — start the description with the `[computed]` prefix.
- State data formats in the text, e.g. date `YYYY-MM-DD`.

```ts
/** Birth date, `YYYY-MM-DD` */
birthDate: string
```

## Classes and other declarations

- Classes (e.g. transport errors): when changing the public API, a short block above the class; public fields follow the field rules above.

## `enum`

- A short description above a new enum when its purpose is not obvious from the name. UI labels — as established in the repo (e.g. `*Names` objects next to the enum).

## Agent practice

- When editing a file that already has such comments, keep its style.
- One or two sentences per type, one line per field; longer only for a genuinely complex domain caveat.

See also imports and barrel: `architecture/public-imports.md`.
