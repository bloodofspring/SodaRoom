---
description: Avoid prop spread when passing props to components
paths:
  - app/src/**/*.tsx
---

# Do not use prop spread when passing props to components

When calling **custom** React components (PascalCase names: `IconBox`, `TextField`, your `FooBar`), **pass props explicitly**, not via spread (`{...props}`, `{...obj}`).

**For agents and review:** do not “simplify” JSX by building an object and spreading it — that violates this rule. If prop branching is long, use two explicit JSX blocks (`condition ? <A … /> : <B … />`) or separate small components, not `{...mergedProps}`.

## Why

- Explicit props make component dependencies obvious when reading code.
- Easier refactoring and usage search.
- Reduces the risk of accidentally passing extra or stale props.

## Repo enforcement

- For `app/src/ui/**/*.tsx`, ESLint rule `react/jsx-props-no-spreading` is enabled (`app/eslint.config.mjs`): linter and CI will catch violations.
- A legitimate local exception — a **single-line** `eslint-disable-next-line react/jsx-props-no-spreading` with a brief “why” comment; for rare wrappers, a file-level disable is acceptable (as in `PromocodeInput`).

## Examples

```tsx
// ❌ Bad
return <Child {...props} />

// ✅ Good
return <Child a={a} b={b} c={c} />
```

## Exceptions

- Passing props to a **native** DOM element (`<div {...rest} />`) is allowed if `rest` contains only valid HTML attributes.
- Delegating props in a wrapper is allowed if explicitly documented and justified; mark the file or line via ESLint-disable as above when needed.
