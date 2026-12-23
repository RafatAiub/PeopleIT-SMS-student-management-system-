# sec-fixes-2 — reviewer follow-ups to sec-fixes (2026-12-23)

Full write-up: [sec-fixes.md → "Follow-up (sec-fixes-2)"](sec-fixes.md#follow-up-sec-fixes-2).

- **What:** website customer email verification + token versions (an admin course grant reclaims an unverified record, killing a squatter's sessions); `req.ip` instead of raw `X-Forwarded-For` in audit/sessions/data export; password change keeps the current refresh-token family; register-on-existing set-password mail limited to one per 5 min; `render.yaml` `TRUST_PROXY` back to `"true"` until measured.
- **Schema:** `SiteCustomer.emailVerifiedAt`, `tokenVersion`, `setPasswordSentAt`. Migration `20261223160000_site_customer_verify` (additive + `UPDATE` marking existing real-password customers verified).
- **Files:** `backend/src/modules/sites/{sites.customer.auth,sites.commerce.service,sites.lms.service}.ts`, `backend/src/utils/clientIp.ts`, `backend/src/middleware/audit.middleware.ts`, `backend/src/modules/auth/{sessions.service,sessions.logic}.ts`, `backend/src/modules/data-export/dataExport.controller.ts`, `backend/src/modules/users/user.service.ts`, `render.yaml`.
- **Routes:** none new; behaviour changes on `/public/sites/:siteId/account/*` (token check, reset), `POST /sites/courses/:id/enrollments`, `POST /users/change-password`.
- **Permissions / module key:** none new (hardening).
- **Tests:** `backend/tests/sec-fixes-2.test.ts` (11).
- **Known limits:** see the sec-fixes.md section.
