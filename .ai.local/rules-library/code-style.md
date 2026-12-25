globs: app/src/**/*.ts,app/src/**/*.tsx,app/__tests__/**/*.ts,app/__tests__/**/*.tsx

## Body

# Code style (team conventions template)

When editing TS/TSX, acknowledge: `Using .ai.local: code-style(, …)*`.

The preset is generic. This repo has its own naming and file shapes — **open the nearest analog in the same layer and mirror it**. Where a preset example differs, this rule wins.

## Reference analogs (mirror these)

| Layer | Analog |
|-------|--------|
| UI page | `app/src/ui/pages/<Domain>/` |
| UI component | `app/src/ui/components/<Name>/` |
| Store slice | `app/src/store/slices/<Domain>/` |
| API service | `app/src/api/services/<Service>/<Domain>/` |
| Types | `app/src/types/<Entity>.types.ts` |
| Unit tests | `app/__tests__/unit/<mirrored path>/` |

## Naming

- Domain types — `T` prefix: `TAnalysis`, `TUserProfile`. Transport/response types — `T…Response` (`TAnalysisResponse`).
- Interfaces / props — `I` prefix: `interface IProps`, `IRootState`.
- DTO → domain mappers — verb `format`: `formatAnalysis`, `formatBiomarkers`. Not `map…`.
- Endpoint constants — `SCREAMING_SNAKE` + `_ENDPOINT` (`DOMAIN_ANALYSIS_ENDPOINT`); dynamic — `prepare…Endpoint`.
- No `FC` / `React.FC` (see `no-react-fc`).

## Components

- `export const X = ({ ... }: IProps) => (...)`; no `FC`.
- Styles: a sibling styles module; root export `Root`.
- Local children in `./components/<Name>/`: `Name.tsx` + `styles.ts` (or `Name.styles.ts` when the parent already has a `styles.ts`) + optional `Name.data.ts` / `Name.utils.ts` / `Name.hooks.ts` + `index.ts`. **Strictly forbidden:** declaring a subcomponent in the same file as the parent — see `component-child-decomposition`.
- Layout sizes of one component (skeleton `height` / `width` / `maxWidth`, one-off `px`) stay as literals in the JSX prop or in `styles.ts`. Do not hoist them into `SCREAMING_SNAKE` constants or a `*.data.ts`.
- `*.data.ts` is for copy, labels, lookup maps, and values imported by another module. A file that only names pixels is overhead — delete it and inline.

## API layer (`app/src/api/services/<Service>/<Domain>/`)

- `<Domain>.apiMethods.ts` — `export const XxxApiMethods = { fetchX, createX, saveX, deleteX: async (...) => { … } }`.
- `<Domain>.endpoints.ts` — path constants.
- `<Domain>.responseTypes.ts` — `T…Response` (DTO).
- `<Domain>.responseMappers.ts` — `formatXxx(data: T…Response): T…`.
- `index.ts` — re-export the four above.
- Cross-entity mappers — `_shared/<Entity>/<Entity>.responseMappers.ts`.
- Outside the layer, import only from the `@/api` barrel.

## Store (`app/src/store/slices/<Domain>/`)

- Folder: `<Domain>.ts` (slice + thunks + selectors), `types.ts`, `utils.ts`, `index.ts` barrel.
- Slice named `xxxSlice`, re-exported via the barrel; not a default export.
- Thunks: `fetchX` / `createX` / `saveX` / `deleteX`; error typing via `rejectWithValue`.
- Selectors: curried `xxxSelector = (args) => (state: IRootState) => …`; memoize derived values with `createSelector`.
- Local `interface IRootState { <sliceName>: TState }` in the slice file; state shape typed in `types.ts`.
- Errors: follow the existing slice pattern; do not rewrite the error model in a point task.
- Domain comments — in the project language.

## Types (`app/src/types`)

- Project-language JSDoc; `[computed]` prefix on frontend-derived fields; `Xxx.types.ts` or a folder + barrel `index.ts`.

## Tests

- Mirrored path `app/__tests__/unit/<rel>`, `*.spec.ts(x)`; project-language `describe` / `it`.

## Format

- Prettier: no semicolons, single quotes, trailing commas, width 100. The linter enforces it — run the post-change gate.
