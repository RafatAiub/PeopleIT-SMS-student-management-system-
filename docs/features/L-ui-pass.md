# Track L: UI/UX pass

Branch `feat/ui-pass`, worktree `../sms-uipass`. Frontend only. No backend, schema, route, API, permission or data-shape change. Guidance came from the `ui-ux-pro-max` (accessibility, touch, layout, typography rules) and `ui-styling` (Tailwind and responsive patterns) skills.

The aim was one consistent set of states and touch-safe controls, fixed mostly in shared components so that pages pick the fixes up without being edited one by one.

## Shared components (frontend/src/components/ui)

| Component | Change |
|---|---|
| `EmptyState.tsx` (new home) | Moved here from `components/common/EmptyState.tsx`, which is now a re-export, so its ~110 existing imports keep working. Default title and message now go through `t()`. `description` is optional (`""` hides it). `role="status"`. A `compact` size has a smaller icon and title. Exported from `components/ui`. |
| `Skeleton.tsx` | Added **`SkeletonRows`** (a list or tab card of placeholder rows) and **`SkeletonRecord`** (a record page: breadcrumb and title, header card with avatar, tab strip, body, plus an optional side column). The pulse is now `motion-safe:` (respects reduced motion). The `aria-label` "Loading" is translated. |
| `Feedback.tsx` → `ErrorState` | Unchanged API. It is now the one error pattern on every touched page (title, optional message, Retry). |
| `Button.tsx` | On touch screens (`pointer-coarse:`), every size reaches 44px (`xs`/`sm`/`md` get `min-h-11`; `icon`/`icon-sm` get 44×44). Desktop density does not change. |
| `Modal.tsx` | Close button: `aria-label` translated, 44px on touch. Title wraps (`wrap-break-word`). |
| `Drawer.tsx` | Footer now matches the Modal footer: primary on the right on desktop; on phones the buttons stack with the primary on top (`flex-col-reverse sm:flex-row sm:justify-end`). The title wraps instead of truncating. Close button: translated, 44px on touch. |
| `Tabs.tsx` | The strip already scrolled horizontally. It now also scrolls the **selected tab into view** inside the strip (after deep links or keyboard moves; the page never scrolls). `overscroll-x-contain` stops a swipe on the strip from moving the page. Pill tabs get taller on touch. |
| `Display.tsx` → `PageHeader` | Long titles wrap. The description is darker (`slate-600`, AA on white). The actions wrap and are right-aligned from `sm` up, capped at 70% width so the title keeps room. Breadcrumb `aria-label` translated. |
| `styles/index.css` | **Bangla line-height:** under `html[lang='bn']`, the Tailwind theme variables `--text-xs/sm/base--line-height` rise to 1.5 / 1.6 / 1.65. This stops vowel signs (ু ূ ৃ) and conjuncts clipping in badges, buttons and truncated cells. English text keeps its line-heights. `.input-field` is 44px tall on touch screens; utilities can still override it. Legacy `.btn-*` classes (through `btn-base`) also get 44px on touch. |

**Bangla font:** the project already loads Hind Siliguri (Google Fonts in `styles/index.css`), with `--font-bangla` in `theme.css` used when `lang=bn`. No new font was added.

## DataTable (frontend/src/components/DataTable/DataTable.tsx)

- It already had mobile cards below `md`, a scroll box inside its card, and a skeleton. Every list that uses it therefore has no page-level horizontal scroll at 390px.
- The scroll box now has `overscroll-x-contain`.
- Row actions in mobile cards: 44px tall, and they wrap instead of overflowing. Desktop icon actions, pagination buttons, the bulk-clear button and the mobile row checkbox grow on touch.
- Now translated: the default search placeholder, the Export menu section labels and "Print / PDF", the row and select-all checkbox `aria-label`s, and the pagination `aria-label`.

## Record pages

