globs: **/*.tsx,**/*.ts

## Body

# No `FC` / `React.FC`

When this rule applies, acknowledge: `Using .ai.local: no-react-fc(, …)*`.

Do **not** type React components as `FC`, `React.FC`, `FunctionComponent`, or `React.FunctionComponent`.

`FC` adds implicit `children`, is outdated for React 18+, and the rest of a typical repo already uses a plain arrow + props type.

## Required shape

```tsx
interface IProps {
  title: string
}

export const Example = ({ title }: IProps) => {
  return <s.Root>{title}</s.Root>
}
```

If there are no props:

```tsx
export const Example = () => <s.Root />
```

## Forbidden

```tsx
import { type FC } from 'react'

export const Example: FC<IProps> = ({ title }) => { /* … */ }
```

```tsx
export const Example: React.FC<IProps> = ({ title }) => { /* … */ }
```

## Notes

- Type props with `interface IProps` / `type TProps` (match the neighboring file).
- If the component accepts `children`, declare `children` explicitly on the props type — do not get it from `FC`.
