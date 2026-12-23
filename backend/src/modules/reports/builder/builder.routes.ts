import { Router, type NextFunction, type Request, type Response } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../../middleware/auth.middleware';
import { setTenant } from '../../../middleware/tenant.middleware';
import { requireTenant } from '../../../middleware/requireTenant.middleware';
import { requireModule } from '../../../middleware/requireModule.middleware';
import { requireRole } from '../../../middleware/rbac.middleware';
import { requireRight } from '../../../middleware/permission.middleware';
import { validate } from '../../../middleware/validate.middleware';
import { auditLog } from '../../../middleware/audit.middleware';
import { ValidationError } from '../../../utils/AppError';
import { successResponse } from '../../../utils/response';
import { getAccess } from '../../permissions/permissions.access';
import { CreateScheduleDto, IdParamDto } from '../analytics.dto';
import type { Requester } from '../analytics.scope';
import * as schedules from '../schedules.service';
import { findVisibleView } from '../savedViews.service';
import { customKeysFor, permittedRecipients, viewerOf } from './builder.access';
import type { Viewer } from './builder.logic';
import * as svc from './builder.service';
import { BuilderConfigDto, ExportQueryDto, SavedReportCreateDto, SavedReportUpdateDto, SourceQueryDto } from './builder.dto';
import { isSourceKey, sourceOfCustomKey } from './sources';

// =============================================================================
// Report builder — /api/v1/reports/builder (mounted by reports.routes.ts
// BEFORE the reports router's own rights('reports') gate).
// Every route: authenticate → setTenant → requireTenant →
// requireModule('report_builder') → auditLog → requireRight('reportBuilder',
// <action>) → requireRole(ADMIN, ACCOUNTANT). Teachers and other staff get in
// only when an admin ticks the boxes (T6 elevation). On top, each source needs
// its own view right (validateConfig → 403) and columns may need more.
// =============================================================================

export const builderRouter = Router();
builderRouter.use(authenticate, setTenant, requireTenant, requireModule('report_builder'), auditLog);

const BUILDERS = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT);
const R = (action: 'view' | 'create' | 'export' | 'approve') => requireRight('reportBuilder', action);

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};
const inst = (req: Request) => req.tenantId as string;
const requester = (req: Request): Requester => ({ sub: req.user!.sub, role: req.user!.role });
async function viewer(req: Request): Promise<Viewer> {
  const access = req.access ?? (await getAccess(req.user!.sub, inst(req), req.user!.role));
  return viewerOf(access);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as any;

builderRouter.get('/sources', R('view'), BUILDERS, wrap(async (req, res) => successResponse(res, await svc.listSources(inst(req), await viewer(req)))));

// The body is shape-checked here and whitelist-checked in validateConfig (422/403, no query run).
builderRouter.post('/preview', R('view'), BUILDERS, validate({ body: BuilderConfigDto }), wrap(async (req, res) => successResponse(res, await svc.preview(inst(req), await viewer(req), req.body))));

builderRouter.post(
  '/export',
  R('export'),
  BUILDERS,
  validate({ query: ExportQueryDto, body: BuilderConfigDto }),
  wrap(async (req, res) => {
    const file = await svc.exportReport(inst(req), await viewer(req), req.body, q(req).format, q(req).lang);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('X-Report-Truncated', file.truncated ? '1' : '0');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Report-Truncated');
    res.status(200).send(file.body);
  }),
);

// ── Saved custom reports ──
builderRouter.get('/saved', R('view'), BUILDERS, wrap(async (req, res) => successResponse(res, await svc.listSaved(inst(req), requester(req), isSourceKey(q(req).source) ? q(req).source : undefined))));
builderRouter.post('/saved', R('create'), BUILDERS, validate({ body: SavedReportCreateDto }), wrap(async (req, res) => successResponse(res, await svc.createSaved(inst(req), requester(req), await viewer(req), req.body), 'Report saved', 201)));
builderRouter.put('/saved/:id', R('create'), BUILDERS, validate({ params: IdParamDto, body: SavedReportUpdateDto }), wrap(async (req, res) => successResponse(res, await svc.updateSaved(inst(req), requester(req), await viewer(req), req.params.id, req.body), 'Report saved')));
builderRouter.delete('/saved/:id', R('create'), BUILDERS, validate({ params: IdParamDto }), wrap(async (req, res) => successResponse(res, await svc.deleteSaved(inst(req), requester(req), req.params.id), 'Report deleted')));

// ── Scheduled emails (spec decision 8: staff holding the source's view right only) ──
builderRouter.get(
  '/recipients',
  R('approve'),
  BUILDERS,
  validate({ query: SourceQueryDto }),
  wrap(async (req, res) => {
    const source = q(req).source;
    if (!isSourceKey(source)) throw new ValidationError('Unknown report source');
    successResponse(res, await permittedRecipients(inst(req), source));
  }),
);
builderRouter.post(
  '/schedules',
  R('approve'),
  BUILDERS,
  validate({ body: CreateScheduleDto }),
  wrap(async (req, res) => {
    const view = await findVisibleView(inst(req), requester(req), req.body.savedViewId, await customKeysFor(inst(req), requester(req)));
    if (!sourceOfCustomKey(view.reportKey)) throw new ValidationError('Choose a saved custom report');
    successResponse(res, await schedules.createSchedule(inst(req), requester(req), req.body), 'Schedule created', 201);
  }),
);

export default builderRouter;
