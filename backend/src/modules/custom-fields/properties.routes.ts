import { Router, type Request, type Response, type NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { requireRight } from '../../middleware/permission.middleware';
import { successResponse } from '../../utils/response';
import { ValidationError } from '../../utils/AppError';
import {
  ActivityQueryDto,
  CreatePropertyDto,
  EntityBodyDto,
  EntityQueryDto,
  GroupDto,
  IdParamDto,
  ListPropertiesQueryDto,
  PatchValuesDto,
  RecordParamDto,
  ReorderGroupsDto,
  ReorderPropertiesDto,
  UpdateGroupDto,
  UpdatePropertyDto,
} from './properties.dto';
import * as service from './properties.service';

// =============================================================================
// T17 property engine — mounted at /api/v1/properties
//
//   Definitions and groups (Settings → Properties): T6 feature `properties`
//   (ADMIN by default; a role ticked for it is let in by elevation).
//   Reading definitions (to render forms): every staff role.
//   Values and activity of a record: the object's own rights (see
//   properties.entities.ts) plus each property's view/edit roles.
// =============================================================================

const STAFF = requireRole(
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.TEACHER,
  UserRole.ACCOUNTANT,
  UserRole.LIBRARIAN,
  UserRole.TRANSPORT_OFFICER,
  UserRole.MANAGEMENT,
);
const ADMINS = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN);
const manage = (action: 'create' | 'edit' | 'delete') => [requireRight('properties', action), ADMINS];

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

function tenant(req: Request): string {
  if (!req.tenantId) throw new ValidationError('Select an institution first');
  return req.tenantId;
}

export const propertiesRouter = Router();
const r = propertiesRouter;
r.use(authenticate, setTenant, auditLog);

r.get(
  '/objects',
  STAFF,
  wrap(async (_req, res) => successResponse(res, service.listObjects())),
);

// ── definitions ──
// Usage counts per property key (Settings → Properties); the `properties.view` right.
r.get(
  '/usage',
  requireRight('properties', 'view'),
  ADMINS,
  validate({ query: EntityQueryDto }),
  wrap(async (req, res) =>
    successResponse(res, await service.usageCounts(tenant(req), service.adapterOrThrow(String(req.query.entity)))),
  ),
);
r.get(
  '/definitions',
  STAFF,
  validate({ query: ListPropertiesQueryDto }),
  wrap(async (req, res) =>
    successResponse(res, await service.listDefinitions(tenant(req), req.query as never, await service.actorOf(req))),
  ),
);
r.post(
  '/definitions',
  ...manage('create'),
  validate({ body: CreatePropertyDto }),
  wrap(async (req, res) =>
    successResponse(res, await service.createDefinition(tenant(req), req.body, await service.actorOf(req)), 'Property created', 201),
  ),
);
r.put(
  '/definitions/reorder',
  ...manage('edit'),
  validate({ body: ReorderPropertiesDto }),
  wrap(async (req, res) =>
    successResponse(res, await service.reorderDefinitions(tenant(req), req.body.entity, req.body.ids, req.body.groupId), 'Order saved'),
  ),
);
r.put(
  '/definitions/:id',
  ...manage('edit'),
  validate({ params: IdParamDto, body: UpdatePropertyDto }),
  wrap(async (req, res) =>
    successResponse(res, await service.updateDefinition(tenant(req), req.params.id, req.body, await service.actorOf(req)), 'Property updated'),
  ),
);
r.post(
  '/definitions/:id/archive',
  ...manage('edit'),
  validate({ params: IdParamDto }),
  wrap(async (req, res) =>
    successResponse(res, await service.archiveDefinition(tenant(req), req.params.id, await service.actorOf(req)), 'Property archived'),
  ),
);
r.post(
  '/definitions/:id/restore',
  ...manage('edit'),
  validate({ params: IdParamDto }),
  wrap(async (req, res) =>
    successResponse(res, await service.restoreDefinition(tenant(req), req.params.id, await service.actorOf(req)), 'Property restored'),
  ),
);
r.delete(
  '/definitions/:id',
  ...manage('delete'),
  validate({ params: IdParamDto }),
  wrap(async (req, res) => successResponse(res, await service.deleteDefinition(tenant(req), req.params.id), 'Property deleted')),
);

// ── groups ──
r.get(
  '/groups',
  STAFF,
  validate({ query: EntityQueryDto }),
  wrap(async (req, res) => successResponse(res, await service.listGroups(tenant(req), String(req.query.entity)))),
);
r.post(
  '/groups/defaults',
  ...manage('create'),
  validate({ body: EntityBodyDto }),
  wrap(async (req, res) => successResponse(res, await service.ensureDefaultGroups(tenant(req), req.body.entity))),
);
r.put(
  '/groups/reorder',
  ...manage('edit'),
  validate({ body: ReorderGroupsDto }),
  wrap(async (req, res) => successResponse(res, await service.reorderGroups(tenant(req), req.body.entity, req.body.ids), 'Order saved')),
);
r.post(
  '/groups',
  ...manage('create'),
  validate({ body: GroupDto }),
  wrap(async (req, res) => successResponse(res, await service.createGroup(tenant(req), req.body), 'Group created', 201)),
);
r.put(
  '/groups/:id',
  ...manage('edit'),
  validate({ params: IdParamDto, body: UpdateGroupDto }),
  wrap(async (req, res) => successResponse(res, await service.updateGroup(tenant(req), req.params.id, req.body), 'Group updated')),
);
r.delete(
  '/groups/:id',
  ...manage('delete'),
  validate({ params: IdParamDto }),
  wrap(async (req, res) => {
    await service.deleteGroup(tenant(req), req.params.id);
    successResponse(res, null, 'Group deleted');
  }),
);

// ── record values and activity ──
r.get(
  '/:entity/:id/values',
  STAFF,
  validate({ params: RecordParamDto }),
  wrap(async (req, res) =>
    successResponse(res, await service.getRecordValues(tenant(req), req.params.entity, req.params.id, await service.actorOf(req))),
  ),
);
r.patch(
  '/:entity/:id/values',
  STAFF,
  validate({ params: RecordParamDto, body: PatchValuesDto }),
  wrap(async (req, res) =>
    successResponse(
      res,
      await service.patchRecordValues(tenant(req), req.params.entity, req.params.id, req.body.values, await service.actorOf(req)),
      'Saved',
    ),
  ),
);
r.get(
  '/:entity/:id/activity',
  STAFF,
  validate({ params: RecordParamDto, query: ActivityQueryDto }),
  wrap(async (req, res) =>
    successResponse(
      res,
      await service.listActivity(tenant(req), req.params.entity, req.params.id, await service.actorOf(req), req.query as never),
    ),
  ),
);

export default propertiesRouter;
