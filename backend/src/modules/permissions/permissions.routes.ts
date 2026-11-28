import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { successResponse } from '../../utils/response';
import * as svc from './permissions.service';
import {
  CreateCustomRoleDto,
  IdParamDto,
  PutRoleRightsDto,
  PutUserAccessDto,
  StaffRoleParamDto,
  UpdateCustomRoleDto,
} from './permissions.dto';

// =============================================================================
// T6 permission editor — /api/v1/permissions (ADMIN only; never grantable
// through a grid, so nobody can widen their own rights).
//   GET    /catalog                       features × actions, staff roles
//   GET    /roles                         built-in grids + custom roles
//   PUT    /roles/built-in/:role          {rights}  edit a staff role's grid
//   DELETE /roles/built-in/:role          reset it to the system default
//   POST   /roles/custom                  {name,nameBn,description,baseRole,rights?}
//   PUT    /roles/custom/:id              partial update
//   DELETE /roles/custom/:id              delete (users fall back to base role)
//   GET    /assignments                   users with a custom role/branch limit
//   GET    /users/:id/access              {customRoleId, branchIds}
//   PUT    /users/:id/access              {customRoleId?, branchIds?}
//
// /api/v1/me/permissions — any signed-in user: their own effective rights
// and branch limit (drives useCan() in the frontend).
// =============================================================================

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};
const ctxOf = (req: Request): svc.Ctx => ({ institutionId: req.tenantId as string, userId: req.user!.sub });

export const permissionsRouter = Router();
permissionsRouter.use(authenticate, setTenant, requireTenant, auditLog, requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN));

permissionsRouter.get('/catalog', wrap(async (_req, res) => successResponse(res, svc.catalog())));
permissionsRouter.get('/roles', wrap(async (req, res) => successResponse(res, await svc.listRoles(req.tenantId as string))));
permissionsRouter.put(
  '/roles/built-in/:role',
  validate({ params: StaffRoleParamDto, body: PutRoleRightsDto }),
  wrap(async (req, res) => successResponse(res, await svc.putRoleRights(ctxOf(req), req.params.role, req.body.rights), 'Role updated')),
);
permissionsRouter.delete(
  '/roles/built-in/:role',
  validate({ params: StaffRoleParamDto }),
  wrap(async (req, res) => successResponse(res, await svc.resetRoleRights(ctxOf(req), req.params.role), 'Reset to system default')),
);
permissionsRouter.post(
  '/roles/custom',
  validate({ body: CreateCustomRoleDto }),
  wrap(async (req, res) => successResponse(res, await svc.createCustomRole(ctxOf(req), req.body), 'Role created', 201)),
);
permissionsRouter.put(
  '/roles/custom/:id',
  validate({ params: IdParamDto, body: UpdateCustomRoleDto }),
  wrap(async (req, res) => successResponse(res, await svc.updateCustomRole(ctxOf(req), req.params.id, req.body), 'Role updated')),
);
permissionsRouter.delete(
  '/roles/custom/:id',
  validate({ params: IdParamDto }),
  wrap(async (req, res) => successResponse(res, await svc.deleteCustomRole(ctxOf(req), req.params.id), 'Role deleted')),
);
permissionsRouter.get('/assignments', wrap(async (req, res) => successResponse(res, await svc.listAssignments(ctxOf(req)))));
permissionsRouter.get(
  '/users/:id/access',
  validate({ params: IdParamDto }),
  wrap(async (req, res) => successResponse(res, await svc.getUserAccess(ctxOf(req), req.params.id))),
);
permissionsRouter.put(
  '/users/:id/access',
  validate({ params: IdParamDto, body: PutUserAccessDto }),
  wrap(async (req, res) => successResponse(res, await svc.putUserAccess(ctxOf(req), req.params.id, req.body), 'Access updated')),
);

export const meRouter = Router();
meRouter.use(authenticate, setTenant, requireTenant);
meRouter.get(
  '/permissions',
  wrap(async (req, res) => successResponse(res, await svc.myPermissionsFor(req.user!.sub, req.tenantId as string, req.user!.role))),
);
