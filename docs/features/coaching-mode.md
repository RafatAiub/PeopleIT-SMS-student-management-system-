# Coaching mode (gap review item B)

Bangladeshi coaching centres run on batches and courses, not class/section and a monthly fee. This module adds that model next to the school one.

Status: built on branch `feat/coaching-mode` (2026-12-21), migration `20261221150000_coaching_mode`; not merged into Habib yet.

- **Switch:** Settings → Modules → "Coaching mode" (`coaching`, group optional, **default off**). The Day 1 quick start's **coaching** template switches it on (only if the admin has not chosen a setting for it yet); a plan that leaves `coaching` out still hides it. Off: every `/api/v1/coaching` route returns 403 `MODULE_DISABLED`, the sidebar "Coaching" category and the enquiry "Enrol into batch" box are hidden.
- **Permission key:** `coaching` (view, create, edit, delete, export). Defaults: TEACHER view (own batches only); ACCOUNTANT and MANAGEMENT view/create/edit/export; delete is ADMIN only.

## Model

| Model | What |
|---|---|
| `CoachingBatch` | name, course, optional subject, tutor (User id), days, start/end time, start/end date, seat limit, course fee, fee type (`ONE_TIME` / `INSTALMENTS` with `[{label, amount, dueDate}]`), optional fee head, tutor pay type (`NONE` / `PER_STUDENT` / `FIXED`) and rate, `smsReminders` (default off), active flag |
| `CoachingEnrolment` | batch + student, `ACTIVE` / `DROPPED`, unique per (batch, student). Re-enrolling a dropped student reactivates the row |
| `CoachingEnrolmentInvoice` | (enrolment, instalment seq) → `Invoice.id`, unique on both, so a course fee is never billed twice; `dueReminderAt` / `overdueReminderAt` stamps for the SMS follow-up |

## Fees

Enrolment calls the existing `FeeService.createInvoice` once per instalment (one-time = one invoice). Those are ordinary invoices: concessions apply, invoice numbers, due reminders, guardian notices, counter collection, parent TrxID approval and receipts all work unchanged.

- One-time: due on the enrolment day.
- Instalments: due on the planned date, or on the enrolment day if that date has already passed (late joiner). Amounts must add up to the course fee to the paisa (422 otherwise).
- Fee head: the batch's head, or the school's "Course fee" head (matched case-insensitively, so the coaching quick-start's "Course Fee" is reused), created on first use.
- `POST /enrolments/:id/invoices` fills any missing instalments (idempotent); used when "bill now" was unticked or a run failed half way. Parallel runs: the unique (enrolment, seq) row decides; a losing run's duplicate invoice is cancelled at once (tested: the student owes exactly the course fee).
- Dropping a student does not cancel invoices; staff cancel them on the Fees page if needed.

## API (`/api/v1/coaching`)

| Method | Path | Roles |
|---|---|---|
| GET | `/options`, `/batches`, `/batches/:id` | ADMIN, MANAGEMENT, ACCOUNTANT, TEACHER (own) |
| POST / PATCH | `/batches`, `/batches/:id` | ADMIN, MANAGEMENT |
| DELETE | `/batches/:id` (409 if it ever had enrolments; archive instead) | ADMIN |
| GET | `/students?search=` | ADMIN, MANAGEMENT, ACCOUNTANT |
| POST | `/batches/:id/enrol` `{studentId, generateInvoices}`; 409 duplicate / full | ADMIN, MANAGEMENT, ACCOUNTANT |
| POST | `/enrolments/:id/drop`, `/enrolments/:id/invoices` | ADMIN, MANAGEMENT, ACCOUNTANT |
| POST | `/enquiries/:id/enrol` `{batchId}` | ADMIN, MANAGEMENT, ACCOUNTANT |
| POST | `/reminders/run` `{dryRun}` (rights: `coaching` edit) | ADMIN, MANAGEMENT, ACCOUNTANT |
| GET | `/tutor-pay?month=YYYY-MM`, `/tutor-pay.csv` | ADMIN, MANAGEMENT, ACCOUNTANT |

Seat limit and duplicates are checked in one transaction with the batch row locked (`SELECT … FOR UPDATE`). Tested: 6 parallel enrolments into a 1-seat batch → exactly one 201, five 409, one invoice.

## CRM

"Enrol into batch" in the enquiry drawer: the first time it creates an ACTIVE student (and a guardian from the enquiry's guardian name and phone), links `convertedStudentId`, moves the enquiry to the ENROLLED stage and logs a CONVERTED activity. Later calls reuse that student, so one lead can join several batches.

## Tutor pay

Report only. Per batch with a tutor: `FIXED` = rate per month; `PER_STUDENT` = rate × students enrolled at any time in the month (joined by its last day, not dropped before its first). Batches outside their start/end dates are skipped. CSV export. Payroll is unchanged; pay through HR & Payroll.

## Automatic SMS follow-up (instalments)

- Per batch: tick "Text the guardian 3 days before each fee is due, and once if it is overdue" (off by default, needs a course fee).
- Daily job at about 10:00 Asia/Dhaka (`coaching.scheduler.ts`, BACKGROUND_JOBS only, advisory lock), for every school with the module on. Staff can also open **Batches → Fee reminders**: a dry run shows how many are due and how many have no phone; "Send N SMS now" sends exactly what the job would.
- Rules (`coaching.logic.ts` `reminderDue`): invoice still UNPAID / PARTIAL / OVERDUE; "due soon" from 3 days before to the due day, "overdue" from the next day for 7 days; each once. Recipient: primary guardian's phone, then any guardian, then the student. Text is short plain English (one credit for normal names).
- Sending: `sendSms(phone, text, { institutionId, purpose: 'FEE_REMINDER', sourceRef: invoiceId })`, the same path as every school SMS, so SMS credits are charged and the message is in the SMS log. A plan without SMS sends nothing (`planLocked`).
- Never twice: the stamp is claimed with a conditional update before sending. Honest counts: `sent` (gateway accepted), `skipped` (no credits / SMS switched off), `failed` (gateway error), `noPhone`, `alreadySent`. Skipped or failed releases the stamp so the next morning retries, but only inside the short window.

## Not built (left for later)

- SMS follow-up for leads (enquiries not yet enrolled). Leads are not users, so it needs its own phone-only path and opt-out handling; the CRM's own tasks and daily digest cover follow-ups for now.
- Branch scoping of batches (batches are per school; no `branchId` yet).
- Tutor pay feeding payroll automatically: the report is the hand-off; staff add the amount in HR & Payroll.
- Attendance per batch, batch transfer (move a student between batches with fee carry-over), refunds on drop.
- Bangla SMS text (would cost 2–3 credits per message).
