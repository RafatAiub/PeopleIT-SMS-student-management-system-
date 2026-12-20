# Phone bottom bar and parent loop (gap review C-phone, D)

Source: `docs/plans/GAP_REVIEW_2026-12-20.md`, items C (phone part) and D. Branch `feat/mobile-nav`. No schema change.

## 1. Phone bottom bar

**What the user sees.** Below the `md` breakpoint (phones) a bar is docked at the bottom of the app: **Home**, two job tabs for the signed-in role, and **More**. More opens the existing sidebar drawer (the full job-based menu from commit 27f1aed).

| Role | Tabs (main picks; backups fill a hidden one) |
|---|---|
| Admin | Home, Attendance, Fees (collect) · backups Students, Notices, Marks, Invoices |
| Teacher | Home, Attendance, Marks · backups Notices, Students, Messages, Lessons |
| Accountant | Home, Collect fee, Dues · backups Invoices, Notices, Attendance |
| Student / Guardian | Home, Fees, Results · backups Notices, … |
| Librarian, Transport, Management, Super admin | Home + their own module pages |

**Permissions and modules.** Tabs are picked only from `getNavTargets()` (Sidebar.tsx) — the same list the sidebar and command palette use, which already applies role lists, module switches (`useModules`) and T6 permissions (`useMyPermissions`). A page the menu hides never appears in the bar; the next backup takes its place. A page that needs the paid plan keeps its tab with a small lock (same rule as the sidebar lock), and opens the upgrade page.

**Layout.** `App.tsx` wraps the scroll area and the bar in `.has-mobile-nav`; the scroll area ends above the bar, so content never hides behind it. The CSS variable `--mobile-nav-offset` (theme.css: bar height + `env(safe-area-inset-bottom)`, 0 on `md+` and in print) lifts fixed bottom bars — the attendance save bar and the marks-entry save pill. Tabs are at least 56px tall (44px rule), the bar pads for the iPhone home indicator, the active tab is an ink pill (`#0a0a0a`, white in dark mode). The bar is hidden in print.

**Files.** `frontend/src/components/Layout/MobileBottomNav.tsx`, `mobileNav.logic.ts` (pure: `ROLE_TABS`, `pickBottomTabs`, `activeTabIndex`), test `components/Layout/__tests__/mobile-nav-logic.test.ts` (self-running, see its header for the esbuild command).

Also on phones: "Mark all present" now shows its label, and the save bar says "{a} absent · {u} unmarked, saved as Present".

## 2. Parent loop

### After attendance is saved

1. `AttendanceEntry` saves the register with `absenceSms: false`. The server sends the free **in-app** absence alert only (`sendAbsenceAlerts(..., ['IN_APP'])`). Omitting the flag keeps the old in-app + SMS behaviour; offline-queued registers drop the flag on purpose, because nobody is there to answer the prompt when they sync later.
2. If anyone was marked absent, the page opens **"N absent today — send SMS to their parents?"**. It calls `GET /attendance/absence-alerts?className&sectionName&date` for a dry run: phones on file, the SMS plan lock and credits, and what Send would do now.
3. **Send SMS** calls `POST /attendance/absence-alerts`. The reply is shown in the dialog.

Recipients mirror the automatic path: guardians with a login, else the student's own account. Teachers may only use their own sections (`assertTeacherSection`); the route allows ADMIN, SUPER_ADMIN, TEACHER (same as saving the register).

### After results are published

1. Exam → Publish in `ManageExam` opens **"Results published — notify parents?"** (`GET /exams/:id/notify-results` preview).
2. **Notify parents** calls `POST /exams/:id/notify-results { sms }`: in-app + email to each student with marks and their guardians (free), and the SMS only when "Also send SMS" is ticked. The SMS goes to guardians (else the student's account). Both routes need the exams `approve` right, like Publish. The exam must be published (400 otherwise).
3. Marks entry on an **unpublished** exam no longer sends RESULTS_PUBLISHED. Older exams that are published from creation still notify on marks entry, as before.

New template: `RESULTS_PUBLISHED:SMS` (templates.defaults.ts).

### How the SMS is sent (both prompts)

`backend/src/modules/sms-credits/schoolSmsBatch.ts` → `notify({ channels: ['SMS'] })` → notification queue → `sms.channel` → `sendSms()`, which charges the school's SMS credits per message like every other school SMS. Before queueing, `planSmsBatch()` (`schoolSmsBatch.logic.ts`, pure) looks at each (message × recipient):

| Count | Meaning |
|---|---|
| `queued` | handed to the SMS queue now |
| `alreadySent` | a delivery row for the same dedupe key is SENT or still QUEUED — **never sent again** |
| `noPhone` | no phone on file, or an earlier try found the number invalid |
| `optedOut` | the recipient turned this SMS off in notification settings |
| `blockedNoCredits` | reachable, but beyond `balance + free left` (1 credit per message assumed; the wallet has the last word per message) |

The dedupe key is the normal `NotificationDelivery.dedupeKey` (`institution:type:user:SMS:contextId`), with contextId `studentId:date` for absence (the same as the automatic path) and `examId:studentId:published` for results. So pressing Send twice, or after an automatic send, never texts a parent twice. If an earlier try **failed** or was **skipped for no credits / gateway off**, pressing Send again resets that row to QUEUED and retries it — that is the "user confirms again" case.

Guards: plan without SMS → 402; no credits at all → 400 (the dialog already disables Send). "Sent to the queue" is honest: final delivery (sent / failed by the gateway) is recorded later on the SMS Credits page.

Every query is scoped by `institutionId`. All text is in English and Bangla (`frontend/src/i18n/bn.mobilenav.ts`).

### Files

- Backend: `attendance/attendance.alerts.ts` (`absenceAlertPreview`, `sendSectionAbsenceSms`), `attendance.controller/dto/routes/service.ts`, `exams/exams.service.ts` (`previewResultsNotice`, `notifyResultsToFamilies`), `exams.controller/dto/routes.ts`, `results/results.service.ts` (`notifyResultsPublished` exported, channels/context options), `sms-credits/smsCapacity.ts`, `sms-credits/schoolSmsBatch.ts`, `sms-credits/schoolSmsBatch.logic.ts`, `notifications/templates.defaults.ts`.
- Frontend: `components/parentLoop/ParentLoopPrompts.tsx`, `components/parentLoop/parentLoop.api.ts`, `pages/attendance/AttendanceEntry.tsx`, `pages/attendance/AttendanceRegisterSheet.tsx`, `pages/exams/ManageExam.tsx`, `pages/results/MarksEntry.tsx`, `pwa/offlineQueue.logic.ts`, `pwa/useOfflineAttendanceQueue.ts`.
- Tests: `backend/tests/mobilenav-parent-loop.test.ts` (API, real Postgres, notify mocked), `backend/tests/mobilenav-sms-batch.test.ts` (pure planning).

## Not done / open

- No module switch was added: both parts extend existing features (navigation, attendance, exams) that already sit behind their own modules, plan features and permissions.
- Credits are estimated at 1 per message; a long Bangla message can take 2+. The wallet still refuses (SKIPPED, no credits) any message it can't pay for.
