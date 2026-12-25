# Accessibility review: wp-blog-auth-crud

Using .ai.local: task-levels (root overlay; `conventions.md` has no `## Language` section).

## Verdict

**PASS_WITH_NOTES** — re-review after the accessibility remediation (attempt 2). Every High and Medium finding from attempt 1 is closed and verified by code plus tests; one **Low** residual remains (L-5: the 429 countdown hint still mutates the text of the `role="alert"` wrapper), plus the low/informational notes in § Remediation re-review. The login, editor, list/detail, revisions and delete/restore/purge flows are now usable with a screen reader on the evidence available (jsdom + Gravity UI 8 source); no browser/AT run was possible.

**Original attempt-1 verdict: FAIL.** One high-severity gap blocked the screen-reader path through the editor and lifecycle flows: after a failed save/delete/restore, no error was announced and focus was not moved to it. Every non-login error/notice was a Gravity `Alert` (a plain `Card`/`div` with no `role`/`aria-live`), and every in-flight action button was `disabled` via `Button loading`, so focus dropped to `<body>` while the request ran. This contradicted AC-60. The findings below are the preserved attempt-1 record; their current status is tracked in § Remediation re-review.

## Scope and method

- **Inputs consumed:** `brief.md` (AC-27..AC-33, AC-38..AC-48, AC-49..AC-57, AC-58..AC-61), `decomposition.md` (T9–T14, F4–F7), `archive/2026-11-08/ux-design.md` (IA, state matrix, behavioural a11y floor), `implementation.md`, `archive/2026-11-09/validation-report.md`, `archive/2026-11-09/security-review.md`, `artifact-manifest.json`, `focus.md`.
- **UI reviewed:** all routes under `app/src/app/{login,posts}`, `layout.tsx`, `providers.tsx`; `app/src/ui/**`; `app/src/components/{SessionBootstrap,StoreProvider,MSWProvider}`; `app/src/store/slices/Auth` status copy; `app/src/lib/security/sanitizeHtml.ts`; `app/src/app/globals.css`; `app/package.json` (Gravity UI 8.0.0, icons 2.23.1, dompurify 3.4.17); `app/src/__tests__/unit/ui/**`.
- **Method:** static review of the rendered DOM contract (Gravity UI v8 source under `app/node_modules/@gravity-ui/uikit/build/esm/**` inspected for `Alert`, `Button`, `TextInput`, `TextArea`, `Select`, `Dialog`/`Modal`/`DialogFooter`, `Pagination`, `Loader`), plus the Jest suite for what is already asserted. No browser/axe/AT run was performed (see § Not verified).
- **Baseline checked:** `git status` shows the UI tree is untracked/new except `app/src/app/layout.tsx` and `app/package.json`; `globals.css` and the home page are unchanged. No production code was edited by this review.

## Findings

> **Attempt-1 record, preserved as history.** The remediation status of every item below is tracked in § Remediation re-review (H-1, H-2 and M-1..M-7 are closed; L-5 is partially closed).

### Blocker

None.

### High

#### H-1 — Error, conflict and success feedback is silent to screen readers, and focus is not moved to it (AC-60)

- **Where:**
  - `app/src/ui/pages/PostEditorPage/PostEditorPage.tsx:244` (`editor.error`), `:252-254` (`contentError`), `:255-257` (`isSaved`); `components/EditorError/EditorError.tsx:8-16`; `components/EditorConflict/EditorConflict.tsx:19-25` (slug), `:30-63` (version conflict).
  - `app/src/ui/pages/PostsPage/PostsPage.tsx:119-130` (lifecycle error), `:132-156` (list error); `components/RestoreNotice/RestoreNotice.tsx:27-60` (restore notice).
  - `app/src/ui/pages/PostDetailPage/PostDetailPage.tsx:72-96` (load error), `:178` (delete error).
  - `app/src/ui/pages/RevisionsPage/RevisionsPage.tsx:133-140` (`isRestored`), `:142-163` (conflict), `:165-184` (error).
- **Evidence:** every one of these regions is a Gravity `Alert`; the kit renders `Card`/`div` with no `role`, `aria-live` or focusable wrapper (`app/node_modules/@gravity-ui/uikit/build/esm/components/Alert/Alert.js:37`). The only focus-to-error code in the app is `LoginPage.tsx:88-92`; nothing calls `focus()` on editor/list/detail/revision error nodes. `contentError` is set from the client-side empty-content check at `PostEditorPage.tsx:188-193` and returned with the cursor still on Save.
- **Impact:** a screen-reader user submits the editor, the request fails (400/409/413/5xx/network) or the content is empty, and receives **no feedback at all**; the changed draft is then one navigation away from loss. The list/detail/revision error and the restore notice are similarly invisible, so “deleted — Restore” (AC-49) is never announced. Sighted users see a coloured card; AT users hear the same page as before the action.
- **WCAG:** 4.1.3 Status Messages (AA), 3.3.1 Error Identification (A), 3.3.3 Error Suggestion (AA), 2.4.3 Focus Order (A). AC-60 explicitly requires this.
- **Fix direction:** wrap each error/conflict/notice in a `role="alert"` (errors, conflict) or `role="status"` (saved, restored, delete notice) region and move focus to it with `tabIndex={-1}` + ref on appearance (as `LoginNotice` does at `LoginPage/components/LoginNotice/LoginNotice.tsx:23`). Keep the submit control focusable: do not set `disabled` while saving (see M-7), or re-focus the status region after the request settles.

#### H-2 — Delete failure is reported only behind the still-open modal

- **Where:** `app/src/ui/pages/PostDetailPage/PostDetailPage.tsx:107-124` (`setIsDeleteOpen(false)` only on success), `:178` (error `Alert` rendered in the page body), `:190-204` (dialog).
- **Evidence:** on failure the dialog stays open (`isDeleteOpen` remains `true`), the footer buttons re-enable, and the only message — `POST_DETAIL_COPY.error` — is rendered in the page body underneath the `FloatingOverlay`. Inside the dialog there is no error text and no live region; the dialog is also unnamed (M-1) and lacks `aria-modal`, so an AT user has no reliable way to discover the failure.
- **Impact:** a failed delete looks like a dialog that simply did nothing; the user either retries blindly or cancels and only then sees the error. The confirmation remains safe (nothing was deleted), but the feedback loop is broken.
- **WCAG:** 3.3.1 Error Identification (A), 4.1.3 Status Messages (AA).
- **Fix direction:** render the error inside the dialog (`Dialog.Body` or `Dialog.Footer errorText` with `role="alert"`), keep the dialog open, focus the error, and only then let the user retry/cancel; or close the dialog and move focus to a page-level `role="alert"` region.

