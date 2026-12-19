# Self-serve sign-up, 30-day trial and pay-on-trust: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A school signs up and starts a 30-day paid trial from the website. It pays by transaction ID after the trial and keeps access at once. It drops to Free when it doesn't pay. The owner only checks payments afterwards.

**Architecture:**
- A new public sign-up endpoint calls `provisionInstitutionAndAdmin(FREE)`, then optionally `startTrial`.
- The trial is a SLAB billing profile whose `serviceStartDate` is the trial end. The billing engine learns two things: no bill before `serviceStartDate`, and the first bill is due 7 days after it.
- A daily job drops unpaid SLAB schools to Free. A transaction-ID submission brings them back.
- Bank transfer is added as a fourth manual provider.

**Tech Stack:** Express + Prisma 5 + Jest/supertest; React + React Query + Tailwind.

**Spec:** [docs/superpowers/specs/2026-12-20-self-serve-signup-design.md](../specs/2026-12-20-self-serve-signup-design.md)

## Global Constraints

- Money in paisa. Every query scoped by `institutionId`.
- One additive migration, timestamped after `20261219100000_pricing_plans`.
- All UI text in English plus Bangla (`frontend/src/i18n/bn.pricing.ts` for new keys).
- Brand: ink pills; red `variant="brand"` only for the one main call to action per screen. `node scripts/check-brand.cjs` prints "clean".
- Tests: single files with `--runInBand` against `sms_test_selfserve`. Never `.env`.
- Trial length 30 days (Dhaka calendar). First bill due 7 days after trial end. Downgrade the day after the due date passes unpaid.
- Bank reference: 4–30 letters/digits. Bank sender: 2–80 characters of free text.

## Review Focus

1. **A trial school on the 1st of the trial-end month** must get no bill yet. Test in Task 1 (`skips the month-0 bill until the trial ends`).
2. **An overdue bill with a payment waiting to be checked** must not downgrade the school. Test in Task 3 (`pending TrxID protects from downgrade`).
3. **Pressing "Start trial" twice or racing** must give one profile and a 409 the second time. Test in Task 2 (`second trial is refused`).
4. **Signing up with an EIIN or email already in use** must return 409 and create nothing. Test in Task 5 (`duplicate slug / email → 409, no rows`).
5. **"Not received" on a bill not yet past due** must not downgrade the school. Test in Task 3 (`reject before due keeps paid plan`).

---

### Task 1: Billing engine — trial-aware generation and due date

**Files:**
- Modify: `backend/src/modules/platformBilling/platformBilling.logic.ts`
- Modify: `backend/src/modules/platformBilling/platformBilling.service.ts` (`generateInvoice`)
- Test: `backend/tests/selfserve-logic.test.ts` (pure) and `backend/tests/selfserve-billing.test.ts` (DB)

**Interfaces:**
- Produces:
  - `TRIAL_DAYS = 30`
  - `FIRST_BILL_GRACE_DAYS = 7`
  - `trialEndDate(now: Date): Date`: Dhaka midnight of today + 30 days.
  - `firstBillDueDate(period: string, dueDay: number, serviceStart: Date | null, now: Date): Date`: `effectiveDueDate`, except that when `period === periodOf(serviceStart)` it returns the later of that and serviceStart + 7 days.

- [ ] Step 1: Write the pure tests in `selfserve-logic.test.ts`:
  - `trialEndDate(2026-12-20 10:00 Dhaka)` is 2027-01-19 Dhaka midnight.
  - `firstBillDueDate('2027-01', 10, 2027-01-19, now=2027-01-19)` is 2027-01-26.
  - `firstBillDueDate('2027-02', 10, 2027-01-19, now=2027-02-01)` is 2027-02-10.
  - `firstBillDueDate('2027-01', 10, null, now=2027-01-01)` is 2027-01-10.
- [ ] Step 2: Run them. Expected: FAIL (not exported).
- [ ] Step 3: Implement both in `platformBilling.logic.ts`.
- [ ] Step 4: Write the DB tests in `selfserve-billing.test.ts`:
  - **Test `skips the month-0 bill until the trial ends`:**
    - Set up a profile with SLAB, `billingStartMonth` 2027-01, `serviceStartDate` 2027-01-19 and PRORATE.
    - `generateInvoice(id,'2027-01',{now: 2027-01-01})` returns `status: 'skipped'`, with a reason containing `Trial`.
    - With `now` 2027-01-19 it returns `created`, the `dueDate` is 2027-01-26, and the total equals the prorated 13/31 of the slab price.
