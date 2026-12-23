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
import * as svc from './classDiscussions.service';
import { CreateCommentDto, CreatePostDto, FeedQueryDto, HideCommentDto, IdParamDto, UpdatePostDto } from './classDiscussions.dto';

// =============================================================================
// Class discussions — /api/v1/class-discussions
// Every route: authenticate → setTenant → requireTenant →
// requireModule('class_discussions') → auditLog →
// requireRight('classDiscussions', <action>) → requireRole(...).
//   POSTERS (ADMIN, TEACHER): post, edit, pin, comments on/off, hide and
//           delete comments. Teachers only in classes they teach (service).
//   READERS (+ STUDENT, GUARDIAN): read their class feed, comment, delete
//           their own comments, report a comment.
// =============================================================================

export const classDiscussionsRouter = Router();
classDiscussionsRouter.use(authenticate, setTenant, requireTenant, requireModule('class_discussions'), auditLog);

const POSTERS = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER);
const READERS = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.TEACHER, UserRole.STUDENT, UserRole.GUARDIAN);
const R = (action: 'view' | 'create' | 'edit' | 'delete' | 'approve') => requireRight('classDiscussions', action);
const id = validate({ params: IdParamDto });

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};
const ctxOf = (req: Request): svc.CdCtx => ({ institutionId: req.tenantId as string, userId: req.user!.sub, role: req.user!.role });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as any;

classDiscussionsRouter.get('/classes', R('view'), READERS, wrap(async (req, res) => successResponse(res, await svc.listClasses(ctxOf(req)))));
classDiscussionsRouter.get('/posts', R('view'), READERS, validate({ query: FeedQueryDto }), wrap(async (req, res) => successResponse(res, await svc.listPosts(ctxOf(req), q(req)))));

// ── Posts (teachers of the class, admins) ──
classDiscussionsRouter.post('/posts', R('create'), POSTERS, validate({ body: CreatePostDto }), wrap(async (req, res) => successResponse(res, await svc.createPost(ctxOf(req), req.body), 'Posted', 201)));
classDiscussionsRouter.patch('/posts/:id', R('edit'), POSTERS, id, validate({ body: UpdatePostDto }), wrap(async (req, res) => successResponse(res, await svc.updatePost(ctxOf(req), req.params.id, req.body), 'Post saved')));
classDiscussionsRouter.delete('/posts/:id', R('delete'), POSTERS, id, wrap(async (req, res) => successResponse(res, await svc.deletePost(ctxOf(req), req.params.id), 'Post deleted')));

// ── Comments ──
classDiscussionsRouter.post('/posts/:id/comments', R('create'), READERS, id, validate({ body: CreateCommentDto }), wrap(async (req, res) => successResponse(res, await svc.addComment(ctxOf(req), req.params.id, req.body), 'Comment added', 201)));
classDiscussionsRouter.delete('/comments/:id', R('delete'), READERS, id, wrap(async (req, res) => successResponse(res, await svc.deleteComment(ctxOf(req), req.params.id), 'Comment deleted')));
classDiscussionsRouter.post('/comments/:id/report', R('view'), READERS, id, wrap(async (req, res) => successResponse(res, await svc.reportComment(ctxOf(req), req.params.id), 'Reported to the teacher')));
classDiscussionsRouter.post('/comments/:id/hide', R('approve'), POSTERS, id, validate({ body: HideCommentDto }), wrap(async (req, res) => successResponse(res, await svc.hideComment(ctxOf(req), req.params.id, req.body.hidden), req.body.hidden ? 'Comment hidden' : 'Comment shown')));

export default classDiscussionsRouter;
