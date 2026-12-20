import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { requireModule } from '../../middleware/requireModule.middleware';
import { requireFeature } from '../saas/entitlements.middleware';
import {
  AdmitCardPdfQueryDto,
  ExamParamDto,
  GeneratePlanDto,
  IdParamDto,
  MoveSeatDto,
  RoomDto,
  SeatPlanPdfQueryDto,
  StudentsQueryDto,
} from './admitCard.dto';
import * as c from './admitCard.controller';

// =============================================================================
// /api/v1/admit-cards — admit cards + seat plans (gap review F).
// Paid plan (same 'exams' feature as the exam pages), T0 module 'admit_cards',
// T6 feature 'admitCards': GET → view, GET …/pdf → export, POST → create,
// PUT → edit, DELETE → delete. Admins manage rooms and plans; teachers can
// read and print (invigilators need the seat lists).
// =============================================================================

export const admitCardsRouter = Router();

admitCardsRouter.use(
  authenticate,
  setTenant,
  requireFeature('exams'),
  requireTenant,
  requireModule('admit_cards'),
  auditLog,
  rights('admitCards', { rules: [{ method: 'GET', path: /\/pdf$/, action: 'export' }] }),
);

const WRITE = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN);
const READ = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER);

admitCardsRouter.get('/rooms', READ, c.listRooms);
admitCardsRouter.post('/rooms', WRITE, validate({ body: RoomDto }), c.createRoom);
admitCardsRouter.put('/rooms/:id', WRITE, validate({ params: IdParamDto, body: RoomDto }), c.updateRoom);
admitCardsRouter.delete('/rooms/:id', WRITE, validate({ params: IdParamDto }), c.deleteRoom);

admitCardsRouter.get('/exams/:examId/students', READ, validate({ params: ExamParamDto, query: StudentsQueryDto }), c.listCandidates);
admitCardsRouter.get('/exams/:examId/pdf', READ, validate({ params: ExamParamDto, query: AdmitCardPdfQueryDto }), c.admitCardsPdf);

admitCardsRouter.get('/exams/:examId/seat-plan', READ, validate({ params: ExamParamDto }), c.getPlan);
admitCardsRouter.post('/exams/:examId/seat-plan', WRITE, validate({ params: ExamParamDto, body: GeneratePlanDto }), c.generatePlan);
admitCardsRouter.put('/exams/:examId/seat-plan/move', WRITE, validate({ params: ExamParamDto, body: MoveSeatDto }), c.moveSeat);
admitCardsRouter.delete('/exams/:examId/seat-plan', WRITE, validate({ params: ExamParamDto }), c.deletePlan);
admitCardsRouter.get('/exams/:examId/seat-plan/pdf', READ, validate({ params: ExamParamDto, query: SeatPlanPdfQueryDto }), c.seatPlanPdf);

export default admitCardsRouter;
