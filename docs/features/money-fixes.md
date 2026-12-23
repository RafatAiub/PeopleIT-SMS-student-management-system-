# Money fixes (audit of 2026-12-23)

A read-only money audit found 16 places where money could be counted twice, lost, or written into closed books. This track fixes all 16, each with a test that failed before the fix.

- **Branch:** `feat/money-fixes`
- **Schema change:** none. No migration.
- **Module key / permission:** none new. These are fixes inside existing features.

## Shared helpers

- **`lockKeyTx(tx, key)`** in `backend/src/utils/advisoryLock.ts`. It takes a waiting (blocking) Postgres advisory lock that lasts until the transaction ends.
  - It uses the namespace `sms-money`, so its keys never clash with the scheduler locks.
  - Use it when a "check, then create" step has no row to lock.
- **`backend/src/modules/fees/manual/trxReuse.ts`** checks whether a TrxID is already in use, for both the parent submission path and the counter. The checks are:
  - **Normalised:** spaces and dashes are removed and the TrxID is upper-cased.
  - **Per provider family:**
    - bKash: `BKASH`, `BKASH_PERSONAL`, `BKASH_MERCHANT`
    - Nagad: `NAGAD`, `NAGAD_PERSONAL`, `NAGAD_MERCHANT`
    - Rocket
  - **Per school.**

## Finding → fix → test

Tests are in `backend/tests/money-fixes.test.ts` unless another file is named.

| # | Finding | Fix | Test |
|---|---|---|---|
| 1 | Two class-wide bulk invoice runs at the same moment could bill a student twice. | Each chunk transaction first takes `lockKeyTx('bulk-invoice:<school>:<class>:<period>')`, then re-checks.<br>The section is left out of the key on purpose: a whole-class run and a section run bill the same students. | `1: two class-wide bulk runs at the same moment bill each student once` |
| 2 | A family "pay all" offline split re-checked the invoices without a lock. A counter payment landing at the same time could overpay the invoice. | Every invoice is locked with `FeeRepository.lockInvoiceForUpdate`, in sorted id order. Each line is checked with `assertPaymentFits` against the locked numbers. If the check fails, the staff member sees "An invoice changed while recording". | `2: a family split payment waits for the invoice lock and refuses to overpay` |
| 3 | One bKash or Nagad TrxID could settle two invoices: once through a parent submission and once at the counter. | **Approve:** inside the transaction, lock the TrxID, then return 409 if a COMPLETED payment of the same school and provider already uses it.<br>**Counter** (`BKASH_PERSONAL` or `NAGAD_PERSONAL` with a reference): lock the TrxID, then return 409 if a COMPLETED payment, or a PENDING or APPROVED submission, already uses it.<br>The TrxID is locked before the invoices on both paths, so the two can't deadlock. | `3: …` (3 tests) |
| 4 | A subscription refund could reach SSLCommerz twice. | The refund is claimed before the gateway call: `updateMany` sets `refundRefId = 'CLAIM:<id>'` only where `refundRefId` and `refundedAt` are both null.<br>If no row was updated → 409.<br>If the gateway fails, the claim is released.<br>`queryRefundStatus` returns 409 while a claim is in flight. | `4: two refund clicks at once reach SSLCommerz once…` and `4: a gateway failure releases the claim…` |
| 5 | The subscription refund amount had no upper limit. | A refund above `payment.amount` is refused with 422. A payment can be refunded only once, so "already refunded" is 0 whenever a refund is allowed. | `5: a refund above the amount paid is refused with 422…` |
| 6 | The ledger counted an overpayment refund twice when the payment was later reversed. | In `ledger.sources.ts`, the reversal row is reduced by the OVERPAYMENT refunds already made on that payment. | `6: overpayment refund then reversal — ledger cash out equals the real cash out` |
| 7 | Approving a TrxID could write into a locked ledger month, using the date the parent typed. | If the parent's date (in the school's time zone) is before `lockBeforeDate`, then `paidAt` is set to the approval time. The note keeps the parent's date. | `7: … parent date before the lock …` and `7: … on/after the lock is kept` |
| 8 | Payroll paid by bank was booked to the Cash account. | The ledger now reads `PayrollRecord.paymentMethod`.<br>BANK and CHEQUE go to the Bank account. MFS goes to the default account. | `8: a payroll paid by BANK is booked to the Bank account, not Cash` |
| 9 | One staff member could get two payroll records for the same month. | Check and create now run in one transaction under `lockKeyTx('payroll:<school>:<staff>:<period>')`. A second run gets 409. The batch run counts it as skipped.<br>No unique index was added, because production may already hold duplicates. | `9: three "process payroll" clicks at once … create one record` |
| 10 | Tutor payout approve missed sessions approved after Generate. | Approve rebuilds the total from the approved sessions. If the total differs, approve returns 409 "out of date — rebuild".<br>The update is conditional on the total that was checked. | `10: a session approved after Generate makes Approve refuse (409) until the payout is rebuilt` |
| 11 | Tutor payouts paid before the school opened its ledger never reached the ledger. | `payPayout` calls the ledger's `ensureSetup` first, which creates the default accounts and categories, so the expense is always booked. | `11: paying before the ledger was ever opened still books the expense` |
| 12 | Invoice lines could have a negative amount (discount larger than the line). | A Zod rule requires `discount <= amount` on each line. Breaking it returns 422. | `12: an invoice line with discount above its amount is refused with 422` |
| 13 | Ledger approve also approved REJECTED entries, and the update was unconditional. | Only PENDING → APPROVED, using a conditional `updateMany`. Anything else returns 409. | `13: approve works only on a PENDING entry…` |
| 14 | `payPayroll` was unconditional. | A conditional `updateMany` where the status is not PAID. A second click returns 409 and the paid date stays the same. | `14: two "mark paid" clicks at once…` |
| 15 | The "Tutor pay" ledger entry could be edited or deleted, leaving the payout PAID with no expense. | `updateEntry` and `deleteEntry` refuse (409) any entry that a tutor payout's `ledgerEntryId` points to. | `15: the "Tutor pay" ledger entry cannot be edited or deleted (409)` |
| 16 | AI fee recovery could charge an SMS twice: the SMS went out, a later step threw, `sendError` was written, and the draft could be approved again. | Once the send has been attempted, an error no longer writes `sendError`. The draft stays APPROVED with no error and is never sent again. It is reported as `UNCERTAIN` in the approve result. | `tests/ai-fee-recovery.test.ts` › `a send that went out but failed afterwards is never sent (or charged) again` |

