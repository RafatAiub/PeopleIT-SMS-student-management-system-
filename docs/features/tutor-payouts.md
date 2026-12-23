# Tutor sessions and payouts (track `tutor-payouts`)

Built 2026-12-23 (plan Task 3, `docs/superpowers/plans/2026-12-23-next-features-wave.md`). Extends Coaching mode (`docs/features/coaching-mode.md`).

## What it does

- **Sessions.** A tutor records each class they ran for a coaching batch: date, start/end time (minutes worked out), topic, note. A tutor's own entry waits as *Waiting for approval*; staff (admin, management, accountant) approve or reject it with a reason. Staff can also record a session for any tutor of the school (approved at once), including a **substitute**. A tutor can't have two overlapping sessions on the same day (409).
- **Pay rules** (set on the batch, `CoachingBatch.tutorPayType` + `tutorPayRate`):
  - `FIXED` — the rate, once a month while the batch runs → batch tutor.
  - `PER_STUDENT` — rate × students enrolled at any time in the month (the existing coaching rule) → batch tutor.
  - `PER_SESSION` *(new)* — rate × approved sessions → **the tutor who ran each session**.
  - `PER_HOUR` *(new)* — rate × approved minutes ÷ 60, rounded to the paisa → the tutor who ran each session.
  The two new types only appear in the batch form when the module is on.
- **Payouts.** Staff pick a month and press *Build payouts*: one payout per tutor with a line per batch. Drafts can be rebuilt and get **adjustments** (bonus, advance, deduction; each needs a reason; the total can't go below zero). Then **Approve** → **Mark paid** (cash / bKash / Nagad / bank, date, reference). *Back to draft* is allowed while approved, never after paid.
- **Freeze.** Once a tutor's payout for a month is APPROVED or PAID: it can't be rebuilt or adjusted, *Build payouts* skips it (counted as `locked`), and that tutor's sessions in that month can't be added, edited, deleted, approved or rejected (422).
- **Ledger.** *Mark paid* writes **one** `LedgerEntry` (EXPENSE, category "Tutor pay", account picked by the payment method, else the ledger's default account) in the same transaction as the APPROVED → PAID claim, and stores its id on the payout (`ledgerEntryId`, unique). Only when the school has set up its ledger (has at least one `LedgerAccount`) and the total is above 0. The ledger's own rules apply: expense approval (non-admin → PENDING) and the lock date (non-admin can't pay before it).
- **My payouts.** A tutor sees their approved / paid statements (drafts stay with the office) and their sessions for a month; *Print* (or save as PDF from the browser).

## Money safety

- Every status change is a conditional `updateMany` with the expected status in the WHERE. Two "Mark paid" clicks at once: one gets 200, the other waits on the row lock, finds PAID and gets 409; exactly one ledger entry (tested).
- `TutorPayout` is unique per (institution, tutor, month): building twice or at the same time keeps one row (P2002 is caught and turned into a refresh).
- All amounts are computed in paisa (integers).

## Files

- Backend: `backend/src/modules/coaching/tutorPayouts.logic.ts` (pure maths), `tutorPayouts.service.ts`, `tutorPayouts.dto.ts`, `tutorPayouts.routes.ts` (handlers inline); `coaching.logic.ts` (`TUTOR_PAY_TYPES` gains `PER_SESSION`, `PER_HOUR`); `app.ts` mount.
- Schema: section `// ── tutor-payouts ──` at the end of `schema.prisma` — enums `TutorSessionStatus`, `TutorPayoutStatus`, `TutorPayoutMethod`; models `TutorSession`, `TutorPayout` (no relations, like the coaching section). Migration `20261223136000_tutor_payouts`.
- Frontend: `frontend/src/pages/coaching/TutorSessionsPage.tsx`, `PayoutsPage.tsx`, `MyPayoutsPage.tsx`, `PayoutStatement.tsx`, `tutorPayouts.api.ts`; `BatchFormModal.tsx` (new pay types), `TutorPayPage.tsx` (label for session-paid batches), `coaching.api.ts` (type); `App.tsx` routes; `Sidebar.tsx` (Coaching group); Bangla in `frontend/src/i18n/bn.tutorPayouts.ts`.

## Routes (`/api/v1/coaching/tutor-payouts`)

| Method | Path | Right | Roles |
|---|---|---|---|
| GET | `/options` | view | staff + TEACHER |
| GET | `/sessions?month&batchId&tutorUserId&status` | view | staff + TEACHER (own only) |
| POST | `/sessions` | create | staff + TEACHER |
| PATCH / DELETE | `/sessions/:id` | edit / delete | staff + TEACHER (own, not approved) |
| POST | `/sessions/:id/approve`, `/sessions/:id/reject` | approve | staff |
| GET | `/mine?month` | view | staff + TEACHER |
| GET | `/?month` | view | staff |
| POST | `/generate?month` | edit | staff |
| GET | `/:id` | view | staff; TEACHER own approved/paid |
| PATCH | `/:id` (adjustments) | edit | staff |
| POST | `/:id/regenerate` | edit | staff |
| POST | `/:id/approve`, `/:id/unapprove`, `/:id/pay` | approve | staff |

"Staff" = SUPER_ADMIN, ADMIN, MANAGEMENT, ACCOUNTANT. Mounted before `/api/v1/coaching`, so the coaching router's `rights('coaching')` gate does not apply.

## Module and permission

- Module `tutor_payouts` (registry key already existed with default **on** and nothing behind it; now default **off**). Every route also needs `coaching`.
- T6 key `tutorPayouts`: view, create, edit, delete, approve. Defaults: TEACHER view/create/edit/delete; ACCOUNTANT and MANAGEMENT all five.

## Tests

- `backend/tests/tutor-payouts-logic.test.ts` — each pay type, month boundaries (last day in, next month out), substitute, paisa rounding, totals, adjustments, time checks.
- `backend/tests/tutor-payouts.test.ts` — module off → 403; tutor/staff session rules; generate twice and in parallel keeps one; amounts; adjustments; approved payout frozen (regenerate/adjust → 422, sessions → 422); pay a draft → 422; pay without ledger → no entry, pay again → 409; two parallel pays with a ledger → one 200 + one 409 and exactly one entry; tutors see only their own; another school → 404.
- Updated: `module-switches.test.ts`, `permissions-logic.test.ts` (router added to the walker), frontend `modules-logic.test.ts`.

## Known limits

- The plain *Tutor pay* report (`/coaching/tutor-pay`) still covers FIXED / PER_STUDENT only; session-paid batches show "Paid from sessions".
- Sessions of a deleted batch are not paid (no batch rate to use).
- Tutor payouts stay separate from staff payroll (spec); nothing is posted to payroll.
- The ledger entry is a normal manual expense: if someone deletes it in the ledger, the payout stays PAID.
