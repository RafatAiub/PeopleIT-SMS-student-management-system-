import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env';
import { globalErrorHandler } from './middleware/error.middleware';

// Routes
import authRouter from './modules/auth/auth.routes';
import studentRouter from './modules/students/student.routes';
import studentPublicRouter from './modules/students/student.public.routes';
import guardianRouter from './modules/guardians/guardian.routes';
import feeRouter from './modules/fees/fee.routes';
import userRouter from './modules/users/user.routes';
import attendanceRouter from './modules/attendance/attendance.routes';
import resultsRouter from './modules/results/results.routes';
import timetablesRouter from './modules/timetables/timetables.routes';
import noticesRouter from './modules/notices/notices.routes';
import libraryRouter from './modules/library/library.routes';
import lectureRouter from './modules/lectures/lecture.routes';
import assignmentRouter from './modules/assignments/assignment.routes';
import transportRouter from './modules/transport/transport.routes';
import hrRouter from './modules/hr/hr.routes';
import leaveRouter from './modules/leave/leave.routes';
import holidayRouter from './modules/holidays/holiday.routes';
import sessionYearRouter from './modules/session-years/session-year.routes';
import eventRouter from './modules/events/event.routes';
import aiRouter from './modules/ai/ai.routes';
import institutionRouter from './modules/institution/institution.routes';
import institutionApplicationRouter from './modules/institution-application/institution-application.routes';
import authorizedEmailRouter from './modules/authorized-email/authorized-email.routes';
import leadRouter from './modules/lead/lead.routes';
import messagesRouter from './modules/messages/messages.routes';
import reportsRouter from './modules/reports/reports.routes';
import curriculumRouter from './modules/curriculum/curriculum.routes';
import academicsRouter from './modules/academics/academics.routes';
import staffManagementRouter from './modules/staff/staff.routes';
import feeSetupRouter from './modules/fee-setup/fee-setup.routes';
import systemRouter from './modules/system/system.routes';
import examsRouter from './modules/exams/exams.routes';
import notificationsRouter from './modules/notifications/notifications.routes';
import idCardRouter from './modules/idcards/idcard.routes';
import idCardPublicRouter from './modules/idcards/idcard.public.routes';
import { tenantBillingRouter, superAdminBillingRouter, gatewayBillingRouter } from './modules/billing/billing.routes';
import { tenantPlatformBillingRouter, adminPlatformBillingRouter, platformGatewayRouter } from './modules/platformBilling/platformBilling.routes';
import { feeGatewayRouter } from './modules/fees/online/feeGateway.routes';
import { campaignsRouter, messageGroupsRouter } from './modules/campaigns/campaigns.routes';
import { enquiriesRouter, admissionsPublicRouter } from './modules/enquiries/enquiries.routes';
import customFieldsRouter from './modules/custom-fields/customFields.routes';
import gradingRouter from './modules/grading/grading.routes';
import promotionRouter from './modules/promotion/promotion.routes';
import staffAttendanceRouter from './modules/staff-attendance/staff-attendance.routes';
import subjectAttendanceRouter from './modules/subject-attendance/subject-attendance.routes';
import qrCheckinRouter from './modules/qr-checkin/qr.routes';
import payrollComponentsRouter from './modules/payroll-components/payroll-components.routes';
import inventoryRouter from './modules/inventory/inventory.routes';
import saasRouter from './modules/saas/saas.routes';
import branchRouter from './modules/branches/branch.routes';
import { apiKeysRouter, publicApiRouter } from './modules/api-keys/apiKeys.routes';
import webhooksRouter from './modules/webhooks/webhooks.routes';
import supportRouter from './modules/support/support.routes';
import dataExportRouter from './modules/data-export/dataExport.routes';
import usageRouter from './modules/usage/usage.routes';
import { sitesRouter, publicSitesRouter } from './modules/sites/sites.routes';
import emailPublicRouter from './modules/email/email.public.routes';
import emailAdminRouter from './modules/email/email.admin.routes';
import { donationsRouter } from './modules/donations/donations.routes';
import { characterRouter } from './modules/character/character.routes';
import { appointmentsRouter } from './modules/appointments/appointments.routes'; // T9
import { familiesRouter, familyGatewayRouter } from './modules/families/families.routes';
import { crmRouter } from './modules/crm/crm.routes';
import { trashRouter } from './modules/trash/trash.routes';
import { feeDuesRouter } from './modules/fee-dues/dues.routes'; // P4
import { printTemplatesRouter } from './modules/print-templates/printTemplate.routes'; // P3
import { smsCreditsRouter, smsCreditsAdminRouter, smsCreditsGatewayRouter, smsDlrRouter } from './modules/sms-credits/smsCredits.routes';
import { ledgerRouter } from './modules/ledger/ledger.routes'; // T8
import { errorTrackingHandler } from './config/errorTracking';
import { requestContextMiddleware } from './config/requestContext';
import { meRouter, permissionsRouter } from './modules/permissions/permissions.routes';

