# Sign-up email code + optional EIIN Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Self-serve sign-up becomes form → emailed 6-digit code → account created; EIIN optional.

**Architecture:** New `PendingSignup` table holds the form until the code is confirmed; `signup.service.ts` gains `startSignup`, `verifySignup`, `resendSignupCode`; the frontend sign-up page gains a code step.

**Tech Stack:** Express + Prisma 5 + zod + Jest/supertest; React + React Query + Tailwind.

**Spec:** docs/superpowers/specs/2026-12-20-signup-email-code-design.md

## Global Constraints
- Code: 6 digits (`generateNumericCode(6)`), stored as `hashToken(code)`, 10-minute life, 5 wrong tries, resend cooldown 60 s.
- Generated school code: 8 digits, first digit `9`, retry on clash (max 5).
- Password stored only as bcrypt(12) hash in `PendingSignup`.
- Endpoints (all under `/api/v1/institution-applications`): `POST /signup` → 200 `{ email, expiresInMinutes: 10 }`; `POST /signup/verify` `{ email, code }` → 201 `{ slug, email, trialEndsAt, generatedCode }`; `POST /signup/resend` `{ email }` → 200 generic.
- Messages: wrong code `That code is not right. N tries left.`; locked `Too many wrong codes. Please ask for a new code.`; expired/none `This code has expired. Please ask for a new code.`; cooldown 429 `Please wait a minute before asking for a new code.`
- English + Bangla for every UI string (`frontend/src/i18n/bn.pricing.ts`). Brand: ink buttons, red only for the main CTA.

## Review Focus
1. Brute force: 5 tries/code + 60 s resend + IP limiter — tries must be counted atomically even under parallel requests.
2. Race: same EIIN/email verified by two pending rows — second gets 409, no half-made school.
3. Email case: `Foo@X.com` sign-up then verify with `foo@x.com` must work.
4. Re-submitting the form replaces the old code (old code stops working).
5. Demo email mode must not strand local testers (code logged when not production).

---

### Task 1: Schema + backend service + routes (TDD)

**Files:** Modify `backend/prisma/schema.prisma`; Create `backend/prisma/migrations/20261220200000_signup_email_code/migration.sql`; Modify `institution-application.dto.ts`, `signup.service.ts`, `institution-application.controller.ts`, `institution-application.routes.ts`, `middleware/rateLimits.ts`, `institution/institution.service.ts` (accept `adminPasswordHash`), `auth/auth.mail.ts` (+`sendSignupCodeEmail`), `email/templates/auth.templates.ts` (+`signupCodeEmail`); Rewrite `backend/tests/selfserve-signup.test.ts`.

**Interfaces — Produces:** `startSignup(dto) → { email, expiresInMinutes }`, `verifySignup({email, code}) → { slug, email, trialEndsAt: string|null, generatedCode: boolean }`, `resendSignupCode({email}) → { message }`; `sendSignupCodeEmail({ to, firstName, code, expiresInMinutes })`.

- [ ] Step 1: write tests (spy `sendSignupCodeEmail` to capture codes): signup creates no institution; verify right code → 201 free school + login works; wrong code → 400 with tries left; 5 wrong → right code refused; resend within 60 s → 429; resend after (backdate `lastSentAt`) gives a new code and old one fails; expired (backdate `expiresAt`) refused; blank EIIN → slug `/^9\d{7}$/`, `generatedCode: true`; `wantTrial` → standard + trialEndsAt; duplicate EIIN/email at signup → 409; email taken between signup and verify → 409 and pending kept; mixed-case email verifies; resend unknown email → 200 no mail.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement schema + migration (via `prisma migrate diff`), service, routes, limiter (`inst-signup` skips sub-paths; new `inst-signup-code` 30/15 min on `/signup/verify` and `/signup/resend`), mail.
- [ ] Step 4: run → PASS; `npx tsc --noEmit` backend → 0.
- [ ] Step 5: commit.

### Task 2: Frontend code step + optional EIIN

**Files:** Modify `frontend/src/pages/public/ApplyInstitution.tsx`, `frontend/src/api/institutionApplication.api.ts`, `frontend/src/i18n/bn.pricing.ts`; Create `frontend/src/pages/public/signup.logic.ts` + `frontend/src/pages/public/__tests__/signup-logic.test.ts`.

**Interfaces — Consumes:** Task 1 endpoints. **Produces:** `validateOptionalEIIN(v): string|null`, `secondsUntilResend(lastSentMs, nowMs): number`.

- [ ] Step 1: logic tests (blank EIIN ok; `12a` / 3 digits / 11 digits error; countdown 60→0) → FAIL.
- [ ] Step 2: implement logic + page: EIIN label "(optional)" + hint; submit → code step ("We sent a 6-digit code to {email}", input `autocomplete=one-time-code`, Verify, Resend with countdown, "Use a different email"); verify → login with returned slug → dashboard; toast shows generated school code.
- [ ] Step 3: logic tests PASS; `tsc` frontend 0; `vite build`; `node scripts/check-brand.cjs` clean.
- [ ] Step 4: commit.

### Task 3: Docs
- [ ] CHANGELOG, STATUS, CODEMAP, `docs/features/pricing-plans.md` sign-up section; commit.

## Closing checks
- Migration replay on empty DB + drift exit 0; selfserve-*, p0-security, auth-related tests green; headless browser run of the two-step sign-up.
