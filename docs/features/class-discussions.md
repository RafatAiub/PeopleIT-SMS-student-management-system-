# Class discussions (track `class-discussions`)

A feed per class. The class's teachers and the school's admins post notes,
homework and reminders to the whole class or to one section, with up to 5
files. Students read and comment; parents see the same feed through the
student's login (or their own guardian login, if they have one). Teachers
moderate.

- **Module:** `class_discussions` (optional, **on by default** for every school; nothing is sent until a teacher posts).
- **Permission (T6):** `classDiscussions` with actions `view`, `create` (post and comment), `edit` (edit, pin, comments on/off), `delete` (posts and comments), `approve` (hide comments). Teacher default: all five. ADMIN: everything. Other staff roles have no access.
- **Notification:** `CLASS_POST`, default channels IN_APP + PUSH (never SMS or email). Bilingual in-app template.
- **Migration:** `20261223137000_class_discussions` (tables `ClassPost`, `ClassPostComment`; no foreign keys to existing tables, ids are tenant-checked in the service).

## Who can do what

| Who | Read | Post | Comment | Pin / comments off | Edit text | Delete | Hide comments |
|---|---|---|---|---|---|---|---|
| Admin | every class | yes | yes | yes | yes | yes | yes |
| Teacher of the class | yes | yes | yes | any post in the class | own posts | any post/comment in the class | yes |
| Teacher of another class | 404 / 403 | 403 | 404 | 404 | 404 | 404 | 404 |
| Student of the class | posts for the whole class and for their own section | no | yes (not when comments are off → 422) | no | no | own comments | no (can report) |
| Guardian (own login) | as their child(ren) | no | yes | no | no | own comments | no (can report) |

"Teacher of the class" = class teacher of any section of that class (`Section.classTeacherId`), or a teacher with a timetable slot in that class (`TimetableSlot.className` matched by name within the same branch). The codebase has no separate subject-allocation table, so the timetable covers that case.

- A post targets the whole class (`sectionId = null`) or one section. Students of other sections never get it, in the feed, by notification or through its files.
- A hidden comment is only returned to moderators (with `hidden: true`); `reported: true` shows to moderators once anyone reports it.
- Another school's class or post → 404. A class feed the user is not part of → 403.
- Limits: post 5,000 characters, comment 1,000, 5 attachments, 30 posts an hour and 10 comments a minute per person (429).

## Attachments

T16 files with purpose `class_post` (PRIVATE, restricted, upload by TEACHER with `classDiscussions.create`, 10 MB cap). The composer uploads with `useFileUpload({ purpose: 'class_post' })`; on post the service checks each file is the poster's own, READY, unused, of this school, and links it (`entityType 'class_post'`, `entityId = post id`) in the same transaction. `files.service.canActorOpen` then lets anyone who can read that post open the file (`classDiscussions.access.canOpenClassPostFile`); deleting the post closes the files to members.

## Routes (`/api/v1/class-discussions`)

| Method | Path | Right | Roles |
|---|---|---|---|
| GET | `/classes` | view | admin, teacher, student, guardian |
| GET | `/posts?classId&sectionId&before&limit` | view | same |
| POST | `/posts` | create | admin, teacher |
| PATCH | `/posts/:id` | edit | admin, teacher |
| DELETE | `/posts/:id` | delete | admin, teacher |
| POST | `/posts/:id/comments` | create | readers |
| DELETE | `/comments/:id` | delete | readers (own) / moderators |
| POST | `/comments/:id/report` | view | readers |
| POST | `/comments/:id/hide` | approve | admin, teacher |

Feed order: pinned posts first (first page only), then newest first; `nextBefore` is the cursor for older posts. Up to 200 comments per post are returned.

## Files

- Backend: `backend/src/modules/class-discussions/` (`classDiscussions.dto.ts`, `.logic.ts`, `.access.ts`, `.service.ts`, `.routes.ts`); mount in `app.ts`; module in `institution/modules.registry.ts` and `saas/entitlements.logic.ts`; T6 row in `permissions/permissions.catalog.ts`; `CLASS_POST` in `notifications.dto.ts`, `notifications.service.ts`, `templates.defaults.ts`; purpose `class_post` in `files/files.logic.ts` and the open hook in `files/files.service.ts`.
- Frontend: `frontend/src/pages/class-discussions/` (`ClassFeedPage.tsx`, `PostCard.tsx`, `PostComposer.tsx`, `classDiscussions.api.ts`); route `/class-discussions` in `App.tsx`; Sidebar → Communication ("Class discussions" for staff, "My class" for students/guardians); "My class" button on the student dashboard; mirrors in `lib/modules.ts`, `lib/permissions.ts`, `lib/files.logic.ts`; notification setting row in `settings.queries.ts`; Bangla in `i18n/bn.classDiscussions.ts`.
- Tests: `backend/tests/class-discussions.test.ts` (+ `permissions-logic`, `module-switches`, `notification-templates-completeness`).

## Known limits

- Parents and children share one login, so comments show the student's name with a "Student account" label.
- Reporting a comment only flags it in the teachers' feed (no separate notification or report queue).
- Other staff roles (management, accountant…) cannot open class feeds, even if an admin ticks the boxes; only admins and teachers of the class can.
- No unread counts or "seen by" list; posts cannot be scheduled.