## Files touched

All paths are under `backend/`.

- `src/utils/advisoryLock.ts`
- `src/modules/fees/bulk/bulk.service.ts`
- `src/modules/families/families.payments.ts`
- `src/modules/fees/manual/trxReuse.ts` (new)
- `src/modules/fees/manual/manualFee.service.ts`
- `src/modules/fees/student-fees/studentFees.counter.ts`
- `src/modules/billing/billing.service.ts`
- `src/modules/ledger/ledger.sources.ts`
- `src/modules/ledger/ledger.service.ts`
- `src/modules/hr/hr.service.ts`
- `src/modules/hr/hr.repository.ts`
- `src/modules/coaching/tutorPayouts.service.ts`
- `src/modules/fees/fee.dto.ts`
- `src/modules/ai/feeRecovery.service.ts`
- Tests:
  - `tests/money-fixes.test.ts` (new)
  - `tests/ai-fee-recovery.test.ts` (one test added)
  - `tests/tutor-payouts.test.ts`: its "pay with no ledger" case changes, because the ledger is now always set up.

## Known limits and follow-ups

- **Counter idempotency key:** not done. It needs a frontend change. Follow-up.
- **Refunded subscriptions keep their paid period:** product decision, not done.
- **`RecordPaymentSchema`:** still accepts gateway methods. Note only.
- **(16) Drafts stuck in "sending":** a draft whose send threw after the attempt stays APPROVED with no error. It doesn't appear in the "failed" count, and it can't be approved or rejected again. Someone has to check the SMS log by hand. This was chosen on purpose: it is better than charging twice.
- **(15) Rejecting a PENDING tutor-pay entry:** still allowed. This happens when a non-admin marks a payout paid while expense approval is on. Rejecting the entry leaves the payout PAID without an approved expense. Deciding whether to block reject too is a product decision.
- **(8) MFS payroll:** has no matching default account, so it goes to the default (cash) account. Map MFS in the account's methods to change this.
- **(3) Old data:** the TrxID check works on what is stored. Two payments that already share a TrxID in production are not repaired.

## Review follow-ups (2026-12-23)
- Ledger reject is now conditional (PENDING only, 409 otherwise) and refuses a linked Tutor pay entry. Test: 13, 15b.
- The per-invoice offline payment endpoint accepts CASH / BANK_TRANSFER only; wallet TrxIDs go through the checked counter / approval paths. Test: 3b.
- Payroll pay period is trimmed (DTO + service) and the lock key equals the lookup value. Test: 9b.
- Accepted: payroll paid by BANK/CHEQUE now shows under Bank for past months too (computed rows; totals unchanged).
- Accepted: a second approve of an approved entry returns 409.
- Open: a refund claim left by a crash after the gateway accepted needs a manual release (queryRefundStatus returns 409).

