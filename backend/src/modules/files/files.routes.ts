import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { validate } from '../../middleware/validate.middleware';
import { successResponse } from '../../utils/response';
import { NotFoundError } from '../../utils/AppError';
import { env } from '../../config/env';
import { getStorage } from './storage';
import { contentDisposition } from './storage/s3.provider';
import { ListFilesSchema, UpdateFileSchema, UploadUrlSchema } from './files.dto';
import * as service from './files.service';

// =============================================================================
// T16 /api/v1/files — see docs/features/T16-file-storage.md.
//   filesPublicRouter: GET /:id/open (anonymous for PUBLIC files) and the
//                      signed GET /:id/raw links of the local provider.
//   filesRouter:       everything else (authenticate + setTenant + requireTenant).
// =============================================================================

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

const actorOf = (req: Request) => service.actorFor(req.user!, req.tenantId!);

/** Signed-in callers get req.user/req.tenantId; anonymous callers pass through. */
function optionalAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.headers.authorization) return next();
  authenticate(req, res, (err?: unknown) => {
    if (err) return next(err);
    setTenant(req, res, next).catch(next);
  });
}

/** Streams an object with safe headers (local provider, or S3 without a public URL). */
async function streamFile(res: Response, file: { key: string; contentType: string; originalName: string; visibility: string }, disposition: 'inline' | 'attachment') {
  const obj = await getStorage().getStream(file.key).catch(() => {
    throw new NotFoundError('File not found');
  });
  res.status(200);
  res.setHeader('Content-Type', file.contentType);
  if (obj.size) res.setHeader('Content-Length', String(obj.size));
  res.setHeader('Content-Disposition', contentDisposition(disposition, file.originalName));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', file.visibility === 'PUBLIC' ? 'public, max-age=86400' : 'private, max-age=300');
  // PDFs keep the browser viewer; everything else is inert even if opened directly.
  if (file.contentType !== 'application/pdf') {
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; sandbox");
  } else {
    // The documents panel previews PDFs in an iframe on the app's origin.
    res.removeHeader('X-Frame-Options');
    res.setHeader('Content-Security-Policy', `frame-ancestors ${frameAncestors()}`);
  }
  await new Promise<void>((resolve, reject) => {
    obj.stream.on('error', reject);
    res.on('close', resolve);
    obj.stream.pipe(res);
  });
}

function frameAncestors(): string {
  const extra = (env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()).filter((o) => /^https?:\/\/[^\s;]+$/.test(o));
  return ["'self'", env.FRONTEND_URL, ...extra].join(' ');
}

const wantsJson = (req: Request) => req.query.json === '1' || /application\/json/i.test(String(req.headers.accept || ''));

export const filesPublicRouter = Router();

filesPublicRouter.get(
  '/:id/open',
  optionalAuth,
  wrap(async (req, res) => {
    const auth = req.user && req.tenantId ? { user: req.user, institutionId: req.tenantId } : null;
    const file = await service.findOpenable(String(req.params.id), auth);
    const plan = await service.planOpen(file, { download: req.query.download === '1', wantJson: wantsJson(req) });
    if (wantsJson(req)) {
      if (plan.kind !== 'redirect') throw new NotFoundError('File not found');
      return successResponse(res, { url: plan.url, expiresAt: plan.expiresAt });
    }
    if (plan.kind === 'redirect') {
      res.setHeader('Cache-Control', 'private, no-store');
      return res.redirect(302, plan.url);
    }
    return streamFile(res, plan.file, plan.disposition);
  }),
);

filesPublicRouter.get(
  '/:id/raw',
  wrap(async (req, res) => {
    const { file, disposition } = await service.findByRawToken(
      String(req.params.id),
      Number(req.query.exp),
      String(req.query.d || 'i'),
      String(req.query.sig || ''),
    );
    return streamFile(res, file, disposition);
  }),
);

export const filesRouter = Router();
filesRouter.use(authenticate, setTenant, requireTenant);

filesRouter.post(
  '/upload-url',
  validate({ body: UploadUrlSchema }),
  wrap(async (req, res) => successResponse(res, await service.createUploadUrl(req.tenantId!, await actorOf(req), req.body), 'Upload ready', 201)),
);

filesRouter.get('/usage', wrap(async (req, res) => successResponse(res, await service.getUsage(req.tenantId!))));

filesRouter.get(
  '/',
  validate({ query: ListFilesSchema }),
  wrap(async (req, res) => {
    const out = await service.listFiles(req.tenantId!, await actorOf(req), req.query as unknown as ReturnType<typeof ListFilesSchema.parse>);
    return res.status(200).json({ success: true, message: 'Success', data: out.items, meta: out.meta });
  }),
);

filesRouter.put(
  '/:id/content',
  wrap(async (req, res) => {
    const len = req.headers['content-length'] ? Number(req.headers['content-length']) : undefined;
    try {
      await service.receiveContent(req.tenantId!, await actorOf(req), String(req.params.id), req, len);
    } catch (err) {
      // Stop reading a body we refused, then answer.
      req.unpipe();
      req.resume();
      throw err;
    }
    res.status(204).end();
  }),
);

filesRouter.post(
  '/:id/complete',
  wrap(async (req, res) => successResponse(res, await service.completeUpload(req.tenantId!, await actorOf(req), String(req.params.id)), 'Uploaded')),
);

filesRouter.get('/:id', wrap(async (req, res) => successResponse(res, await service.getFile(req.tenantId!, await actorOf(req), String(req.params.id)))));

filesRouter.patch(
  '/:id',
  auditLog,
  validate({ body: UpdateFileSchema }),
  wrap(async (req, res) => successResponse(res, await service.updateFile(req.tenantId!, await actorOf(req), String(req.params.id), req.body), 'Saved')),
);

filesRouter.delete(
  '/:id',
  auditLog,
  wrap(async (req, res) => {
    await service.deleteFile(req.tenantId!, await actorOf(req), String(req.params.id));
    res.status(204).end();
  }),
);

filesRouter.post(
  '/:id/restore',
  auditLog,
  wrap(async (req, res) => successResponse(res, await service.restoreFile(req.tenantId!, await actorOf(req), String(req.params.id)), 'Restored')),
);
