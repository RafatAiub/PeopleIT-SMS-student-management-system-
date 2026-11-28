# P2: student fee profile, monthly auto-invoices, collect-fee counter, refunds, late fine

Track P2 of `docs/plans/SAAS_PRODUCTION_PLAN.md` (Part B).
- Migration: `backend/prisma/migrations/20261031100000_p2_student_fees` (additive only: 8 new tables, no change to existing columns).
- Code:
  - backend: `backend/src/modules/fees/student-fees/`
  - frontend: `frontend/src/pages/fees/studentFees/` and `frontend/src/pages/fees/collect/`

## How to use

### 1. Settings → Fees (ADMIN)
**Monthly invoices**
- **Generate monthly invoices automatically.** Off by default. The run happens on the chosen day (1–28, Asia/Dhaka time).
  - The scheduled run only happens when `BACKGROUND_JOBS` is on.
  - **Generate now** always works.
- **Due on day.** Default 10. Short months use their last day.
- **Monthly fee categories.** Default: every active category whose frequency is *Monthly*. You can also pick categories by hand.
- **Previous dues**
  - *Keep separate invoices* (default).
  - *Carry unpaid months into the new invoice*: an older monthly invoice with **nothing paid** is cancelled with the note "Carried forward to INV-…". Its lines are copied onto the new invoice as "Arrears <month>: …". Part-paid old invoices always stay separate.

**Late fine.** Add a rule, either school-wide or for one category:
- flat ৳ or % of the due
- applies after N days past the due date
- charged once, or every month while unpaid
- optional maximum total per invoice

A category rule wins for invoices that bill that category. The fine is added as its own invoice line ("Late fine") by the daily overdue check and by the **Mark overdue** button. The "Late fine" fee category is created automatically on first use.

### 2. Custom fee for a student (ADMIN, ACCOUNTANT)
**Where to set it**
- One student: Student profile → **Fees** tab → **Set custom fee**.
- Many students: Fees → **Custom fees** tab → **Bulk set custom fee**, then choose a class/section and tick students.

**What you choose**
- *Applies to*: one fee category, or the **whole monthly fee**. The whole fee is spread over the class's monthly lines in proportion.
- *Monthly fee*, or *Yearly total*:
  - **Spread over 12 months**: total ÷ 12, rounded down to whole taka. The 12th month absorbs the difference, e.g. ৳10,000 is ৳833 × 11 + ৳837.
  - **Once, in the first month.**
  - Each 12-month cycle is counted from *Effective from*.
- Effective from (month), optional effective to, and a reason (required).
- ৳0 = free (full scholarship); that line is dropped.

**History**
- A new rate for the same fee automatically ends the old one the month before it starts.
- **End** sets the last month at that rate.
- **Void** marks a rate entered by mistake.
- Nothing is deleted, and every change is audit-logged.

### 3. Generate monthly invoices
Fees → **Generate monthly** (or Settings → Fees → Generate now).
1. Choose the month (and optionally a class).
2. The preview shows how many invoices, the gross amount, concessions, the total, the due date, and how many students were skipped (already billed / no class fees).
3. Confirm.

**What goes on each invoice**
- Only **active** students are billed. Inactive, graduated, transferred and trashed students are skipped.
- Amounts are resolved in this order (last wins): institution-wide monthly fee schedule → class fee assignment (*Assign Fees Classes*) → class-specific monthly fee schedule.
- Then the custom fee overrides those amounts.
- Then active concessions are applied (existing logic).

**Safety and notifications**
- **One invoice per student per month, guaranteed** by a unique key (`InvoicePeriod.activeKey`). Running again, or two runs at once, only fills gaps.
- Lines carry the tag `[YYYY-MM]`, so the old bulk wizard (with period `2026-11`) and this generator don't bill the same category twice.
- Notifications use the existing invoice-issued path, the same as the bulk wizard: an in-app/email/SMS notification to the student login, plus the due-date reminder that goes to the guardian's phone (P0).

### 4. Collect fee (Fees → Collect, `/fees/collect`) — ADMIN, ACCOUNTANT
1. Type a name, student ID, roll, or phone.
   - A **guardian's phone** lists all their children.
   - Use ↑/↓ and Enter to pick.