### Medium

#### M-1 — All dialogs have no accessible name (`aria-labelledby`/`aria-label` missing) and no `aria-modal`

- **Where:** `PostDetailPage.tsx:190`, `PostsPage/components/RestoreNotice/RestoreNotice.tsx:62`, `PostEditorPage/components/EditorConflict/EditorConflict.tsx:65`, `RevisionsPage/RevisionsPage.tsx:274`, `RevisionsPage/components/RevisionViewer/RevisionViewer.tsx:25`. Each passes `Dialog.Header caption={…}` but no labelling prop.
- **Evidence:** `Dialog` forwards only consumer-provided `aria-*` props (`.../Dialog/Dialog.js:44`, `filterDOMProps(restProps, { labelable: true })`); it does not derive the name from `Dialog.Header`, whose caption is a plain `Text` div (`.../Dialog/DialogHeader/DialogHeader.js:9-21`). `Modal` sets `role="dialog"` via `useRole(context, { role: 'dialog' })` and never sets `aria-modal` (`.../Modal/Modal.js:57,76`). No call site passes `aria-label`/`aria-labelledby`.
- **Impact:** AT announces “dialog” without the purpose (“Удалить запись?”, “Удалить запись навсегда?”, “Восстановить эту версию?”, “Версия”). Because `aria-modal` is absent, the virtual cursor can also leave the modal even though `FloatingFocusManager` traps Tab. Focus trap, Escape and focus return themselves work (`Modal.js:76`, `restoreFocus: true`).
- **WCAG:** 4.1.2 Name, Role, Value (A), 1.3.1 Info and Relationships (A).
- **Fix direction:** pass `aria-label={POST_DETAIL_COPY.deleteTitle}` (or `aria-labelledby` with an id on `Dialog.Header`) to every `Dialog`; this is a one-line change per call site and works with Gravity UI 8.

#### M-2 — Guarded routes render a nested `<main>` while the session is unknown

- **Where:** `app/src/app/posts/layout.tsx:9` wraps **all** `/posts/*` routes (including `/posts/new`, `/posts/[id]/edit`, `/posts/[id]/revisions`) in `BlogLayout`; `app/src/ui/layouts/BlogLayout/BlogLayout.tsx:33` renders `<s.Main>` (`styles.ts:26` → `main`); `app/src/ui/components/AuthGuard/AuthGuard.tsx:33-40` renders `<s.HydrationShell>` (`styles.ts:3` → `main`) **inside** it.
- **Impact:** two `main` landmarks exist during hydration (and briefly during the anonymous redirect). Screen-reader landmark navigation becomes ambiguous and the document violates the “one main” expectation; the guard shell also has `min-height: 100vh` inside the layout main, producing a duplicated scroll region.
- **WCAG:** 1.3.1 Info and Relationships (A), 2.4.1 Bypass Blocks (A).
- **Fix direction:** make the hydration shell a `div`/`section` (`aria-busy` retained), or render `AuthGuard` outside the layout’s `<main>` (e.g. guard at the route group level and let `BlogLayout` own the only main).

#### M-3 — Retry and pagination can drop focus to `<body>`, and result changes are not announced

- **Where:** `PostsPage.tsx:132-156` (retry lives inside `list.error !== null`), `:158-163` (`aria-busy` on the loading div only), `:171-186` (results list unmounts while loading), `:188-197` (Pagination); `PostDetailPage.tsx:72-96,98-105`; `RevisionsPage.tsx:165-191`. State evidence: `fetchPosts.pending` clears `state.list.error` (`app/src/store/slices/Posts/Posts.extraReducers.ts:25-27`), `fetchPost.pending` replaces `detail` with `error: null` (`:43-44`), `fetchRevisions.pending` clears `revisions.error` (`:176-180`) — so the focused Retry button unmounts as soon as it is activated. `Pagination` remounts the newly current page button because `PaginationPage` sets `key={view}` and flips `flat → normal` when `item.current` becomes true (`app/node_modules/@gravity-ui/uikit/build/esm/components/Pagination/components/PaginationPage/PaginationPage.js:15,24`).
- **Impact:** a keyboard user who activates Retry or a page number is thrown to the document start (header navigation), and a screen-reader user is not told that loading started, how many results arrived, or that the page changed. This is the exact failure mode named in the review checklist (“activating filter/sort/search/pagination/retry must not move focus to `<body>`; `aria-busy` is on the results region”).
- **WCAG:** 2.4.3 Focus Order (A), 4.1.3 Status Messages (AA).
- **Fix direction:** put `aria-busy` and `role="status"`/`aria-live="polite"` on a stable results container (count/empty/error) instead of on a conditional loading div; keep the Retry button mounted (render it while loading with `aria-disabled`/spinner) or move focus to the loading/status region after activation; for pagination, keep the clicked control mounted or explicitly focus the results heading/status after the new page renders.

#### M-4 — Editor field errors are not associated with their fields, and Save can be disabled with no stated reason

- **Where:**
  - Content: `PostEditorPage/components/EditorForm/EditorForm.tsx:74-96` (`<Text as="label" htmlFor="editor-content">` + `TextArea id="editor-content"`); the empty-content error is set at `PostEditorPage.tsx:188-193` and rendered as a page-level `Alert` at `:252-254`; the textarea gets neither `aria-invalid` nor `aria-describedby` (Gravity `TextArea` supports both, `.../controls/TextArea/TextArea.js:29-50`).
  - Title too long: `EditorForm.tsx:35-43` sets `validationState="invalid"` but passes no `errorMessage`; `POST_EDITOR_COPY.titleTooLong` (`PostEditorPage.data.ts:17`) is never rendered; `EditorForm.tsx:98-110` disables Save. The only indication is the kit's red border (colour-only).
  - Slug 409: `EditorConflict.tsx:17-26` renders a page-level `Alert`; the slug input (`EditorForm.tsx:59-72`) is not marked invalid, not described, and not focused — AC-45 asks for the conflict to be treated “on the slug field”.
  - 413: the counter (`EditorForm.tsx:86-95`) changes colour at `:89`; the text stays “X из 1 МиБ” with no “limit exceeded” wording, while Save is disabled.
