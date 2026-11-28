# P4: dues dashboard, fee reports, defaulter reminders and student restrictions

Track P4 of `docs/plans/SAAS_PRODUCTION_PLAN.md` (Part B). It shows schools who paid and who didn't, exports reports, messages defaulters and can restrict students who haven't paid.

- Backend: `backend/src/modules/fee-dues/**`, mounted at `/api/v1/fee-dues`.
- Frontend: `frontend/src/pages/fees/dues/**`.
- Migration: `20261031120000_p4_dues_restrictions` adds three tables and changes nothing else.

## How to use

### Fees → Dues (`/fees/dues`)
Open to admins, accountants and management.

**Dashboard tab**
- A grid with one row per student and one column per month. Each cell shows one of:
  - ✓ paid
  - ◐ partly paid
  - ✕ unpaid
  - · no invoice
  - – waived/cancelled
- A red outline means the invoice is overdue.
- Hover over a cell, or tap it, to see the billed, paid and due amounts.
- Each row ends with the student's paid and due totals.
- The footer shows the collection rate and the amount still due for each month, across all pages.
- Filters: session or year, class, section, fee category, status (with dues, overdue, partly paid, fully paid, no invoice) and search.
- Summary cards: billed, collected, outstanding (with the overdue part), collection %, and students with dues.
- Click a student's name to open their ledger, which shows:
  - guardians and their phone numbers
  - each month's status
  - invoices with their payments
  - reminders sent
  - restriction status, with block, unblock and exempt buttons

**Defaulters tab**
- Lists students whose dues cover at least X months or at least ৳Y. Either condition is enough.
- Each row shows the guardian's name and phone, the months due (with their names), the amount, the last payment date and when the student was last reminded.
- To send reminders, use **Remind** on one row, **Remind selected**, or **Remind all**. This opens the composer:
  - Pick SMS and/or email.
  - Edit the text. Placeholders: `{student} {months} {amount} {school} {guardian} {month_names} {class}`.
  - A live SMS segment counter is shown. "Use Bangla text" fills in a Bangla template.
  - **Preview** first. It shows the number of students, SMS messages and segments (credits), emails, and how many have no phone or email, plus an example message.
  - Then **Send N messages**.
- Up to 25 students are sent at once. Larger sends run in the background on the server (no queue needed, so it also works with `BACKGROUND_JOBS=false`), and the dialog shows progress.
- Every attempt is logged in `FeeDuesReminderLog`. That log is what "Last reminded" reads.
- SMS goes to the first valid guardian mobile (primary guardian first), then falls back to the student's phone. Email goes to the primary guardian's email or login.
- Nothing is recorded as sent unless the provider accepted it:
  - With SMS or email off (local or demo), rows are logged **SKIPPED** with the reason.
  - Without SMS credits, the reason is `INSUFFICIENT_CREDITS` (P5 charges school SMS in `sendSchoolSms`).

**Restricted students tab**
- **Restricted now**: students restricted by the automatic rule or blocked by staff.
- **Staff overrides & exemptions**: every manual block, unblock or exemption.
- Each row has **Unblock**, **Back to automatic** and **Remove exemption** buttons. Unblocking needs a reason, which goes into the audit log.

### Fees → Reports (`/fees/reports`)
Choose a report, set its filters, then click **Show report** to preview it, or export it as **Excel (.xlsx)**, **PDF** or **CSV**. The CSV is UTF-8 with a BOM so Excel shows Bangla correctly. In every report, cancelled invoices and payments that are not COMPLETED (for example REVERSED) are left out of the money totals.

