# T6: Permission editor & branch scoping

Every school has it; there is no module switch. An ADMIN decides what each staff role may **see and do**, creates **custom roles** (for example "Exam controller" or "Admission officer"), and can **limit staff to one or more branches**. The server enforces all of it. Menus and buttons only follow it.

## How to use

### Roles & permissions (ADMIN)
Open it from **Settings → Roles & permissions**, or from the sidebar under **Staff → Roles & permissions**.

- **Left column (a top row on phones):** pick a role.
  - **Administrator** is locked: an ADMIN always has every right, so nobody can be locked out.
  - **Built-in roles:** Teacher, Accountant, Librarian, Transport officer and Management. A role you have changed shows an **Edited** badge.
  - **Custom roles** your school created, each with its base role underneath.
- **The grid:** one row per feature, one column per right.
  - **Features:** Students, Guardians, Staff/users/payroll, Attendance, Exams & results, Fees, **Discounts/refunds/reversals**, **Fee dues/reminders/restrictions**, **Print designs**, Admissions & CRM, Notices, Events, Website, Donations, Families, Trash, Settings & branches, **SMS credits**, **Subscription & platform bills**, and Reports.
  - **Rights:** View, Create, Edit, Delete, Export and Approve. Where a right means something specific, the grid names it: Approve applications, Publish, Collect payments, Convert to student, Restore, Delete permanently, Send reminders, Block/exempt & settings, Fee reports & export, Request discounts/record refunds, Approve discounts/reverse payments/waive fines, Bulk print & invoice export, Buy credits, Pay bills.
  - The header and the first column stay in place while you scroll.
  - Use the checkbox in a **column header** or at the **start of a row** to tick or clear the whole column or row.
  - "—" means the right doesn't apply to that feature.
  - Labels are shown in both Bangla and English.
- **Save** applies the grid. Signed-in users get it within a few seconds: the cache is cleared at once on this server, and other server processes pick it up within 30 seconds.
- **Reset to system default** (built-in roles only) puts the role back to exactly what it could do before T6.
- **Amber "Extra" cells** are rights beyond the role's system default. Ticking one also opens the matching pages and APIs that only an ADMIN could use before. For example, Accountant + "Admissions: View/Create/Edit" opens the enquiry list and the CRM board for that accountant.
- **Staff, users & payroll** rights can only be **removed** from a role, never added beyond its default. This keeps account and role management with ADMIN, so nobody can create an ADMIN login for themselves.
- **New role:** give it an English name, an optional Bangla name and description, and a **Based on** role. It starts with that role's current grid. Tick or untick rights, then Save. **Rename** and **Delete** are on the role. Deleting a role puts its users back on their base role's rights.

