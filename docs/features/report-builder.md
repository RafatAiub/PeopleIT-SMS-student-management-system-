# Report builder (track `report-builder`)

Staff build their own reports without SQL: pick a **source** (Students, Staff,
Invoices, Payments, Attendance (daily rows), Exam results, Admission
enquiries), **columns**, **filters**, a **sort** and an optional **group by**
one column with count / total / average of a number column. Preview the first
100 rows, export CSV or Excel (up to 50,000 rows), save the report (own or
shared with the school) and email a saved report on a schedule.

- **Module:** `report_builder` (optional, **on by default** for every school).
- **Permission (T6):** `reportBuilder` with actions `view` (run and preview), `create` (save own reports), `export` (CSV/Excel), `approve` (share with the school, scheduled emails, recipient list). ADMIN: everything. ACCOUNTANT default: all four. Other staff roles get it only when an admin ticks the boxes (T6 elevation).
- **Plus the source's own right:** students → `students.view`, staff → `staff.view`, invoices and payments → `fees.view`, attendance → `attendance.view`, exam results → `exams.view`, enquiries → `admissions.view`. Missing → 403 before any column is looked at. The staff "Base salary" column also needs `staff.approve`.
- **Migration:** none. Saved reports are `SavedReportView` rows with `reportKey = custom:<source>` and the builder config in `filters`; schedules are ordinary `ReportSchedule` rows.

## Safety

- **Whitelist only.** `backend/src/modules/reports/builder/sources.ts` lists every source and column. The client sends keys (`student_id`, `class` …); each key maps to a Prisma path written in that file. Raw field names, paths, unknown sources/columns/operators and wrong value types → **422**, no query run. No raw SQL anywhere.
- **Operators by type:** text `eq contains in empty not_empty`; number `eq in between empty not_empty`; date `eq between empty not_empty`; enum `eq in empty not_empty`; yes/no `eq`. Custom properties (T17, `cf.<key>`): `eq`, `in`, and `contains` for text; they can't be sorted.
- **Tenancy:** every query's first condition is the source's school scope (`institutionId`; payments through their invoice). Soft-deleted students, staff, invoices and enquiries are excluded.
- **Branches:** queries go through Prisma, so the T6 branch-scope layer limits branch-limited staff automatically. Scheduled runs open a request context with the schedule owner's branches.
- **Custom properties:** only non-archived properties the caller may see (`canViewProperty`); files, images, record links and formulas are not offered.
- **Row caps:** preview 100 rows; export and scheduled emails 50,000 rows (`X-Report-Truncated: 1` header when cut). Group-by reads at most 50,000 rows (`partial: true` when more matched).
- **CSV injection:** cells starting with `= + - @` (or tab/CR) get a leading apostrophe (shared `csvCell`); Excel cells get the same guard.
- **Scheduled emails (spec decision 8):** recipients are picked from `GET /reports/builder/recipients?source=…` — active staff of the school who hold the source's view right. Anyone else (another role, a student/guardian, another school, a free-typed address) → **422**, on create and on update through `/reports/schedules/:id`. Each run re-checks the owner's access and drops recipients who lost the right.

## Routes (`/api/v1/reports/builder`)

| Method | Path | Right |
|---|---|---|
| GET | `/sources` | view |
| POST | `/preview` | view |
| POST | `/export?format=csv\|xlsx&lang=en\|bn` | export |
| GET | `/saved?source=` | view |
| POST | `/saved` | create (+ approve to share) |
| PUT | `/saved/:id` (owner; the source can't change) | create (+ approve to share) |
| DELETE | `/saved/:id` (owner or admin; removes its schedules) | create |
| GET | `/recipients?source=` | approve |
| POST | `/schedules` | approve |

Listing, pausing, editing, running and deleting schedules use the existing `/reports/schedules` endpoints and the Scheduled Reports page (custom reports show as "Custom report").

## Files

- Backend: `backend/src/modules/reports/builder/` — `sources.ts` (whitelist), `builder.logic.ts` (validation, Prisma args, group-by, CSV), `builder.access.ts` (rights, recipients), `builder.service.ts`, `builder.dto.ts`, `builder.routes.ts`. Changed: `reports.routes.ts` (mounts `/builder` before the `rights('reports')` gate), `savedViews.service.ts` (custom keys), `schedules.service.ts` (custom view + recipient check), `reportSchedule.runner.ts` (runs custom reports), `modules.registry.ts`, `permissions.catalog.ts`.
- Frontend: `frontend/src/pages/reports/builder/` — `ReportBuilderPage.tsx`, `ColumnPicker.tsx`, `FilterEditor.tsx`, `ScheduleReportModal.tsx`, `reportBuilder.api.ts`; `i18n/bn.reportBuilder.ts`. Changed: `App.tsx` (`/reports/builder`), `Sidebar.tsx` (Reports → Report builder), `lib/modules.ts`, `lib/permissions.ts`, `pages/analytics/{analytics.access.ts,ScheduledReports.tsx,ScheduleFormModal.tsx}` (custom report label, recipients for custom schedules).

## Tests

- `backend/tests/report-builder-logic.test.ts` (pure): whitelist 422s, `contains` on a number, 403 per source, hidden salary column, custom property columns, Prisma where/select/orderBy shapes (school scope first), group-by maths, row cap, CSV injection.
- `backend/tests/report-builder.test.ts` (Postgres): sources per role, 422 for unknown/raw columns, 403 accountant without `students.view`, 403 roles without rights / module off, tenancy, group-by totals, 100-row cap, branch limit, CSV/Excel export with formula guard, saved report round trip (kept out of analytics views, cross-school 404), recipient list, 422 for recipients without the right, scheduled run.
- Updated: `tests/permissions-logic.test.ts` (ROUTERS), `tests/module-switches.test.ts`, `frontend/src/lib/__tests__/{permissions,modules}-logic.test.ts`.

## Known limits

- Attendance is one row per student per day; "per period" summaries are a filter on date + group by student with count.
- Custom property columns can't be sorted or filtered for empty/not empty (JSON values).
- Scheduled emails always attach CSV (like the existing scheduled reports).
- Teachers aren't limited to their own sections here (unlike the analytics hub): the builder is off for teachers by default; an admin who grants it gives school-wide (branch-limited) data for the sources the teacher may view.
- The recipient list checks each staff member's rights one by one (fine for a school's staff count; cached for 30 s).
