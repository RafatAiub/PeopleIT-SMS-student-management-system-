# Next features wave: receipts, AI fee recovery, TrxID check, tutor payouts, class discussions, event RSVP, report builder, school groups

Date: 2026-12-23. Owner: approved "please done it all" for items 1–8 (chat, 2026-12-23). Parked by the owner: online payment into each school's own merchant account (no merchant account yet), shared school mailbox (not needed now), Play Store listing and error monitoring (later).

## Why

The goal is **first paying schools** (memory: sell first). Items 1–3 make collecting fees faster and safer, which is the core pitch: parents pay by bKash/Nagad, staff approve, and overdue money gets chased automatically. Items 4–8 close the gaps left in the Islamic/ops plan (`docs/plans/ISLAMIC_OPS_BUILD.md`, T7, T10, T11, T13, T14) so the product matches rivals feature for feature.

## Rules for every feature (from CLAUDE.md)

- Every query scoped by `institutionId` (school groups read across schools only through the group membership check, see 8).
- Each feature behind a module switch (`MODULE_REGISTRY` + `requireModule` / `useModuleEnabled`) and a permission key in the T6 catalogue, except items 1 and 3 (they extend the existing manual-pay module).
- All UI text in English and Bangla. Brand: ink pills, red only for the one main action; `scripts/check-brand.cjs` stays clean.
- Schema: one additive migration per feature, generated with `prisma migrate diff` from the previous schema; replay on an empty DB and the drift check exit 0.
- Tests: new backend test files per feature, run singly with `--runInBand`; never the full suite.
- Each feature on its own branch and worktree `../sms-<track>`, merged into `Habib` with `/verify`. Nothing is pushed to production without the owner saying so.

## Approaches considered

- **A. One feature at a time, in order (chosen for 1–3).** Lowest risk where money is involved; each merge is small.
- **B. Parallel tracks in separate worktrees (chosen for 4–8).** The owner allows up to 5 build agents at once (memory: parallel agents OK). These five features touch different modules; the shared hot files (schema end, App.tsx, Sidebar, bn.ts, modules registry, permission catalogue) are edited surgically and merged one by one with `prisma validate`.
- C. One big branch for everything: rejected, one failure blocks all and the review is unreadable.

## 1. Receipt screenshot with the TrxID (track `trx-receipt`)

What people see: in the parent's "Pay with bKash/Nagad" box (`SubmitTrxIdModal`) an optional **"Attach payment screenshot"** field (image or PDF, uses the T16 upload hook). Staff see a thumbnail in the approvals list (`TrxApprovalsTab`); clicking opens the full image. The submission's existing `screenshotUrl` column is replaced in use by a file link: add `screenshotFileId String?` on `StudentFeeSubmission` (keep `screenshotUrl` untouched for old rows).
Rules: optional, one file, max 5 MB, images compressed in the browser by the existing T16 helper; file purpose `fee_receipt`, PRIVATE, readable by the submitter, the student's guardians, and staff with fee approval rights; others get 404. A rejected submission keeps its file.
Tests: upload rights (parent of another student cannot attach or open), submission accepts a READY file of purpose `fee_receipt` owned by the submitter only.

## 2. AI fee recovery (track `ai-fee-recovery`)