### Giving someone a custom role or a branch limit (ADMIN)
**Users → Edit user → Access** (shown for staff users):
- **Custom role:** lists only roles based on this user's role. For example, a "Exam controller" based on Teacher can go to teachers. **None** means the user keeps the normal rights for their role.
- **Branches:** tick the branches this person may work with. With **nothing ticked**, they see every branch, as before. ADMIN users are never limited.
- Press **Save access** (separate from the user form's Save).

### The fee rows (added with P1–P5)
- **Fees, invoices & payments** now also covers the P2 student fees: fee profiles, monthly invoices (preview = View, generate = Create), the **collect-fee counter** (search and dues = View, taking a payment = **Collect payments**), ending a custom fee (Edit) and **cancelling an invoice (Delete)**. One invoice or receipt PDF needs Fees: View.
- **Discounts, refunds & reversals:**
  - View: see discount requests and refund details.
  - Create: request a discount above the limit, or record a refund.
  - Approve: **approve or reject discount requests, reverse a payment, waive a late fine.**
  - By default accountants have View and Create, and only ADMIN approves. Ticking Approve for an accountant role lets them approve; the counter's own discount limit still applies to them.
- **Fee dues, reminders & restrictions:**
  - View: dues grid, defaulters, ledger and restricted list.
  - Send reminders: reminder preview and send.
  - Block, exempt & settings: block/unblock/exempt and refresh. The restriction settings themselves stay ADMIN-only unless elevated.
  - Fee reports & export: the fee reports and their Excel/CSV/PDF download.
  - Accountant has all four by default; Management has View and reports.
- **Print designs:** the design list is View (accountants by default). Creating, editing, setting the default, resetting and deleting designs is ADMIN by default. Bulk invoice PDF and invoice export is accountants by default.
- **SMS credits** and **Subscription & platform bills:** ADMIN-only by default. Ticking, say, *SMS credits: View* for a role opens the SMS credits page read-only; *Buy credits* and *Pay bills* open checkout. The every-role billing banner (`/billing/platform/status`) is never gated.

### What a branch limit does
A branch-limited user only sees and acts on these, in their own branches:
- **Students:** a student's branch is their class's branch, else their section's class's branch, else the student's own branch when they have neither a class nor a section.
- **Classes and sections, attendance** (daily and per subject), **exam results, invoices and payments, timetable slots.**
- **Fees (P2/P4):**
  - Through Prisma: fee profiles, late fines, fee status rows and reminder logs.
  - Through raw SQL: the **dues grid, defaulters, dashboard widget, restricted list and every fee report**, via `studentBranchSql()` in `config/branchScope.ts`.
  - The collect-counter search and student dues use the scoped Student and Invoice models, so another branch's student is "not found".
- **Admission enquiries:** their branches **plus the unfiled pool** (enquiries with no branch, e.g. from the public form). A new enquiry from someone limited to a single branch is filed under that branch automatically.

Everything else is simply invalid for them: lists, counts, dashboards and reports built with Prisma, and look-ups by id (which return "not found"). They can't create or move a student, class, section or enquiry into another branch (403).

### Branches (ADMIN)
**Settings → Branches** now has an optional **Bangla name**. A branch that still has staff limited to it can't be deleted, because that would silently widen their access. Remove the limit first, or deactivate the branch.

### Branch filters
- **Students list:** a **branch** filter. Admins see every branch; a branch-limited user sees only their own branches, and the filter only appears when there is more than one. The filter now uses the class's branch.
- **Admissions** list and board: a **branch** filter.
- **Fees → Dues** (grid and defaulters): a **branch** filter (`?branchId=` on `/fee-dues/grid` and `/fee-dues/defaulters`). A branch-limited user who filters by a branch outside their limit gets an empty list.
- **Enquiry form:** a **Branch** select.

## For developers
- **Catalogue:** `backend/src/modules/permissions/permissions.catalog.ts` holds the features, the actions and `SYSTEM_DEFAULTS`, and is mirrored in `frontend/src/lib/permissions.ts`. Keep both lists in the same order.
- **Enforcement:** `middleware/permission.middleware.ts`.
  - **`rights('<feature>', { skip, rules, methods })`** is mounted on each router, after `authenticate`/`setTenant` and before the routes. Each request's method names the action: GET→view, POST→create, PUT/PATCH→edit, DELETE→delete. Rules override that (for example, `POST /:id/approve` maps to approve). `skip` covers self-service paths such as `/me`.
  - **`requireRight(feature, action)`** (alias **`requirePermission`**) is the per-route variant.
  - `rights()` can also sit inside a route's own handler list, as in `[authenticate, setTenant, rights('smsCredits'), requireRole(ADMIN)]`. SMS credits and platform billing use this, and the walker reads it there too.
  - The fees router **skips** the discount, refund, reversal and waiver paths. Those routes carry `requireRight('feeAdjustments', …)` instead, so one request is never judged by two rows.
  - Staff whose grid lacks the right get **403 `{ code: 'PERMISSION_DENIED', feature, action }`**.
  - ADMIN and SUPER_ADMIN always pass. STUDENT and GUARDIAN are not governed: their routes keep their own role checks.
- **Never weakens:**
  - The routes' existing `requireRole(...)` stays and still decides. A grid can only narrow it.
  - The one exception is **elevation**. When a staff user holds a right beyond their role's system default, `rights()` sets `req.rightElevation` and `requireRole` then admits them wherever **ADMIN** is allowed. SUPER_ADMIN-only and student/guardian-only routes never open.
  - **Defaults are derived from the routes.** `tests/permissions-logic.test.ts` walks the real routers (`permissions.walker.ts` reads `__roles`/`__rights` tags) and fails unless `SYSTEM_DEFAULTS` equals exactly what each route's `requireRole` lets each staff role do. If you change a route's roles, update the table the test prints.
- **Effective rights:** `permissions.access.ts`.
  - The order is: the custom role's grid (when it is assigned and its base role equals the user's role), else the school's `RoleRights` row, else the system default.
  - The result is cached in memory per user for **30 s**, and a per-school version is bumped on every change.
  - `setTenant` loads it into `req.access` on every tenant request.