- [ ] Step 5: Run it. Expected: FAIL (an invoice is created on 1 January).
- [ ] Step 6: In `generateInvoice`:
  - Skip with reason `Trial runs until <dateLabel>` when `serviceStartDate` is after the start of today in Dhaka.
  - Use `firstBillDueDate` for the due date.
- [ ] Step 7: Run both files, plus `p1-platform-billing.test.ts` and `p1-platform-billing-logic.test.ts`. Expected: all pass.
- [ ] Step 8: Commit `feat(billing): trial-aware first bill`.

### Task 2: Self-serve trial and "Upgrade now" (backend)

**Files:**
- Modify: `backend/src/modules/platformBilling/planUpgrade.service.ts`, `platformBilling.routes.ts`, `platformBilling.dto.ts` (if needed)
- Test: `backend/tests/selfserve-trial.test.ts`

**Interfaces:**
- Consumes: `trialEndDate` (Task 1).
- Produces:
  - `startTrial(institutionId, userId, now?) → { plan: 'standard', trialEndsAt: Date }`
    - Throws `ConflictError('Your free trial was already used')` when a billing profile exists.
    - Otherwise creates a profile with SLAB, `billingStartMonth = periodOf(trialEnd)`, `serviceStartDate = trialEnd`, PRORATE, `freeMonths 0`, `dueDay 10` and `autoRestrictAfterDays null`, and moves the subscription to standard (`applyPlanChoice` style).
    - Closes open upgrade requests, writes an audit row `PLAN_TRIAL_START`, and invalidates the platform-access and entitlements caches.
  - `upgradeNow(institutionId, userId, now?) → { plan: 'standard' }`
    - With no profile, it behaves like `startTrial`.
    - With an unpaid invoice, it throws `ConflictError('Please pay your unpaid bill first')`.
    - Otherwise it sets the profile to `isActive true`, `billingStartMonth = periodOf(now)`, `serviceStartDate = today`, PRORATE, and the plan to standard.
  - Routes, both `...schoolAdmin`: `POST /billing/platform/trial` and `POST /billing/platform/upgrade-now`.
  - `getMyBillingStatus` gains `plan: { slug: string | null; trialEndsAt: string | null; trialUsed: boolean; unpaidInvoiceId: string | null; unpaidAmount: number | null; firstBillEstimate: number | null }`.
    - `trialEndsAt` is set only while `serviceStartDate` is in the future.
    - `firstBillEstimate` is the slab price for the current active-student count.

- [ ] Step 1: Write the tests (supertest as the school admin of a free school):
  - `start trial` returns 200, the plan becomes standard, the profile's `serviceStartDate` is 30 days ahead, and `GET /fees` no longer returns 402.
  - `second trial is refused`: a second POST returns 409 and there is still one profile.
  - `upgrade-now refuses while a bill is unpaid`: 409.
  - `status shows trial`: `plan.trialEndsAt` is set and `trialUsed` is true.
- [ ] Step 2: Run. Expected: FAIL (404 route).
- [ ] Step 3: Implement. Use the unique `institutionId` on the profile to guard the race: catch P2002 and turn it into a 409.
- [ ] Step 4: Run, plus `pricing-upgrade.test.ts`. Expected: pass.
- [ ] Step 5: Commit `feat(billing): self-serve 30-day trial`.

### Task 3: Drop to Free when unpaid; restore on payment; "Not received"

**Files:**
- Create: `backend/src/modules/platformBilling/selfServe.service.ts`
- Modify: `platformBilling.scheduler.ts` (`runBillingCycle`), `platformBilling.manual.ts` (`submit`, `reject`)
- Test: `backend/tests/selfserve-downgrade.test.ts`

