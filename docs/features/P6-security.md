# P6 Security hardening (+ P7 application-form fixes)

Ported from the parked commit `8f0df2b` (`wip/p3-p6`) and merged by hand onto Habib.

## What is protected

| Area | Change | Where |
|---|---|---|
| Rate limits (B1) | Counters live in Redis (shared by all instances). Signed-in traffic is counted per user, sign-in per account identifier, refresh per device, 2FA per user, each with a roomier per-IP ceiling. If Redis is slow/down a per-process memory counter takes over (never fail-open, never blocks a request). Payment callbacks, DLR and provider webhooks stay exempt. | `middleware/rateLimits.ts` |
| Session theft (B3) | Refresh tokens carry a family id. Presenting an already-rotated token after a 30 s grace window revokes the whole family. Rotation, logout, OTP, backup-code and reset-token redemption are atomic (no double use under concurrency). Refresh expiry now honours `JWT_REFRESH_EXPIRES_IN`. | `auth/auth.security.ts`, `auth.service.ts`, `auth.registration.service.ts` |
| 2FA (B3) | Each challenge has a server row: max 5 codes, single use. A TOTP time step is accepted once (replay guard), including the enrolment code. | `auth.security.ts`, `auth.twofactor.service.ts`, `auth.crypto.ts` (`totpStepFor`) |
| Production env (B4) | `NODE_ENV=production` refuses to boot on placeholder/equal JWT secrets, a missing `ENCRYPTION_KEY` (32+ chars, not a JWT secret) or `QR_SECRET` (16+), or Brevo without `EMAIL_WEBHOOK_TOKEN`. | `config/envChecks.ts`, `config/env.ts` |
| CORS and headers (B5) | Explicit origin allow-list, unknown origin = 403, localhost origins only outside production, open CORS only for gateway/webhook/public-site paths. CSP report endpoint at `/api/v1/security/csp-report`. | `config/httpSecurity.ts` |
| Logs (C5) | Access log redacts `?token=`, `key`, `password`, `otp`, `code`... values. Brevo webhook now authenticates with `Authorization: Bearer` or `X-Webhook-Token`; `?token=` still works with an hourly deprecation warning. | `httpSecurity.ts`, `email/email.public.routes.ts` |
| Probes (C1) | `/health` = liveness. `/ready` = 200 only when DB and Redis answer, else 503. Unhandled rejection / uncaught exception: log, report to Sentry (if configured), drain, exit 1. | `httpSecurity.ts`, `server.ts` |
| Schedulers (C2) | Every in-process job tick runs inside a Postgres advisory lock, so two API instances never run the same tick (monthly invoices, platform billing, dues refresh, SMS poll, report schedules, data export cleanup, deferred email retry). | `utils/advisoryLock.ts` + each `*.scheduler.ts` |
| Tenancy (B8) | `requireTenant` added to the tenant routers that lacked it (students, guardians, staff, hr, fees, fee-dues, fee-setup, exams, results, attendance, notices, events, ...) so a SUPER_ADMIN without `X-Institution-Id` gets a clear 400 instead of an unfiltered query. User search never runs with an undefined tenant; students/guardians can only find staff, never by email. Nobody can approve their own leave request. | `*.routes.ts`, `users/user.controller.ts`, `leave/leave.service.ts` |
| P7 application form | Approving an application no longer emails or returns a plaintext password. The admin gets a one-time "set your password" link (72 h, same token the reset page uses). Optional Cloudflare Turnstile on `POST /institution-applications/apply`. | `institution-application/*`, `email/templates/institution-application.templates.ts` |

## Rate limits (production values)

| Limiter | Limit | Key |
|---|---|---|
| global | 300/min signed-in, 100/min anonymous | verified user id / IP |
| login | 10 / 15 min and 100 / 15 min | account identifier / IP |
| refresh | 60 / 15 min and 600 / 15 min | refresh-token hash / IP |
| 2FA verify | 20 / 15 min and 200 / 15 min | user in challenge / IP |
| register, forgot-password, resend-verification | 5 / h and 30 / h | identifier / IP |
| public forms (institution/student apply, leads) | 5 / 15 min | IP |
| data-deletion requests | 5 / h | user or IP |

Development multiplies limits by 10; tests skip them. Redis keys: `<QUEUE_PREFIX>:rl:<limiter>:<key>`.

## Environment variables

New or newly enforced: `ALLOWED_ORIGINS`, `QR_SECRET`, `ENCRYPTION_KEY`, `EMAIL_WEBHOOK_TOKEN`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `JWT_REFRESH_EXPIRES_IN` (already existed, now used). Names and safe examples are in `.env.example`.

## What the owner must set in production (before deploying this)

1. `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`: two different random 64+ char values (not the example ones).
2. `ENCRYPTION_KEY`: 32+ random chars, different from the JWT secrets. **If 2FA TOTP is already in use, keep the current value**; changing it locks those users out.
3. `QR_SECRET`: 16+ random chars. Setting a new value invalidates printed check-in QR codes.
4. If `BREVO_API_KEY` is set: `EMAIL_WEBHOOK_TOKEN` (16+ chars), and switch the Brevo webhook to Bearer auth with that token (drop `?token=` from the URL).
5. `ALLOWED_ORIGINS` for any frontend origin other than `FRONTEND_URL`.
6. `TRUST_PROXY` (existing) must be right, or every user shares the proxy's IP bucket.
7. Run the migration `20261128150000_p6_security` (`prisma migrate deploy`).
8. Optional Turnstile: the application page does not yet render the widget. Do NOT set `TURNSTILE_SECRET_KEY` until the frontend sends `turnstileToken` (body field) or `X-Turnstile-Token`, or the form will reject every submission.

## Behaviour notes

- Users mid-2FA at deploy time must sign in again (old challenge tokens carry no jti).
- A rate-limited response is 429 with the standard success/message envelope.
- The advisory lock holds one pooled DB connection for the duration of a tick (max 30 min).
- Self-approval block: a school with a single ADMIN who files their own leave needs the SUPER_ADMIN to approve it.
