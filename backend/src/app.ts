import express from 'express';
import { helmetMiddleware, corsMiddleware, requestLogger, readyHandler, cspReportRouter } from './config/httpSecurity'; // P6
import { applyRateLimits } from './middleware/rateLimits'; // P6
import { enforceReadOnly } from './middleware/readonly.middleware';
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
import employeeDetailsRouter from './modules/employee-details/employee-details.routes'; // Track D
import staffRecordRouter from './modules/staff-record/staff-record.routes'; // Track E
import feeSetupRouter from './modules/fee-setup/fee-setup.routes';
import systemRouter from './modules/system/system.routes';
import examsRouter from './modules/exams/exams.routes';
import notificationsRouter from './modules/notifications/notifications.routes';
import pushRouter from './modules/push/push.routes';
import idCardRouter from './modules/idcards/idcard.routes';
import idCardPublicRouter from './modules/idcards/idcard.public.routes';
import { tenantBillingRouter, superAdminBillingRouter, gatewayBillingRouter } from './modules/billing/billing.routes';
import { tenantPlatformBillingRouter, adminPlatformBillingRouter, platformGatewayRouter, publicPricingRouter } from './modules/platformBilling/platformBilling.routes';
import { feeGatewayRouter } from './modules/fees/online/feeGateway.routes';
import { campaignsRouter, messageGroupsRouter } from './modules/campaigns/campaigns.routes';
import { enquiriesRouter, admissionsPublicRouter } from './modules/enquiries/enquiries.routes';
import customFieldsRouter from './modules/custom-fields/customFields.routes';
import { propertiesRouter } from './modules/custom-fields/properties.routes';
import { dataToolsRouter } from './modules/data-tools/dataTools.routes';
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
import { hifzRouter } from './modules/hifz/hifz.routes';
import { coachingRouter } from './modules/coaching/coaching.routes';
import { tutorPayoutsRouter } from './modules/coaching/tutorPayouts.routes';
import { appointmentsRouter } from './modules/appointments/appointments.routes'; // T9
import { classDiscussionsRouter } from './modules/class-discussions/classDiscussions.routes'; // class-discussions
import { schoolGroupsRouter } from './modules/school-groups/schoolGroups.routes'; // school-groups
import { admitCardsRouter } from './modules/admit-cards/admitCard.routes'; // gap review F
import admitCardPublicRouter from './modules/admit-cards/admitCard.public.routes'; // public QR verify link
import { familiesRouter, familyGatewayRouter } from './modules/families/families.routes';
import { crmRouter } from './modules/crm/crm.routes';
import { trashRouter } from './modules/trash/trash.routes';
import { feeDuesRouter } from './modules/fee-dues/dues.routes'; // P4
import { todayRouter } from './modules/today/today.routes'; // principal Today screen
import { printTemplatesRouter } from './modules/print-templates/printTemplate.routes'; // P3
import { smsCreditsRouter, smsCreditsAdminRouter, smsCreditsGatewayRouter, smsDlrRouter } from './modules/sms-credits/smsCredits.routes';
import { ledgerRouter } from './modules/ledger/ledger.routes'; // T8
import { filesPublicRouter, filesRouter } from './modules/files/files.routes'; // T16
import { errorTrackingHandler } from './config/errorTracking';
import { requestContextMiddleware } from './config/requestContext';
import { meRouter, permissionsRouter } from './modules/permissions/permissions.routes';
import { parseTrustProxy } from './config/trustProxy'; // sec-fixes S2
import platformDebugRouter from './modules/system/platformDebug.routes'; // sec-fixes S2

const app = express();

// Opt-in: behind a reverse proxy / tunnel every request arrives from the proxy's
// IP, so all users would share one rate-limit bucket. TRUST_PROXY (e.g.
// "loopback", "1", or a CIDR list) makes req.ip the real client address.
// Prefer a hop count ("1"): "true" lets a client spoof X-Forwarded-For (S2).
// Unset = unchanged behaviour.
const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
if (trustProxy !== undefined) app.set('trust proxy', trustProxy);

// P6: security headers + CORS (unknown origin -> 403, localhost only outside
// production) live in config/httpSecurity.ts.
app.use(helmetMiddleware());
app.use(corsMiddleware());

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// T6: per-request context (branch scoping). After the body parsers on purpose:
// their stream callbacks would otherwise run outside the context.
app.use(requestContextMiddleware);

