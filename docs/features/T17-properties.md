# T17 Property engine (Track C)

HubSpot-style custom properties for every object in the school. Built on the Wave C custom fields (`CustomFieldDefinition` + `<Model>.customFields` JSON): the same table, the same key rules, the same stored values. Existing student custom fields keep working and keep their values.

Branch: `feat/properties`. Migration: `20261210130000_t17_property_engine` (additive).

## Architecture

| Layer | File |
|---|---|
| Pure logic (types, coercion, validation, safe type changes, auto ID, formula parser, view/edit rules) | `backend/src/modules/custom-fields/properties.logic.ts` |
| Object registry (where each object lives, school/branch scope, labels, rights) | `backend/src/modules/custom-fields/properties.entities.ts` |
| Service (definitions, groups, values, uniqueness, auto ID counter, activity) | `backend/src/modules/custom-fields/properties.service.ts` |
| Routes `/api/v1/properties` | `backend/src/modules/custom-fields/properties.routes.ts`, `properties.dto.ts` |
| Old API `/api/v1/custom-fields` (same shapes, now on the engine) | `customFields.service.ts`, `customFields.routes.ts` |
| Frontend types + pure helpers (column/export adapter, formula preview, form helpers) | `frontend/src/lib/properties.ts` |
| Frontend API hooks | `frontend/src/lib/properties.api.ts` |
| Settings → Properties page | `frontend/src/pages/settings/properties/*` |
| Shared components (`PropertyInput`, `PropertyFieldsForm`, `PropertyValuesView`, `ActivityTimeline`, `ManagePropertiesLink`, columns) | `frontend/src/components/properties/*` |

## Data model

- `CustomFieldDefinition` gained: `groupId`, `labelBn`, `description`, `placeholder`, `helpText`, `defaultValue`, `isUnique`, `isSystem`, `archivedAt`, `visibility` (`ALL_STAFF` | `ROLES` | `ADMIN_ONLY`), `viewRoles`, `editRoles`, `branchIds`, `showOnCreate`, `showOnEdit`, `showInTable`, `validation` (`min`, `max`, `minLength`, `maxLength`, `pattern`, `decimals`, `currency`), `config` (`options [{value,label,labelBn}]`, `target`, `format`, `counter`, `expression`, `maxFiles`), `createdById`, `updatedById`. Unique key stays `(institutionId, entity, key)`. The legacy `options` column (string[]) is still written for option types.
- `PropertyGroup` (`institutionId`, `entity`, `name`, `nameBn`, `sortOrder`, `isSystem`; unique per school + object + name). Deleting a group ungroups its properties.
- `RecordActivity` (`institutionId`, `entityType`, `entityId`, `action`, `field`, `oldValue`, `newValue`, `summary`, `actorId`, `createdAt`): the shared timeline. Property saves write one `property_changed` row per changed key only. `logRecordActivity()` is exported for other actions (document uploaded, status changed, note).
- `customFields Json?` added to: Guardian, Family, AdmissionEnquiry, Teacher, StaffProfile, Class, Section, Subject, Exam, FeeCategory, Invoice, Payment, Concession, LedgerEntry, LeaveRequest, PayrollRecord, Institution, Branch, LibraryBook, Asset, TransportVehicle, TransportRoute, Event, SupportTicket, SiteCourse (Student already had it).

## Objects

`STUDENT, GUARDIAN, FAMILY, ENQUIRY, CLASS, SECTION, SUBJECT, EXAM, COURSE, FEE_CATEGORY, INVOICE, PAYMENT, CONCESSION, EXPENSE, TEACHER, STAFF, LEAVE_REQUEST, PAYROLL, INSTITUTION, BRANCH, LIBRARY_BOOK, ASSET, TRANSPORT_VEHICLE, TRANSPORT_ROUTE, EVENT, SUPPORT_TICKET`.

Skipped: `APPLICATION` (online applications are Student rows with `applicationStatus`, so they use STUDENT properties); `DEPARTMENT` / `DESIGNATION` (text columns on StaffProfile, not models).

## Types

| Type | Stored as | Notes |
|---|---|---|
| text / textarea | string | max 1000 / 5000, min/max length, pattern |
| number / currency / percent | number | min/max, decimals; currency 2 decimals, BDT default; percent 0–100 |
| phone | string | BD mobiles normalised to `01XXXXXXXXX`; international keeps `+` and 7–15 digits |
| email / url | string | lower-cased email; url gets `https://`, only http(s) |
| date / datetime | `YYYY-MM-DD` / ISO | min/max dates |
| select / radio | option value | label also accepted on input |
| multiselect | string[] | min/max count |
| boolean | true/false | accepts yes/no, হ্যাঁ/না |
| file / image | FileObject id[] / id | must be a non-deleted file of the same school (T16 storage) |
| user | `{ id, label }` | staff user of the same school |
| record | `{ id, label }` | `config.target` object; the record must belong to the same school |
| autoId | string | read-only; format like `STU-{YYYY}-{0000}`; atomic counter in `config.counter` (row-locked `UPDATE … RETURNING`); unique per school + object |
| formula | never stored | read-only; computed on read from number/currency/percent properties of the same record by a small recursive-descent parser (`+ - * / ( )`, numbers, keys). No `eval`, no `Function`. Division by zero or a missing value gives empty |

**Safe type changes** (allowed while records have values): text↔textarea; phone/email/url→text/textarea; number→currency/percent/text/textarea; currency→number/text/textarea; percent→number/currency/text/textarea; select/radio→radio/select/multiselect/text/textarea; date→datetime/text/textarea; image→file; autoId→text/textarea. Any change is allowed while no record uses the property. Anything else is refused with the number of records affected.

