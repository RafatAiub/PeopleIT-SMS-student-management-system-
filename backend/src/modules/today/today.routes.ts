import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { successResponse } from '../../utils/response';
import { getSummary } from './today.service';

// =============================================================================
// Principal "Today" screen — /api/v1/today
//   GET /summary  every Today counter in one call.
// Same rights as the screen itself (/today is ADMIN-only in the app; a
// SUPER_ADMIN working inside a school gets it too). Each section is further
// gated by its own source route's roles + T6 right inside the service.
// =============================================================================

export const todayRouter = Router();
todayRouter.use(authenticate, setTenant, requireTenant);

todayRouter.get(
  '/summary',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  (req: Request, res: Response, next: NextFunction) => {
    getSummary({ institutionId: req.tenantId!, userId: req.user!.sub, role: req.user!.role, access: req.access })
      .then((data) => successResponse(res, data))
      .catch(next);
  },
);