- **Impact:** a keyboard/SR user who hits the empty-content rule, the 500-character rule, a slug collision or the 1 MiB limit is not taken to the field and is not told which field is wrong; a blind user only learns that Save is disabled (or that nothing happened). Colour-only state also fails low-vision users.
- **WCAG:** 3.3.1 Error Identification (A), 3.3.3 Error Suggestion (AA), 1.4.1 Use of Color (A), 3.3.2 Labels or Instructions (A).
- **Fix direction:** pass `errorMessage` to `TextInput`/`TextArea` (the kit wires `aria-describedby`/`aria-invalid`), focus the first invalid field, render `titleTooLong` as visible text, add explicit “превышен лимит” copy next to the counter, and mark/focus the slug input on the 409 slug branch. The existing login field pattern already proves the kit wiring works.

#### M-5 — Login always focuses the identifier field, even when only the password is invalid

- **Where:** `app/src/ui/pages/LoginPage/LoginPage.tsx:118-147` (validation), specifically `:144` `identifierRef.current?.focus()`; `PasswordInput` at `:223-234` has no `controlRef`.
- **Impact:** submitting with a filled identifier and an empty password shows the password error and `aria-invalid="true"` on the password field, but moves focus to the valid identifier field. Keyboard and SR users are sent to the wrong control and must discover the error by Tab order.
- **WCAG:** 3.3.1 Error Identification (A), 2.4.3 Focus Order (A).
- **Fix direction:** focus `identifier` when `nextErrors.identifier` exists, otherwise `password` (add a ref to `PasswordInput`).

#### M-6 — Body links outside the nav/PostContent are not visually identifiable as links

- **Where:** `app/src/app/globals.css:33-36` sets `a { color: inherit; text-decoration: none }`. This leaves these bare Next `Link`s looking like body text (no colour, no underline, no hover change): `PostDetailPage.tsx:56,67,93,188` (“К списку записей”), `RevisionsPage.tsx:83` (“К списку записей”). `PostListRow.tsx:50-56` distinguishes “Редактировать” by colour only.
- **Impact:** sighted users cannot see that these are links except by pointer cursor/hover; the UX a11y floor explicitly forbids hover-only affordances. This is a navigation discoverability problem, not just a style preference.
- **WCAG:** 1.4.1 Use of Color (A), 2.4.4 Link Purpose (A); the ux-design “Links are links” floor.
- **Fix direction:** give body links the Gravity link token + underline (as `PostContent/styles.ts:45-48` already does), or reuse `LinkButton` for the back/cancel links.

#### M-7 — Disabling the focused control while a request is in flight drops focus to `<body>`

- **Where:** `LoginPage.tsx:238-249` (`disabled={isPending}` + `loading`), `LogoutControl.tsx:36-47`, `EditorForm.tsx:99-107`, `RestoreNotice.tsx:30-50`, `PostDetailPage.tsx:194`, `RevisionsPage.tsx:280-290` (footer `loading`). Gravity forces the native `disabled` attribute whenever `loading` is set (`app/node_modules/@gravity-ui/uikit/build/esm/components/Button/Button.js:45,66`), and `DialogFooter` also disables Cancel while loading (`.../Dialog/DialogFooter/DialogFooter.js:30`).
- **Impact:** keyboard users lose their position after every async action; combined with H-1 the editor failure path leaves focus on `<body>` with no announcement. The checklist explicitly requires the triggering control not to be `disabled` while its request is in flight.
- **WCAG:** 2.4.3 Focus Order (A).
- **Fix direction:** keep the control enabled and guard re-entry in the handler (`if (isSaving) return`), exposing state with `aria-busy`/`aria-disabled`; or accept `disabled` but move focus deliberately to the status region when the request settles.

### Low

- **L-1 — No bypass block, empty nav landmark, no current-route state.** `BlogLayout.tsx:24-31` always renders `<nav>`; when anonymous `LogoutControl` returns `null`, leaving an empty navigation landmark. There is no skip link to `main` on any page, and “Архив”/“Новая запись” have no `aria-current` (`BlogLayout.tsx:21,26`). WCAG 2.4.1, 2.4.8. Fix: add a skip link on the shell, render `<nav>` only when it has items, and set `aria-current="page"` where applicable.
- **L-2 — Posts list has no list semantics.** `PostsPage.tsx:171-186` + `styles.ts:31-35` render a `div` of `<article>` rows with `h2` headings. Each row is navigable by heading, so this is acceptable, but `ul`/`li` (or `role="list"`) would let AT announce “N items”. WCAG 1.3.1.
- **L-3 — Repeated row-action names lack row context.** `RevisionsPage.tsx:227-244` has one “Просмотреть”/“Восстановить” pair per revision and `PostListRow.tsx:51-55` one “Редактировать” per row. Table/heading context mitigates this; add the date/id to the accessible name (`aria-label`) for the flat button/link list. WCAG 2.4.4.
- **L-4 — `PostContent` leaves images without `alt` when the source had none.** `sanitizeHtml.ts:26` allows `alt` but the hook at `:61-73` never defaults it; a missing `alt` makes AT announce the file name. WCAG 1.1.1. Fix: in `afterSanitizeAttributes`, `if (node.tagName === 'IMG' && !node.hasAttribute('alt')) node.setAttribute('alt', '')`.
- **L-5 — The 429 countdown is a per-second live region.** `LoginNotice.tsx:26-29` sets `aria-live="polite"` on the hint, and `LoginPage.tsx:71-86` re-renders it every second with a new `mm:ss` value. Screen readers can be interrupted once per second for up to the lock duration. Announce the lock once and keep the ticking value out of a live region (or update it at coarser intervals).
- **L-6 — Edit-mode entry focus.** `PostEditorPage.tsx:68-70` focuses the `h1` only on mount; in edit mode the `h1` is rendered after the post loads (`:139-146` renders a loader with no heading), so focus stays on `<body>` on first entry; the edit not-found branch (`:128-137`) renders an `h1` without `ref`/`tabIndex`. WCAG 2.4.3 / the AC-60 “heading on entry” rule. Re-run the focus effect when `post`/`notFound` settles and give the not-found heading the same ref.
- **L-7 — Required fields are not indicated.** `LoginPage.tsx:207-235` has no `required`/`aria-required` or visible marker on either field, although both are mandatory (`:118-134`). Low because both fields are self-evidently required and errors are announced.
- **L-8 — Revision viewer loading state is invisible to AT.** `RevisionViewer.tsx:28` renders a bare Gravity `Loader` (decorative `div`s, no role/text — `.../Loader/Loader.js:6-9`) with no `aria-busy` and no text; `RevisionViewer.tsx:30` error `Alert` is silent too (H-1). Add `aria-busy` and visually hidden “Загрузка версии…”.

