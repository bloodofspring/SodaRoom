globs: app/src/**/*.ts,app/src/**/*.tsx,storybook/stories/**/*.stories.tsx

## Body

# Component child decomposition (strict)

When this rule applies, acknowledge: `Using .ai.local: component-child-decomposition(, …)*`.

A subcomponent of a parent UI component **must** live in a dedicated `components/<Name>/` subfolder of the parent. Defining a subcomponent in the same file as the parent is a **forbidden** shortcut — it breaks the convention used by every other modal/card in the repo, makes the parent file mix orchestration with detail rendering, and prevents re-use of the child from sibling features.

This is enforced by the file structure visible in the working tree. A reviewer or `code-reviewer` agent who finds a subcomponent declared alongside the parent's main export must request changes with reference to this rule.

## File structure

```
Parent/
├── Parent.tsx                 ← public export, thin composition only
├── Parent.styles.ts           ← only styles used directly by Parent (Root, Title, layout shell, list)
├── index.ts                   ← re-export of Parent
└── components/
    └── Child/
        ├── Child.tsx          ← public export of the subcomponent
        ├── Child.styles.ts    ← styles specific to the child (its own Card, Icon, Title, etc.)
        ├── Child.utils.ts     ← OPTIONAL: pure helpers
        ├── Child.data.ts      ← OPTIONAL: lookup maps / constants
        └── index.ts           ← re-export of Child
```

- Child file name: `Child.tsx` (PascalCase, same as folder name). Styles: `Child.styles.ts` (prefixed with child name) to avoid collision when the parent also has a `styles.ts`.
- Parent uses `import { Child } from './components/Child'` (or `./components/Child/index`); never imports from `../Child.tsx` or `../../Child`.
- The child does not import from the parent's `styles.ts`. If both share a token, they each import it from the design-token source directly.
- `Child.utils.ts` / `Child.data.ts` are optional and only added when there are real helpers/maps. Do not create empty files.

## Subcomponents

A **subcomponent** is any JSX `<X .../>` (a) the parent repeats, (b) the parent passes resolved props to (instead of letting the child compute them), or (c) that owns its own layout/typography/visual contract. Inline JSX like `<s.Icon><img/></s.Icon>` is a styled element, not a subcomponent.

When the parent has more than one or two branches, several repeated JSX subtrees, or any non-trivial rendering block, that block **must** be extracted to a subcomponent in `./components/<Name>/`. The parent then becomes a thin switch — it owns the wiring, the wrapper, and the iteration that maps data into `<Child>` instances.

## Forbidden

```tsx
// ❌ Parent file with a co-located subcomponent
export const ItemsModal = () => (
  <Modal>
    {items.map((item) => (
      <s.Card key={item.id}>
        <s.Icon><s.IconImage src={...} /></s.Icon>
        <s.Body><s.Title>{item.title}</s.Title>...</s.Body>
      </s.Card>
    ))}
  </Modal>
)

// Declared in the same file — file structure is wrong
const CardItem = ({ item }) => <s.Card>...</s.Card>
```

## Correct

```tsx
// ItemsModal/ItemsModal.tsx
import { CardItem } from './components/CardItem'

export const ItemsModal = () => (
  <Modal>{items.map((i) => <CardItem key={i.id} item={i} />)}</Modal>
)

// ItemsModal/components/CardItem/CardItem.tsx
import * as s from './CardItem.styles'

export const CardItem = ({ item }: { item: TItem }) => <s.Card>...</s.Card>
```

## Why the rule is strict, not a preference

- **Diffability:** a change to the child shows up in `components/Child/Child.tsx`, not as noise in the parent file.
- **Reviewability:** the parent file stays short (~50 lines) and the reviewer reads orchestration without scrolling past detail rendering.
- **Re-use:** the child can be imported by other stories, modals, or pages without copy-paste.
- **Tests:** a child-only story (visual regression of the card alone) is possible without re-rendering the whole modal.
- **Lint / IDE:** per-folder patterns scale better than 200-line parent files mixing styles + helpers + subcomponents + data.
