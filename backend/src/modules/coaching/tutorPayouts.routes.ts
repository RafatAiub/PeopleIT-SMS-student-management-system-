import { Router, type Request, type Response, type NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireModule } from '../../middleware/requireModule.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { requireRight } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { successResponse } from '../../utils/response';
import * as svc from './tutorPayouts.service';
import {
  AdjustPayoutDto,
  CreateSessionDto,
  IdParamDto,
  MonthQueryDto,
  PayPayoutDto,
  RejectSessionDto,
  SessionQueryDto,
  UpdateSessionDto,
} from './tutorPayouts.dto';

// =============================================================================
// Tutor sessions and payouts — /api/v1/coaching/tutor-payouts
// (mounted in app.ts BEFORE /api/v1/coaching so the coaching router's own
// rights('coaching') gate does not apply here).
// Every route: authenticate → setTenant → requireTenant →
// requireModule('coaching') → requireModule('tutor_payouts') → auditLog →
// requireRight('tutorPayouts', <action>) → requireRole(...).
//   TUTOR  (+ TEACHER): own sessions (view/create/edit/delete), My payouts.
//   STAFF  (ADMIN, MANAGEMENT, ACCOUNTANT): approve sessions; build, adjust,
//          approve and pay payouts.
// =============================================================================

export const tutorPayoutsRouter = Router();
tutorPayoutsRouter.use(authenticate, setTenant, requireTenant, requireModule('coaching'), requireModule('tutor_payouts'), auditLog);

const STAFF = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT, UserRole.ACCOUNTANT);
const TUTOR = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGEMENT, UserRole.ACCOUNTANT, UserRole.TEACHER);
const R = (action: 'view' | 'create' | 'edit' | 'delete' | 'approve') => requireRight('tutorPayouts', action);
const id = validate({ params: IdParamDto });

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};
const ctxOf = (req: Request): svc.TutorCtx => ({ institutionId: req.tenantId as string, userId: req.user!.sub, role: req.user!.role });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as any;
const thisMonth = () => new Date().toISOString().slice(0, 7);

tutorPayoutsRouter.get('/options', R('view'), TUTOR, wrap(async (req, res) => successResponse(res, await svc.options(ctxOf(req)))));

// ── Sessions ──
tutorPayoutsRouter.get('/sessions', R('view'), TUTOR, validate({ query: SessionQueryDto }), wrap(async (req, res) => successResponse(res, await svc.listSessions(ctxOf(req), q(req)))));
tutorPayoutsRouter.post('/sessions', R('create'), TUTOR, validate({ body: CreateSessionDto }), wrap(async (req, res) => successResponse(res, await svc.createSession(ctxOf(req), req.body), 'Session recorded', 201)));
tutorPayoutsRouter.patch('/sessions/:id', R('edit'), TUTOR, id, validate({ body: UpdateSessionDto }), wrap(async (req, res) => successResponse(res, await svc.updateSession(ctxOf(req), req.params.id, req.body), 'Session saved')));
tutorPayoutsRouter.delete('/sessions/:id', R('delete'), TUTOR, id, wrap(async (req, res) => successResponse(res, await svc.deleteSession(ctxOf(req), req.params.id), 'Session deleted')));
tutorPayoutsRouter.post('/sessions/:id/approve', R('approve'), STAFF, id, wrap(async (req, res) => successResponse(res, await svc.reviewSession(ctxOf(req), req.params.id, 'APPROVED'), 'Session approved')));
tutorPayoutsRouter.post('/sessions/:id/reject', R('approve'), STAFF, id, validate({ body: RejectSessionDto }), wrap(async (req, res) => successResponse(res, await svc.reviewSession(ctxOf(req), req.params.id, 'REJECTED', req.body.reason), 'Session rejected')));

// ── The signed-in tutor's own statements ──
tutorPayoutsRouter.get('/mine', R('view'), TUTOR, wrap(async (req, res) => {
  const month = typeof req.query.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month) ? req.query.month : thisMonth();
  successResponse(res, await svc.mine(ctxOf(req), month));
}));

// ── Payouts (staff) ──
tutorPayoutsRouter.get('/', R('view'), STAFF, validate({ query: MonthQueryDto }), wrap(async (req, res) => successResponse(res, await svc.listPayouts(ctxOf(req), q(req).month))));
tutorPayoutsRouter.post('/generate', R('edit'), STAFF, validate({ query: MonthQueryDto }), wrap(async (req, res) => successResponse(res, await svc.generatePayouts(ctxOf(req), q(req).month), 'Payouts built')));
tutorPayoutsRouter.get('/:id', R('view'), TUTOR, id, wrap(async (req, res) => successResponse(res, await svc.getPayout(ctxOf(req), req.params.id))));
tutorPayoutsRouter.patch('/:id', R('edit'), STAFF, id, validate({ body: AdjustPayoutDto }), wrap(async (req, res) => successResponse(res, await svc.adjustPayout(ctxOf(req), req.params.id, req.body), 'Adjustments saved')));
tutorPayoutsRouter.post('/:id/regenerate', R('edit'), STAFF, id, wrap(async (req, res) => successResponse(res, await svc.regeneratePayout(ctxOf(req), req.params.id), 'Payout rebuilt')));
tutorPayoutsRouter.post('/:id/approve', R('approve'), STAFF, id, wrap(async (req, res) => successResponse(res, await svc.approvePayout(ctxOf(req), req.params.id), 'Payout approved')));
tutorPayoutsRouter.post('/:id/unapprove', R('approve'), STAFF, id, wrap(async (req, res) => successResponse(res, await svc.unapprovePayout(ctxOf(req), req.params.id), 'Payout back to draft')));
tutorPayoutsRouter.post('/:id/pay', R('approve'), STAFF, id, validate({ body: PayPayoutDto }), wrap(async (req, res) => successResponse(res, await svc.payPayout(ctxOf(req), req.params.id, req.body), 'Payout marked paid')));

export default tutorPayoutsRouter;