## Remediation re-review

### Verdict update

**PASS_WITH_NOTES.** The `feature-developer` remediation (`implementation.md` § `A11y remediation`) and the independent `build-verifier` re-validation (`validation-report.md` § `Post-a11y re-validation`) were re-checked against the code and the Jest suite in this turn. All High and Medium findings are closed; the only surviving item is a **Low** residual in the 429 countdown (L-5), plus the low/informational notes below. No new High/Medium was found.

### Commands run (from `app/`)

| Command | Result |
|---|---|
| `TZ=UTC yarn jest --config ./jest.config.mjs --runTestsByPath <10 UI suites> --coverage=false` | **exit 0** — 10/10 suites, 60/60 tests, 22.9 s |
| `TZ=UTC yarn test` | **exit 0** — 20/20 suites, 151/151 tests, 31.2 s; only the known Jest worker force-exit notice |
| `yarn lint` | **exit 0** — ESLint 0 errors / 9 advisory `react-you-might-not-need-an-effect` warnings, Stylelint 0, `tsc --noEmit` 0; 78.5 s |

The post-a11y `yarn build` and chromium smoke are from `validation-report.md` § `Post-a11y re-validation` (green); I did not re-run them in this review.

### Finding status

| Finding | Status | Evidence |
|---|---|---|
| **H-1** silent errors/no focus | **Closed** | `LiveStatus` (`app/src/ui/components/LiveStatus/LiveStatus.tsx:31-55`) owns `role`/`aria-live`/`aria-atomic`/`tabIndex={-1}` and deferred focus (`app/src/ui/hooks/useFocusOnMount.ts:7-30`); used by editor error/content/saved/conflict, list/lifecycle error, restore notice, detail load/delete error, revisions restored/conflict/error and viewer error. Role/focus tests: `PostsPage.spec.tsx:99-160`, `PostDetailPage.spec.tsx:125-160,196-238`, `PostEditorPage.spec.tsx:128-168,230-245`, `RevisionsPage.spec.tsx:67-98,152-183,223-249`, `LoginPage.spec.tsx:88-101`. |
| **H-2** delete failure behind modal | **Closed** | The error is a focused `LiveStatus` inside `Dialog.Body` (`PostDetailPage.tsx:220-229`); the dialog stays open with retry/cancel and nothing is deleted. `PostDetailPage.spec.tsx:125-160`. |
| **M-1** unnamed dialogs / no `aria-modal` | **Closed** | `A11yDialog` (`app/src/ui/a11y/A11yDialog.tsx:11-36`) forwards the whitelisted `aria-label` and sets `aria-modal` imperatively; every dialog passes a name (delete, purge, conflict reload, restore, viewer). Tests: `PostDetailPage.spec.tsx:113-117`, `PostsPage.spec.tsx:162-183`, `RestoreNotice.spec.tsx:37-59`, `PostEditorPage.spec.tsx:170-177`, `RevisionsPage.spec.tsx:100-115,152-167`. |
| **M-2** nested `<main>` | **Closed** | `AuthGuard` hydration shell is `styled.div` (`AuthGuard/styles.ts:3-9`); `BlogLayout` owns the single `main` (`BlogLayout.tsx:48`). `AuthGuard.spec.tsx:30-33`, `BlogLayout.spec.tsx:49-65`. |
| **M-3** unstable results / retry/pagination | **Closed** | Stable `posts-results` / `revisions-results` with `aria-busy` and a focusable `role="status"` (`PostsPage.tsx:198-211,239-249`; `RevisionsPage.tsx:202-211,238-248`); retry/filter/pagination call `focusResults()` (`PostsPage.tsx:48-50,82-91,145-151`; `RevisionsPage.tsx:62-64,159-166,184-191,243-246`); detail retry focuses the loading status (`PostDetailPage.tsx:55-62,94-100,114-127`). Tests: `PostsPage.spec.tsx:99-120,185-210`, `RevisionsPage.spec.tsx:67-98`, `PostDetailPage.spec.tsx:196-238`. |
| **M-4** editor field errors | **Closed** | `EditorForm.tsx:50-59` (title), `:76-87` (slug), `:97-108` (content) use Gravity `errorMessage`/`validationState` (implements `aria-invalid` + `aria-describedby`); empty content focuses the textarea (`PostEditorPage.tsx:187-191`); slug 409 focuses/marks the slug (`PostEditorPage.tsx:60-64,277`; `EditorConflict.tsx:19-28`); title-limit and explicit 413 copy (`EditorForm.tsx:44-45,52,100,135-140`); Save blocked reason (`EditorForm.tsx:121-140`). Tests: `PostEditorPage.spec.tsx:185-264`. |
| **M-5** login first-invalid focus | **Closed** | `LoginPage.tsx:144-158`; `PasswordInput` forwards `controlRef` (Gravity 8 spreads TextInput props). Tests: `LoginPage.spec.tsx:58-86`. |
| **M-6** invisible body links | **Closed** | `BodyLink` uses the link token + underline (`BodyLink.tsx:5-18`); used for list heading/edit (`PostListRow.tsx:33-58`) and detail/revisions back links; editor Cancel remains `LinkButton`. |
| **M-7** in-flight disable | **Closed** | Login (`LoginPage.tsx:250-261`), logout (`LogoutControl.tsx:30-51`), editor save (`EditorForm.tsx:122-132`), delete (`PostDetailPage.tsx:230-244`), restore/purge (`RestoreNotice.tsx:33-42,72-87`), revision restore (`RevisionsPage.tsx:268-282`) keep the focused control enabled with `aria-busy`/`aria-disabled` and handler guards; native `disabled` remains only for validation blocking (`EditorForm.tsx:127`) and the 429 lock (`LoginPage.tsx:254`). Tests: `LoginPage.spec.tsx:103-127`, `LogoutControl.spec.tsx:66-89`, `PostEditorPage.spec.tsx:266-292`, `PostDetailPage.spec.tsx:162-194`, `RestoreNotice.spec.tsx:10-35`, `RevisionsPage.spec.tsx:185-221`. |
| **L-1** skip link/nav/current | **Closed** | `BlogLayout.tsx:22-49` (skip link → `#app-content`, focusable main, nav only when authenticated, `aria-label`, `aria-current`). `BlogLayout.spec.tsx:49-117`. |
| **L-2** list semantics | **Closed** | `PostsPage/styles.ts:37-53` (`ul`/`li`); rows keep `h2` headings. |
| **L-3** repeated action names | **Closed** | `PostListRow.tsx:51-53`; `RevisionTable.tsx:19-21,50-68`. `RevisionsPage.spec.tsx:46,109`. |
| **L-4** image `alt` | **Closed** | `sanitizeHtml.ts:71-73`; `PostContent.spec.tsx:18-22`. |
| **L-5** per-second countdown live | **Partially closed (Low, open)** | The explicit `aria-live` is gone from the hint (`LoginNotice.tsx:25`; `LoginPage.spec.tsx:149-152`), but the hint is still rendered inside the wrapper that owns `role="alert"` (`LoginNotice.tsx:23`), an implicit `aria-live="assertive"` + `aria-atomic="true"` region. The full alert can be re-announced every second. See R-1. |
| **L-6** edit/not-found heading focus | **Closed** | `PostEditorPage.tsx:56-58` (deps settle on post/not-found), `:122-130`; `PostEditorPage.spec.tsx:81-100`. |
| **L-7** required login fields | **Closed** | `LoginPage.tsx:218-246`; `LoginPage.spec.tsx:58-74`. |
| **L-8** silent viewer loader | **Closed** | `RevisionViewer.tsx:35-40`; `RevisionsPage.spec.tsx:117-150`. |

