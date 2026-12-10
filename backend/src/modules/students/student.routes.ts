import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware'; // P6 (B8)
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { rebindRequestContext } from '../../config/requestContext';
import { UserRole } from '@prisma/client';
import {
  AdmitStudentDto,
  UpdateStudentDto,
  StudentQueryDto,
  StudentIdParamDto,
  CreateStudentDocumentDto,
  UpdateRollNumbersDto,
  ResetStudentPasswordDto,
  BulkAssignClassDto,
  ApproveStudentApplicationDto,
  SelfUpdateStudentDto,
} from './student.dto';
import * as studentController from './student.controller';
import { checkLimit } from '../saas/entitlements.middleware';

const READ_ROLES = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER, UserRole.ACCOUNTANT, UserRole.LIBRARIAN];
const WRITE_ROLES = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER];
// B061: deleting a student or approving an online application is an admin
// decision. A staff role gets it only when an ADMIN ticks the right (T6
// elevation), never from the built-in Teacher default.
const ADMIN_ROLES = [UserRole.SUPER_ADMIN, UserRole.ADMIN];

// Memory storage (never written to disk) — 5MB cap is generous for a
// spreadsheet of a few thousand rows and keeps the request handler bounded.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// =============================================================================
// Student Routes
// GET    /api/v1/students
// POST   /api/v1/students
// GET    /api/v1/students/:id
// PUT    /api/v1/students/me   (STUDENT — own safe fields only)
// PUT    /api/v1/students/:id
// DELETE /api/v1/students/:id
// GET    /api/v1/students/:id/documents
// POST   /api/v1/students/:id/documents
// =============================================================================

const router = Router();

// Apply auth + tenant to all student routes
router.use(
  authenticate,
  setTenant,
  requireTenant, // P6 (B8)
  auditLog,
  // T6 role grid (students). /me is self-service and never gated.
  rights('students', {
    skip: [{ path: /^\/me$/ }],
    rules: [
      { method: 'POST', path: /\/approve$/, action: 'approve' },
      { method: 'POST', path: /^\/bulk-assign-class$/, action: 'edit' },
      { method: 'POST', path: /\/reset-password$/, action: 'edit' },
      { method: 'POST', path: /\/documents$/, action: 'edit' },
    ],
  }),
);

router.get('/', requireRole(...READ_ROLES), validate({ query: StudentQueryDto }), studentController.listStudents);

// Self-service — any authenticated role, scoped server-side to req.user.sub.
router.get('/me', studentController.getMe);
// STUDENT self-edit of safe fields only (see SelfUpdateStudentDto). Must stay
// above PUT '/:id', which would otherwise capture "me" and 403 a student.
router.put(
  '/me',
  requireRole(UserRole.STUDENT),
  validate({ body: SelfUpdateStudentDto }),
  studentController.updateMe,
);

router.get('/meta/classes', requireRole(...READ_ROLES), studentController.listClasses);
router.get('/meta/sections', requireRole(...READ_ROLES), studentController.listSections);

router.post(
  '/',
  requireRole(...WRITE_ROLES),
  validate({ body: AdmitStudentDto }),
  // Plan limit on active students — no plan / no configured limit ⇒ no-op.
  checkLimit('students'),
  studentController.createStudent,
);

router.post(
  '/bulk-import',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  upload.single('file'),
  // T6: multer resumes outside the request context — re-open it so branch scoping applies.
  rebindRequestContext,
  studentController.bulkImportStudents,
);

// Assign Class Teacher / Bulk Assign Class screens' companion bulk writes —
// declared before the '/:id' routes below only for readability; they don't
// share a path shape with '/:id' so ordering doesn't affect matching.
router.patch(
  '/roll-numbers',
  requireRole(...WRITE_ROLES),
  validate({ body: UpdateRollNumbersDto }),
  studentController.updateRollNumbers,
);

router.post(
  '/bulk-assign-class',
  requireRole(...WRITE_ROLES),
  validate({ body: BulkAssignClassDto }),
  studentController.bulkAssignClass,
);

// STUDENT/GUARDIAN are intentionally excluded here — they must use /me,
// which is scoped server-side. This route accepts an arbitrary :id.
router.get(
  '/:id',
  requireRole(...READ_ROLES),
  validate({ params: StudentIdParamDto }),
  studentController.getStudent,
);

router.put(
  '/:id',
  requireRole(...WRITE_ROLES),
  validate({ params: StudentIdParamDto, body: UpdateStudentDto }),
  studentController.updateStudent,
);

router.delete(
  '/:id',
  requireRole(...ADMIN_ROLES),
  validate({ params: StudentIdParamDto }),
  studentController.deleteStudent,
);

router.post(
  '/:id/reset-password',
  requireRole(...WRITE_ROLES),
  validate({ params: StudentIdParamDto, body: ResetStudentPasswordDto }),
  studentController.resetStudentPassword,
);

// Online Registrations review screen — approves a PENDING application
// (provisions its login) or removes it via the existing DELETE /:id.
router.post(
  '/:id/approve',
  requireRole(...ADMIN_ROLES),
  validate({ params: StudentIdParamDto, body: ApproveStudentApplicationDto }),
  // Approval turns a PENDING application into an ACTIVE student.
  checkLimit('students'),
  studentController.approveStudentApplication,
);

router.get(
  '/:id/documents',
  // B052: the librarian's student lookup never includes documents.
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER, UserRole.ACCOUNTANT),
  validate({ params: StudentIdParamDto }),
  studentController.getStudentDocuments,
);

router.post(
  '/:id/documents',
  requireRole(...WRITE_ROLES),
  validate({ params: StudentIdParamDto, body: CreateStudentDocumentDto }),
  studentController.addStudentDocument,
);

export default router;
