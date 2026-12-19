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
  ExamQueryDto,
  ExamIdParamDto,
  SubmitExamResultsDto,
  ExamResultQueryDto,
  ResultIdParamDto,
  MarksheetQueryDto,
  MeritListQueryDto,
  ClassAnalyticsQueryDto,
  StudentIdParamDto,
} from './results.dto';
import * as resultsController from './results.controller';
import { requireFeeClearance } from '../fee-dues/restriction.middleware'; // P4

const router = Router();
import { requireFeature } from '../saas/entitlements.middleware';

// Apply auth + tenant to all results routes
router.use(authenticate, setTenant, requireFeature('exams'), requireTenant, auditLog, rights('exams'));

const STAFF_ROLES = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER);

// Exam Result routes (Static paths first)
router.post('/submit', STAFF_ROLES, validate({ body: SubmitExamResultsDto }), resultsController.submitResults);
router.get('/results-list', STAFF_ROLES, validate({ query: ExamResultQueryDto }), resultsController.listResults);
router.delete('/results-list/:id', STAFF_ROLES, validate({ params: ResultIdParamDto }), resultsController.deleteResult);
// STAFF-facing class/section marksheet for a selected exam — one row per
// student x subject with a per-subject highestMarkInSubject aggregate.
// Static path, must stay above the `/:id` exam wildcard below.
router.get('/marksheet', STAFF_ROLES, validate({ query: MarksheetQueryDto }), resultsController.getMarksheet);
// STUDENT/GUARDIAN "my results" — ownership-scoped in the service. Must be
// declared before the exam wildcard routes below (:id).
router.get('/me', requireRole(UserRole.STUDENT, UserRole.GUARDIAN), requireFeeClearance('RESULTS'), resultsController.getMyResults);

// Merit list + class analytics — staff, same audience as the marksheet.
// Static paths, must stay above the `/:id` exam wildcard below.
router.get('/merit-list', STAFF_ROLES, validate({ query: MeritListQueryDto }), resultsController.getMeritList);
router.get('/class-analytics', STAFF_ROLES, validate({ query: ClassAnalyticsQueryDto }), resultsController.getClassAnalytics);

// Transcript + progress report — ownership-scoped in the service for
// STUDENT (":studentId" may be "me") and GUARDIAN (linked children only).
const STUDENT_RECORD_ROLES = requireRole(
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.TEACHER,
  UserRole.STUDENT,
  UserRole.GUARDIAN,
);
router.get('/transcript/:studentId', STUDENT_RECORD_ROLES, validate({ params: StudentIdParamDto }), requireFeeClearance('RESULTS'), resultsController.getTranscript);
router.get('/progress/:studentId', STUDENT_RECORD_ROLES, validate({ params: StudentIdParamDto }), requireFeeClearance('RESULTS'), resultsController.getProgress);
router.get(
  '/:studentId/report-card',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER, UserRole.STUDENT, UserRole.GUARDIAN),
  requireFeeClearance('RESULTS'), // P4: no report card while fees are due (students/guardians only)
  resultsController.getReportCard,
);

// Exam routes (Wildcard paths last). List/get are readable more broadly —
// exam name/dates carry no per-student marks data, and STUDENT/GUARDIAN
// need this to pick an exam for their (ownership-scoped) report card.
const EXAM_READ_ROLES = requireRole(
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.TEACHER,
  UserRole.STUDENT,
  UserRole.GUARDIAN,
);
router.post('/', STAFF_ROLES, validate({ body: CreateExamDto }), resultsController.createExam);
router.get('/', EXAM_READ_ROLES, validate({ query: ExamQueryDto }), resultsController.listExams);
router.get('/:id', EXAM_READ_ROLES, validate({ params: ExamIdParamDto }), resultsController.getExam);
router.put('/:id', STAFF_ROLES, validate({ params: ExamIdParamDto, body: UpdateExamDto }), resultsController.updateExam);
router.delete('/:id', STAFF_ROLES, validate({ params: ExamIdParamDto }), resultsController.deleteExam);

export default router;
