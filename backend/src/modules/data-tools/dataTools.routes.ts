import { Router, type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { validate } from '../../middleware/validate.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { requireRight } from '../../middleware/permission.middleware';
import { requireModule } from '../../middleware/requireModule.middleware';
import { checkLimit } from '../saas/entitlements.middleware';
import { successResponse } from '../../utils/response';
import { actorOf } from '../custom-fields/properties.service';
import { DATA_TOOLS } from './dataTools.fields';
import * as service from './dataTools.service';
import {
  BulkDeleteDto,
  BulkUpdateDto,
  CreateViewDto,
  ImportDto,
  SuggestMappingDto,
  UpdateViewDto,
  ViewIdParamDto,
  ViewsQueryDto,
} from './dataTools.dto';

// =============================================================================
// Track G data tools — mounted at /api/v1/data-tools (module `data_tools`).
//
// GET    /views?entity=            own + shared views of a list
// POST   /views                    create (isShared: admins / list editors)
// PUT    /views/:id                owner or ADMIN
// DELETE /views/:id                owner or ADMIN
// GET    /:ENTITY/fields           filterable / bulk-editable / importable fields
// POST   /:ENTITY/bulk-update      { ids, field, value }    list's edit right + roles
// POST   /:ENTITY/bulk-delete      { ids }                  list's delete right + roles (to the trash)
// POST   /STUDENT/import           { rows, mapping, dryRun } students.create + ADMIN
// POST   /STUDENT/import/suggest   { headers } → suggested mapping
//
// Per list, the right and roles are the same as the list's own single-record
// routes (dataTools.fields.ts), so a bulk action never opens more than the
// record page does. Filters themselves are applied by each list's own GET
// (?filters=&sortBy=&sortDir=), see buildListQuery().
// =============================================================================

type Handler = (req: Request) => Promise<unknown>;
const handle =
  (fn: Handler, status = 200): RequestHandler =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      successResponse(res, await fn(req), 'OK', status);
    } catch (error) {
      next(error);
    }
  };

export const dataToolsRouter = Router();
dataToolsRouter.use(authenticate, setTenant, requireTenant, requireModule('data_tools'), auditLog);

dataToolsRouter.get(
  '/views',
  validate({ query: ViewsQueryDto }),
  handle(async (req) => service.listViews(req.tenantId!, String(req.query.entity), await actorOf(req))),
);
dataToolsRouter.post(
  '/views',
  validate({ body: CreateViewDto }),
  handle(async (req) => service.createView(req.tenantId!, req.body, await actorOf(req)), 201),
);
dataToolsRouter.put(
  '/views/:id',
  validate({ params: ViewIdParamDto, body: UpdateViewDto }),
  handle(async (req) => service.updateView(req.tenantId!, req.params.id, req.body, await actorOf(req))),
);
dataToolsRouter.delete(
  '/views/:id',
  validate({ params: ViewIdParamDto }),
  handle(async (req) => service.deleteView(req.tenantId!, req.params.id, await actorOf(req))),
);

for (const tools of DATA_TOOLS) {
  const base = `/${tools.entity}`;
  dataToolsRouter.get(
    `${base}/fields`,
    requireRight(tools.feature, 'view'),
    requireRole(...tools.readRoles),
    handle(async (req) => service.describeFields(req.tenantId!, tools.entity, await actorOf(req))),
  );
  dataToolsRouter.post(
    `${base}/bulk-update`,
    requireRight(tools.feature, 'edit'),
    requireRole(...tools.editRoles),
    validate({ body: BulkUpdateDto }),
    handle(async (req) => service.bulkUpdate(tools.entity, req.tenantId!, req.body, await actorOf(req))),
  );
  dataToolsRouter.post(
    `${base}/bulk-delete`,
    requireRight(tools.feature, 'delete'),
    requireRole(...tools.deleteRoles),
    validate({ body: BulkDeleteDto }),
    handle(async (req) => service.bulkDelete(tools.entity, req.tenantId!, req.body.ids, await actorOf(req))),
  );
  if (tools.importRoles && tools.entity === 'STUDENT') {
    dataToolsRouter.post(
      `${base}/import/suggest`,
      requireRight(tools.feature, 'create'),
      requireRole(...tools.importRoles),
      validate({ body: SuggestMappingDto }),
      handle(async (req) => service.suggestMapping(req.tenantId!, req.body.headers, await actorOf(req))),
    );
    dataToolsRouter.post(
      `${base}/import`,
      requireRight(tools.feature, 'create'),
      requireRole(...tools.importRoles),
      validate({ body: ImportDto }),
      // Plan limit on active students (no plan / no limit ⇒ no-op); a dry run adds nobody.
      checkLimit('students', (req) => (req.body?.dryRun === false && Array.isArray(req.body?.rows) ? req.body.rows.length : 0)),
      handle(async (req) => service.importStudents(req.tenantId!, req.body, await actorOf(req))),
    );
  }
}

export default dataToolsRouter;