// Log requests (secret query values such as ?token= are redacted)
app.use(requestLogger()); // P6

// Rate limits: Redis-backed, keyed by account/user, with a per-IP ceiling. Payment
// callbacks / provider webhooks stay exempt. See docs/features/P6-security.md.
applyRateLimits(app); // P6

// Enforce read-only mode for active support access sessions
app.use('/api/', enforceReadOnly);

// Mount API routes
// Public (unauthenticated) email endpoints — Brevo webhook + one-click/simple
// unsubscribe. Mounted before the authenticated routers per the same
// convention as feeGatewayRouter above.
app.use('/api/v1/email', emailPublicRouter);
app.use('/api/v1/email/admin', emailAdminRouter);

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/security/csp-report', cspReportRouter); // P6: CSP report-only violations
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
app.use('/api/v1/properties', propertiesRouter); // T17 property engine
app.use('/api/v1/data-tools', dataToolsRouter); // Track G filters, saved views, bulk edit, import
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

// T15 Hifz (Quran memorisation) tracker - gated by requireModule('islamic.hifz').
app.use('/api/v1/hifz', hifzRouter);
// Coaching mode (gap review B) - batches, course fees, tutor pay; requireModule('coaching').
// Tutor sessions and payouts - requireModule('coaching') + requireModule('tutor_payouts').
// Mounted first so the coaching router's rights('coaching') gate does not run here.
app.use('/api/v1/coaching/tutor-payouts', tutorPayoutsRouter);
app.use('/api/v1/coaching', coachingRouter);
// T9 parent-teacher appointments — gated by requireModule('appointments').
app.use('/api/v1/appointments', appointmentsRouter);
// Class discussions (feed per class) - gated by requireModule('class_discussions').
app.use('/api/v1/class-discussions', classDiscussionsRouter);
// School groups: super admin groups schools; a school shares summary numbers only after its admin accepts.
app.use('/api/v1/school-groups', schoolGroupsRouter);
// T3 family profile (every school).
app.use('/api/v1/families', familiesRouter);
// T4 admissions CRM extras (every school): stages, tasks, timeline, contacts, merge, report.
app.use('/api/v1/crm', crmRouter);
// T5 trash & restore (every school): recycle bin, restore, permanent delete.
app.use('/api/v1/trash', trashRouter);
// P4 dues dashboard, defaulter reminders, fee reports, non-payment restrictions.
app.use('/api/v1/fee-dues', feeDuesRouter);
// Principal Today screen: every counter in one call.
app.use('/api/v1/today', todayRouter);
app.use('/api/v1/print-templates', printTemplatesRouter); // P3
// T8 general ledger (every school): accounts, expenses, cash book, income vs expense.
app.use('/api/v1/ledger', ledgerRouter);
// T16 file storage: public/signed opens first (PUBLIC files need no login), then the signed-in API.
app.use('/api/v1/files', filesPublicRouter);
app.use('/api/v1/files', filesRouter);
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
app.use('/api/v1/employee-details', employeeDetailsRouter); // Track D
app.use('/api/v1/staff-record', staffRecordRouter); // Track E record pages
app.use('/api/v1/staff-attendance', staffAttendanceRouter);
app.use('/api/v1/fee-setup', feeSetupRouter);
app.use('/api/v1/system', systemRouter);
// sec-fixes S2: SUPER_ADMIN-only view of how the app sees the client IP (to measure the proxy hop count).
app.use('/api/v1/platform/debug', platformDebugRouter);
app.use('/api/v1/exams', examsRouter);
// Admit cards + seat plans — gated by requireFeature('exams') + requireModule('admit_cards').
// Public QR verify link first (no login), like the id-cards pair below.
app.use('/api/v1/admit-cards', admitCardPublicRouter);
app.use('/api/v1/admit-cards', admitCardsRouter);
app.use('/api/v1/notifications', notificationsRouter);
// Web push subscriptions (module push_notifications); see modules/push.
app.use('/api/v1/push', pushRouter);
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
app.use('/api/v1/public/pricing', publicPricingRouter);
app.use('/api/v1/billing/platform', tenantPlatformBillingRouter);
app.use('/api/v1/billing/super-admin', superAdminBillingRouter);
app.use('/api/v1/billing', tenantBillingRouter);

// Base route health check
// P6 (C1): readiness — 200 only when the database and Redis both answer.
app.get('/ready', readyHandler);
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