Builds on the existing single `draftFeeReminder` (ai.analytics.service.ts) and the AI review queue.
What people see: AI → **Fee recovery** page (and a card on the Today page): "18 families owe ৳1,24,500 overdue. Prepare reminders." One click drafts one SMS per family with overdue fees (one family = one SMS even with several children, sent to the primary guardian's phone), in the school's chosen language and tone. Drafts appear in a list with amount, days overdue, last reminder date and the editable text. Staff tick some or **Approve all**, and approved messages are **sent at once** through the existing fee-dues SMS sender (`reminders.service.ts`, `sendSchoolSms`), which charges the school's SMS credits and writes the reminder log. Nothing is sent without a person approving.
Rules:
- Skip a family reminded in the last `minDaysBetween` days (default 7, setting on the page), with no guardian phone, or whose overdue amount is below a minimum (default ৳1).
- Optional daily auto-prepare (setting, default off): at about 09:00 Dhaka the scheduler (BACKGROUND_JOBS only) prepares drafts so they are waiting in the morning; it never sends.
- Approve sends; the draft becomes PUBLISHED with the send result; a failed send stays APPROVED with the error so staff can retry. Idempotent per draft (claimed before sending).
- Uses the AI monthly limit and falls back to the built-in template when AI is off or over limit (existing `runAi` behaviour).
- Module: the existing AI module plus feature key `fee_recovery` in AI settings; permission `ai.fee_recovery` (view/prepare/approve), admin and accountant by default.
Tests: family grouping, skip rules, approve sends once (double approve does not resend), SMS credit shortage marks the draft failed, tenancy.

## 3. TrxID format check (track `trx-format`, same branch as 1)

A pure function `checkTrxId(provider, trxId)` shared by backend and frontend:
- bKash: 10 characters, letters and digits, upper-cased (e.g. `9JK7A1B2C3`).
- Nagad: 8 characters, letters and digits (e.g. `71A2B3C4`).
- Rocket: 10 digits.
Unknown shapes produce a **warning, not a block** ("This doesn't look like a bKash TrxID. Check the SMS from bKash."), shown under the field; the parent can still submit. Backend stores `formatWarning Boolean` on the submission so staff see a small "Check TrxID" flag in approvals. Spaces and dashes are stripped before checking. Formats are a best guess until checked against real receipts (STATUS next-up #1); they live in one table so they are easy to change.
Tests: the shapes above, stripping, warning flag stored.

## 4. Tutor sessions and payouts (track `tutor-payouts`, module `tutor_payouts`, optional, off by default)

Extends coaching tutor pay (`docs/features/coaching-mode.md`).
- Pay types on a batch gain `PER_SESSION` and `PER_HOUR` next to `NONE / PER_STUDENT / FIXED`.
- **Sessions:** a tutor (or admin) records a session for a batch: date, start/end time (hours computed), topic, optional note. Admin can approve or reject sessions; only approved sessions count. Model `TutorSession`.
- **Payouts:** admin picks a month, the app builds a payout per tutor from the pay rules (existing report logic plus sessions/hours), with line items; admin can add an adjustment line with a reason, then **Approve** and later **Mark paid** (method cash/bKash/bank, reference, date). Model `TutorPayout` with lines as JSON; statuses DRAFT → APPROVED → PAID; regenerate allowed only while DRAFT. When the T8 ledger module is on, Mark paid writes an expense entry (category "Tutor pay").
- **My payouts:** tutors see their sessions and payout statements, printable/PDF.
- Permission `tutor_payouts` (view/manage). Tutors see only their own.
Tests: each pay type, month boundaries, status transitions, tutor sees only own, ledger entry once.

## 5. Class discussions (track `class-discussions`, module `class_discussions`, optional, on by default)

A feed per class (and optionally per section).
- Teachers of the class and admins post (text up to 5,000 chars, up to 5 attachments via T16 purpose `class_post`), can pin, edit, delete, and turn comments off per post.
- Students of the class read and comment; parents (who sign in through the student, memory: parent login via student) see the same as the student.
- New post notifies the class's students in-app and by push (new notification type `CLASS_POST`, IN_APP + PUSH by default, not SMS).
- Teachers/admins can hide any comment. A simple report-comment button flags it to the teacher.
- Models `ClassPost`, `ClassPostComment`. Page: Communication → Class discussions; for students on their home under "My class".
- Permission `class_discussions` (view/post/moderate).
Tests: only class members see a feed, teacher of another class cannot post, comments off blocks comments, hidden comments invisible to students, notification recipients.

## 6. Event RSVP and volunteers (track `event-rsvp`, part of the events module)

- An event gets `rsvpEnabled`, optional `rsvpDeadline`, optional `capacity`, and optional volunteer slots (`EventVolunteerSlot`: title, needed count).
- Audience members answer **Going / Maybe / Not going** with a headcount (adults/children for parents), and can sign up for a volunteer slot until it is full. Model `EventRsvp` (unique per event + user).
- Staff see counts and a list, export CSV, and can send a reminder notice to people who have not answered.
- RSVP closes at the deadline or capacity ("Full").
- Permission: existing events permission for managing; answering needs only being in the audience.
Tests: audience check, capacity and deadline, slot overfill blocked under concurrency (conditional update), change of answer.

## 7. Report builder (track `report-builder`, module `report_builder`, optional, on by default)

- Pick a **source** from a whitelist: Students, Staff, Invoices, Payments, Attendance (per student per period), Exam results, Admission enquiries.
- Pick **columns** (whitelisted per source, including T17 custom fields), **filters** (equals, contains, in, between dates, empty / not empty), **sort**, optional **group by** one column with count / sum / average of a numeric column.
- Preview the first 100 rows, export CSV and Excel, save it (stored as `SavedReportView` with `reportKey = custom:<source>` and the config in `filters`), share with the school, and schedule it by email using the existing `ReportSchedule`.
- Safety: the config is validated against the whitelist and turned into Prisma queries (no raw SQL from users), always scoped by `institutionId`, capped at 50,000 rows, and each source needs the matching view permission (students.view, fees.view …).
- Permission `report_builder` (view/create/share).
Tests: whitelist rejects unknown fields, permission per source, tenancy, group-by maths, row cap.

## 8. School groups (track `school-groups`, super admin managed)

- Super admin creates a **group** (name), adds schools, and adds **group members** by email (existing users; usually a school's admin). Models `SchoolGroup`, `SchoolGroupInstitution`, `SchoolGroupMember`.
- A member sees **Group dashboard**: per school and in total, students, staff, today's attendance %, fees collected this month, outstanding and overdue, admissions this month, with a date range; click a school to open it only if they already have an account there.
- Read-only numbers. No cross-school records, no editing. Every query goes through `assertGroupMember(userId, groupId)` and only reads schools in that group.
- Optional: a monthly group summary email.
Tests: non-members get 404, numbers only for schools in the group, a school removed from the group disappears, super admin CRUD.

## Non-goals

Merchant online payment, shared mailbox, Play Store, error monitoring (owner parked). No WhatsApp. No change to how parents sign in.

## Order

1+3 together (one branch), then 2, then 4–8 in parallel worktrees, each merged with `/verify` as it finishes. CHANGELOG, STATUS and CODEMAP updated after each merge. Release to production only when the owner says "push".

## Decisions after the builder check (Claude's calls, 2026-12-23)

1. **School groups are numbers only.** A user belongs to one school (`User.institutionId`, email unique), so the dashboard has no "open this school" link and no cross-school sign-in. Members are existing users; their own school is unaffected.
2. **Parents act through the student login.** One RSVP per event per student account; it is the family's answer (headcount adults/children). Events with audience GUARDIANS accept answers from the student login of a guardian's child, and from guardians with their own login. Siblings each answer on their own account (staff counts show "families" by grouping siblings via `Family` when present). Class-discussion comments show the student's name with a small "student account" label; the app cannot tell parent from child.
3. **AI fee recovery uses the dues module's meaning of owing money** (`listDefaulters`: unpaid months / past-due invoices) and **one shared reminder gap**: `minDaysBetween` checks `StudentFeeStatus.lastRemindedAt`, which the manual dues sender already sets; AI sends set it too, and coaching auto-reminders are checked against it and update it, so a family never gets two fee SMS inside the gap from any route.
4. **A school must accept before it joins a group.** Super admin invites the school; the school's admin sees "Share summary numbers with group X?" in Settings and accepts or declines; they can leave later. Only accepted schools appear. Groups are not a paid tier for now.
5. **Who teaches a class:** the section's class teacher plus any teacher with a timetable slot or subject allocation in that class may post. Feed is per class; each post can target the whole class or one section.
6. **Tutor payouts:** for PER_SESSION / PER_HOUR the tutor who ran the session (recorded on the session, defaults to the batch tutor) is paid; PER_STUDENT / FIXED stay with the batch tutor. Tutor payouts are separate from staff payroll; only "Mark paid" writes a ledger expense, once (idempotent by payout id).
7. **Defaults:** class discussions and report builder are on for every school (the registry default covers existing schools). Nothing is sent until a teacher posts, so no surprise notifications. Tutor payouts stay off by default.
8. **Scheduled custom reports** go only to staff of that school who hold the source's view permission (picked from a user list), never to free-typed addresses.
9. **Schools paying PeopleNIT** (`ManualPaymentSubmission`) get the TrxID format warning too (same shared function); the receipt upload stays parent-only in this wave.

## Left to the builder

Exact component layout within the existing design system, table indexes, DTO names, Bangla wording (natural, not literal), and default permission grants per role following the T6 pattern.
