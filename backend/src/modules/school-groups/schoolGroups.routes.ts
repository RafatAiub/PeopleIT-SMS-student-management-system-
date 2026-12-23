import { Router, type Request, type Response, type NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { ForbiddenError } from '../../utils/AppError';
import { successResponse } from '../../utils/response';
import * as svc from './schoolGroups.service';
import {
  AddMemberDto,
  AddSchoolDto,
  CreateGroupDto,
  DashboardQueryDto,
  GroupIdParamDto,
  GroupMemberParamDto,
  GroupSchoolParamDto,
  UpdateGroupDto,
} from './schoolGroups.dto';
import type { SchoolAction } from './schoolGroups.logic';

// =============================================================================
// School groups — /api/v1/school-groups
//
//   Super admin (platform): group CRUD, invite/remove schools, add/remove
//     members.                       authenticate → requireRole(SUPER_ADMIN)
//   School admin (own school only): see invitations, accept / decline /
//     leave.                         authenticate → setTenant → requireTenant
//                                    → requireRole(ADMIN) (+ no support
//                                    session for the consent actions)
//   Members: my groups, group dashboard (numbers only).
//                                    authenticate → assertGroupMember (service)
//
// No module switch and no T6 permission key: sharing is opt-in per school
// (a school that never accepts shares nothing), the school-side consent is
// reserved for the school's ADMIN, and the dashboard is gated by membership.
// Member routes skip setTenant on purpose: the viewer's own branch scope
// must not apply to other schools' numbers.
// =============================================================================

export const schoolGroupsRouter = Router();
schoolGroupsRouter.use(authenticate);

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};
const viewer = (req: Request): svc.GroupViewer => ({ userId: req.user!.sub, role: req.user!.role });

const SUPER = requireRole(UserRole.SUPER_ADMIN);
const SCHOOL_ADMIN = [setTenant, requireTenant, requireRole(UserRole.ADMIN)];
/** Consent must come from the school itself, not from a super admin signed in as it. */
const noSupportSession = (req: Request, _res: Response, next: NextFunction) =>
  next(req.user?.originalSuperAdminId ? new ForbiddenError('Only the school itself can answer a group invitation') : undefined);
const gid = validate({ params: GroupIdParamDto });

// ── School side (fixed paths first) ──
schoolGroupsRouter.get('/invitations', ...SCHOOL_ADMIN, wrap(async (req, res) => successResponse(res, await svc.listInvitations(req.tenantId as string))));
for (const action of ['accept', 'decline', 'leave'] as SchoolAction[]) {
  schoolGroupsRouter.post(
    `/:id/${action}`,
    ...SCHOOL_ADMIN,
    noSupportSession,
    auditLog,
    gid,
    wrap(async (req, res) => successResponse(res, await svc.respond(req.tenantId as string, req.user!.sub, req.params.id, action))),
  );
}

// ── Members ──
schoolGroupsRouter.get('/mine', wrap(async (req, res) => successResponse(res, await svc.listMine(viewer(req)))));
schoolGroupsRouter.get(
  '/:id/dashboard',
  gid,
  validate({ query: DashboardQueryDto }),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  wrap(async (req, res) => successResponse(res, await svc.getDashboard(viewer(req), req.params.id, req.query as any))),
);

// ── Super admin ──
schoolGroupsRouter.get('/', SUPER, wrap(async (_req, res) => successResponse(res, await svc.listGroups())));
schoolGroupsRouter.post('/', SUPER, validate({ body: CreateGroupDto }), wrap(async (req, res) => successResponse(res, await svc.createGroup(req.user!.sub, req.body.name), 'Group created', 201)));
schoolGroupsRouter.get('/:id', SUPER, gid, wrap(async (req, res) => successResponse(res, await svc.getGroup(req.params.id))));
schoolGroupsRouter.patch('/:id', SUPER, gid, validate({ body: UpdateGroupDto }), wrap(async (req, res) => successResponse(res, await svc.renameGroup(req.params.id, req.body.name), 'Group saved')));
schoolGroupsRouter.delete('/:id', SUPER, gid, wrap(async (req, res) => successResponse(res, await svc.deleteGroup(req.params.id), 'Group deleted')));
schoolGroupsRouter.post('/:id/schools', SUPER, gid, validate({ body: AddSchoolDto }), wrap(async (req, res) => successResponse(res, await svc.inviteSchool(req.params.id, req.body.institutionId), 'School invited', 201)));
schoolGroupsRouter.delete('/:id/schools/:institutionId', SUPER, validate({ params: GroupSchoolParamDto }), wrap(async (req, res) => successResponse(res, await svc.removeSchool(req.params.id, req.params.institutionId), 'School removed')));
schoolGroupsRouter.post('/:id/members', SUPER, gid, validate({ body: AddMemberDto }), wrap(async (req, res) => successResponse(res, await svc.addMember(req.params.id, req.body.email), 'Member added', 201)));
schoolGroupsRouter.delete('/:id/members/:userId', SUPER, validate({ params: GroupMemberParamDto }), wrap(async (req, res) => successResponse(res, await svc.removeMember(req.params.id, req.params.userId), 'Member removed')));

export default schoolGroupsRouter;
