# School groups (track `school-groups`)

Spec: `docs/superpowers/specs/2026-12-23-next-features-wave-design.md` §8 and decisions 1 and 4. Plan: Task 7.

## What it does

- A **super admin** creates a group (a trust or a chain of schools), **invites** schools and adds **members** by email. Members are existing, active staff accounts (ADMIN, TEACHER, ACCOUNTANT, LIBRARIAN, TRANSPORT_OFFICER, MANAGEMENT). Students, guardians and super admins cannot be members.
- An invited school shares **nothing** until its own **ADMIN accepts** in Settings → Institution profile ("Share summary numbers with group X?"). The admin can **decline**, or **leave** later. Sharing stops at once. A super admin can invite again after a decline or leave, and the school has to accept again.
- A member sees **Group dashboard** (`/school-groups`, shown in the sidebar only when they belong to a group). It shows numbers only, per accepted school and in total:
  - active students
  - active staff
  - today's attendance % (present + late out of marked, in the school's own time zone)
  - fees collected in the range (completed invoice payments)
  - outstanding dues (unpaid, partial or overdue invoices)
  - overdue dues
  - admissions in the range

  The range defaults to this month. There are no names, record ids, emails, phones or links into a school. A user belongs to one school, so there is no cross-school sign-in.

## Security model

- `assertGroupMember(viewer, groupId)` is the only gate for cross-school reads. It passes for a super admin, or for an active user (`isActive` and status `ACTIVE`) who has a membership row in that group. Everything else returns the same 404.
- The dashboard reads only `SchoolGroupInstitution` rows of that group with status `ACCEPTED`. Each aggregate is filtered by that school's `institutionId`. Member routes skip `setTenant`, and reads run inside `withoutBranchScope`, so the viewer's own branch limit doesn't distort other schools' numbers.
- Accept, decline and leave use `req.tenantId` (the token's school), never an id from the request. They require role ADMIN and refuse support sessions (`originalSuperAdminId`) and super admins with an `X-Institution-Id` header, so consent comes from the school itself. Updates are guarded by the current status (`updateMany … where status = required`), so a double click can't apply twice.
- The school-side invitation list shows the group name and the member names with their school (informed consent). It shows no ids, emails or phones.

## Files

- Backend: `backend/src/modules/school-groups/schoolGroups.{logic,dto,service,routes}.ts`; mounted in `backend/src/app.ts` at `/api/v1/school-groups`.
- Schema: `SchoolGroup`, `SchoolGroupInstitution` (status `INVITED|ACCEPTED|DECLINED|LEFT`), `SchoolGroupMember`, enum `SchoolGroupSchoolStatus`. Back-relations `Institution.schoolGroups` and `User.schoolGroupMemberships`. Migration `20261223170000_school_groups`.
- Frontend:
  - `frontend/src/pages/school-groups/{schoolGroups.api.ts,GroupDashboardPage.tsx}`
  - `frontend/src/pages/superadmin/SchoolGroupsPortal.tsx`
  - `frontend/src/pages/settings/tabs/GroupSharingCard.tsx` (rendered in `Settings.tsx` on the profile tab for ADMIN)
  - routes in `App.tsx` (`/super-admin/school-groups`, `/school-groups`)
  - Sidebar (super admin "School groups"; members' "Group dashboard")
  - `frontend/src/i18n/bn.schoolGroups.ts`

## Routes (`/api/v1/school-groups`)

| Who | Route |
|---|---|
| Super admin | `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `POST /:id/schools {institutionId}`, `DELETE /:id/schools/:institutionId`, `POST /:id/members {email}`, `DELETE /:id/members/:userId` |
| School ADMIN (own school) | `GET /invitations`, `POST /:id/accept`, `POST /:id/decline`, `POST /:id/leave` |
| Member (or super admin) | `GET /mine`, `GET /:id/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD` |

Errors:
- invalid body or query: 422
- a non-super-admin calling a management route: 403
- non-member, unknown group, or no invitation for the caller's school: 404
- wrong state (accepting twice, leaving a declined group, inviting an already invited or accepted school): 409

## Permissions and module

There's no module switch and no T6 permission key (see Ruling in the track report). Sharing is opt-in per school, the consent action is reserved for the school's ADMIN, and the dashboard is gated by group membership.

## Tests

`backend/tests/school-groups.test.ts` (real Postgres) covers:
- the pure rules
- super admin CRUD and the 403s
- invite and member validation (students and guardians rejected)
- nothing is shared before accept
- only the invited school's ADMIN can accept, for its own school: a non-invited admin, other roles, a super admin with a header, a support session, a body naming another school, and another group's id are all refused
- accepted-only numbers with exact values and totals
- date range
- no record ids, names or emails in the dashboard response
- non-members, other groups and deactivated or suspended members get 404
- leave, re-invite, removal and deletion stop sharing at once

## Known limits

- "Collected", "outstanding" and "overdue" use invoices and invoice payments (the same source as the admin dashboard and finance analytics). Coaching course fees and other non-invoice money aren't included.
- There's no monthly group summary email (the spec marks it optional).
- A member whose own school is suspended or unpaid can still read the group dashboard until their session ends (member routes don't run the school paywall).
- No school-side notification is sent when a school is invited. The admin sees the invitation the next time they open Settings.
