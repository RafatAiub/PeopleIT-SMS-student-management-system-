import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware'; // P6 (B8)
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { UserRole } from '@prisma/client';
import {
  CreateExamDto,
  UpdateExamDto,
  PublishExamDto,
  NotifyResultsDto,
  ExamListQueryDto,
  IdParamDto,
  CreateTimetableDto,
  UpdateTimetableEntryDto,
  TimetableQueryDto,
  ExamResultQueryDto,
} from './exams.dto';
import * as examsController from './exams.controller';
import { requireFeature } from '../saas/entitlements.middleware';

// Exam module (Exam > Create Exam / Exam Timetable / Exam Result). Grade
// bands live in the grading module; marks entry and report cards in results.
const router = Router();

router.use(authenticate, setTenant, requireFeature('exams'), requireTenant, auditLog, rights('exams', {
  rules: [
    { method: 'PATCH', path: /\/publish$/, action: 'approve' },
    // Parent loop: telling families is part of publishing.
    { method: 'GET', path: /\/notify-results$/, action: 'approve' },
    { method: 'POST', path: /\/notify-results$/, action: 'approve' },
  ],
}));

// Admin manages exams, timetables and grades; teachers can read them and
// view class results (they already enter marks via /results).
const WRITE_ROLES = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN);
const READ_ROLES = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER);

router.get('/meta/session-years', READ_ROLES, examsController.listSessionYears);

// Static paths before the /:id wildcards.
router.get('/timetable', READ_ROLES, validate({ query: TimetableQueryDto }), examsController.listTimetable);
// B007: students and guardians read their own class's routine.
router.get('/timetable/mine', requireRole(UserRole.STUDENT, UserRole.GUARDIAN), examsController.listMyTimetable);
router.post('/timetable', WRITE_ROLES, validate({ body: CreateTimetableDto }), examsController.createTimetable);
router.put(
  '/timetable/:id',
  WRITE_ROLES,
  validate({ params: IdParamDto, body: UpdateTimetableEntryDto }),
  examsController.updateTimetableEntry,
);
router.delete('/timetable/:id', WRITE_ROLES, validate({ params: IdParamDto }), examsController.deleteTimetableEntry);


router.get('/results', READ_ROLES, validate({ query: ExamResultQueryDto }), examsController.getClassResults);

router.get('/', READ_ROLES, validate({ query: ExamListQueryDto }), examsController.listExams);
router.post('/', WRITE_ROLES, validate({ body: CreateExamDto }), examsController.createExam);
router.put('/:id', WRITE_ROLES, validate({ params: IdParamDto, body: UpdateExamDto }), examsController.updateExam);
router.patch(
  '/:id/publish',
  WRITE_ROLES,
  validate({ params: IdParamDto, body: PublishExamDto }),
  examsController.setExamPublished,
);
router.get('/:id/notify-results', WRITE_ROLES, validate({ params: IdParamDto }), examsController.previewResultsNotice);
router.post(
  '/:id/notify-results',
  WRITE_ROLES,
  validate({ params: IdParamDto, body: NotifyResultsDto }),
  examsController.notifyResults,
);
router.delete('/:id', WRITE_ROLES, validate({ params: IdParamDto }), examsController.deleteExam);

export default router;
