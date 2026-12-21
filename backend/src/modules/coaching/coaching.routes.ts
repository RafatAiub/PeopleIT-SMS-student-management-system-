import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireModule } from '../../middleware/requireModule.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import * as c from './coaching.controller';
import {
  BatchQueryDto,
  CreateBatchDto,
  EnquiryEnrolDto,
  EnrolDto,
  IdParamDto,
  MonthQueryDto,
  ReminderRunDto,
  StudentSearchDto,
  UpdateBatchDto,
} from './coaching.dto';

// =============================================================================
// Coaching mode (gap review B) — /api/v1/coaching
// Every route: authenticate → setTenant → requireTenant →
// requireModule('coaching') → auditLog → rights('coaching') (T6 grid).
//   READ   (ADMIN, MANAGEMENT, ACCOUNTANT, TEACHER): batches, roster.
//          Teachers see only the batches they teach (service).
//   SETUP  (ADMIN, MANAGEMENT): create / edit batches. Delete: ADMIN only.
//   DESK   (ADMIN, MANAGEMENT, ACCOUNTANT): enrol, drop, bill, CRM enrol,
//          tutor pay report.
// =============================================================================

export const coachingRouter = Router();
coachingRouter.use(
  authenticate,
  setTenant,
  requireTenant,
  requireModule('coaching'),
  auditLog,
  rights('coaching', {
    rules: [
      { method: 'GET', path: /\.csv$/, action: 'export' },
      { method: 'POST', path: /^\/enrolments\/[^/]+\/drop$/, action: 'edit' },
      { method: 'POST', path: /^\/reminders\/run$/, action: 'edit' },
    ],
  }),
);

const ADMIN = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN);
const READ = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT, UserRole.ACCOUNTANT, UserRole.TEACHER);
const SETUP = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT);
const DESK = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT, UserRole.ACCOUNTANT);
const id = validate({ params: IdParamDto });

coachingRouter.get('/options', READ, c.options);
coachingRouter.get('/students', DESK, validate({ query: StudentSearchDto }), c.searchStudents);

coachingRouter.get('/batches', READ, validate({ query: BatchQueryDto }), c.listBatches);
coachingRouter.post('/batches', SETUP, validate({ body: CreateBatchDto }), c.createBatch);
coachingRouter.get('/batches/:id', READ, id, c.getBatch);
coachingRouter.patch('/batches/:id', SETUP, id, validate({ body: UpdateBatchDto }), c.updateBatch);
coachingRouter.delete('/batches/:id', ADMIN, id, c.deleteBatch);
coachingRouter.post('/batches/:id/enrol', DESK, id, validate({ body: EnrolDto }), c.enrol);

coachingRouter.post('/enrolments/:id/drop', DESK, id, c.drop);
coachingRouter.post('/enrolments/:id/invoices', DESK, id, c.generateInvoices);

coachingRouter.post('/enquiries/:id/enrol', DESK, id, validate({ body: EnquiryEnrolDto }), c.enrolFromEnquiry);

// Instalment SMS follow-up: dry run (counts only) or send now; the daily job does the same.
coachingRouter.post('/reminders/run', DESK, validate({ body: ReminderRunDto }), c.runReminders);

coachingRouter.get('/tutor-pay', DESK, validate({ query: MonthQueryDto }), c.tutorPay);
coachingRouter.get('/tutor-pay.csv', DESK, validate({ query: MonthQueryDto }), c.tutorPayCsv);

export default coachingRouter;
