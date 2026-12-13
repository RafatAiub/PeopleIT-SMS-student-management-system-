# Track E: Record pages (staff/teacher record, student associations)

Branch `feat/record-pages`, worktree `../sms-recordpages`. No schema change, no migration, no new module switch.

## What it does

1. **Staff/teacher record page** at `/staff/:userId`. One page for anyone with a staff login in the school (teachers, accountants, librarians, transport officers, management, admins, and "no login" staff). It is built like a HubSpot record:
   - **Header card:** photo or initials, full name, Bangla name (from Track D `EmployeeDetail.nameBn`), designation (or login role), department, login role (custom role name when set), phone (tap to call), email, active badge. Quick actions: **Edit** (admins only; opens the existing edit drawer on `/staff` or `/teacher/details`) and **Documents**.
   - **Tabs:**
     - **Overview:** contact, employment, Bangladesh details (read only, with NID and bank masked by the same rules as Track D) and T17 custom properties (`TEACHER` on `Teacher.id`, `STAFF` on `StaffProfile.id`).
     - **Classes & subjects:** only for people with a `Teacher` row. Shows the sections they are class teacher of (with student counts), their subjects grouped from the timetable (subject × class × section, periods per week), and their total periods per week.
     - **Attendance:** this month's staff attendance (present, absent, late or half-day, leave, %), with each marked day listed.
     - **Leave:** their leave requests (latest 50) and this year's balance for each active leave type that has `annualEntitlementDays`.
     - **Payroll:** the last 12 payroll records, base salary and amount paid. Only for viewers who may pay salaries.
     - **Documents:** the same `DocumentsPanel` (`entityType="staff"`, `purpose="staff_document"`, `STAFF_DOCUMENT_CATEGORIES`) that the lists' "Details & documents" drawer uses.
     - **Timeline:** `ActivityTimeline` for the TEACHER (or STAFF) record.
2. **Links to it:** names in `/teacher/details`, `/staff` and the `/hr` staff tab are links, and each row has a **View record** action (an eye icon on `/hr`). The existing drawers still work.
3. **Student Associations panel** on `/students/:id`. It sits in the right column on desktop and directly under the header card on mobile. It shows:
   - the class teacher of the student's section (links to `/staff/:userId`)
   - the family (links to `/families/:id`) and its siblings (link to `/students/:id`)
   - the guardians (name, relationship, phone)
   - the admissions enquiry the student was converted from (`AdmissionEnquiry.convertedStudentId`, links to `/admissions/enquiries?enquiry=<id>`)
   - Small extra: the student Timeline tab used to be a placeholder and now shows `ActivityTimeline` for `STUDENT`.

## API: `/api/v1/staff-record`

Router chain: `authenticate → setTenant → requireTenant → auditLog`.

### `GET /:userId`
`requireRole(SUPER_ADMIN, ADMIN, TEACHER, ACCOUNTANT, LIBRARIAN, TRANSPORT_OFFICER, MANAGEMENT)`. The `staff` right is checked in the service, not by `rights('staff')`, because "own record" depends on `:userId`.

```
{
  profile:   { userId, firstName, lastName, nameBn, email, phone, avatarUrl, role, customRole, isActive, status,
               lastLoginAt, createdAt, branch, teacherId, staffProfileId },
  employment:{ employeeId, designation, department, staffRole, joiningDate, staffStatus, gender, dateOfBirth,
               address, permanentAddress, qualification, subjectExpertise, canManageStudents, baseSalary|null },
  bdDetails: EmployeeDetail row (Track D shape; nidHidden / bankHidden when masked),
  classTeacherOf: [{ sectionId, sectionName, classId, className, branch, studentCount }],
  subjects:  [{ subject, className, sectionName, periodsPerWeek }],
  periodsPerWeek: number,
  attendanceSummary: { month 'YYYY-MM', present, absent, late, leave, halfDay, total, percentage|null,
                       days: [{ date, status, checkIn, checkOut, note }] },
  leave: { year, requests: [{ id, startDate, endDate, totalDays, reason, status, reviewedAt, reviewerComment,
                              createdAt, leaveType }], balances: [{ leaveTypeId, name, entitlement, used, pending, remaining }] },
  payroll: [{ id, payPeriod, baseSalary, allowances, deductions, netAmount, status, paidAt, paymentMethod, payslipNo, createdAt }] | null,
  canSeePayroll, canEdit, canViewOthers, isSelf
}
```

### `GET /students/:studentId/associations`
`requireRight('students','view')` and `requireRole(SUPER_ADMIN, ADMIN, TEACHER, ACCOUNTANT, LIBRARIAN)`, the same roles as `GET /students/:id`.

