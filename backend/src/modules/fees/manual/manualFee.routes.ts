import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { requireRole } from '../../../middleware/rbac.middleware';
import { validate } from '../../../middleware/validate.middleware';
import { successResponse } from '../../../utils/response';
import * as service from './manualFee.service';
import {
  ListSubmissionsQuerySchema,
  RejectSubmissionSchema,
  SubmitFeePaymentSchema,
  UpdateFeeManualPaySettingsSchema,
} from './manualFee.dto';

// P1b: mounted at /api/v1/fees/manual (inherits auth, tenant, audit and the
// 'fees' rights grid from fee.routes.ts).

const STAFF = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT];
const EVERYONE = [...STAFF, UserRole.GUARDIAN, UserRole.STUDENT];

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

const router = Router();

router.get('/settings', requireRole(...EVERYONE), wrap(async (req, res) => successResponse(res, await service.getSettings(req.tenantId!))));

router.put(
  '/settings',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  validate({ body: UpdateFeeManualPaySettingsSchema }),
  wrap(async (req, res) => successResponse(res, await service.updateSettings(req.tenantId!, req.body), 'Saved')),
);

router.post(
  '/submissions',
  requireRole(...EVERYONE),
  validate({ body: SubmitFeePaymentSchema }),
  wrap(async (req, res) => successResponse(res, await service.submitPayment(req.tenantId!, req.user!, req.body), 'Submitted for review', 201)),
);

router.get('/submissions/mine', requireRole(...EVERYONE), wrap(async (req, res) => successResponse(res, await service.listMySubmissions(req.tenantId!, req.user!))));

router.get(
  '/submissions',
  requireRole(...STAFF),
  validate({ query: ListSubmissionsQuerySchema }),
  wrap(async (req, res) => successResponse(res, await service.listSubmissions(req.tenantId!, ListSubmissionsQuerySchema.parse(req.query)))),
);

router.post(
  '/submissions/:id/approve',
  requireRole(...STAFF),
  wrap(async (req, res) => successResponse(res, await service.approveSubmission(req.tenantId!, req.params.id, req.user!.sub), 'Approved')),
);

router.post(
  '/submissions/:id/reject',
  requireRole(...STAFF),
  validate({ body: RejectSubmissionSchema }),
  wrap(async (req, res) => successResponse(res, await service.rejectSubmission(req.tenantId!, req.params.id, req.user!.sub, req.body), 'Rejected')),
);

export default router;
