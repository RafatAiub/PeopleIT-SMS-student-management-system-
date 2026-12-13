import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { requireRight } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import * as c from './staff-record.controller';

// =============================================================================
// Track E — /api/v1/staff-record (read-only)
//   GET /students/:studentId/associations  family, siblings, guardians, class
//       teacher, enquiry for the student record page (students view; parts
//       are trimmed per viewer in the service)
//   GET /:userId  the staff/teacher record page. Any staff role may open its
//       OWN record; someone else's needs ADMIN or the `staff` view right
//       (checked in the service, because "own record" depends on :userId).
// STUDENT and GUARDIAN never get in.
// =============================================================================

const STAFF_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.TEACHER,
  UserRole.ACCOUNTANT,
  UserRole.LIBRARIAN,
  UserRole.TRANSPORT_OFFICER,
  UserRole.MANAGEMENT,
];

const UserIdParam = z.object({ userId: z.string().trim().min(1).max(64) });
const StudentIdParam = z.object({ studentId: z.string().trim().min(1).max(64) });

export const staffRecordRouter = Router();
staffRecordRouter.use(authenticate, setTenant, requireTenant, auditLog);

staffRecordRouter.get(
  '/students/:studentId/associations',
  requireRight('students', 'view'),
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER, UserRole.ACCOUNTANT, UserRole.LIBRARIAN),
  validate({ params: StudentIdParam }),
  c.getStudentAssociations,
);

staffRecordRouter.get('/:userId', requireRole(...STAFF_ROLES), validate({ params: UserIdParam }), c.getRecord);

export default staffRecordRouter;
