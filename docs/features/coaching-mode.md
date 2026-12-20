# Coaching mode (gap review item B)

Bangladeshi coaching centres run on batches and courses, not class/section and a monthly fee. This module adds that model next to the school one.

- **Switch:** Settings → Modules → "Coaching mode" (`coaching`, group optional, **default off**). Off: every `/api/v1/coaching` route returns 403 `MODULE_DISABLED`, the sidebar "Coaching" category and the enquiry "Enrol into batch" box are hidden.
- **Permission key:** `coaching` (view, create, edit, delete, export). Defaults: TEACHER view (own batches only); ACCOUNTANT and MANAGEMENT view/create/edit/export; delete is ADMIN only.

## Model

| Model | What |
|---|---|
| `CoachingBatch` | name, course, optional subject, tutor (User id), days, start/end time, start/end date, seat limit, course fee, fee type (`ONE_TIME` / `INSTALMENTS` with `[{label, amount, dueDate}]`), optional fee head, tutor pay type (`NONE` / `PER_STUDENT` / `FIXED`) and rate, active flag |
| `CoachingEnrolment` | batch + student, `ACTIVE` / `DROPPED`, unique per (batch, student). Re-enrolling a dropped student reactivates the row |
| `CoachingEnrolmentInvoice` | (enrolment, instalment seq) → `Invoice.id`, unique on both, so a course fee is never billed twice |

## Fees

Enrolment calls the existing `FeeService.createInvoice` once per instalment (one-time = one invoice). Those are ordinary invoices: concessions apply, invoice numbers, due reminders, guardian notices, counter collection, parent TrxID approval and receipts all work unchanged.

- One-time: due on the enrolment day.
- Instalments: due on the planned date, or on the enrolment day if that date has already passed (late joiner). Amounts must add up to the course fee to the paisa (422 otherwise).
- Fee head: the batch's head, or a "Course fee" head (ONE_TIME, TUITION) created on first use.
- `POST /enrolments/:id/invoices` fills any missing instalments (idempotent); used when "bill now" was unticked or a run failed half way.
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
| GET | `/tutor-pay?month=YYYY-MM`, `/tutor-pay.csv` | ADMIN, MANAGEMENT, ACCOUNTANT |

Seat limit and duplicates are checked in one transaction with the batch row locked (`SELECT … FOR UPDATE`).

## CRM

"Enrol into batch" in the enquiry drawer: the first time it creates an ACTIVE student (and a guardian from the enquiry's guardian name and phone), links `convertedStudentId`, moves the enquiry to the ENROLLED stage and logs a CONVERTED activity. Later calls reuse that student, so one lead can join several batches.

## Tutor pay

Report only. Per batch with a tutor: `FIXED` = rate per month; `PER_STUDENT` = rate × students enrolled at any time in the month (joined by its last day, not dropped before its first). Batches outside their start/end dates are skipped. CSV export. Payroll is unchanged; pay through HR & Payroll.