2. All unpaid months show, oldest first, with month labels; each month includes any late fine. Untick the months you don't want.
3. Enter the payment:
   - Leave the amount empty to take the full selected amount, or type a smaller amount, which pays the **oldest month first**. A badge shows the split.
   - Method: Cash / Bank / bKash (personal) / Nagad (personal) / Cheque / Other. Cheque and Bank need a reference.
   - **Give a discount**: an amount per month plus a reason (required).
4. **Ctrl+Enter** takes the payment, all in one database transaction with the invoice rows locked (the P0 pattern). Two cashiers can't overpay.
5. The receipt print dialog opens immediately. There is a Print button per receipt, and **Esc** moves to the next student.

Siblings appear as chips. **My collections today** (top right) totals the cashier's own completed payments for today (Dhaka).

### 5. Cancel / reverse / refund / waive
All of these are in the invoice drawer (Fees → click an invoice).
- **Cancel invoice** (ADMIN, ACCOUNTANT; reason required).
  - Only invoices with nothing paid can be cancelled. The record is kept with status CANCELLED and due 0.
  - A cancelled monthly invoice frees its month, so **Generate** can bill it again. Delete (trash, T5) is still separate.
- **Reverse** a payment (ADMIN only; reason required).
  - The payment is kept with status **REVERSED**, and the reversal is stored.
  - Invoice paid/due/status are recalculated. For an online payment that was overpaid, only the amount that was credited is reversed.
  - The receipt shows as reversed (struck through) to staff and guardians.
