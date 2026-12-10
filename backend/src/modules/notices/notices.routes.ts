import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware'; // P6 (B8)
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights, type TaggedHandler } from '../../middleware/permission.middleware';
import { prisma } from '../../config/prisma';
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { UserRole } from '@prisma/client';
import {
  CreateNoticeDto,
  UpdateNoticeDto,
  NoticeQueryDto,
  NoticeIdParamDto,
} from './notices.dto';
import * as noticesController from './notices.controller';

const router = Router();

// B003: the author of a notice may edit/delete it without the notices
// edit/delete right; everyone else needs that right. Marked here, before the
// grid check, so both the grid gate and the role gate below can honour it.
declare global {
  namespace Express {
    interface Request {
      noticeAuthor?: boolean;
    }
  }
}

const NOTICE_ID_PATH = /^\/[^/]+$/;
const gridGate = rights('notices');
const noticeGate: TaggedHandler = (req: Request, res: Response, next: NextFunction) => {
  const m = req.method.toUpperCase();
  if ((m === 'PUT' || m === 'DELETE') && NOTICE_ID_PATH.test(req.path) && req.user && req.tenantId) {
    const id = req.path.slice(1);
    prisma.notice
      .findFirst({ where: { id, institutionId: req.tenantId, createdById: req.user.sub }, select: { id: true } })
      .then((own) => {
        if (own) {
          req.noticeAuthor = true;
          return next();
        }
        return gridGate(req, res, next);
      }, next);
    return;
  }
  return gridGate(req, res, next);
};
noticeGate.__rights = gridGate.__rights;

/** Role gate that also lets a notice's own author through. Tagged for the T6 walker. */
function authorOr(gate: RequestHandler & { __roles?: UserRole[] }): RequestHandler {
  const fn = (req: Request, res: Response, next: NextFunction) => (req.noticeAuthor ? next() : gate(req, res, next));
  return Object.assign(fn, { __roles: gate.__roles });
}

// Apply auth + tenant to all notice routes
router.use(authenticate, setTenant, requireTenant, auditLog, noticeGate);

const WRITE_ROLES = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER);
// B003: editing or deleting someone else's notice is a manager's job.
const MANAGE_ROLES = authorOr(requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN));

// Reads intentionally open to all authenticated roles in the tenant — everyone
// reads notices, per the README Role Permission Matrix.
router.post('/', WRITE_ROLES, validate({ body: CreateNoticeDto }), noticesController.createNotice);
router.get('/', validate({ query: NoticeQueryDto }), noticesController.listNotices);
router.get('/:id', validate({ params: NoticeIdParamDto }), noticesController.getNotice);
router.put('/:id', MANAGE_ROLES, validate({ params: NoticeIdParamDto, body: UpdateNoticeDto }), noticesController.updateNotice);
router.delete('/:id', MANAGE_ROLES, validate({ params: NoticeIdParamDto }), noticesController.deleteNotice);

export default router;
