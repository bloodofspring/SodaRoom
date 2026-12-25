---
description: Prefer arrow functions when writing code
paths: []
impact: LOW
---

# Arrow functions

Prefer arrow syntax for new code in `app/src/**` where TypeScript/JavaScript allows it.

**Style enforcement:** detailed prefs live in ESLint (`app/eslint.config.mjs`) and Stylelint; after edits — **`post-change-lint`**. This rule is short intent — do not duplicate the linter.

## Exceptions

- Generators (`function*`)
- Class methods that need prototype `this`
- Rare hoisting / named `function` cases in the stack

## Incorrect

```ts
function formatLabel(id: string): string {
  return id.toUpperCase()
}
```

## Correct

```ts
const formatLabel = (id: string): string => id.toUpperCase()
```