const app = express();

// Opt-in: behind a reverse proxy / tunnel every request arrives from the proxy's
// IP, so all users would share one rate-limit bucket. TRUST_PROXY (e.g.
// "loopback", "1", or a CIDR list) makes req.ip the real client address.
// Unset = unchanged behaviour.
if (process.env.TRUST_PROXY) {
  const tp = process.env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(tp) ? Number(tp) : tp === 'true' ? true : tp);
}

// Apply security headers with relaxed cross-origin policies for frontend integration
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'no-referrer-when-downgrade' },
  })
);

// Explicit allow-list only — no wildcard domain suffix matching. Any additional
// origin (e.g. a Vercel preview URL) must be added via ALLOWED_ORIGINS, not inferred.
const allowedOrigins = [
  env.FRONTEND_URL,
  'https://peopleitsms.vercel.app',
  'https://people-it-sms-student-management-sy.vercel.app',
  'https://people-it-sms-student-management-system-git-dev-saimon7.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
  ...(env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean) : []),
];

app.use(
  cors((req, callback) => {
    // The SSLCommerz gateway callback routes (IPN + success/fail/cancel
    // redirects) are hit directly by SSLCommerz's servers/hosted checkout
    // page, not by our own frontend via fetch/XHR — they carry a foreign
    // Origin header (e.g. sandbox.sslcommerz.com) by design and must not be
    // subject to the frontend origin allow-list, or every payment callback
    // gets silently blocked before it reaches the controller.
    if (
      req.path.startsWith('/api/v1/billing/gateway/') ||
      req.path.startsWith('/api/v1/fees/gateway/') ||
      // P5: SMS credit pack payment callbacks + provider delivery reports
      req.path.startsWith('/api/v1/sms-credits/gateway/') ||
      req.path.startsWith('/api/v1/sms-credits/dlr/')
    ) {
      callback(null, { origin: true, credentials: false });
      return;
    }

    // Brevo's webhook server and mail-client one-click unsubscribe POSTs are
    // not our frontend and carry no credentials — same treatment as the
    // payment gateway callbacks above.
    if (req.path.startsWith('/api/v1/email/webhooks/') || req.path.startsWith('/api/v1/email/unsubscribe')) {
      callback(null, { origin: true, credentials: false });
      return;
    }

    // Public school websites are served from any custom domain; these routes
    // are read-only (plus rate-limited form submit) and never use credentials.
    if (req.path.startsWith('/api/v1/public/sites/')) {
      callback(null, { origin: true, credentials: false });
      return;
    }

    const origin = req.headers.origin;
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, { origin: true, credentials: true });
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  })
);

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// T6: per-request context (branch scoping). After the body parsers on purpose:
// their stream callbacks would otherwise run outside the context.
app.use(requestContextMiddleware);

