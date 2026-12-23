import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import { mapSchemaError } from '../../utils/schemaMissing';
import { requestIp } from '../../utils/clientIp';
import * as service from './dataExport.service';
import type { ListExportsQuery } from './dataExport.dto';

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(mapSchemaError(error));
  }
};

export const list = wrap(async (req, res) => {
  const q = req.query as unknown as ListExportsQuery;
  successResponse(res, await service.listJobs(req.tenantId!, q.page, q.pageSize));
});

export const request = wrap(async (req, res) => {
  successResponse(res, await service.requestExport(req.tenantId!, req.user!.sub), 'Export requested. It will be ready in a few minutes', 202);
});

export const get = wrap(async (req, res) => {
  successResponse(res, await service.getJob(req.tenantId!, req.params.id));
});

export const download = wrap(async (req, res) => {
  // sec-fixes-2: req.ip (honours TRUST_PROXY), never raw X-Forwarded-For.
  const ip = requestIp(req);
  const { file, downloadName } = await service.openDownload(req.tenantId!, req.params.id, req.user!.sub, {
    ip: ip ?? undefined,
    userAgent: req.headers['user-agent'],
  });
  res.setHeader('Cache-Control', 'no-store');
  await new Promise<void>((resolve, reject) => {
    res.download(file, downloadName, (err) => (err && !res.headersSent ? reject(err) : resolve()));
  });
});