**Interfaces:**
- Produces:
  - `downgradeUnpaidSchools(now) → number`
    - Selects SLAB profiles with `isActive`, on the standard plan, that have an OVERDUE invoice with no PENDING `ManualPaymentSubmission`.
    - Calls `downgradeSchool` for each.
  - `downgradeSchool(institutionId, reason: string, actorUserId: string | null, now) → void`
    - Moves the plan to free and sets the profile to `isActive false`.
    - Cancels the unpaid invoice(s) with `statusReason 'Trial ended without payment'` only when the school has never had a PAID or PARTIAL invoice.
    - Writes a `PlatformCollectionActivity` (type `ACCESS_CHANGE`) and an audit row `PLAN_DOWNGRADE_UNPAID`, and invalidates the caches.
  - `restoreAfterPayment(institutionId, now) → boolean`
    - For a free-plan school with an inactive SLAB profile: plan becomes standard and the profile `isActive true`.
    - Called from `manual.submit` after an INVOICE submission is created.
  - In `manual.reject`: after rejecting an INVOICE submission whose invoice is still unpaid and past due, with no other PENDING submission on it, call `downgradeSchool(..., 'Payment not received')`.

- [ ] Step 1: Write the tests:
  - `overdue trial bill → free, bill cancelled`.
  - `overdue second bill → free, bill stays OVERDUE`.
  - `pending TrxID protects from downgrade`.
  - `TrxID on a free school's unpaid bill → back to standard immediately, GET /fees 200`.
  - `reject after due → free`.
  - `reject before due keeps paid plan`.
  - `non-SLAB profile is never downgraded`.
- [ ] Step 2: Run. Expected: FAIL.
- [ ] Step 3: Implement, and call `downgradeUnpaidSchools(now)` in `runBillingCycle` after `markOverdue`, returning the count in the result.
- [ ] Step 4: Run, plus `p1b-manual-pay*.test.ts` (whatever exists for manual pay) and `pricing-locks.test.ts`. Expected: pass.
- [ ] Step 5: Commit `feat(billing): drop unpaid schools to free, restore on payment`.

### Task 4: Bank transfer as a manual provider

**Files:**
- Modify: `backend/prisma/schema.prisma`, plus a new migration `20261220100000_selfserve_bank`
- Modify: `platformBilling.manual.logic.ts`, `platformBilling.manual.ts`, `platformBilling.dto.ts`
- Modify (frontend): `components/billing/manualPay.logic.ts`, `components/billing/ManualPayPanel.tsx`, the manual-pay settings form in `pages/superadmin/billing/ManualVerificationsTab.tsx` (or wherever the settings form lives), `api/platformBilling.api.ts`
- Test: add to `backend/tests/selfserve-downgrade.test.ts` or a new `selfserve-bank.test.ts`

**Interfaces:**
- Produces:
  - `ManualPayProvider` gains `BANK`.
  - `PlatformManualPaySettings` gains `bankName`, `bankAccountName`, `bankAccountNumber` and `bankBranch` (all `String?`).
  - `BANK` is available when `bankAccountNumber` is set.
  - TrxID rule `/^[A-Z0-9]{4,30}$/`, label `Bank transfer`, method `BANK_TRANSFER`.
  - The sender for BANK is a trimmed 2–80 character string (no mobile normalising).
  - Parent fee manual-pay validation must still refuse BANK.

- [ ] Step 1: Tests:
  - `bank settings saved and offered`: PUT settings with bank fields, and the options include BANK with the account details.
  - `bank submission accepted with reference AB12CD and sender "Rahim Traders"`.
  - `parent fee TrxID with provider BANK → 400`.
- [ ] Step 2: Run. Expected: FAIL.
- [ ] Step 3: Schema and migration (`prisma migrate diff` from the old schema), logic, DTO, then the frontend form and panel (a bank block showing name, account name, number and branch; a "Bank reference" label; a "Sender name or account" label), with Bangla text.
- [ ] Step 4: Run the tests and `npx tsc --noEmit` in both workspaces. Expected: pass and 0 errors.
- [ ] Step 5: Commit `feat(billing): bank transfer for manual payments`.

### Task 5: Public self-serve sign-up (backend)

**Files:**
- Create: `backend/src/modules/institution-application/signup.service.ts`
- Modify: `institution-application.dto.ts`, `institution-application.routes.ts`, `institution-application.controller.ts`, and `middleware/rateLimits.ts` (give `/signup` the same limit as `/apply`)
- Test: `backend/tests/selfserve-signup.test.ts`

**Interfaces:**
- Consumes: `startTrial` (Task 2) and `provisionInstitutionAndAdmin` with `planChoice: 'FREE'`.
- Produces:
  - `POST /api/v1/institution-applications/signup`, guarded by `requireTurnstile`.
  - `SignupDto`: `{ institutionName (2–200), slug (4–10 digits), firstName, lastName, email, phone (BD mobile), password (8–128), wantTrial?: boolean }`.
  - `selfSignup(dto) → { slug: string; email: string; trialEndsAt: string | null }`.
    - 409 `Institution Code / EIIN '<slug>' is already registered`.
    - 409 `This email already has an account. Please sign in`.
  - No authorised-email gate.

