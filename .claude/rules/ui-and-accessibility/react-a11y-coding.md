---
description: Accessibility when writing React UI — semantics, forms, focus, keyboard
paths:
  - app/src/ui/**/*.tsx
  - app/src/ui/**/*.ts
---

# A11y when developing UI

The reviewer (`accessibility-reviewer`) checks the diff; these rules apply **while writing** code.

## Semantics and ARIA

- Prefer **native elements** (`button`, `a`, `label`, `input`) over `div` with `onClick`.
- **`role` / `aria-*`** — only when there is no native equivalent; do not duplicate what semantics already provide.
- Headings — `h1`–`h6` hierarchy without skipping levels for styling.

## Forms

- Every input is associated with a **`label`** (`htmlFor` / `id` or wrapper).
- Error messages — **`aria-describedby`**, `aria-invalid` on validation errors.
- Submit vs button — explicit `type`.

## Keyboard and focus

- All interactive elements are **reachable via Tab** and activatable with Enter/Space where expected.
- **Modals/drawers** — focus trap, return focus to trigger on close, Esc closes (if UX allows).
- Do not remove visible **focus outline** without an accessible custom focus style.
- **Async loading must not drop focus.** Never pass `disabled` to the control that triggered an in-flight request; keep it focusable and put `aria-busy` on the results region. Keep pagination metadata stable so the pager does not unmount. When the triggering control unmounts (for example a retry button while loading), move focus to the block heading; do not autofocus on initial mount.

## Content

- Images — **`alt`** (empty `alt` only for decorative images).
- Icon buttons — **`aria-label`** or visually hidden text.
- Dynamic updates — `aria-live` for critical status/error (use sparingly).

## Verification

- When unsure — devtools a11y tree or `accessibility-reviewer` in the pipeline for UI-heavy features.