### New findings (all Low / informational)

- **R-1 (Low, open) — the 429 hint is still inside a live region.** `LoginNotice.tsx:23-25`: the wrapper is `role="alert"` (implicitly assertive and atomic), and the `Hint` text changes every second (`LoginPage.tsx:72-87`), so AT can re-announce the whole alert at each tick. Graded **Low**, not Medium: it is confined to the 429 lock state where login is intentionally unavailable, the alert itself must be announced, and no A/AA success criterion is clearly failed; the user can leave the page. Fix when touching this file: move the hint outside the alert wrapper (e.g. a sibling `role="status"` with `aria-live="off"`, or a static "retry after mm:ss" string) and keep the test asserting no `aria-live` on the hint.
- **R-2 (Informational) — `aria-modal` is applied imperatively.** `A11yDialog.tsx:16-21` queries the last `[role="dialog"]` in the document after a tick. It works with `@gravity-ui/uikit@8.0.0` (tests assert the attribute), but it is a kit workaround: re-check on upgrade and avoid it if another `role="dialog"` can coexist on the page. `VERIFY` is already recorded in `implementation.md`.
- **R-3 (Low) — cancel during an in-flight delete can hide the failure.** `PostDetailPage.tsx:130-147` closes the dialog only on success, but Cancel is always enabled (`:241-243`). If the user cancels while `DELETE` is in flight and it then fails, `isDeleteError` is set after the dialog is closed and the only error `LiveStatus` was inside the dialog, so nothing is shown. Guard Cancel with `aria-disabled` while `isDeleting`, or surface a late failure at page level.
- **R-4 (Low) — detail retry with a cached entity can leave focus on `<body>`.** `PostDetailPage.tsx:55-62` focuses the loading region on retry; when the post arrives with the same `post.id` as the cached entity, the heading-focus effect (`:51-53`) does not re-run and the loading region unmounts. The tested path (no cached entity) passes. Re-focus the heading when loading resolves, independent of a `post.id` delta.
- **R-5 (Low) — filter changes move focus to the results status.** `PostsPage.tsx:145-151` focuses the status on every filter change, so changing filters twice requires Shift+Tab back to the Select. This is a deliberate announcement choice, not a WCAG failure, but a keyboard-flow trade-off worth noting.
- **R-6 (Informational) — `LiveStatus/styles.ts:11-21` exports an unused `VisuallyHidden`** (the shared `ui/components/VisuallyHidden` is used instead). Dead code only.
- **R-7 (Informational, not a11y) — `EditorConflict` overwrite has no in-flight guard.** `EditorConflict.tsx:46-54` / `PostEditorPage.tsx:226-232`; no native disable (focus is preserved), but a double activation can send two PUTs. Flag for `code-reviewer`.

### AC delta (attempt-2 status, supersedes the attempt-1 table)

| Criterion | Status | Note |
|---|---|---|
| AC-27 guard shell | **PASS** | `aria-busy`, single `main`, no nested main. |
| AC-28/29 guard redirect/children | **PASS** | Unchanged; no protected flash. |
| AC-30 login labels/validation | **PASS** | Required fields now also `required`/`aria-required`; first-invalid focus fixed. |
| AC-31 one redirect/notice | **PASS** | Unchanged. |
| AC-32 429 countdown/disable | **PASS with note** | Countdown/disable work; L-5 residual is the only note. |
| AC-33 logout/chrome | **PASS** | Accessible name, `aria-busy`/`aria-disabled`, no native disable; nav/current fixed. |
| AC-38/39 detail routing/404 | **PASS** | 404 heading focus and visible `BodyLink` back. |
| AC-40/41 sanitized content | **PASS** | `alt=""` default added; single injection point unchanged. |
| AC-42 admin controls | **PASS** | Links/buttons unchanged; version label. |
| AC-43..48 editor + conflicts | **PASS with note** | Field errors, first-invalid focus, slug 409, title/413 copy; R-7 note. |
| AC-49..52 delete/restore/purge | **PASS with note** | H-2 fixed; R-3 edge note. |
| AC-53..57 revisions | **PASS** | Named dialogs, focused restored/conflict/error, viewer loading status. |
| AC-58 Gravity/theme | **PASS** | Unchanged. |
| AC-59 dark block | **PASS (static)** | `globals.css` unchanged; new shells set `color-scheme: light`. Not visually verified. |
| AC-60 a11y floor | **PASS with note** | Errors/conflicts/notices use `role="alert"`/`status` + focus; dialogs trap/Escape/return and have names; status text; links/buttons. Residual L-5 only. |
| AC-61 thin components | **PASS** | Not re-audited beyond the touched files; no `any` introduced. |