| Report | Filters | Contents |
|---|---|---|
| Daily collection (cash book) | dates, class, collector, method | every payment, plus totals per day, per method and per collector |
| Monthly collection summary | months, class | billed vs collected per month; collected by class × month; collected by fee category × month (each payment split by the line's share of its invoice) |
| Outstanding dues by class | class | students, students with dues, billed, collected, due now, not yet due — per class/section |
| Concessions and waivers | dates, class | line discounts, cancelled (waived) invoices, and P2's adjustments log (`FeeAdjustment`) |
| Student fee statement | student, months | the student's invoices and payments, plus dues from earlier months (printable PDF) |
| Late fines | dates, class | P2's `InvoiceFine` rows: fine, waived, net, collected. Collected = net × the share of the invoice paid |
| Reversed and refunded payments | dates | P2's `PaymentReversal` and `FeeRefund`, plus any older payment marked REFUNDED/REVERSED |

### Settings → Fees → Dues restrictions (admins only; P2b moved it to `/settings?tab=fees&section=dues`, and the old `/fees/dues/settings` link redirects there)
- Turn on automatic restrictions and set any of three limits. A student is restricted when any one is reached:
  - dues in at least N months
  - dues of at least ৳Y
  - an invoice overdue by more than N days
- Choose what is blocked:
  - results and report cards
  - admit card
  - ID card
  - online exams
  - student/guardian portal sign-in (off by default; see Risks)
- Optional extra note for the "Fees due" screen.
- The default reminder SMS and email text.
- The settings component is exported as `DuesSettingsPanel`, so it can be dropped into a Settings → Fees tab later.

### Admin dashboard
A **Fee collection this month** widget shows this month's collected vs billed, the collection rate, all cash received this month, and the five classes with the most dues. It links to Fees → Dues.

## How restrictions work
- Only **STUDENT** and **GUARDIAN** accounts are ever checked. Staff are never restricted.
- The order of precedence is:
  1. **exempt**: never restricted
  2. **manual block**: restricted, even while automatic rules are off
  3. **manual unblock**: not restricted
  4. **automatic thresholds**
- `StudentFeeStatus` caches each student's past-due months, amount, oldest due date and last payment. A check recomputes one student when:
  - any of their invoices changed after the cache was computed (a payment, cancel or trash all update `Invoice.updatedAt`), or
  - the cache is more than 6 hours old.
  
  A nightly job refreshes every school at about 02:00 Dhaka, but only when `BACKGROUND_JOBS` is on. Thresholds are applied at check time, so changing the settings needs no recompute.
- Where it is enforced:
  - **Results**: `/results/me`, `/results/transcript/:id`, `/results/progress/:id`, `/results/:id/report-card`. Applies to students, and to guardians for a linked child. A guardian call with no child named is blocked if any child is restricted.
  - **ID card**: `/id-cards/me` and `/id-cards/me/pdf`, for students only. A guardian's own card is not the child's.
  - **Sign-in**: in `auth.service` `login` (after the password check) and `refreshToken`. A guardian is blocked only when **every** linked child is restricted.
- A blocked request gets **HTTP 403** with `code: "FEE_RESTRICTED"` and the header `X-Fee-Restricted: <feature>`, so blob downloads are recognised too. The body includes the school's contact details.
- On the frontend, `api/client.ts` raises the `peoplenit:fee-restricted` event. `FeeRestrictedNotice` then shows **"Fees due — contact the school office"** with the school's phone and email and a "See my fees" link. A refused sign-in shows a toast.
- **Admit card and online exams:** there are no such modules yet. The settings exist, and when those routes are built they need one line each: `requireFeeClearance('ADMIT_CARD')` / `requireFeeClearance('ONLINE_EXAM')`.
- If a check fails because of a missing table or any other error, it lets the request through and logs it, rather than locking every student out.

## API (all under `/api/v1/fee-dues`)
- Read: `GET /grid`, `/widget`, `/students/:id/ledger`, `/defaulters`, `/reminders/log`, `/settings`, `/restricted`, `/reports/options`, `/reports/:key?format=json|xlsx|csv|pdf`. Roles: SUPER_ADMIN, ADMIN, ACCOUNTANT, MANAGEMENT.
- Actions: `POST /reminders/preview`, `POST /reminders/send`, `GET /reminders/batches/:id`, `PUT /students/:id/block` (`BLOCKED|UNBLOCKED|AUTO` + reason), `PUT /students/:id/exempt`, `POST /restricted/refresh`. Roles: SUPER_ADMIN, ADMIN, ACCOUNTANT.
- Settings: `PUT /settings`. Roles: SUPER_ADMIN, ADMIN.
- Portal: `GET /me/status`. Roles: STUDENT, GUARDIAN.

Every query is scoped to `institutionId`. Raw SQL adds `"deletedAt" IS NULL` itself, so trashed students and invoices are excluded. Blocks, unblocks, exemptions, settings changes and reminder batches are written to `AuditLog`.

## Data (migration `20261031120000_p4_dues_restrictions`)
- `FeeDuesSettings`: one row per school.
- `StudentFeeStatus`: the cache plus the manual state and exemption.
- `FeeDuesReminderLog`: one row per reminder attempt.

All three cascade on institution and student delete (purging from the trash keeps working). The billing month is P2's `InvoicePeriod.period` when that exists; otherwise it is the due date's month in the school's time zone.

## Tests
- `backend/tests/p4-dues-logic.test.ts`: 17 tests covering cell classification, months and time zones, restriction precedence and thresholds, defaulter rules, templates and SMS encoding, and CSV escaping.
- `backend/tests/p4-dues.test.ts`: 14 tests against a real database. They cover:
  - the grid: partial, cancelled, trashed invoice, trashed student, category pro-rating, status filter, pagination, summary
  - the ledger and the widget
  - roles and tenant isolation
  - defaulter thresholds
  - reminder preview, demo-mode SKIPPED logging, and a mocked SENT
  - xlsx with the expected headers and sheets, CSV and PDF
  - every report
  - FEE_RESTRICTED for student and guardian (results, report card, transcript, ID card, sign-in), never for admin or teacher
  - exempt, unblock and auto, with audit rows
  - refresh after payment
  - a manual block with automatic rules off
- `frontend/src/pages/fees/dues/__tests__/dues-logic.test.ts`: 7 self-running tests (use the esbuild command at the top of the file).

## Risks / notes
- **Portal sign-in block:** a guardian who is signed out can't pay online. It is off by default.
- **PDF fonts:** exports use Helvetica, so Bangla names are not rendered until P3's Bangla fonts land. Only `PDF_FONT` / `PDF_FONT_BOLD` in `fee-dues/export.ts` need to change. CSV and Excel handle Bangla fine.
- **Category figures:** amounts per fee category split each invoice's payment by the line's share. They are estimates when one invoice mixes categories.