- **Branch scoping:** `config/branchScope.ts`.
  - It is a Prisma `$use` middleware, registered after the soft-delete layer.
  - It reads the caller's branch ids from a per-request `AsyncLocalStorage` (`config/requestContext.ts`). The store is opened in `app.ts` after the body parsers and filled by `setTenant`.
  - Outside a request (jobs, scripts) nothing is scoped.
  - `withoutBranchScope()` is the escape hatch.
  - Multer uploads lose the context; `rebindRequestContext` re-opens it (the student bulk import uses it).
- **API**, all under `/api/v1`:

| Method | Path | Who |
|---|---|---|
| GET | `/me/permissions` → `{role, governed, source, customRole, rights, elevated, branchIds, branches}` | any signed-in user |
| GET | `/permissions/catalog` · `/permissions/roles` · `/permissions/assignments` | ADMIN |
| PUT / DELETE | `/permissions/roles/built-in/:role` (`{rights}` / reset) | ADMIN (staff roles only) |
| POST · PUT · DELETE | `/permissions/roles/custom[/:id]` | ADMIN |
| GET · PUT | `/permissions/users/:id/access` `{customRoleId?, branchIds?}` | ADMIN |

  The new filters are `?branchId=` on `GET /enquiries`, `GET /crm/board` and (now class-based) `GET /students`. The enquiry body accepts `branchId`.

- **Frontend:**
  - `useMyPermissions()`, `useCan(feature, action)` and `useCanOpen()` live in `hooks/usePermissions.ts`.
  - The sidebar, the command palette and `ProtectedRoute` use `canOpen(path, roles, role, perms)`. That is a path→right map (`ROUTE_PERMS`) with the same elevation rule as the server.
- **Audit:** every grid save or reset, custom-role create/update/delete and user-access change writes an `AuditLog` row with a before/after diff:
  - actions `ROLE_RIGHTS_UPDATE`, `ROLE_RIGHTS_RESET`, `CUSTOM_ROLE_CREATE`, `CUSTOM_ROLE_UPDATE`, `CUSTOM_ROLE_DELETE` and `USER_ACCESS_UPDATE`;
  - plus the usual request audit row.

## Data
Migration `20261128110000_t6_permissions` is additive. It replaces the parked `20261017110000` and was regenerated against the post-P5 schema:
- **Tables:**
  - `RoleRights` (school × built-in role → rights JSON);
  - `CustomRole` (name, nameBn, description, baseRole, rights JSON);
  - `UserBranch` (user × branch).
- **Columns:**
  - nullable `User.customRoleId`;
  - nullable `Branch.nameBn`;
  - nullable `AdmissionEnquiry.branchId`.

No backfill: with no rows, every role uses its system default and nobody is branch-limited, so behaviour is unchanged.

## Tests
- `backend/tests/permissions-logic.test.ts` (15), no database:
  - it also walks the fee-dues, print-templates, SMS-credits, platform-billing and legacy billing routers;
  - it checks that `frontend/src/lib/permissions.ts` lists the same features and actions in the same order;
  - catalogue helpers and method→action rules;
  - the **route walker**: defaults equal today's route access, no route admits a staff role its default doesn't cover, and there are no dead checkboxes;
  - branch filter rewriting.
- `backend/tests/permissions.test.ts` (12), real Postgres:
  - `/me/permissions`;
  - only ADMIN manages permissions;
  - ADMIN/SUPER_ADMIN/STUDENT/GUARDIAN grids can't be edited;
  - removing a right gives 403 `PERMISSION_DENIED` at once, other schools are untouched, and reset restores it;
  - saving the default keeps no row;
  - staff management can't be elevated (a teacher can't create an ADMIN);
  - custom role elevation: an accountant with admissions can use enquiries but still can't delete, open users or open permissions;
  - base-role matching, tenant isolation, delete fallback, and audit rows;
  - student/guardian self-service is untouched.
- `backend/tests/branches-scope.test.ts` (11), real Postgres:
  - unscoped access is as before;
  - limiting a user is audit-logged;
  - scoped users see only their branch's students, look-ups (404), invoices, classes and sections;
  - they can't create or move students into another branch;
  - enquiries: own branch plus the pool, auto-filing, and cross-branch writes refused;
  - admin branch filter;
  - only staff can be limited, and only to their own school's branches;
  - a branch delete is blocked while staff are limited to it;
  - Bangla name;
  - clearing the limit.