### Focus behavior after remediation (delta)

- **Login:** invalid identifier → identifier focused; invalid password only → password focused (`LoginPage.tsx:144-158`). Pending submit stays focused and announces `aria-busy`; 429 moves focus to the alert, then the per-second hint text is still inside that alert (R-1).
- **Editor:** create/edit heading focus on mount and after the edit post settles (`PostEditorPage.tsx:56-58`); empty content → textarea focused + `aria-describedby`; save success → "Изменения сохранены." `status` focused; save error/version conflict → `alert` focused; slug 409 → slug field focused + `aria-invalid`; title/413 errors are associated with the fields; Save stays focused while saving (`aria-busy`).
- **Lists/detail/revisions:** retry focuses the stable results status; pagination/filter focus the same status; detail retry focuses the loading `status` then the heading; restore/purge focus the results status; delete failure focuses the error inside the dialog.
- **Dialogs:** names present; `FloatingFocusManager` still traps Tab, Escape closes, focus returns to the trigger; `aria-modal="true"` is added imperatively (R-2).
- **Chrome:** skip link is the first tab stop; `main#app-content` is the target; nav is absent when anonymous; `aria-current="page"` on the matching route.

### What now works (verified in this re-review)

- `LiveStatus` is the single feedback primitive and is used by every non-login error/notice; role, `aria-live`, `aria-atomic`, `tabIndex` and deferred focus are present and tested (21 `toHaveFocus` assertions across the 10 UI suites).
- H-2's dialog-internal error is genuinely inside the dialog and focused; the dialog remains open with retry/cancel and no data is cleared.
- Every dialog is named via `aria-label`, and the `aria-modal` assertion passes for delete, purge, conflict-reload, restore and viewer.
- Editor fields expose `errorMessage`/`validationState`/`aria-describedby`/`aria-invalid`; title, content and slug branches are tested, including the focus target.
- No native `disabled`/`loading` remains on an in-flight control; the focused control stays enabled and `aria-busy` is asserted.
- `BodyLink`, skip link, single main, list semantics, nav/`aria-current`, image `alt=""`, required fields and the viewer loading status are implemented with matching tests.

### Residuals still outside this review

- jsdom cannot prove screen-reader announcements, focus visibility, contrast or scroll behavior; no axe/browser/AT run was performed; T16 e2e is deferred.
- The `aria-modal` workaround is kit-version-bound (`VERIFY: uikit 8.0.0`).
- Prior non-a11y notes remain (AC-62 timeout test, AC-61 DTO prop, 403 copy, O3 real backend); they are not affected by this re-review.

## AC coverage (a11y)

> Attempt-1 snapshot; current status in § Remediation re-review → AC delta.

| Criterion | Status | Notes |
|---|---|---|
| AC-27 shell `aria-busy` / no content flash | **PASS with note** | `AuthGuard.tsx:35` sets `aria-busy`; children never render for `unknown`; Loader is visual-only but the shell is neutral. Nested `<main>` (M-2) is the note. |
| AC-28 returnTo redirect | **PASS** | `AuthGuard.tsx:24-31`; placeholder is inert, no focus trap, no protected content. No announcement required (per scope). |
| AC-29 authenticated-only children; `/login` unguarded | **PASS** | `AuthGuard.tsx:42-46`, `app/src/app/login/page.tsx` not wrapped. |
| AC-30 labelled login fields, required/≤200 validation | **PASS with note** | Visible `label` props (`LoginPage.tsx:212,227`), `autoComplete username/current-password` (`:208,224`), client validation (`:118-134`), password kept in component state only. Note M-5 (focus) and L-7 (required indication). |
| AC-31 one redirect; `/login` while authenticated; expired notice | **PASS** | `LoginPage.tsx:53-63` (ref-guarded), `:94-103` redirecting shell, `:159-166` `role="status"` notice. |
| AC-32 429 countdown, disabled submit, field edit clears error | **PASS with note** | `LoginPage.tsx:71-86,105-116,195-203,241`; countdown announced by L-5; submit is disabled (M-7). |
| AC-33 logout only when authenticated, busy/disabled, lands on `/login`, header hides admin links | **PASS with note** | `LogoutControl.tsx:24-49` (visible text name “Выйти”, `aria-busy`), `BlogLayout.tsx:25-29`; disabled-in-flight is M-7; anonymous `<nav>` empty is L-1. |
| AC-38 positive-integer route id | **PASS** | `PostDetailPage.tsx:19,50-59`; not-found `h1` is the first heading. |
| AC-39 404 “Post not found” with link; no “Forbidden” | **PASS** | `PostDetailPage.tsx:61-70`; link is real but unstyled (M-6). |
| AC-40/AC-41 sanitized rendering, `rel`, images, single injection point | **PASS with note** | `PostContent.tsx:14-18`, `sanitizeHtml.ts:3-105`; `a` gets `rel="noopener noreferrer"` and loses `target` (`:61-65`), `img` gets lazy/referrerpolicy (`:67-73`), allowlist excludes `h1` so content headings start at `h2`. Note L-4 (missing `alt` default). |
| AC-42 admin controls gated; version label; no `deleted_at` for a live post | **PASS** | `PostDetailPage.tsx:136-140,157-176`; actions are links for navigation and a button for the destructive action. |
| AC-43 create/edit payloads, init-once, server slug | **PASS** | Not a11y-sensitive; labels exist for all four fields (`EditorForm.tsx:35-96`). |
| AC-44 409 version conflict with two labelled actions | **PASS with note** | `EditorConflict.tsx:30-63` has “Загрузить последнюю” / “Сохранить мою версию” and names the server version; the message is not announced/focused (H-1) and the control is disabled while overwriting (M-7). |
| AC-45 409 slug conflict “on the slug field” | **PARTIAL** | `EditorConflict.tsx:17-26` shows the message but not on/next to the slug field; no `aria-invalid`/focus (M-4). |
| AC-46 413 byte pre-check | **PASS with note** | `PostEditorPage.tsx:100-104`, `EditorForm.tsx:86-95,102`; over-limit state is colour-only and Save is disabled without text (M-4). |
| AC-47 400 form-level message | **PASS with note** | `EditorError.tsx:8-16` renders the `{error}` message; silent to AT (H-1). |
| AC-48 5xx/network generic retryable message; 403 copy | **PASS with note** | Copy is generic and safe; 403-specific copy only in the editor (known from validation); silent to AT (H-1). |
| AC-49..AC-52 delete/restore/purge dialogs, notices, gating | **PASS with notes** | Dialogs trap/Escape/return focus (M-1 name), two-step purge names the post and is admin-only (`RestoreNotice.tsx:40-77`), restore notice is not announced (H-1); delete failure is hidden (H-2). |
| AC-53..AC-57 revisions list/viewer/restore | **PASS with notes** | Table semantics with `scope="col"` (`RevisionsPage.tsx:199-251`), metadata labels, empty state (`:193-197`), restore copy (`RevisionsPage.data.ts:20-26`), viewer sanitized (`RevisionViewer.tsx:32-42`); dialog name (M-1), viewer loading (L-8), repeated action names (L-3). |
| AC-58 Gravity UI + single theme + Linaria | **PASS** | `layout.tsx:9` imports kit CSS once; `providers.tsx:13-19` `ThemeProvider theme="light"`; Linaria remains for shells/grids. |
| AC-59 home page/fonts unchanged; dark block does not leak | **PASS (static)** | `globals.css` and `app/src/app/page.tsx` unchanged; new page shells set `color-scheme: light` and Gravity light backgrounds. Not visually verified in a dark-mode browser. |
| AC-60 a11y floor | **FAIL** | Login satisfies labels, `role=alert`, focus-to-error, Enter submit; the rest of the app fails the “errors `role=alert`/`aria-live`” and “focus to the error on failure” clauses (H-1, H-2), dialogs are unnamed (M-1), and in-flight buttons lose focus (M-7). Status text, links-vs-buttons and focus trap themselves pass. |
| AC-61 thin components, no `any` | **PASS** | Reviewed components are thin arrow components; `any` appears only in test/type-test files outside the UI surface. |