// Log requests
if (env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Global rate limiting — skipped in the automated test environment, where a
// single authorization-matrix test run legitimately fires far more than
// 100 requests/minute against one process; the limiter itself is exercised
// by real traffic, not by this suite.
const globalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100, // Limit each IP to 100 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests from this IP, please try again after a minute' },
  // Payment gateway callbacks come from a few gateway IPs in bursts; they are
  // verified with the gateway before crediting, so they skip the IP limiter.
  skip: (req) =>
    env.NODE_ENV === 'test' ||
    req.originalUrl.startsWith('/api/v1/billing/gateway/') ||
    req.originalUrl.startsWith('/api/v1/fees/gateway/') ||
    req.originalUrl.startsWith('/api/v1/public/sites/pay/') ||
    req.originalUrl.startsWith('/api/v1/email/webhooks/') ||
    req.originalUrl.startsWith('/api/v1/email/unsubscribe') ||
    req.originalUrl.startsWith('/api/v1/sms-credits/gateway/') ||
    req.originalUrl.startsWith('/api/v1/sms-credits/dlr/'),
});
app.use('/api/', globalLimiter);

import { enforceReadOnly } from './middleware/readonly.middleware';

// Strict rate limit for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: env.NODE_ENV === 'development' ? 100 : 10, // Increased for dev testing
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts from this IP, please try again after 15 minutes' },
  skip: () => env.NODE_ENV === 'test',
});
app.use('/api/v1/auth/login', authLimiter);
app.use('/api/v1/auth/refresh', authLimiter);

// Two-step verification is a code-guessing surface of its own. The per-code
// attempt cap (MAX_OTP_ATTEMPTS in auth.service.ts) stops a single code being
// brute-forced; this stops an attacker cycling through fresh challenges to get
// a new attempt budget each time. Slightly roomier than the login cap because
// a legitimate user mistyping a 6-digit code is common.
const twoFactorLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'development' ? 100 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many verification attempts from this IP, please try again after 15 minutes',
  },
  skip: () => env.NODE_ENV === 'test',
});
app.use('/api/v1/auth/login/verify-2fa', twoFactorLimiter);

// Email-bearing auth endpoints (verification resend, password reset) are both
// a mail-sending amplifier and an account-enumeration oracle, so they get the
// tightest public cap in the app.
const authEmailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: env.NODE_ENV === 'development' ? 1000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later',
  },
  skip: () => env.NODE_ENV === 'test',
});
app.use('/api/v1/auth/resend-verification', authEmailLimiter);
app.use('/api/v1/auth/forgot-password', authEmailLimiter);
app.use('/api/v1/auth/register', authEmailLimiter);

// Strict rate limit for the public, unauthenticated institute application form
const applicationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: env.NODE_ENV === 'development' ? 1000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many applications submitted from this IP, please try again later' },
  skip: () => env.NODE_ENV === 'test',
});
app.use('/api/v1/institution-applications/apply', applicationLimiter);

// Separate, stricter limiter counting ONLY 401 (unauthorized-email) responses
// on the application endpoint — independent of applicationLimiter above.
// Without this, 401-vs-201 is an email-enumeration oracle: an attacker can
// probe arbitrary addresses against the AuthorizedEmail allowlist as fast as
// applicationLimiter's general cap allows. skipSuccessfulRequests plus a
// requestWasSuccessful override that only treats non-401 as "successful"
// means only 401s increment this counter — a 201, 409, 422, etc. never count
// against it, so legitimate/authorized traffic is unaffected.
const unauthorizedApplicationEmailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: env.NODE_ENV === 'development' ? 1000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401,
  message: {
    success: false,
    message: 'Too many unauthorized registration attempts from this IP, please try again later',
  },
  skip: () => env.NODE_ENV === 'test',
});
app.use('/api/v1/institution-applications/apply', unauthorizedApplicationEmailLimiter);