- `backend/tests/t6-fees-permissions.test.ts` (7), real Postgres:
  - defaults keep today's fee, dues, print, SMS and billing access;
  - dues view, reminders, block/exempt and reports are separate rights;
  - the counter needs Collect payments, and discount/refund paths follow their own row;
  - approving discounts opens by elevation without leaking into other ADMIN fee routes;
  - bulk print/export and single PDFs;
  - SMS credits and platform billing open read-only by elevation, and super-admin routes never open;
  - the dues grid, widget and ledger follow the branch limit, plus the admin branch filter;
  - audit rows.
- `frontend/src/lib/__tests__/permissions-logic.test.ts` (self-running, 9; new: the P1–P5 page mapping and `allowed()` for role-gated buttons): `can`, `routePerm`, `canOpen` including elevation, nav filtering, and the grid helpers (row/column select-all, tri-state, locked cells).

## Known gaps and risks
- **Routers not gated by the grid yet** (role checks unchanged):
  - library, transport, timetables, academics (classes/sections setup), grading, promotion, lectures/assignments, leave, holidays;
  - staff attendance, QR check-in, ID cards, inventory, payroll components, campaigns/messages, AI, data export, custom fields, character, session years.
  - They do get **branch scoping** wherever they read the scoped models.
- **Branch scoping is not applied to:**
  - **raw SQL** (`$queryRaw`, e.g. the AI enrolment trend and some analytics);
  - **nested list includes** of an in-scope row (e.g. `guardian.students` on a guardian profile);
  - **guardians, families, users/teachers**, which are not branch-owned models;
  - **single-row `delete`/`update` by id** that skips the usual "look it up first" step. Every covered service looks the row up first.
- **Method→action mapping is approximate.** A few POSTs are reads, for example bulk-invoice preview counts as "create". Where that mattered, a rule maps the route explicitly.
- **Elevated users keep their base role inside services.** An accountant elevated into enquiries is still `ACCOUNTANT` to the service code. If a service has its own role check, it may still refuse.
- **Cache:** up to 30 s of staleness on other server processes (in memory, not Redis). Within one process an edit applies immediately.
- **Multer:** only the student bulk import re-binds the request context after a file upload. Any other upload route that reads scoped models after multer would run unscoped for a branch-limited user.
- **The old Staff "Roles & Permissions" page** (`/staff/roles`, now labelled **Staff designations**) stores ticks that were never enforced. It now says so and links to the new page.
- **Raw SQL outside P4 dues** (for example the AI enrolment trend and some analytics) is still not branch-scoped.
- **Discount approvals screen:** the pending-requests list lives in Settings → Fees, which only ADMIN can open. An accountant given *Approve discounts* can use the API but has no screen for it yet.
- **Billing pay buttons:** the platform-billing page does not hide *Pay* from a user who has View but not Pay bills; the server refuses with 403. The SMS *Buy* button is disabled without Buy credits.
- **Restricted list and fee reports** have no branch select yet. They are scoped for branch-limited users; only the admin-side filter is missing.

## Decisions for the owner
1. **Unfiled enquiries:** should branch-limited staff see enquiries that have no branch (today: yes, as a shared pool), or only their own branches?
2. **Elevation reach:** should a ticked "Extra" right open *every* ADMIN-only route of that feature (today), or should some routes stay ADMIN-only regardless, such as fee categories or website domains?
3. **Retire `/staff/roles` ticks?** Remove the unenforced permission matrix from the staff designations page, or map it onto custom roles?
4. **Cache:** move the 30-second access cache to Redis on the VPS for instant cross-process invalidation?
5. **Next routers to gate:** library, transport, timetables and academics setup are the most likely to need per-school rights.
6. **Paying the school's bill and buying SMS credits:** these rows are elevatable, so an ADMIN can let an accountant pay. Should they stay ADMIN-only for good (non-elevatable, like Staff)?
7. **Discount approval by non-admins:** keep it possible through the grid? If so, build a pending-requests screen outside Settings.

## Bangla terms
রোল ও অনুমতি (roles & permissions) · নিজস্ব রোল (custom role) · নির্ধারিত রোল (built-in role) · অতিরিক্ত (extra) · সিস্টেম ডিফল্ট (system default) · প্রবেশাধিকার (access) · শাখা (branch) · শাখায় সীমিত (limited to branches)