```
{ studentId, section: { id, name, className } | null,
  classTeacher: { userId, teacherId, name, phone } | null,
  guardians: [{ id, name, relationship, phone, email, isPrimary }] | null,
  family: { id, name } | null,
  siblings: [{ id, studentId, name, className, sectionName }] | null,
  enquiry: { id, studentName, status, createdAt } | null,
  canSeeEnquiry }
```
`null` means "you may not see this"; `[]` means "nothing there".

Errors: 403 `PERMISSION_DENIED`, 404 for another school's record, a student or guardian account, or an unknown ID, and 422 for a bad ID (more than 64 characters).

## Rights (decisions)

| Viewer | Own record | Someone else's | Payroll | NID | Bank |
|---|---|---|---|---|---|
| ADMIN / SUPER_ADMIN | yes | yes | yes | yes | yes |
| Role with `staff` view (ACCOUNTANT by default) | yes | yes | only with `staff` approve | only with `staff` edit | only with `staff` approve |
| TEACHER, LIBRARIAN, TRANSPORT_OFFICER, MANAGEMENT (no `staff` view by default) | yes | **403** | no | own: yes | own: yes |
| STUDENT / GUARDIAN | 403 | 403 | | | |

- **Payroll is never shown just because it is your own record.** It needs ADMIN or `staff` approve, the same right that pays salaries on `/hr`. The ACCOUNTANT default grid has `staff: ['view']` only, so accountants get `payroll: null` and `canSeePayroll: false`. `staff` is not elevatable, so in practice only admins see payroll today.
- On your own record you see your own NID and bank details (`/employee-details/me` already allowed this).
- **Branch scoping (T6):** a branch-limited viewer gets 404 for a person whose `User.branchId` is in another branch. People with no branch stay visible. Sections and timetable slots also go through the branch middleware.
- Custom properties and the timeline follow the TEACHER/STAFF object rights in `properties.entities.ts`, so they are shown only when `canViewOthers` is true. A teacher looking at their own record does not see them.
- Documents: the files API already lets staff see their own `staff_document` files (`staffSelf`). Upload and manage need `staff` edit (`canEdit`).
- Associations: guardians need `guardians` view (the librarian's minimal student lookup never gets them). Family and siblings need `families` view and the families module's own access check (`familyIdForStudent`, which limits teachers to their sections). The enquiry is shown to ADMIN / SUPER_ADMIN only, because enquiries are admin-only.
- **Frontend route guard:** `routePerm()` in `lib/permissions.ts` sends `/staff/<id>` (but not `/staff/roles`) to the server, so a teacher can open their own record. Anyone else gets the 403 screen from the API.
- **Edit:** the edit drawers stay on the admin-only list pages. The record's Edit button opens `/staff?q=<email>&edit=<userId>` (or `/teacher/details?...` for teacher-only users). The list fills its search with the email and opens the drawer once the row loads.

## Module switches

HR, leave, staff attendance and the timetable have no T0 module key, so tabs are hidden by rights only. Calling `useModuleEnabled` would have nothing to check.

## Tests

`backend/tests/track-e-record-pages.test.ts` has 18 tests:
- logic: month range, attendance summary and %, days in a year, leave balances (approved, pending, rejected, crossing the year end, no entitlement, inactive type), timetable grouping, the access matrix
- API:
  - admin sees every section
  - teacher's own record has no payroll but shows their own NID
  - teacher opening a librarian's or admin's record gets 403
  - accountant gets no payroll and masked NID/bank
  - librarian sees only their own record
  - another school gets 404
  - student and guardian get 403
  - a student or guardian user, or an unknown ID, gets 404
  - associations for admin, teacher and librarian, 403 for student and guardian, and 404 for another school
  - a bad ID gets 422

The frontend `lib/__tests__/permissions-logic.test.ts` gained `routePerm('/staff/<id>') === null` assertions.

## Gaps and follow-ups

- **Leave balance:** `carryForward` is not added from last year. A request that crosses the year end counts calendar days, not working days.
- **Attendance:** the current month only, with no month picker.
- **Subjects:** taken from timetable slots (`TimetableSlot.teacherId`). `SubjectOffering` has no teacher column, so a teacher with no timetable shows no subjects.
- **Self-view:** teachers do not see their custom properties or timeline (properties object rights). They also cannot see their own payslips here. Opening payslips to the person themselves would be an owner decision.
- **Navigation:** there is no "My record" link in the sidebar yet. Staff reach their record through a URL or the lists.
- **Edit button:** only for ADMIN / SUPER_ADMIN, because the edit drawers live on admin-only pages.
- **Many strings on the existing `StudentProfile.tsx`** (Edit, Reset password, …) are still hard-coded English. This was not changed here.
