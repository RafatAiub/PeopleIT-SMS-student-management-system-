# trx-receipt: payment screenshot + TrxID format check

Wave: next features (plan Task 1, spec sections 1 and 3, decision 9). Extends the P1b manual-pay feature
([P1b-fee-trx-submissions.md](P1b-fee-trx-submissions.md)); no new module switch or permission key.

## What it does

- **Parent fee TrxID (school's own bKash/Nagad/Rocket).** In "Paid by bKash / Nagad" (`SubmitTrxIdModal`) the parent can
  attach one payment screenshot (image or PDF, max 5 MB; photos are compressed in the browser first). Staff see a
  thumbnail in the approvals list (`TrxApprovalsTab`); clicking it opens a preview. The parent sees "Screenshot
  attached" on their own list. A rejected submission keeps its file.
- **TrxID format check.** `checkTrxId(provider, raw)` strips spaces/dashes, upper-cases and compares with one table:
  bKash 10 letters/digits, Nagad 8 letters/digits, Rocket 10 digits, and at least one digit. A mismatch is a
  **warning, not a block**: the parent sees a hint under the field and can still submit. The submission stores
  `formatWarning`, and staff see a "Check TrxID" chip.
- **Schools paying PeopleNIT** (`ManualPaymentSubmission`): the same function sets `formatWarning`; the school's form
  (`ManualPayPanel`) warns instead of blocking, and the super-admin list (`ManualVerificationsTab`) shows the chip.
  Bank transfers keep their old reference check (4-30 letters/digits). The receipt upload is parent-only in this wave.

## Rules

- A TrxID that is not a TrxID at all is still refused (422): fewer than 6 or more than 30 characters after
  stripping, or anything other than letters and digits. Everything else that only misses the usual shape is
  accepted with the warning.
- Attaching a screenshot (`screenshotFileId`) requires a file in the same school that is READY, has purpose
  `fee_receipt` (else 422), was uploaded by the person submitting (else 404) and is not tied to a different
  student (else 404). On submit the file is tied to the invoice's student (`entityType 'student'`).
- File purpose `fee_receipt`: PRIVATE, restricted. Upload: guardians and students (admins always). Open: the
  uploader, the student and their linked guardians, admins, and staff with `fees.approve` (ACCOUNTANT by default;
  any T6 grid elevation also counts). Everyone else, and every other school, gets 404. Only images (jpg, png,
  webp, gif, heic) and PDF; 5 MB cap enforced on the server as well (413).

## Files

- Backend: `backend/src/modules/fees/manual/trxFormat.ts` (pure), `manualFee.dto.ts`, `manualFee.service.ts`,
  `backend/src/modules/platformBilling/platformBilling.manual.ts`, `backend/src/modules/files/files.logic.ts`
  (`fee_receipt` rule, per-purpose type and size limits), `files.service.ts` (uses those limits).
- Frontend: `frontend/src/pages/fees/manualPay/trxFormat.ts` (copy of the same table + receipt file check),
  `SubmitTrxIdModal.tsx`, `TrxApprovalsTab.tsx`, `MyTrxSubmissions.tsx`, `ReceiptThumb.tsx`, `feeManualPay.api.ts`,
  `components/billing/ManualPayPanel.tsx`, `pages/superadmin/billing/ManualVerificationsTab.tsx`,
  `api/platformBilling.api.ts`, `lib/files.logic.ts` (purpose list), Bangla in `i18n/bn.feeManualPay.ts`.
- Schema: `StudentFeeSubmission.screenshotFileId String?`, `StudentFeeSubmission.formatWarning Boolean @default(false)`,
  `ManualPaymentSubmission.formatWarning Boolean @default(false)`. Migration `20261223130000_trx_receipt`.
  The old `screenshotUrl` columns are untouched.

## Routes

No new routes. `POST /api/v1/fees/manual/submissions` accepts optional `screenshotFileId`; its response and the
`GET /submissions` / `GET /submissions/mine` items carry `formatWarning` and `screenshot: { fileId, url, contentType } | null`.
Platform `POST /api/v1/billing/manual-payments` and the admin list carry `formatWarning`.

## Tests

- `backend/tests/trx-receipt.test.ts` (format table, warning stored, attach rules, who may open, rejected keeps file,
  platform warning).
- `frontend/src/pages/fees/manualPay/__tests__/trxFormat.test.ts` (esbuild self-running).
- Updated: `backend/tests/p1b-fee-trx-submissions.test.ts`, `backend/tests/p1b-manual-pay.test.ts` (a no-digit
  TrxID is now accepted with the warning instead of refused).

## Known limits

- The TrxID shapes are a best guess until checked against real receipts (STATUS next-up #1). Change them in the
  one table in both `trxFormat.ts` files.
- Because the receipt is tied to the student (that is how guardians get access), it also shows in the student's
  Documents tab for people who may open it, like other student-linked files (`submission`, `hifz`). An admin can
  delete it there (normal 30-day trash).
- The thumbnail fetches each image with the auth header (blob); a long approvals page loads them one by one.
- `platformBilling.manual.logic.ts` `isValidTrxId` still holds the older, looser table; it is now used only for bank
  references.
