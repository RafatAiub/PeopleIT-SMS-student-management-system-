# Next features wave Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship 7 tracks: receipt screenshot + TrxID check, AI fee recovery, tutor payouts, class discussions, event RSVP, report builder, school groups.

**Architecture:** Each task is one track on its own branch and git worktree `../sms-<track>` (real `npm install`, own DB `sms_test_<track>`), built test-first, merged into `Habib` with the project `/verify` skill. Tasks 1–2 run in order; Tasks 3–7 are independent and may run in parallel (max 5 at once). Shared hot files are edited surgically; each track's models go in its own commented section at the end of `schema.prisma`.

**Tech Stack:** Express + TypeScript + Prisma 5 + Zod (422 on invalid body), BullMQ/Redis, React + Vite + React Query, jest (`--runInBand`, single files), esbuild-run frontend logic tests.

**Spec:** `docs/superpowers/specs/2026-12-23-next-features-wave-design.md` (read the "Decisions after the builder check" section; it overrides earlier lines).

## Global Constraints

- Every query scoped by `institutionId`; cross-school reads only in Task 7 behind `assertGroupMember`.
- New features behind a module switch (`backend/src/modules/institution/modules.registry.ts` + `frontend/src/lib/modules.ts`, `requireModule(key)` / `useModuleEnabled(key)`) and a permission key in `backend/src/modules/permissions/permissions.catalog.ts`. Task 1 extends the existing manual-pay feature and needs neither.
- Module keys and defaults: `class_discussions` on, `report_builder` on, `tutor_payouts` off. Fee recovery uses the AI module plus AI feature key `fee_recovery`. RSVP is part of `events`.
- All UI text English + Bangla (`frontend/src/i18n/bn.<track>.ts`, spread into `bn.ts`).
- Brand: ink pills, red (`variant="brand"`) only for the one main action; `node scripts/check-brand.cjs` prints "clean".
- One additive migration per track, folder `2026122313xxxx_<track>` with a timestamp later than the newest on `Habib`, generated with `npx prisma migrate diff --from-schema-datamodel <base> --to-schema-datamodel prisma/schema.prisma --script`; replay on an empty DB and drift check exit 0.
- Env for every backend command: `SKIP_DOTENV=true DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test_<track>`. Never read or print `backend/.env`.
- Tests: run single files with `node ../node_modules/jest/bin/jest.js --runInBand tests/<file>` (npx jest exits 4 here). Never the full suite.
- Notification types are a Zod enum in `backend/src/modules/notifications/notifications.dto.ts`; a new type also needs templates (the completeness test `notification-templates-completeness.test.ts` must pass).
- No git push. Commit on the track branch; the lead merges.

## Review Focus

- A parent of child A tries to attach, open or approve a file/RSVP/comment for child B, or a school's data leaks to another school → 404, nothing leaked (tests in Tasks 1, 4, 5, 7).
- Two staff click "Approve all" on fee recovery at the same time → each family gets one SMS (Task 2 concurrency test).
- The same family is reminded by the dues page, AI recovery and coaching within the gap → only the first SMS goes out (Task 2 shared-gap test).
- The last volunteer slot or last seat taken by two people at once → one succeeds, one gets "Full" (Task 5 concurrency test).
- A report builder config naming a column outside the whitelist, or a source the user lacks view rights for → 422 / 403, no query run (Task 6 test).

---

### Task 1: Receipt screenshot + TrxID format check (track `trx-receipt`)

