# Track G: list data tools (filters, saved views, bulk edit, import)

HubSpot-style tools on the main lists: filter by any field or custom property (T17), keep filters/columns/sort as saved views (tabs above the list), edit or delete many records at once, and import a spreadsheet with column mapping and a dry run.

Branch: `feat/data-tools`. Migration: `20261216100000_saved_views` (additive, one table). Module switch: `data_tools` (Settings → Modules, on by default). Permissions: each list's own T6 key (`students`, `guardians`, `admissions`); no new key.

## Where it applies

| List | Filters + sort | Saved views + columns | Bulk edit | Bulk export | Bulk delete | Import |
|---|---|---|---|---|---|---|
| Students (`/students`) | yes | yes | yes | yes (not librarian) | admins (+`students.delete`) | yes (admins, `students.create`) |
| Guardians (`/parents`) | yes | yes | admins | admins | admins | no |
| Enquiries (`/admissions/enquiries`, List tab) | yes | yes | admins | yes | admins | no |
| Staff / teachers / invoices | no | no | no | no | no | no |

## Architecture

| Layer | File |
|---|---|
| Per-list registry: standard fields (type, column, sortable, bulk-editable) and the roles of each action (mirror the single-record routes) | `backend/src/modules/data-tools/dataTools.fields.ts` |
| Pure logic: filter validation, standard field → Prisma where, custom property → JSONB SQL, sort, bulk value coercion, import mapping | `dataTools.logic.ts` |
| Service: field description per viewer, list query builder, saved views, bulk update/delete, Students import | `dataTools.service.ts` |
| Routes `/api/v1/data-tools` | `dataTools.routes.ts`, `dataTools.dto.ts` |
| List hook-in (`?filters=&sortBy=&sortDir=` on each list GET) | `dataTools.list.ts` (controllers), `dataTools.where.ts` (repositories, no imports → no cycles) |
| Frontend: types/helpers, API hooks, list state hook, toolbar + tabs, filter rows, bulk edit modal, import wizard | `frontend/src/components/datatools/*` |
| Bangla | `frontend/src/i18n/bn.dataTools.ts` (spread into `bn.ts`) |
| `DataTable` | new controlled `hiddenColumns` / `onHiddenColumnsChange`; `exportRows` exported |

## Filters

`{ match: 'all' | 'any', conditions: [{ field, op, value }] }`, at most 20 conditions. Field ids: standard key (`status`) or `cf.<propertyKey>`.

| Kind | Operators |
|---|---|
| text (text, textarea, phone, email, url, autoId) | is, is not, contains, empty, not empty (case-insensitive) |
| number (number, currency, percent) | is, is not, >, <, empty, not empty |
| date (date, datetime) | is, is not, after, before, empty, not empty (day precision, UTC) |
| select / radio | is any of, is none of, empty, not empty |
| multiselect | has any of, has none of, empty, not empty |
| boolean | is yes / no |
| staff member / linked record | is (id), contains (label), empty, not empty |
| file / image | empty, not empty |

Formula properties are computed on read and can't be filtered. "is not" includes records without a value.

How it runs: standard conditions become a Prisma `where`; each custom condition runs one raw JSONB query `SELECT id FROM <table> WHERE institutionId = $1 AND <cond>` (values bound, never spliced) and becomes `id IN (…)`. The combined fragment is ANDed with the list's own where, so the final read is a Prisma query: the T6 branch middleware and the trash (soft delete) layer still apply. Only properties the viewer may see can be filtered (otherwise 422), so hidden values can't be probed.

Sort: standard sortable fields only (custom-property sort is not supported yet).

## Saved views

`SavedView (institutionId, userId, entity, name, filters, columns, sort, isShared, sortOrder)`. Personal views are visible to their owner only; shared views to everyone who can open the list. Sharing needs ADMIN (shared views show as tabs for everyone, so teachers can't add them). Rename/delete: owner or ADMIN. Another school's view is a 404. Filters are validated when saved. Max 50 views per user per list. The UI shows "All records" plus one tab per view; changes show "Save view" (own view) and "Save as new view".

## Bulk actions

- Edit one field on the selected rows (max 500 ids): standard bulk-editable fields (students: status, gender, blood group, religion, nationality, department; guardians: relationship, occupation, gender; enquiries: class interested, source, priority, follow-up date) or a custom property. Each property's own rules apply: hidden ⇒ 422, `editRoles` / admin-only ⇒ 403, read-only/file/user/record types and unique properties (on more than one record) are refused. Each changed record gets a `RecordActivity` row (`property_changed` for properties, `updated` with old/new for standard fields). Records of other schools or branches are reported as not found.
- Export: CSV of the selected rows with the visible columns (client side).
- Delete: same right and roles as the single delete, record by record to the trash (restorable 30 days), with a confirmation.

## Import (Students)

Upload CSV/XLSX (read in the browser, ≤ 2,000 rows) → map each column to a standard field or an editable custom property (auto-guessed from key, English or Bangla label) → dry run (`dryRun: true`) lists row errors → commit creates the valid rows only. Standard columns reuse the classic bulk import's validation (`validateBulkImportRows` in `student.service.ts`: required names, class/section lookup, duplicate admission numbers). Custom values go through the property engine (types, options, required, edit roles, branch limits, unique in file and in the school; auto IDs at commit). Branch-limited importers can't import into other branches' classes. The plan's student limit is checked on commit. Each created student gets a `created` activity row and an audit log entry. Like the classic import, no student login is created.

## Tests

`backend/tests/data-tools.test.ts`: pure filter validation and mapping; standard and custom filters (select, contains, date, number >/<, empty, match any, is not), cross-school isolation, sort; hidden property filters refused; saved views (personal vs shared, sharing rights, owner/admin, other school 404); bulk edit (activity rows, unchanged count, other school not found, property edit roles, admin-only, unique, list rights); bulk delete rights and trash; import dry run errors, required mapping, rights, commit.

## Known gaps

- Staff/teachers and invoices lists are not wired.
- Sort by custom property is not supported; date filters use UTC days.
- Custom-property filters pass matching ids to the list query; a school with tens of thousands of matches would hit Postgres' bind-parameter limit.
- Selection is per page (DataTable), so bulk actions act on at most one page at a time.
- Section filter is not offered (the sections lookup needs a class).