- [ ] Step 1: Tests:
  - `signup creates a free school and the admin can log in` (POST `/auth/login` with email, password and `institutionCode` returns 200).
  - `signup with wantTrial → standard plan`.
  - `duplicate slug / email → 409, no rows`.
  - `bad password → 400`.
- [ ] Step 2: Run. Expected: FAIL (404).
- [ ] Step 3: Implement. Check whether `provisionInstitutionAndAdmin` forces a password change on the admin; the admin chose this password, so clear any such flag.
- [ ] Step 4: Run, plus `institution-application*.test.ts` (whatever exists). Expected: pass.
- [ ] Step 5: Commit `feat(signup): instant self-serve school sign-up`.

### Task 6: Frontend — sign-up page and pricing links

**Files:**
- Modify: `frontend/src/pages/public/ApplyInstitution.tsx` (becomes the sign-up form), `api/institutionApplication.api.ts`, `App.tsx` (add a `/signup` route to the same page), `pages/public/landing/Pricing.tsx`, and other landing "Get started" links if they point to `/apply`
- Test: `npx tsc --noEmit`, `vite build`, and a browser run

- [ ] Step 1: Change the form:
  - Add password and confirm-password fields.
  - Remove the address and message fields if they are not in `SignupDto`.
  - `?plan=trial` ticks "Start my 30-day free trial of the paid plan" (a checkbox, shown always, default on when `plan=trial`).
- [ ] Step 2: On submit:
  - Call `signup`, then `authApi.login({ identifier: email, password, institutionCode: slug })`, then `setAuth`, then navigate to `/dashboard`.
  - Show 409 messages beside the form.
- [ ] Step 3: Link the pricing cards: Free goes to `/signup?plan=free`, Paid goes to `/signup?plan=trial`.
- [ ] Step 4: tsc and build are clean. In a browser, sign up as a new school and land on the dashboard.
- [ ] Step 5: Commit `feat(signup): sign-up page and pricing links`.

### Task 7: Frontend — trial buttons, trial banner, "being checked", owner wording

**Files:**
- Modify: `components/saas/UpgradePage.tsx`, `pages/billing/platform/PlatformBillingPage.tsx`, the app-wide billing banner (whatever reads `/billing/platform/status`), `pages/superadmin/billing/ManualVerificationsTab.tsx`, `api/platformBilling.api.ts`, `api/pricing.api.ts`, and `i18n/bn.pricing.ts`

- [ ] Step 1: Upgrade page main button, by state:
  - `!trialUsed`: **Start 30-day free trial** (POST `/trial`).
  - `unpaidInvoiceId`: **Pay ৳X** (go to the billing page).
  - Otherwise: **Upgrade now** (POST `/upgrade-now`).
  - On success, invalidate the entitlements and status queries.
  - Keep the Call and WhatsApp buttons.
- [ ] Step 2: The banner shows "Free trial: N days left" while `trialEndsAt` is set, adding "First bill about ৳X on <date>" when N ≤ 5. It is ink, not red.
- [ ] Step 3: The billing page:
  - Shows the same trial button for a free school.
  - Marks invoices with a PENDING submission "Paid, being checked".
- [ ] Step 4: Super-admin manual verifications: the approve and reject buttons read **Received** and **Not received**, with a helper line "Not received drops an overdue school to the Free plan".
- [ ] Step 5: tsc, build, check-brand, then a browser run: start a trial on a free school, and the upgrade page, banner and fees page all open.
- [ ] Step 6: Commit `feat(billing): trial buttons, banner and review wording`.

### Task 8: Docs

- [ ] Update `docs/features/pricing-plans.md` (the self-serve flow; replace the open decision with "trial = 30 days from start"), `CHANGELOG.md`, `docs/STATUS.md` and `docs/CODEMAP.md`.
- [ ] Commit `docs: self-serve sign-up and trial`.

## Final checks

- Migration replay on an empty database, with the drift check exiting 0.
- `tsc` in both workspaces, `vite build`, check-brand clean.
- All `selfserve-*` tests, plus pricing-*, p1-platform-billing*, the manual-pay tests and institution-application tests.
