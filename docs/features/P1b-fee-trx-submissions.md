# P1b: parents pay fees by bKash / Nagad and send the TrxID

Parents pay a fee into the school's own bKash, Nagad or Rocket number with Send Money. They then type the TrxID into the app. A fee collector checks the school's statement and approves it or rejects it. No payment gateway is involved, so it costs nothing to run.

This is separate from platform billing's manual pay, where schools pay PeopleNIT. That flow uses `ManualPaymentSubmission`.

## How it works

1. **Admin turns it on:** Fees → **bKash / Nagad TrxIDs** tab → **Receiving numbers**. Add at least one number and tick the switch. Only ADMIN and SUPER_ADMIN can change this.
2. **Parent pays:** on **My Fees**, each unpaid invoice gets a **Paid by bKash / Nagad** button. The form shows the school's number with a copy button and asks for:
   - the number they paid from
   - the TrxID
   - the amount
   - the time they paid (taken as Dhaka time)
3. **Staff review:** the tab lists waiting submissions, oldest first, with a count on the tab.
   - **Approve:** the reviewer must tick "I found this TrxID and amount in our statement". This creates a normal `Payment` (method BKASH, NAGAD or ROCKET, `transactionRef` = TrxID) with a receipt number and credits the invoice. The student and guardians get the usual "payment received" notification.
   - **Reject:** needs a reason of at least 5 characters. The parent sees the reason in their **bKash / Nagad payments you submitted** list, and (Track H) the student's guardians get a `FEE_TRX_REJECTED` notice with the reason: in-app at once, email and SMS queued through the notification queue (sent only where those channels are configured; SMS uses the school's credits). If no guardian has a login, the student's own account gets it.

## Rules

| Rule | Where |
|---|---|
| Parent can only submit for their own child's invoice (same check as online payment) | `FeeService.assertInvoiceAccess` |
| TrxID shape per provider: bKash 10, Nagad 8–10 letters or digits, Rocket 8–12 digits; must contain a digit | `manualFee.dto.ts` |
| Amount can't be more than the current due. Less than the due becomes a partial payment | `submitPayment` |
| A TrxID can be pending or approved only once per provider. Rejecting frees it | unique `(provider, trxKey)`; `trxKey = NULL` on reject |
| Two reviewers approving at once: the submission is claimed inside the transaction, so only one payment is made | `approveSubmission` |
| If cash landed first, only the remaining due is credited. The extra is marked for refund in the payment note | `overpaymentMarker` |
| Approve and reject need the **fees → approve** ("Collect payments") right | `fee.routes.ts` rights rule |
| Every query is scoped by `institutionId` | service |

## Files

- Backend: `backend/src/modules/fees/manual/` (`manualFee.dto.ts`, `manualFee.service.ts`, `manualFee.routes.ts`), mounted at `/api/v1/fees/manual` from `fee.routes.ts`.
- Database: `FeeManualPaySettings`, `StudentFeeSubmission`; migration `20261130120000_p1b_student_fee_submissions`.
- Frontend: `frontend/src/pages/fees/manualPay/` (API, `SubmitTrxIdModal`, `MyTrxSubmissions`, `TrxApprovalsTab`), wired into `MyInvoices.tsx`, `InvoiceCard.tsx`, `InvoiceList.tsx`.
- Bangla: `frontend/src/i18n/bn.feeManualPay.ts`.
- Tests: `backend/tests/p1b-fee-trx-submissions.test.ts`, `backend/tests/p1b-trx-reject-notice.test.ts` (rejection notice).

## Not done yet

- No screenshot upload. The column exists but nothing in the app fills it yet.
- TrxID formats still need checking against real bKash and Nagad receipts (STATUS "Next up" #1).