**Files:**
- Create: `backend/src/modules/fees/manual/trxFormat.ts` (pure), `frontend/src/pages/fees/manualPay/trxFormat.ts` (re-export copy, same table)
- Modify: `backend/prisma/schema.prisma` (`StudentFeeSubmission.screenshotFileId String?`, `formatWarning Boolean @default(false)`; `ManualPaymentSubmission.formatWarning Boolean @default(false)`), `manualFee.dto.ts`, `manualFee.service.ts`, `backend/src/modules/platformBilling/platformBilling.manual.ts`, `backend/src/modules/files/*` purpose list (add `fee_receipt`: PRIVATE; opens for submitter, the student's guardians/student login, staff with fee-approval rights), `SubmitTrxIdModal.tsx`, `TrxApprovalsTab.tsx`, `MyTrxSubmissions.tsx`, `bn.feeManualPay.ts`
- Test: `backend/tests/trx-receipt.test.ts`, `frontend/src/pages/fees/manualPay/__tests__/trxFormat.test.ts`

**Interfaces:**
- Produces: `checkTrxId(provider: 'BKASH'|'NAGAD'|'ROCKET', raw: string): { normalized: string; ok: boolean; expected: string }` — strips spaces/dashes, upper-cases; bKash `^[A-Z0-9]{10}$`, Nagad `^[A-Z0-9]{8}$`, Rocket `^[0-9]{10}$`.
- Submit DTO gains optional `screenshotFileId`. Response items gain `formatWarning`, `screenshot?: { fileId, url, contentType }`.

- [ ] **Step 1: Write failing tests.** Format: `checkTrxId('BKASH','9jk7 a1b2-c3')` → `{normalized:'9JK7A1B2C3', ok:true}`; `checkTrxId('BKASH','12345')` → `ok:false`; Nagad `71A2B3C4` ok, `71A2B3C45` not ok; Rocket `1234567890` ok, `12345ABCDE` not ok. Backend: submit with bad shape → 201 and `formatWarning:true` (never 422 for shape); submit with a READY `fee_receipt` file uploaded by the submitter → saved; with a file uploaded by another parent → 404; with purpose other than `fee_receipt` → 422; guardian of another student GET file → 404; staff with fee approval → 200; approvals list includes `screenshot`.
- [ ] **Step 2: Run; expect FAIL** (module missing / column missing).
- [ ] **Step 3: Schema + migration** `20261223130000_trx_receipt`; add the three columns; replay + drift exit 0.
- [ ] **Step 4: Implement** `checkTrxId`, wire into StudentFeeSubmission create and ManualPaymentSubmission create (store `formatWarning`, save `normalized`), file purpose + access rule, attach check (file READY, purpose `fee_receipt`, `uploadedById === submitter`, same institution).
- [ ] **Step 5: Frontend.** In `SubmitTrxIdModal`: live warning under the TrxID field ("This doesn't look like a bKash TrxID (10 letters and numbers). Check the SMS from bKash."), optional "Attach payment screenshot" using `useFileUpload` (purpose `fee_receipt`, images/PDF, 5 MB); `TrxApprovalsTab`: thumbnail opening a preview modal, small "Check TrxID" chip when `formatWarning`; same chip in the super-admin platform payment approvals list. Bangla for every string.
- [ ] **Step 6: Run tests, tsc both workspaces; expect PASS / exit 0.**
- [ ] **Step 7: Commit** `feat(fees): receipt screenshot + TrxID format warning`.

### Task 2: AI fee recovery (track `ai-fee-recovery`)

**Files:**
- Create: `backend/src/modules/ai/feeRecovery.service.ts`, `feeRecovery.logic.ts` (pure grouping/skip rules), `feeRecovery.scheduler.ts`; `frontend/src/pages/ai/FeeRecoveryPage.tsx`, `frontend/src/pages/ai/feeRecovery.api.ts`, `frontend/src/i18n/bn.feeRecovery.ts`
- Modify: `ai.routes.ts`, `ai.controller.ts`, `ai.dto.ts`, `ai.settings.logic.ts` (feature `fee_recovery`, `autoPrepare` default false, `minDaysBetween` default 7, `minAmount` default 1), `ai.service.ts` `approveDraft` (feature `fee_recovery` → send), `fee-dues/reminders.service.ts` (export a `sendOneReminder(institutionId, studentId, phone, body, userId)` that charges credits, writes the reminder log and sets `StudentFeeStatus.lastRemindedAt`), `coaching/coaching.reminders.ts` (respect and update `lastRemindedAt` gap), `server.ts` (start scheduler when BACKGROUND_JOBS), permissions catalogue (`ai.fee_recovery`: view/prepare/approve; ADMIN + ACCOUNTANT), App.tsx route `/ai/fee-recovery`, Sidebar (AI group), Today page card
- Test: `backend/tests/ai-fee-recovery.test.ts`, `backend/tests/ai-fee-recovery-logic.test.ts`

**Interfaces:**
- Consumes: `listDefaulters(institutionId, q)` (fee-dues/dues.service.ts), `runAi`, `templateFeeReminder`.
- Produces: `groupFamilies(rows: DefaulterRow[]): FamilyDue[]` (one per primary-guardian phone; siblings merged, amounts summed, oldest overdue days max); `skipReason(f: FamilyDue, opts: {minDaysBetween:number; minAmount:number; now:Date}): null | 'NO_PHONE' | 'RECENTLY_REMINDED' | 'BELOW_MIN'`; `prepareRecovery(ctx, opts) → { created: number; skipped: Record<string, number> }`; `approveRecovery(institutionId, requester, draftIds: string[], edits?: Record<string,string>) → { sent: number; failed: {id:string; error:string}[] }`; routes `GET /ai/fee-recovery` (summary + drafts), `POST /ai/fee-recovery/prepare`, `POST /ai/fee-recovery/approve`, `POST /ai/fee-recovery/:id/reject`.
- AiDraft for this feature: `feature='fee_recovery'`, `entityType='Family'`, `entityId=<primary student id>`; send result stored by status PUBLISHED (sent) or APPROVED + `content` unchanged and an error in a new nullable column `AiDraft.sendError String?` (migration `20261223131000_ai_fee_recovery`).

- [ ] **Step 1: Failing logic tests.** Two siblings with the same guardian phone → one `FamilyDue` with summed amount; `lastRemindedAt` 3 days ago with gap 7 → `RECENTLY_REMINDED`; no phone → `NO_PHONE`; amount 0.5 with min 1 → `BELOW_MIN`.
- [ ] **Step 2: Failing service tests.** prepare creates one draft per eligible family and none for skipped; second prepare the same day creates no duplicates (an open DRAFT for the family is reused); approve sends exactly one SMS per draft and sets `lastRemindedAt` for every child; two parallel `approveRecovery` calls on the same ids → SMS sender called once per draft (claim with conditional update DRAFT→APPROVED); SMS credit shortage → draft stays APPROVED with `sendError`, retry later sends; dues-page reminder sent yesterday → AI prepare skips that family; coaching reminder respects the same gap; another school's drafts → 404.
- [ ] **Step 3: Run; expect FAIL.**
- [ ] **Step 4: Migration, logic, service, routes, scheduler** (09:00 Asia/Dhaka, only when `autoPrepare`, prepares never sends).
- [ ] **Step 5: Run tests; PASS.** Also run existing `ai-*.test.ts` touching approveDraft and `p4-*reminder*` tests.
- [ ] **Step 6: Frontend** page: summary line ("18 families owe ৳1,24,500 overdue"), Prepare button, settings (gap, minimum, language, tone, auto-prepare), draft table with select, editable text, SMS segment count, Approve selected / Approve all (brand red only on Approve all), Reject; Today card linking to it. Bangla.
- [ ] **Step 7: tsc both; commit** `feat(ai): fee recovery — prepare, review, send`.

### Task 3: Tutor sessions and payouts (track `tutor-payouts`)

**Files:**
- Create: `backend/src/modules/coaching/tutorPayouts.{logic,service,dto,routes}.ts`, `frontend/src/pages/coaching/{TutorSessionsPage,PayoutsPage,MyPayoutsPage}.tsx`, `tutorPayouts.api.ts`, `bn.tutorPayouts.ts`
- Modify: schema (enum `TutorPayType` gains `PER_SESSION`, `PER_HOUR`; models `TutorSession`, `TutorPayout`), `coaching.logic.ts` (reuse pay maths), modules registry (`tutor_payouts`, off), permissions (`tutor_payouts` view/manage), ledger hook (only if ledger module on), App.tsx, Sidebar
- Test: `backend/tests/tutor-payouts.test.ts`, `backend/tests/tutor-payouts-logic.test.ts`

**Interfaces:**
- `TutorSession { id, institutionId, batchId, tutorUserId, date @db.Date, startTime "HH:MM", endTime "HH:MM", minutes Int, topic String?, note String?, status SUBMITTED|APPROVED|REJECTED, reviewedById?, reviewedAt?, createdById, createdAt }`
- `TutorPayout { id, institutionId, tutorUserId, month "YYYY-MM", lines Json [{batchId?, label, qty, rate, amount}], adjustments Json [{label, amount, reason}], total Decimal(12,2), status DRAFT|APPROVED|PAID, paidAt?, method CASH|BKASH|NAGAD|BANK?, reference?, ledgerEntryId?, approvedById?, paidById? }`, unique `[institutionId, tutorUserId, month]`.
- `computePayoutLines(batches, sessions, enrolments, month) → Line[]`: FIXED = rate; PER_STUDENT = existing rule; PER_SESSION = rate × approved sessions where `tutorUserId` ran it; PER_HOUR = rate × approved minutes/60 rounded to 2 dp.
- Routes under `/coaching/tutor-payouts`: sessions CRUD + approve/reject; `POST /generate?month` (creates/refreshes DRAFT only), `POST /:id/approve`, `POST /:id/pay`, `GET /mine`.

- [ ] Step 1: failing logic tests for each pay type and a session on the last day of the month counted, next month not.
- [ ] Step 2: failing service tests: generate twice keeps one DRAFT; regenerate an APPROVED payout → 422; pay writes exactly one ledger entry when ledger on, none when off; tutor `GET /mine` sees only own; substitute tutor's session pays the substitute; module off → 403.
- [ ] Step 3: run, FAIL. Step 4: migration `20261223132000_tutor_payouts`, implement. Step 5: PASS. Step 6: frontend pages (session form for tutors, admin session approvals, monthly payouts with adjust/approve/pay, My payouts with print). Bangla. Step 7: tsc both; commit `feat(coaching): tutor sessions and payouts`.

### Task 4: Class discussions (track `class-discussions`)

**Files:**
- Create: `backend/src/modules/class-discussions/*.{dto,logic,service,controller,routes}.ts`, `frontend/src/pages/class-discussions/{ClassFeedPage,PostCard,PostComposer}.tsx`, api file, `bn.classDiscussions.ts`
- Modify: schema (`ClassPost`, `ClassPostComment`), modules registry (`class_discussions`, on), permissions (`class_discussions` view/post/moderate), notifications dto + templates (`CLASS_POST`, default channels IN_APP + PUSH), files purpose `class_post` (PRIVATE, openable by members of that class feed), App.tsx, Sidebar (Communication), student home "My class" link, app.ts mount `/api/v1/class-discussions`
- Test: `backend/tests/class-discussions.test.ts`

**Interfaces:**
- `ClassPost { id, institutionId, classId, sectionId?, authorUserId, body Text, attachmentFileIds String[], pinned Boolean, commentsOff Boolean, editedAt?, deletedAt? }`; `ClassPostComment { id, institutionId, postId, authorUserId, body, hidden Boolean, reportedAt?, deletedAt? }`.
- `canPost(user, classId)`: ADMIN, or teacher who is class teacher of a section in the class or has a timetable slot / subject allocation in it. `canRead(user, classId, sectionId?)`: canPost, or student currently in that class (and section when the post targets one).

- [ ] Step 1: failing tests: student of class 7 sees only class 7 posts (section-targeted post hidden from other sections); teacher of class 8 posting to class 7 → 403; comments off → 422 on comment; hidden comment not returned to students but returned to teacher; post notifies each student in the target audience once (IN_APP + PUSH queued); another school's post id → 404; module off → 403.
- [ ] Step 2: FAIL. Step 3: migration `20261223133000_class_discussions`, implement. Step 4: PASS (+ `notification-templates-completeness.test.ts`). Step 5: frontend feed with composer (attachments via `useFileUpload`, purpose `class_post`), pin, comments toggle, hide/report, "student account" label on student comments. Bangla. Step 6: tsc both; commit `feat: class discussions`.

### Task 5: Event RSVP and volunteers (track `event-rsvp`)

**Files:**
- Create: `backend/src/modules/events/rsvp.{dto,service,controller}.ts`, `frontend/src/pages/events/{RsvpPanel,RsvpManagePanel}.tsx`, `bn.eventRsvp.ts`
- Modify: schema (`Event.rsvpEnabled Boolean @default(false)`, `rsvpDeadline DateTime?`, `capacity Int?`; models `EventRsvp`, `EventVolunteerSlot`, `EventVolunteerSignup`), `event.routes.ts`, `event.service.ts` (return my RSVP + counts), `Events.tsx`, event form
- Test: `backend/tests/event-rsvp.test.ts`

**Interfaces:**
- `EventRsvp { id, institutionId, eventId, userId, answer GOING|MAYBE|NOT_GOING, adults Int @default(1), children Int @default(0), updatedAt }` unique `[eventId, userId]`.
- `EventVolunteerSlot { id, institutionId, eventId, title, needed Int, filled Int @default(0) }`; `EventVolunteerSignup { id, slotId, userId }` unique `[slotId, userId]`.
- Routes: `PUT /events/:id/rsvp`, `POST /events/:id/slots/:slotId/signup`, `DELETE` same, staff `GET /events/:id/rsvps` (+ `.csv`), `POST /events/:id/rsvp-reminder` (notice to audience members with no answer).
- Capacity counts GOING headcount (adults + children); slot fill uses `UPDATE ... SET filled = filled + 1 WHERE filled < needed`.

- [ ] Step 1: failing tests: user outside the audience → 403; answer after deadline → 422; GOING beyond capacity → 422 "Full", NOT_GOING always allowed; change answer updates one row; two concurrent signups for the last slot place → exactly one succeeds; cancel signup frees the place; staff list/CSV counts; another school → 404.
- [ ] Step 2: FAIL. Step 3: migration `20261223134000_event_rsvp`, implement. Step 4: PASS (+ existing events tests). Step 5: frontend: RSVP toggles in the event dialog/card (enable, deadline, capacity, slots), answer buttons + headcount for audience, manage panel with counts/CSV/remind. Bangla. Step 6: tsc both; commit `feat(events): RSVP and volunteer slots`.

### Task 6: Report builder (track `report-builder`)

**Files:**
- Create: `backend/src/modules/reports/builder/{sources.ts,builder.logic.ts,builder.service.ts,builder.dto.ts,builder.routes.ts}`, `frontend/src/pages/reports/builder/{ReportBuilderPage,ColumnPicker,FilterEditor}.tsx`, api file, `bn.reportBuilder.ts`
- Modify: `reports.routes.ts` (mount `/reports/builder`), `savedViews.service.ts` (accept `custom:<source>`), `schedules.service.ts` + `reportSchedule.runner.ts` (run custom configs; recipients must be staff userIds of the school with the source's view permission), modules registry (`report_builder`, on), permissions (`report_builder` view/create/share), App.tsx, Sidebar (Reports)
- Test: `backend/tests/report-builder.test.ts`, `backend/tests/report-builder-logic.test.ts`

**Interfaces:**
- `SOURCES: Record<SourceKey, { permission: string; model: string; columns: Record<string, {label: string; type: 'text'|'number'|'date'|'enum'|'bool'; path: string}> ; customFieldObject?: string }>` for `students, staff, invoices, payments, attendance, exam_results, enquiries`.
- `BuilderConfig = { source; columns: string[] (1–30); filters: {column; op: 'eq'|'contains'|'in'|'between'|'empty'|'not_empty'; value?}[]; sort?: {column; dir}; groupBy?: {column; agg: 'count'|'sum'|'avg'; aggColumn?} }`.
- `validateConfig(cfg, user) → BuilderConfig` (422 unknown column/op, 403 missing source permission); `runReport(institutionId, cfg, {limit}) → { columns, rows, total, truncated }` (limit 100 preview, 50,000 export); `POST /reports/builder/preview`, `POST /reports/builder/export?format=csv|xlsx`.

- [ ] Step 1: failing logic tests: unknown column → 422; `contains` on a number column → 422; groupBy sum maths on a fixed dataset; row cap sets `truncated:true`.
- [ ] Step 2: failing service tests: accountant without students.view asking for `students` → 403; rows only from the caller's school; saved view round-trips; schedule with a recipient lacking the view permission → 422.
- [ ] Step 3: FAIL. Step 4: no schema change needed (uses SavedReportView/ReportSchedule); implement. Step 5: PASS. Step 6: frontend builder (source picker, columns, filters, sort, group-by, preview table, export, save/share/schedule). Bangla. Step 7: tsc both; commit `feat(reports): report builder`.

### Task 7: School groups (track `school-groups`)

**Files:**
- Create: `backend/src/modules/school-groups/*.{dto,logic,service,controller,routes}.ts`, `frontend/src/pages/superadmin/SchoolGroupsPortal.tsx`, `frontend/src/pages/school-groups/GroupDashboardPage.tsx`, `frontend/src/pages/settings/tabs/GroupSharingCard.tsx`, api file, `bn.schoolGroups.ts`
- Modify: schema (`SchoolGroup`, `SchoolGroupInstitution` with `status INVITED|ACCEPTED|DECLINED|LEFT`, `SchoolGroupMember`), app.ts mount `/api/v1/school-groups`, App.tsx routes, Sidebar (super admin portal; members see "Group dashboard"), Settings (admin accept/decline/leave)
- Test: `backend/tests/school-groups.test.ts`

**Interfaces:**
- Super admin: `POST/GET/PATCH/DELETE /school-groups`, `POST /:id/schools {institutionId}` (INVITED), `DELETE /:id/schools/:institutionId`, `POST /:id/members {email}`, `DELETE /:id/members/:userId`.
- School admin: `GET /school-groups/invitations`, `POST /school-groups/:id/accept|decline|leave` (own institution only).
- Member: `GET /school-groups/mine`, `GET /school-groups/:id/dashboard?from&to` → `{ schools: [{institutionId, name, students, staff, attendanceTodayPct, collected, outstanding, overdue, admissions}], totals }`, ACCEPTED schools only. `assertGroupMember(userId, groupId)` throws NotFound.

- [ ] Step 1: failing tests: non-member dashboard → 404; INVITED/DECLINED/LEFT school excluded; accepted school included and totals equal the sum; school admin cannot accept for another school (404); member sees numbers only (no record ids in response); non-super-admin calling group CRUD → 403.
- [ ] Step 2: FAIL. Step 3: migration `20261223135000_school_groups`, implement (reuse existing dashboard/dues aggregations per institution; parallel per school). Step 4: PASS. Step 5: frontend: super-admin portal, settings invitation card, group dashboard with a per-school table and totals. Bangla. Step 6: tsc both; commit `feat: school groups`.

---

## After every track merge

`/verify` (migration replay on empty DB, drift 0, preview DB update with DROP check, tsc both, vite build, the track's tests, backend restart, worktree cleanup, CHANGELOG/STATUS/CODEMAP). No push.
