import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireFeature } from '../saas/entitlements.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware'; // P6 (B8)
import { validate } from '../../middleware/validate.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { UserRole } from '@prisma/client';
import {
  CreateLibraryBookDto,
  UpdateLibraryBookDto,
  IssueBookDto,
  ReturnBookDto,
  FineRuleDto,
  IssueIdParamDto,
  LibraryReportQueryDto,
} from './library.dto';
import * as libraryController from './library.controller';

const router = Router();

router.use(authenticate, setTenant, requireTenant, requireFeature('library'), auditLog);

const STAFF_ROLES = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.LIBRARIAN);

// Self-service — STUDENT/GUARDIAN view their own (or linked children's) book
// issues, scoped server-side. Must be declared before any ':id'-style routes.
router.get('/me/issues', requireRole(UserRole.STUDENT, UserRole.GUARDIAN), libraryController.getMyIssues);

router.post('/books', STAFF_ROLES, validate({ body: CreateLibraryBookDto }), libraryController.createBook);
router.get('/books', STAFF_ROLES, libraryController.getBooks);
router.put('/books/:id', STAFF_ROLES, validate({ body: UpdateLibraryBookDto }), libraryController.updateBook);
router.delete('/books/:id', STAFF_ROLES, libraryController.deleteBook);

router.post('/issues', STAFF_ROLES, validate({ body: IssueBookDto }), libraryController.issueBook);
router.get('/issues', STAFF_ROLES, libraryController.getIssues);
router.put('/issues/:issueId/return', STAFF_ROLES, validate({ body: ReturnBookDto }), libraryController.returnBook);

// Wave C — fine rule, fine preview, on-demand overdue sweep, reports.
router.get('/fine-rule', STAFF_ROLES, libraryController.getFineRule);
router.put('/fine-rule', STAFF_ROLES, validate({ body: FineRuleDto }), libraryController.saveFineRule);
router.get('/issues/:issueId/fine-preview', STAFF_ROLES, validate({ params: IssueIdParamDto }), libraryController.getFinePreview);
router.post('/overdue/run', STAFF_ROLES, libraryController.runOverdueSweep);
router.get('/reports', STAFF_ROLES, validate({ query: LibraryReportQueryDto }), libraryController.getReports);

export default router;