**Delete vs archive.** Delete only works when no record has a value (409 with the usage count otherwise). Archived properties disappear from forms, lists and record views, but their values stay stored and come back on restore. The old `DELETE /custom-fields/:id` archives a used property instead of refusing (it never refused before).

## Permissions

- Managing properties (create/edit/archive/delete, groups, reorder): T6 permission key `properties` (view/create/edit/delete). ADMIN and SUPER_ADMIN always; no staff role has it by default; ticking it for a role lets that role in by elevation.
- Reading definitions (to render forms): every staff role. Students and guardians: no.
- Values: the object's own rights (`properties.entities.ts`: allowed staff roles + the T6 feature's view/edit right) and then each property's rules:
  - `ALL_STAFF`: every staff role; students/guardians only if listed in `viewRoles`.
  - `ROLES`: only `viewRoles`. `ADMIN_ONLY`: only admins.
  - `editRoles` (staff only) narrows who may change it; empty = anyone who can view and edit the object.
  - `branchIds`: the property only applies to records in those branches.
- Values the viewer may not see are stripped on the server from the generic endpoint, the activity list and the student/guardian/enquiry responses (detail, list, create, update, `/students/me`).
- New properties whose key or label looks sensitive (NID, passport, birth registration, bank, account number, salary, TIN) start as `ADMIN_ONLY` unless a visibility is chosen.

## API (`/api/v1/properties`)

| Method | Path | Who |
|---|---|---|
| GET | `/objects` | staff |
| GET | `/usage?entity=` → `{ key: count }` | `properties.view` |
| GET | `/definitions?entity=&search=&type=&groupId=&includeArchived=` → `{ definitions (usage, canView, canEdit), groups }` | staff (usage counts for managers) |
| POST | `/definitions` | `properties.create` |
| PUT | `/definitions/:id` | `properties.edit` |
| PUT | `/definitions/reorder` `{ entity, ids, groupId? }` | `properties.edit` |
| POST | `/definitions/:id/archive`, `/definitions/:id/restore` | `properties.edit` |
| DELETE | `/definitions/:id` (409 when used) | `properties.delete` |
| GET | `/groups?entity=` | staff |
| POST | `/groups`, `/groups/defaults` `{ entity }` | `properties.create` |
| PUT | `/groups/:id`, `/groups/reorder` | `properties.edit` |
| DELETE | `/groups/:id` | `properties.delete` |
| GET | `/:entity/:id/values` → `{ record, values, editable }` | object rights |
| PATCH | `/:entity/:id/values` `{ values }` (partial; required checked on sent keys) | object rights + edit roles |
| GET | `/:entity/:id/activity?limit=&before=` | object rights |

Object APIs that accept and return `customFields` through the shared validator: students (create, update, detail, list, `/me`), guardians (create, update, detail, list), enquiries (create, update, detail, list), staff (`/staff-management/staff` create/update/list), teachers (`/users` create/update with role TEACHER). Other objects use the generic endpoint.

Errors: 422 with `errors: [{ field: 'customFields.<key>', message }]`; 409 for duplicate unique values.

## Default groups

Nothing is seeded. `POST /properties/groups/defaults` creates the default groups of one object only when it has none (the Properties page calls it the first time an admin opens an object). Students: Personal, Identity, Contact & address, Academic, Guardian, Medical, Other. Guardians, families, enquiries, teachers/staff have their own lists; other objects get General, Other.

## How to add an object

1. Add `customFields Json?` to its model (additive migration).
2. Add an adapter in `properties.entities.ts` (model, `fromSql`/`institutionColumn` for raw usage/uniqueness queries, `where`, `select`, `labelOf`, optional `branchOf`, T6 `feature`, staff `roles`).
3. Add the key to `OBJECTS` in `frontend/src/lib/properties.ts`.
4. Optional: in the object's create/update service call `prepareValues(entity, institutionId, data.customFields, { isCreate, existing, actor, recordId })`, store `values`, then `recordPropertyChanges(...)`; in its controller wrap responses with `presentRow`/`presentRows`.

## Tests

- `backend/tests/properties-logic.test.ts` (pure): every type, options, required/merge rules, view/edit/branch rules, safe type changes, auto ID, formula parser incl. rejection of non-arithmetic input.
- `backend/tests/properties.test.ts` (API): definitions and groups, usage safeguard, archive/restore, safe type changes, values with required/unique/role/branch rules, cross-tenant 404, associations limited to the same school, activity rows, the old custom-field API, student/guardian/enquiry create and update with `customFields`.
- `frontend/src/lib/__tests__/properties-logic.test.ts`: column/export adapter, value formatting, formula preview, form helpers.

## Known gaps

- Filters, saved views, bulk edit and import with custom properties: Track G (the column adapter in `lib/properties.ts` is built to be reused there).
- Record pages with tabs (Track E) will host `ActivityTimeline` and `PropertyValuesView` for teachers and staff in full.
- Uniqueness is checked in the service (raw JSONB query), not by a database index; two simultaneous saves of the same value could both pass.
- Students and guardians see a property only when an admin lists their role in `viewRoles`.
- The HR tab (`/hr`) staff form is not wired yet (the Staff page is). List column choices are not saved between visits (DataTable keeps them in memory).
- The record picker searches students, guardians, enquiries, families, HR staff and branches; other target objects take a pasted record ID.
- Teachers' values are loaded through the generic endpoint (the users API does not return `teacherProfile.customFields`).