- **Refund** (ADMIN, ACCOUNTANT): records money handed back, with method, reference and reason. You can refund up to:
  - the whole payment once it is reversed, or
  - the overpaid excess of an online payment (P0's "Overpaid — refund due").

  Refunds are locked per payment, so they can never exceed that limit.
- **Waive late fine** (ADMIN; reason required). This reduces the invoice by the unpaid part of the fine. Optionally it also stops future fines on that invoice.

All of these are written to the audit log and to the invoice's **Adjustments** history.

### 6. Student / guardian (My Invoices)
Cards show the month name (e.g. "December 2026"). The expanded card lists the line items, including late-fine lines, and the receipts. A reversed receipt is struck through and marked **Reversed**. Cancelled invoices no longer offer *Pay online*.

## Settings → Fees (P2b)

Track P2b ("schools can switch things on/off"). Migration `backend/prisma/migrations/20261128090000_p2b_fee_settings`: additive only, 11 defaulted/nullable columns on `StudentFeeSettings` and one new table, `FeeDiscountRequest`.
- Code:
  - backend: `studentFees.p2b.logic.ts` (pure), `studentFees.guardianNotify.ts`, `studentFees.discountRequests.ts`, plus small changes in `studentFees.counter.ts` and `studentFees.settings.ts`
  - frontend: `FeeSettingsPanel.tsx`, `FeeSettingsP2b.tsx`, `feeSettings.logic.ts`

Everything is in **Settings → Fees** (ADMIN), split into five tabs:

1. **Monthly invoices.** As in section 1 above.
2. **Late fines.** As in section 1 above.
3. **Counter & discounts**
   - **Counter discount limit.** One of:
     - *No limit* (the default, same as before)
     - *Fixed amount per invoice (৳)*
     - *Percent of the invoice due (%)*. The percentage is taken on the invoice's **current** due and rounded down to the paisa.
   - The limit applies to cashiers (ACCOUNTANT). **ADMIN is never limited.**
   - Above the limit, the counter refuses the payment with a clear message, for example "The discount on INV-… is above your limit (max ৳200 …). Ask an admin to give this discount." Nothing is written.
   - **Above the limit, send it to an admin for approval** (optional). When this is on, the cashier sees a **Send for admin approval** button instead. The request is saved as PENDING and no money changes. The cashier can then take the payment without the discount.
   - **Pending discount approvals** (on the same tab; the tab shows a count while requests are waiting):
     - **Approve** applies the discount in one transaction with the invoice row locked. It uses the same counter-discount logic: spread over the lines, a `COUNTER_DISCOUNT` adjustment, and an audit entry.
     - **Reject** changes nothing.
     - If the invoice was paid meanwhile, or the discount is now more than the due, approval fails and the request stays PENDING. Reject it.
     - Two admins clicking at once: only one approval goes through.
   - The server also re-checks the limit against the locked invoice inside the payment transaction.
4. **Guardian notifications** (all off by default)
   - *SMS the guardian when a new invoice is created* and *Email the guardian when a new invoice is created*. These cover single invoices, the bulk wizard, and monthly invoices (manual and automatic).
   - *Send the guardian a receipt SMS when a payment is taken*. This covers counter, cash/bank, online, and family payments. An email copy is also sent when the guardian has an email address.
   - **Recipient.** The primary guardian. If that guardian has no valid Bangladeshi mobile number (or no email address), the next guardian that has one. The message never goes to the student's own phone. A student with no reachable guardian is recorded as SKIPPED.
   - **SMS cost.** Every SMS goes through `sendSms` with the school id, so it is paid from the school's SMS credits (P5). With no credits left, the delivery is recorded as **SKIPPED** with the reason, never as SENT.
   - **One message per invoice (or payment) per channel.** The delivery's dedupe key is `<school>:GUARDIAN_INVOICE|GUARDIAN_PAYMENT:<id>:SMS|EMAIL`, so retries and repeat calls never send a second message.
   - **Message language.** Bangla (the default) or English.
   - **Editable templates.** There is a template for each message (new invoice, payment receipt) in each language. Each one shows a live preview and its SMS character and part count. Unknown placeholders are flagged and sent as typed. A template left equal to the built-in text is stored as "default".
   - **Placeholders.** `{student} {month} {amount} {dueDate} {school} {invoiceNo}`. Receipts also have `{receiptNo} {due}`.
   - Sending is fire-and-forget after the invoice or payment is committed, so a slow gateway never delays or fails it.
5. **Dues restrictions.** Moved here from the separate P4 page. The old URL `/fees/dues/settings` redirects to `/settings?tab=fees&section=dues`, and the Dues page links go straight there.

`?section=monthly|fines|counter|notify|dues` opens a tab directly.

**New API** (under `/api/v1/fees`):

| Method | Path | Roles |
|---|---|---|
| GET / PUT | `/settings/monthly` (now also carries the P2b fields) | staff / ADMIN |
| GET | `/discount-requests?status=PENDING\|APPROVED\|REJECTED\|ALL` | staff |
| POST | `/discount-requests` `{ studentId, discounts[], reason }` | staff (only when approval is on and the user is limited) |
| POST | `/discount-requests/:id/approve`, `/discount-requests/:id/reject` `{ note? }` | ADMIN |

When the counter refuses a discount, it returns `422` with `errors.code` = `DISCOUNT_ABOVE_LIMIT` or `DISCOUNT_APPROVAL_REQUIRED`, plus `errors.over[]` listing each invoice's cap.

**Tests**
- `backend/tests/p2b-fee-settings-logic.test.ts` (8): the cap maths, template rendering, month/date/taka formatting in both languages, SMS segment counts of the defaults, and DTO validation.
- `backend/tests/p2b-discount-limit.test.ts` (8):
  - the limit modes: off by default, FIXED with an ADMIN bypass, PERCENT on the current due
  - settings validation
  - the approval flow: request, approve (also two approvals at once), reject, rollback when the invoice was paid meanwhile, and tenant isolation
- `backend/tests/p2b-guardian-notify.test.ts` (7):
  - invoices: off sends nothing; on, single, bulk and monthly invoices each send once (with a duplicate call checked)
  - recipient and content: no SMS to the student's own phone, English custom template, SMS only when email is off
  - payment receipts off and on, and honest SKIPPED status when SMS credits run out
- `frontend/src/pages/fees/studentFees/__tests__/feeSettings-logic.test.ts` (5, self-running via esbuild).

**Limits**
- A guardian without a valid BD mobile number gets no SMS. The skip is recorded in the delivery log (Settings → Notifications log, where available).
- Receipts use a single switch, and the email copy only goes when an address is on file. There is no separate "email receipts only" option.
- A discount request does not hold back a payment. If the cashier takes the full amount first, approval later fails because the invoice is already paid. Take part-payment or wait for the admin.
- Bangla SMS are Unicode: 70 characters for one part, 67 per part after that. The default Bangla invoice text is usually 2 parts, while English fits in one. The preview shows the count.

## API (all under `/api/v1/fees`, tenant-scoped)
| Method | Path | Roles |
|---|---|---|
| GET / PUT | `/settings/monthly` | staff / ADMIN |
| GET, POST, PUT, DELETE | `/fine-rules[/:id]` | staff / ADMIN |
| GET | `/profiles`, `/profiles/students/:studentId` | staff |
| POST | `/profiles`, `/profiles/bulk`, `/profiles/:id/end` | ADMIN, ACCOUNTANT |
| POST | `/monthly/preview`, `/monthly/generate` | ADMIN, ACCOUNTANT |
| GET | `/counter/search?q=`, `/counter/students/:id`, `/counter/today` | staff |
| POST | `/counter/collect` | staff |
| POST | `/invoices/:id/cancel` | staff |
| GET | `/invoices/:id/history` | staff |
| POST | `/invoices/:id/fines/:fineId/waive` | ADMIN |
| POST | `/payments/:paymentId/reverse` | ADMIN |
| GET / POST | `/payments/:paymentId/refunds` | staff |

"Staff" means SUPER_ADMIN, ADMIN and ACCOUNTANT. `GET /invoices/:id` now also returns `feePeriod`, `fines` and `payments[].reversal`. `GET /invoices` returns `feePeriod`.

## Tests
- `backend/tests/p2-student-fees-logic.test.ts` (24): yearly spread, profile override maths, oldest-first allocation, status recalculation, refundable, fine keys/cap/rule choice.
- `backend/tests/p2-monthly-invoices.test.ts` (9): preview, profile + concession, skip inactive/trashed, idempotency incl. concurrent runs, cancel → regenerate, yearly profile, bulk set, scheduled run, arrears mode.
- `backend/tests/p2-counter-refunds.test.ts` (10): search incl. guardian phone, oldest-first collect, two cashiers at once, discount, today, reversal (twice and concurrent), refunds (concurrent), online overpayment, cancel.
- `backend/tests/p2-late-fine.test.ts` (4): once/idempotent incl. concurrent, monthly % with cap, waiver + STOP, category vs school-wide.
- `backend/tests/p2-routes.test.ts` (3): roles, tenant isolation, guardian view.
- `frontend/src/pages/fees/studentFees/__tests__/studentFees-logic.test.ts` (10, self-running via esbuild).

## Risks and limits
- **Mid-month admissions:** the scheduled run bills each school once per month, on day N. Students admitted later that month need **Generate now** (it only fills gaps). It does not re-run daily, so a month you cancelled is not silently re-billed.
- **Server down on day N:** the run catches up on the next start in the same month. If the whole month is missed, use Generate now.
- **Trashed monthly invoice:** it keeps its month, so it is not regenerated (restoring it would make a duplicate). To re-bill a month, **cancel** the invoice instead of deleting it.
- **Online-gateway refunds are record-only.** Refund the money in the SSLCommerz/bKash/Nagad merchant panel, then record it here with method "Online gateway".
- **Counter methods:** new payment method values `BKASH_PERSONAL`, `NAGAD_PERSONAL`, `CHEQUE`, `OTHER`; `BANK` is stored as `BANK_TRANSFER`. The receipt print (P3-owned `PrintDocuments.tsx`) shows these raw codes until P3 adds labels. Reports that filter by method should include them.
- **Reversed payments remain `Payment` rows** with status `REVERSED`. Any report that sums payments must filter `status = 'COMPLETED'` (P4).
- **Late-fine percentage** is taken on the fee due excluding earlier fines. With several category rules, only one rule (the one for the invoice's biggest category) applies to an invoice.
- **Counter discount and fine waiver lower the invoice total.** The original amounts stay on the lines (`amount` vs `discount`) and in the Adjustments history.
- **Concessions in monthly runs** use assignments valid at run time for the current month, or on the 15th of the month for other months.

## Owner decisions (defaults chosen; change any)
1. Auto-generation **off** by default. Defaults: generate on the 1st, due on the 10th, separate invoices (not arrears lines).
2. Yearly spread rounds to **whole taka**, and the 12th month absorbs the rest.
3. A whole-fee custom rate overrides category rates for that student. Category rates apply only when there is no whole-fee rate.
4. Cancel: ADMIN and ACCOUNTANT. Reverse and fine waiver: ADMIN only. Refund record: ADMIN and ACCOUNTANT.
5. Counter discount: ADMIN and ACCOUNTANT, reason required. **P2b:** a cap (fixed ৳ or % of the due, for cashiers) with optional admin approval is now in Settings → Fees. It is off by default.
6. The new-invoice notification goes to the student login, as for the existing paths, and guardian SMS comes through the P0 due-date reminder. **P2b:** guardian SMS/email when an invoice is created, and a guardian receipt SMS, are now in Settings → Fees. Both are off by default and use school SMS credits.