## Keyboard / focus map

> Attempt-1 snapshot; post-remediation focus behavior is in § Remediation re-review → Focus behavior after remediation (delta).

**Login (`/login`)**
`h1` autofocus (`tabIndex=-1`) → Tab: identifier → password → password reveal → password copy (when non-empty) → submit. Enter submits (`form` + `type="submit"`). Submit becomes disabled while pending (M-7) → on failure focus moves to the `role="alert"` notice at `LoginPage.tsx:88-92`; next Tab returns to the identifier field. 429 keeps submit disabled until the countdown reaches zero; editing a field clears the error and the countdown. On success the form is replaced by the busy “Перенаправление…” shell.

**Editor (`/posts/new`, `/posts/[id]/edit`)**
`h1` autofocus on mount (create only; edit after data load is L-6) → Tab: title → status Select → slug → content textarea → Save → “К списку записей” link. Enter inside an input submits the form; the textarea keeps Enter for newlines. Save sets `disabled` + `loading` (M-7) → on success the “Изменения сохранены.” Alert is not announced (H-1); on failure the error/conflict Alert above the form is not announced or focused (H-1), and a 409 conflict adds two buttons (“Загрузить последнюю”, “Сохранить мою версию”) after the page-level alert. The reload confirmation is a dialog (M-1) that traps focus, closes on Escape and returns focus to its trigger. `beforeunload` warns on tab close only; in-app links (Cancel) do not warn.

**Posts/detail/revisions**
`h1` autofocus on entry (`PostsPage.tsx:45-47`, `PostDetailPage.tsx:46-48`, `RevisionsPage.tsx:58-60`). Retry lives in the error Alert and unmounts on activation (focus → body, M-3). Pagination controls keep `aria-current="page"`, but the newly current page button remounts (focus → body, M-3). Detail Edit/Revisions are real links (`LinkButton`) → keyboard Enter navigates; Delete is a button that opens a dialog. Revisions table rows expose two buttons each; the dialog traps focus and returns it.

**Dialogs (delete, purge, conflict reload, restore, revision viewer)**
Gravity `FloatingFocusManager` traps Tab, focuses the floating content on open, supports Escape (`disableEscapeKeyDown` is not set) and restores focus on close (`Modal.js:76`); the close button has `aria-label` from kit i18n (“Закрыть”). Missing: accessible name and `aria-modal` (M-1), error rendering inside the delete dialog (H-2), and footer buttons become disabled while loading (M-7).

## What works

> Attempt-1 snapshot; the post-remediation additions are in § Remediation re-review → What now works.

- **Login:** visible labels, correct `autoComplete` (`username` / `current-password`), `noValidate` + custom required/≤200 validation, generic 401 copy, password cleared after `invalid`, one redirect to `returnTo ?? '/posts'`, `role="alert"` + `tabIndex=-1` + focus for invalid/network/locked notices, `role="status"` for the expired notice, `aria-live` validation summary, `aria-busy` on the form and submit, password never in the URL or Redux state.
- **Guard:** `aria-busy` neutral shell, no protected content flash, no focus trap, redirect without a misleading announcement, `/login` never wrapped.
- **Chrome:** `header`/`nav`/`main` landmarks on public pages, `lang="ru"` (`layout.tsx:32`), `aria-busy` on the logout control, accessible name “Выйти”, admin-only “Новая запись”, real links for navigation (`LinkButton`) and buttons for actions, no `tabindex > 0`, no `role="button"` on links, no placeholder-only labels.
- **Posts/detail:** `h1` → `h2` hierarchy, archive-date heading fallback for empty titles, status conveyed by text (`Опубликовано`/`Черновик`/`Приватная`, “Автосохранение”), 404 state with a link back and no “Forbidden”, sanitized content with `rel`/`target` hardening, `h2–h4`-only allowlist, images lazy + no-referrer.
- **Dialogs:** focus trap, Escape, focus restore, visually hidden + visible dismiss controls from the kit; destructive actions are never one-click (delete confirm, two-step purge, restore confirm with +2/content-only/title-preserved copy).
- **Tests:** `getByLabelText('Логин'/'Пароль'/'Заголовок'/'Текст'/'Слаг')`, 429 countdown and disabled submit, alert test ids, dialog copy, status text, focus-visible LinkButton style — a useful behavioural baseline.