// Strict rate limit for the public, unauthenticated lead-capture form. The
// same router path also serves Super Admin's authenticated GET/PATCH
// management calls, so this only throttles unauthenticated traffic (no
// Bearer token) rather than the whole path — an admin session is never
// counted against a public-traffic cap.
const leadCaptureLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: env.NODE_ENV === 'development' ? 100 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests submitted from this IP, please try again later' },
  skip: (req) => env.NODE_ENV === 'test' || Boolean(req.headers.authorization),
});
app.use('/api/v1/leads', leadCaptureLimiter);

// Strict rate limit for the public, unauthenticated Online Registration
// (Student Application) form — same tier as institution-applications/apply.
const studentApplicationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: env.NODE_ENV === 'development' ? 1000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many applications submitted from this IP, please try again later' },
  skip: () => env.NODE_ENV === 'test',
});
app.use('/api/v1/student-applications/apply', studentApplicationLimiter);

// Enforce read-only mode for active support access sessions
app.use('/api/', enforceReadOnly);

// Mount API routes
// Public (unauthenticated) email endpoints — Brevo webhook + one-click/simple
// unsubscribe. Mounted before the authenticated routers per the same
// convention as feeGatewayRouter above.
app.use('/api/v1/email', emailPublicRouter);
app.use('/api/v1/email/admin', emailAdminRouter);

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/students', studentRouter);
app.use('/api/v1/student-applications', studentPublicRouter);
app.use('/api/v1/guardians', guardianRouter);
// Public fee-gateway callbacks must be mounted before the authenticated fee router.
// T3 family pay-all gateway callbacks — before the fee gateway router (more specific path).
app.use('/api/v1/fees/gateway/family', familyGatewayRouter);
app.use('/api/v1/fees/gateway', feeGatewayRouter);
app.use('/api/v1/fees', feeRouter);
app.use('/api/v1/users', userRouter);
app.use('/api/v1/attendance', attendanceRouter);
app.use('/api/v1/results', resultsRouter);
app.use('/api/v1/timetables', timetablesRouter);
app.use('/api/v1/notices', noticesRouter);
app.use('/api/v1/campaigns', campaignsRouter);
app.use('/api/v1/message-groups', messageGroupsRouter);
app.use('/api/v1/enquiries', enquiriesRouter);
app.use('/api/v1/admissions-public', admissionsPublicRouter);
app.use('/api/v1/custom-fields', customFieldsRouter);
app.use('/api/v1/grading', gradingRouter);
app.use('/api/v1/promotion', promotionRouter);
app.use('/api/v1/subject-attendance', subjectAttendanceRouter);
app.use('/api/v1/qr', qrCheckinRouter);
app.use('/api/v1/payroll-components', payrollComponentsRouter);
app.use('/api/v1/inventory', inventoryRouter);
app.use('/api/v1/saas', saasRouter);
app.use('/api/v1/branches', branchRouter);
app.use('/api/v1/api-keys', apiKeysRouter);
app.use('/api/v1/public-api', publicApiRouter);
app.use('/api/v1/webhooks', webhooksRouter);
app.use('/api/v1/support', supportRouter);
app.use('/api/v1/data-export', dataExportRouter);
app.use('/api/v1/usage', usageRouter);
app.use('/api/v1/public/sites', publicSitesRouter);
app.use('/api/v1/sites', sitesRouter);
app.use('/api/v1/library', libraryRouter);
app.use('/api/v1/lectures', lectureRouter);
app.use('/api/v1/assignments', assignmentRouter);
app.use('/api/v1/transport', transportRouter);
app.use('/api/v1/hr', hrRouter);
app.use('/api/v1/leave', leaveRouter);
app.use('/api/v1/holidays', holidayRouter);
app.use('/api/v1/session-years', sessionYearRouter);
app.use('/api/v1/events', eventRouter);
app.use('/api/v1/ai', aiRouter);
app.use('/api/v1/institution', institutionRouter);
// T1 donations, Zakat & Sadaqah — gated by requireModule('islamic.donations').
app.use('/api/v1/donations', donationsRouter);
// T2 character (Akhlaq) scoring & badges — gated by requireModule('islamic.character').
app.use('/api/v1/character', characterRouter);
// T9 parent-teacher appointments — gated by requireModule('appointments').
app.use('/api/v1/appointments', appointmentsRouter);
// T3 family profile (every school).
app.use('/api/v1/families', familiesRouter);
// T4 admissions CRM extras (every school): stages, tasks, timeline, contacts, merge, report.
app.use('/api/v1/crm', crmRouter);
// T5 trash & restore (every school): recycle bin, restore, permanent delete.
app.use('/api/v1/trash', trashRouter);
// P4 dues dashboard, defaulter reminders, fee reports, non-payment restrictions.
app.use('/api/v1/fee-dues', feeDuesRouter);
app.use('/api/v1/print-templates', printTemplatesRouter); // P3
// T8 general ledger (every school): accounts, expenses, cash book, income vs expense.
app.use('/api/v1/ledger', ledgerRouter);
// P5 SMS credits: public callbacks/DLR first, then super-admin, then the school's own routes.
app.use('/api/v1/sms-credits/gateway', smsCreditsGatewayRouter);
app.use('/api/v1/sms-credits/dlr', smsDlrRouter);
app.use('/api/v1/sms-credits/admin', smsCreditsAdminRouter);
app.use('/api/v1/sms-credits', smsCreditsRouter);
// T6 permission editor & branch scoping: role grids, custom roles, user access; GET /me/permissions.
app.use('/api/v1/permissions', permissionsRouter);
app.use('/api/v1/me', meRouter);
app.use('/api/v1/institution-applications', institutionApplicationRouter);
app.use('/api/v1/authorized-emails', authorizedEmailRouter);
app.use('/api/v1/leads', leadRouter);
app.use('/api/v1/messages', messagesRouter);
app.use('/api/v1/reports', reportsRouter);
app.use('/api/v1/curriculum', curriculumRouter);
app.use('/api/v1/academics', academicsRouter);
app.use('/api/v1/staff-management', staffManagementRouter);
app.use('/api/v1/staff-attendance', staffAttendanceRouter);
app.use('/api/v1/fee-setup', feeSetupRouter);
app.use('/api/v1/system', systemRouter);
app.use('/api/v1/exams', examsRouter);
app.use('/api/v1/notifications', notificationsRouter);
// Public verification route mounted BEFORE the authenticated id-cards router
// so an unauthenticated QR-code scan of /verify/:token never hits the
// authenticate/setTenant middleware chain the main router applies below.
app.use('/api/v1/id-cards', idCardPublicRouter);
app.use('/api/v1/id-cards', idCardRouter);
// Public gateway callbacks mounted BEFORE the authenticated billing routers
// so SSLCommerz's success/fail/cancel/ipn callbacks (which cannot carry our
// JWT) never hit the authenticate/setTenant chain applied below.
app.use('/api/v1/billing/gateway', gatewayBillingRouter);
// P1 platform billing (monthly invoices to schools). Public gateway callbacks
// first, then super-admin, then the school's own routes — all under
// /api/v1/billing so RESTRICTED/DISABLED schools can always reach them.
app.use('/api/v1/billing/platform-gateway', platformGatewayRouter);
app.use('/api/v1/billing/platform-admin', adminPlatformBillingRouter);
app.use('/api/v1/billing/platform', tenantPlatformBillingRouter);
app.use('/api/v1/billing/super-admin', superAdminBillingRouter);
app.use('/api/v1/billing', tenantBillingRouter);

// Base route health check
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date() });
});

// Error handling middleware (must be registered last)
// Optional Sentry reporting — a no-op unless SENTRY_DSN is set (see docs/redesign/OPERATIONS.md).
app.use(errorTrackingHandler);
app.use(globalErrorHandler);

export default app;
export { app };
// reload trigger
