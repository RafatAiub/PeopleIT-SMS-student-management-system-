import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware'; // P6 (B8)
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { UserRole } from '@prisma/client';
import { BulkSubmitAttendanceDto, AttendanceQueryDto, AttendanceSummaryQueryDto, AbsenceAlertDto } from './attendance.dto';
import * as attendanceController from './attendance.controller';

const router = Router();

// Apply auth + tenant to all attendance routes
router.use(authenticate, setTenant, requireTenant, auditLog, rights('attendance', { rules: [{ method: 'POST', path: /^\/assign-teacher$/, action: 'edit' }] }));

// 1. Mark sheet retrieval & bulk submits (Teacher/Admin)
router.post(
  '/bulk',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER),
  validate({ body: BulkSubmitAttendanceDto }),
  attendanceController.submitAttendance,
);

router.get(
  '/sheet/weekly',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER),
  attendanceController.getWeeklyAttendanceSheet,
);

router.get(
  '/sheet',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER),
  attendanceController.getAttendanceSheet,
);

// 1a. Parent loop: "N absent — send SMS to their parents?" (teachers: own
// sections only, enforced in the service). Same right as saving the register.
router.get(
  '/absence-alerts',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER),
  validate({ query: AbsenceAlertDto }),
  attendanceController.getAbsenceAlertPreview,
);
router.post(
  '/absence-alerts',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER),
  validate({ body: AbsenceAlertDto }),
  attendanceController.sendAbsenceSms,
);

// 1b. Monthly summary per class/section (TEACHER scoped to own sections in the service)
router.get(
  '/summary',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER, UserRole.ACCOUNTANT),
  validate({ query: AttendanceSummaryQueryDto }),
  attendanceController.getMonthlySummary,
);

// 2. Teacher specific assigned sections
router.get(
  '/my-sections',
  requireRole(UserRole.TEACHER),
  attendanceController.listTeacherSections,
);

// 3. Student specific history & fines
router.get(
  '/my-attendance',
  requireRole(UserRole.STUDENT),
  attendanceController.getStudentAttendanceHistory,
);

// 3b. Guardian — a linked child's history & fines (ownership-scoped in the service)
router.get(
  '/child/:studentId',
  requireRole(UserRole.GUARDIAN),
  attendanceController.getChildAttendanceHistory,
);

// 4. Admin assignment routes
router.post(
  '/assign-teacher',
  requireRole(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  attendanceController.assignTeacherToSection,
);

router.get(
  '/assignments',
  requireRole(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  attendanceController.listAssignments,
);

// Fallback search route
router.get(
  '/',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER, UserRole.ACCOUNTANT),
  validate({ query: AttendanceQueryDto }),
  attendanceController.getAttendanceList,
);

export default router;
