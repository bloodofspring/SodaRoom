---
description: CSS property order and declaration hygiene — omit no-op values, round fractional px, keep a property only when it changes the used value
paths:
  - app/src/ui/**/*.styles.ts
  - app/src/ui/**/*.styles.tsx
  - app/src/ui/**/styles.ts
  - app/src/ui/**/styles.tsx
  - app/**/*.css
---

# CSS property order (as in Stylelint)

For CSS in `.css`, `styles.ts(x)`, `styled` / Linaria — property order matches the repo's Stylelint config (this preset's stack: **`app/.stylelintrc`** with `@sh/stylelint-config-react` → `stylelint-config-idiomatic-order`).

Do not duplicate the property list by hand. Auto-fix from `app/`: **`yarn lint:css --fix`** (or the repo package manager). Full gate — **`tooling-and-review/post-change-lint.md`**.

# Declarations

- Omit a property set to its initial value, or to the value the element already uses when the declaration is absent (`min-width: 0` on a block, `flex-direction: row`, `position: static`, `opacity: 1`, `font-weight: 400`).
- Keep a declaration that overrides a non-initial used value. On a flex or grid item, keep `min-width: 0`: it overrides the automatic minimum `auto`.
- Write every `px` length as an integer. Round a fractional literal to the nearest integer; a tie rounds away from zero (`max-width: 334.667px` → `335px`).
- After that initial-value pass, check every remaining declaration and delete it when removing it does not change the used value: a longhand already set by a shorthand in the same ruleset, a value already inherited, or a property with no effect in this formatting context.
- Stylelint order auto-fix does not remove these declarations. Delete them in the edit.
