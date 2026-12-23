# sec-fixes — security audit fixes S1–S8 (2026-12-23)

Fixes the findings in `docs/plans/AUDIT_2026-12-23.md` → "Security audit". S9 (info) is not changed.
No schema change, no new module switch, no new permission key (these are hardening fixes to existing features).

## What changed

| # | Fix | Files |
|---|---|---|
| S1 | `POST /api/v1/students/:id/reset-password`: ADMIN / SUPER_ADMIN may reset any student of the school; a TEACHER only a student whose section they teach (class teacher or weekly timetable, `teacherSectionIds` from reports/analytics.scope — the same scope reports and attendance use). Other teachers get 403. The new password and the revoke of every refresh token of the student run in one transaction (push subscriptions follow sessions). The plaintext password is still returned to allowed callers so staff can hand it to the parent. | `students/student.service.ts`, `students/student.controller.ts` |
| S2 | `TRUST_PROXY` parsing moved to `config/trustProxy.ts` (`"1"` → hop count 1, `"true"`/`"false"` → boolean, anything else passed through). `render.yaml` now sets `TRUST_PROXY: "1"`. New SUPER_ADMIN-only `GET /api/v1/platform/debug/client-ip`. No production setting was changed. | `config/trustProxy.ts`, `app.ts`, `system/platformDebug.routes.ts`, `render.yaml`, `.env.example` |
| S3 | Website LMS: `POST /public/sites/:siteId/account/register` never claims an existing customer record. If the email already has a record (unclaimed admin-granted learner **or** a real account) the visitor gets the same 409 message either way, and a single-use 1-hour set-password link (the existing site-customer reset token) is emailed to that address. `forgot password` now also sends the link to unclaimed learners, so they can claim by proving the mailbox. | `sites/sites.commerce.service.ts`, `sites/sites.customer.auth.ts` (comment) |
| S4 | New `PLATFORM_DEMO_PAYMENTS_ENABLED` (default false) controls demo checkout/confirm for platform bills and SMS credit packs; it is always off when `NODE_ENV=production`. `FEE_DEMO_PAYMENTS_ENABLED` now only controls school-side demo payments (fees, family pay-all, donations, site shop). | `fees/gateways/config.ts` (`isPlatformDemoPaymentsAllowed`), `platformBilling/platformBilling.payments.ts`, `sms-credits/smsCredits.payments.ts`, `.env.example`, `tests/setup/env.ts` |
| S5 | `GET /results/transcript/:studentId` and `/results/progress/:studentId` (incl. `me`) only include published exams for STUDENT and GUARDIAN callers; staff still see everything. Same leak fixed in the guardian AI assistant ("results" answers now use the latest *published* exam). `/results/me` and the report card already filtered. | `results/results.insights.service.ts`, `ai/ai.knowledge.service.ts` |
| S6 | Family pay-all credit (`creditFamilyPayment`): inside the transaction each invoice is re-read `FOR UPDATE`; cancelled and already-paid invoices get nothing; others get `min(allocation, current due)`. The money was really taken, so every allocation still gets a Payment row with the full amount, and any leftover is tagged `[OVERPAYMENT x]` in its note — the existing P0 marker that reconciliation and the refund screen already read. An `OVERPAYMENT` error is logged. | `families/families.payments.ts` |
| S7 | `POST /users/change-password` revokes every other refresh token of the user in the same transaction; the current session (the `sessionId` in the access token) stays. Old tokens without a `sessionId` revoke all sessions (this device re-logs at its next refresh). | `users/user.service.ts`, `users/user.controller.ts` |
| S8 | `requireTenant` added to ai (except `/settings`, `/settings/platform`, `/usage`, which serve platform defaults / platform-wide usage on purpose), payroll-components, staff-attendance, qr, reports, subject-attendance and notifications/custom. A SUPER_ADMIN without `X-Institution-Id` now gets 400 "Select an institution first"; with the header everything works as before. | the seven `*.routes.ts` files |

## Measuring the real proxy hop count (S2) — for the lead

`render.yaml` now says `TRUST_PROXY=1`, but the live Render service keeps whatever is set in its dashboard until someone changes it. Before changing production:

1. Sign in on the live app as a SUPER_ADMIN, open DevTools → Console, and run
   `fetch('/api/v1/platform/debug/client-ip', { headers: { Authorization: 'Bearer ' + <access token> } }).then(r => r.json()).then(console.log)`
   (or call the API host directly with curl and the bearer token).
2. Compare your real public IP (e.g. from any "what is my IP" page) with the result:
   - `xffHops` = how many entries the proxies put in `X-Forwarded-For` for a normal request. On Render this is normally 1 (Render's edge appends the client IP); if Cloudflare sits in front it is usually 2.
   - With the current `trustProxy: true`, `ip` is the left-most entry — which a client can forge.
3. Repeat with a forged header: `curl -H "Authorization: Bearer …" -H "X-Forwarded-For: 1.2.3.4" https://<api>/api/v1/platform/debug/client-ip`. With `true` the `ip` becomes `1.2.3.4` (the bug). Set `TRUST_PROXY` to the hop count from step 2 (`1` unless there is a second proxy), redeploy, repeat: `ip` must now be your real IP, not `1.2.3.4`.
4. If `ip` shows a Render-internal address (10.x / 100.64.x) after the change, the hop count is too low — add one.

## Routes

- `GET /api/v1/platform/debug/client-ip` — new, SUPER_ADMIN only. Returns `{ ip, ips, remoteAddress, xffHops, trustProxy, trustProxyEnv }`.
- Changed behaviour only on the existing routes listed above.

## Permissions / module key

None new. S1 narrows the existing `students` `edit` right for TEACHER to their own sections.

## Tests

`backend/tests/sec-fixes.test.ts` — one describe per finding (30 cases), written first and watched fail (22 failed before the fixes), 30/30 after.
Related existing suites re-run and passing: students-phase2, p0-security, uat-track-f, p4-dues, pricing-locks, reports-attendance-rate, fee-setup-website-system, family, p1-platform-billing, p5-sms-credits, ai-config-api, ai-fee-recovery, attendance-qr-payroll-logic, notifications, sites-commerce-logic.

`tests/setup/env.ts` sets `PLATFORM_DEMO_PAYMENTS_ENABLED=true` by default for tests (the billing and SMS-credit suites drive demo checkout); the S4 test switches it off itself.

## Known limits / follow-ups

- Public website results (`sites.data.service.ts` `publicExam`, results lookup/toppers/summary, `sites.collections.ts`) show any active exam whose end date has passed, published or not — when a school has turned public results on. Not changed here (it is not a `/me` endpoint and changing it would hide results schools already show); worth a decision.
- S3: an admin-granted learner who clicks "Sign up" now gets "an account already exists … we emailed you a link". The course-access email itself still has no set-password link; adding one would save a step.
- S3 message is server English (as the other site account errors are).
- S7: tokens minted before session ids existed sign out the current device too (at its next refresh, ≤15 min).
- S9 (access tokens not checked against revoked sessions for up to 15 min) is unchanged, so revoked sessions in S1/S7 stop at the next refresh, not instantly.
