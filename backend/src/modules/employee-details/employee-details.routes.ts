import { Router, type Request, type Response, type NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { successResponse } from '../../utils/response';
import { getAccess } from '../permissions/permissions.access';
import { hasRight } from '../permissions/permissions.catalog';
import { UpsertEmployeeDetailDto, UserIdParamDto } from './employee-details.dto';
import * as service from './employee-details.service';

// =============================================================================
// Track D — /api/v1/employee-details
//   GET  /me        the signed-in employee's own details (any role)
//   GET  /:userId   ADMIN, SUPER_ADMIN, ACCOUNTANT (staff grid: view)
//   PUT  /:userId   ADMIN, SUPER_ADMIN (staff grid: edit)
// NID is shown to ADMIN/SUPER_ADMIN or a role granted staff edit; bank
// details to ADMIN/SUPER_ADMIN or a role granted staff approve (pays
// salaries). Everyone else gets null + nidHidden / bankHidden.
// =============================================================================

async function viewerOf(req: Request): Promise<service.EmployeeViewer> {
  const role = req.user!.role;
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') return { canSeeNid: true, canSeeBank: true };
  const access = req.access ?? (await getAccess(req.user!.sub, req.tenantId!, role));
  return {
    canSeeNid: access.governed && hasRight(access.rights, 'staff', 'edit'),
    canSeeBank: access.governed && hasRight(access.rights, 'staff', 'approve'),
  };
}

const router = Router();

router.use(authenticate, setTenant, requireTenant, auditLog, rights('staff', { skip: [{ path: /^\/me$/ }] }));

router.get('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    successResponse(res, await service.getMyEmployeeDetail(req.tenantId!, req.user!.sub));
  } catch (error) {
    next(error);
  }
});

router.get(
  '/:userId',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT),
  validate({ params: UserIdParamDto }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      successResponse(res, await service.getEmployeeDetail(req.tenantId!, req.params.userId, await viewerOf(req)));
    } catch (error) {
      next(error);
    }
  },
);

router.put(
  '/:userId',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  validate({ params: UserIdParamDto, body: UpsertEmployeeDetailDto }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const saved = await service.upsertEmployeeDetail(req.tenantId!, req.params.userId, req.body, await viewerOf(req));
      successResponse(res, saved, 'Details saved');
    } catch (error) {
      next(error);
    }
  },
);

export default router;