- **Student profile** (`pages/students/profile/StudentProfile.tsx`):
  - Loading shows `SkeletonRecord withSide`.
  - Each tab loads with `SkeletonRows` and shows an icon `EmptyState` when there is nothing to show.
  - Every hard-coded English string (header actions, overview labels, tab tables, stat cards, the Edit and Reset password modals, toasts) now goes through `t()`. Track E had listed this as a gap.
  - Tables: headers are `font-semibold whitespace-nowrap`, and date cells do not wrap.
  - Edit modal: the name fields are one column on phones, the phone field uses `type="tel"`, and the footer stacks on phones.
  - Reset password modal: the label is tied to its input, and the show/hide and copy icon buttons have `aria-label`s.
  - The "Primary" guardian marker is now a `badge-primary`, where it used to be orange-coloured text.
  - Associations panel: already stacked under the header below 1024px (unchanged). On error it now shows a compact `ErrorState` **with Retry** instead of a plain grey line.
- **Staff record** (`pages/staff/record/*`): loading shows `SkeletonRecord`. All empty states (class teacher of, subjects, attendance, leave, payroll) use the icon `EmptyState`; the payroll `Alert` is gone. Table headers do not wrap, and the header-card actions do not shrink.

## Main lists and Today

| Page | Before | After |
|---|---|---|
| ParentsList | On a failed load: a toast, then an **empty table** ("No parents found", which was wrong) | `ErrorState` with Retry in the card. The empty state, search placeholder and error are translated. |
| StaffList | Same as ParentsList | Same fix |
| EnquiryList | Its own red text and button | `ErrorState` in the card |
| StudentListStaff / TeacherDetails / InvoicesTab | `ErrorState` with English-only text | Translated compact `ErrorState` |
| Today (`TodayCard.tsx`) | Card titles truncated (this cut Bangla). The error line had no icon. Retry was 32px. | Titles wrap. The error line has a warning icon and `role="alert"`. Retry and the action links are 44px on touch. Decorative icons are `aria-hidden`. |

## Bangla

59 new strings are in `frontend/src/i18n/bn.uiPass.ts`, spread into `bn.ts` just before `...bnMissing` (which stays last). `node scripts/i18n-missing.cjs` reports **0 missing**. None of the new keys existed before, so no earlier translation is overridden.

## Checks

- `npx tsc --noEmit` (frontend): passes.
- `npx vite build`: passes.
- `node scripts/i18n-missing.cjs`: 0 missing.
- `npx vitest run src/pages/today/__tests__`: prints "today-logic: 9 tests passed". It is a self-running script, so vitest's own "no test suite" note is expected. Today's logic was not touched.
- The built CSS contains the coarse-pointer rules, the `html[lang=bn]` line-height variables and `overscroll-x-contain`.

## Not verified visually

No browser render was done in this pass, because there was no login for the local preview database in this session. The 390px behaviour is inferred from the classes: mobile cards below `md`, wrapping toolbars, scrolling tab strips. Before merging, check these at 390px in both languages: the student profile tabs, staff record, `/parents`, `/staff` and `/today`.

## Deferred

- **Sticky table header:** the DataTable scroll box has `overflow-x-auto`, so `position: sticky` would stick to the box, not the page. Doing it properly needs a fixed-height scroll box, which changes how the lists scroll. Left for an owner decision.
- **Hard-coded English on the lists themselves** (ParentsList and StaffList headings "Parents" / "List Staff", the column headers, the edit-form labels) is still there. Only the strings this pass touched were translated. A full list translation is a separate pass.
- **Raw `<input className="input-field">` forms** (ParentsList and StaffList edit modals) do not use `<Input>`, so they get no `aria-invalid`/`aria-describedby` wiring. They do get the 44px touch height through `.input-field`.
- **The record-page tab strip has no scroll hint** (edge fade). The selected tab is kept in view; a fade mask was skipped because it would also cover the last tab when the strip is scrolled to its end.
- **`UpgradePrompt` and `IncompleteNotice`** still have English defaults. They were not touched in this pass.
