# Sign-up email code + optional EIIN — design

**Approved by owner 2026-12-20** ("Yeah, please continue").

## Intent
- Coaching centres have no EIIN, and we want to sell to them too, so EIIN must be optional.
- Every new account must prove it owns its email: we email a 6-digit code and they type it back.
- Plans are unchanged. Sign-up with no plan chosen gives the Free plan. A paid plan gives a 30-day trial with no card, then the school pays the first bill (already built).

## Goals
- Two-step sign-up: form, then the emailed code. The school, its admin user and its trial are created **only after** the code is correct.
- EIIN is optional. When it is blank, the school gets a generated 8-digit code starting with `9`. Real EIINs are 6 digits, so the two can't clash. The sign-in code is shown once sign-up is done. Sign-in already works with email and password alone.
- Codes last 10 minutes and allow 5 wrong tries per code. "Send a new code" is allowed once every 60 seconds and resets the tries.

## Non-goals
- No SMS/phone code. Phone OTP was deferred earlier.
- No change to the old `/apply` flow or to staff and student self-registration.
- No change to billing.

## Anti-goals
- Never create a school or user before the email is confirmed. Unconfirmed attempts must not reserve an EIIN or email.
- Never store the code or password in plain text.

## Approaches
1. **Waiting sign-up table (chosen).** A `PendingSignup` row holds the form data with a bcrypt password hash and a SHA-256 code hash. Verifying creates everything in one go. Nothing is reserved until the email is confirmed.
2. **Create the account at once, locked until confirmed.** This reuses `VerificationToken` and the `EMAIL_NOT_VERIFIED` gate. Rejected: unconfirmed schools would hold EIINs and emails forever, and it needs an attempts counter anyway.

## Constraints / rules
- `PendingSignup` is platform-level (no institution exists yet), keyed by unique email. Signing up again with the same email replaces the waiting row.
- Rows older than 24 h are removed on each new sign-up.
- Uniqueness of EIIN and email is checked at both steps. At verify, the first school to finish wins; the other gets 409.
- Bot protection:
  - Turnstile runs on the first step only.
  - The 5-per-15-minutes IP limit stays on the first step only.
  - Verify and resend share a separate 30-per-15-minutes IP limit.
- Email transport off (demo mode): when not in production, the code is written to the server log so local runs can finish. In production that state is logged as an error.
- All new UI text is in English and Bangla.

## Left to the builder
- Wording of the code email (reuse the 2-step code email layout).
- Exact screen layout of the code step (same card as the form).