## Not verified / limitations

- **No browser, axe, Lighthouse or screen-reader run.** Focus-drop-on-disable, focus return from dialogs, Escape, contrast and target sizes are reasoned from the Gravity UI v8 build source (`app/node_modules/@gravity-ui/uikit/build/esm/**`) and the browser/ARIA model, not measured in Chrome/Firefox/Safari or with NVDA/VoiceOver. The Jest environment is jsdom and cannot evaluate layout, colour or focus visibility.
- **No automated a11y assertions (attempt-1 state — superseded).** At attempt 1 the unit suite asserted only one ARIA attribute (`aria-busy` in `AuthGuard.spec.tsx:30`). The remediation added 21 `toHaveFocus` assertions plus `getByRole('alert'|'status'|'dialog')`, accessible-name and `toHaveAccessibleDescription` checks across the 10 UI suites (see § Remediation re-review). There is still no axe, keyboard-only walkthrough or e2e a11y run; T16 remains deferred to `qa-tester`.
- **Kit behaviour is version-bound.** Findings about `Alert` (no role), `Dialog` (no name/`aria-modal`), `Pagination` (remount key) and `Button loading` (forces `disabled`) refer to `@gravity-ui/uikit@8.0.0`; a later minor may change them.
- **Contrast is not measured.** The pages use Gravity light tokens plus Linaria overrides; the dark-mode `@media (prefers-color-scheme: dark)` block in `globals.css` is neutralised by `color-scheme: light` on the new shells, but the actual palette, focus rings and disabled-state contrast were not computed (no palette audit, no rendered screenshots).
- **Reduced motion.** No custom animation exists; Gravity dialog/loader transitions and their `prefers-reduced-motion` handling were not inspected.
- **Real-backend/O3 and MSW caveats** do not affect a11y and were not re-exercised; T16 e2e is deferred per the plan.

## Self-review

**Coverage.** Every checklist area was inspected in code: login (labels, autocomplete, alert, focus, submit, required), guard (busy shell, nesting, focus), chrome (landmarks, headings, logout, nav, link vs button), list/detail (headings, status text, states, sanitized content, `rel`, `lang`), editor (labels, field errors, 409/413, save/cancel, unsaved warning), revisions and delete/restore/purge (table semantics, dialog copy, trap/Escape/return, gating), and general rules (contrast inference, target sizes, dark block, reduced motion, keyboard, names, `aria-hidden`, `tabindex`, `role=button`). The AC table covers AC-58..AC-61 and the a11y parts of AC-27..AC-33/AC-38..AC-48, plus AC-49..AC-57 because the assigned surface includes those dialogs.

**Severity discipline.** One High (H-1) plus one High-adjacent flow defect (H-2) are enough for `FAIL` because AC-60 is explicit and the editor is the primary write path: a screen-reader user cannot tell that a save/delete failed. The medium findings (unnamed dialogs, nested main, async focus/announcements, field-error association, login focus, link affordance, disabled in-flight control) are genuine but do not stop a sighted keyboard user from completing login, create/edit, revision restore or delete/purge; they are listed with file:line so `feature-developer` can fix them without another discovery pass. No finding was downgraded to keep the pipeline moving; where behaviour depends on a browser or AT, it is marked “not verified” rather than asserted.

**Evidence.** All code/kit claims cite the file and line read in this turn; the kit claims were checked in the installed `@gravity-ui/uikit@8.0.0` build, not from memory. No production code, tests, `status.json` or `metrics.json` was modified.

## Self-review (re-review)

**Coverage.** Every item in the re-review request was re-checked against the code, not the implementer's summary: H-1/H-2 (`LiveStatus`, `useFocusOnMount`, every call site and the focus/role tests), M-1 (all five dialogs + `A11yDialog` + Gravity `filterDOMProps`), M-2 (`AuthGuard` shell + `BlogLayout` main + tests), M-3 (stable status/results and retry/pagination/filter focus in list, revisions and detail), M-4 (title/slug/content `errorMessage`/`validationState`, first-invalid focus, 409 slug, 413 copy, blocked-save reason), M-5 (login branches), M-6 (`BodyLink` and all bare links), M-7 (login/logout/save/delete/restore/purge/revision-restore in-flight behavior), L-1..L-8, and the regression surface (dialog trap/Escape/return, heading focus, keyboard order, no `tabindex > 0`, no `role="button"` on links, single sanitized injection point). The 10 UI suites and the full 20-suite run were executed fresh; the only unexecuted gates are the build/e2e already covered by the build-verifier's post-a11y record.

**Severity discipline.** PASS_WITH_NOTES is driven by evidence, not by the remediation claim: H-1 and H-2 are closed by a shared primitive with role/live/focus and by tests that assert both `role` and `toHaveFocus`, and every Medium has a matching code path plus a test or a static assertion. The only open item is L-5, graded **Low** after weighing the AT behavior: the hint sits inside `role="alert"`, so it is still part of an assertive/atomic live region and can be re-announced each second; however the affected state is the 429 lock where login is intentionally unavailable, the alert itself must be announced, no A/AA SC is clearly failed, and the fix is a one-line relocation. It is recorded as open and should not be mistaken for a closed finding. R-3 and R-4 are real but edge-case failures (cancel during a slow delete; retry with a cached entity) with no impact on the normal flow; R-2/R-6/R-7 are informational or non-a11y. No High/Medium was left open to keep the pipeline moving.

**Evidence.** The commands above were run in this turn from `app/`: 10/10 UI suites and 60/60 tests targeted, 20/20 suites and 151/151 tests full, `yarn lint` exit 0 (0 errors, 9 advisory warnings, Stylelint 0, `tsc` 0). Every code claim cites a file:line read here; the kit behavior (`Alert` role absence, `filterDOMProps` labelable whitelist, `PasswordInput` forwarding `controlRef`, `Pagination` remount key, `Button loading` forcing `disabled` in attempt 1) was checked in the installed `@gravity-ui/uikit@8.0.0` build. No production code, tests, `status.json` or `metrics.json` was modified by this review.

**Limits.** jsdom cannot prove screen-reader announcement behavior, focus visibility, contrast or scroll; `aria-modal` is a version-bound imperative workaround; T16 e2e and the O3 real-backend matrix remain outside this review. The attempt-1 findings, focus map, AC table and self-review are preserved as history and marked as such.
