---
description: Forms and validation — use the repo's form library + design-system fields + shared validators, not ad-hoc state
paths:
  - app/src/**/*Form*.tsx
  - app/src/**/*Form*.ts
  - app/src/**/*Modal*.tsx
impact: MEDIUM
---

# Forms and validation

Use the form solution already in the repo (`package.json` + the nearest form component). Do not hand-roll form state with `useState` when a form library is present.

## Rules

- One form-hook instance per form; register design-system fields through the library's controller/wrapper (controlled) — not a raw `<input>` when a DS field exists.
- Validate with the repo's resolver/schema library and reuse the shared validators under the repo's validation utils — never re-implement email / phone / date / length rules inline.
- Masked inputs (phone, date, card) go through the repo's mask library, not ad-hoc regex on change.
- Disable submit while `!isValid` / `isSubmitting`; surface field errors from the form library's error state.
- Keep side effects out of field components: the form owns `onSubmit`; data flows to store/API through the repo's layers (`architecture/architecture-boundaries-ui.md`).

## Accessibility

- Every field has a visible label and an associated error message; do not rely on placeholder-only labels.
- Field errors are announced and tied to the input; keep the DS field's wiring instead of a bespoke error node.

## Stack notes

- When the repo ships this preset's stack: form library `react-hook-form` + `yup` resolver; `mode: 'onTouched'`; use the repo equivalents otherwise.
- DS fields `app/src/ui/components/_form/**`; shared validators `app/src/lib/utils/validations/**`; masks `imask` / `react-imask` — the repo's own paths and mask library when its stack differs.

## Related

- `ui-and-accessibility/react-ui.md` — component structure and decomposition.
- `architecture/architecture-boundaries-ui.md` — no API/DTO in UI.

## Incorrect

```tsx
const [name, setName] = useState('')
```

## Correct

```tsx
const form = useForm({ mode: 'onTouched' })
```
