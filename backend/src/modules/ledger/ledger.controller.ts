import { Request, Response, NextFunction } from 'express';
import { paginatedResponse, successResponse } from '../../utils/response';
import * as svc from './ledger.service';
import { exportReport } from './ledger.export';
import type { ReportKey } from './ledger.dto';

// T8 ledger controllers — thin: parse, call the service, respond.

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

const ctxOf = (req: Request): svc.LedgerCtx => ({ institutionId: req.tenantId as string, userId: req.user!.sub, role: req.user!.role });
const q = (req: Request) => req.query as any;

export const summary = wrap(async (req, res) => successResponse(res, await svc.summary(ctxOf(req))));
export const options = wrap(async (req, res) => successResponse(res, await svc.filterOptions(ctxOf(req))));

export const getSettings = wrap(async (req, res) => successResponse(res, await svc.getSettings(req.tenantId as string)));
export const updateSettings = wrap(async (req, res) => successResponse(res, await svc.updateSettings(ctxOf(req), req.body), 'Ledger settings saved'));

export const listAccounts = wrap(async (req, res) => successResponse(res, await svc.listAccounts(ctxOf(req))));
export const createAccount = wrap(async (req, res) => successResponse(res, await svc.createAccount(ctxOf(req), req.body), 'Account added', 201));
export const updateAccount = wrap(async (req, res) => successResponse(res, await svc.updateAccount(ctxOf(req), req.params.id, req.body), 'Account saved'));
export const deleteAccount = wrap(async (req, res) => successResponse(res, await svc.deleteAccount(ctxOf(req), req.params.id), 'Account deleted'));

export const listCategories = wrap(async (req, res) => successResponse(res, await svc.listCategories(ctxOf(req))));
export const createCategory = wrap(async (req, res) => successResponse(res, await svc.createCategory(ctxOf(req), req.body), 'Category added', 201));
export const updateCategory = wrap(async (req, res) => successResponse(res, await svc.updateCategory(ctxOf(req), req.params.id, req.body), 'Category saved'));
export const deleteCategory = wrap(async (req, res) => successResponse(res, await svc.deleteCategory(ctxOf(req), req.params.id), 'Category deleted'));

export const listEntries = wrap(async (req, res) => {
  const r = await svc.listEntries(ctxOf(req), q(req));
  paginatedResponse(res, r.items, r.total, Number(q(req).page ?? 1), Number(q(req).pageSize ?? 25), 'Success', { sum: r.sum });
});
export const createEntry = wrap(async (req, res) => {
  const e = await svc.createEntry(ctxOf(req), req.body);
  successResponse(res, e, e.status === 'PENDING' ? 'Saved — waiting for admin approval' : 'Entry saved', 201);
});
export const updateEntry = wrap(async (req, res) => successResponse(res, await svc.updateEntry(ctxOf(req), req.params.id, req.body), 'Entry saved'));
export const deleteEntry = wrap(async (req, res) => successResponse(res, await svc.deleteEntry(ctxOf(req), req.params.id), 'Entry deleted'));
export const restoreEntry = wrap(async (req, res) => successResponse(res, await svc.restoreEntry(ctxOf(req), req.params.id), 'Entry restored'));
export const approveEntry = wrap(async (req, res) => successResponse(res, await svc.approveEntry(ctxOf(req), req.params.id), 'Entry approved'));
export const rejectEntry = wrap(async (req, res) => successResponse(res, await svc.rejectEntry(ctxOf(req), req.params.id, req.body.reason), 'Entry rejected'));

export const report = wrap(async (req, res) => {
  const key = req.params.key as ReportKey;
  const { format = 'json', ...params } = q(req);
  const ctx = ctxOf(req);
  if (format !== 'json') {
    const out = await exportReport(ctx, key, params, format);
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${out.fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(out.buf);
    return;
  }
  if (key === 'day-book') {
    const { allItems: _all, ...r } = await svc.dayBook(ctx, params);
    void _all;
    return successResponse(res, r);
  }
  if (key === 'cash-book') return successResponse(res, await svc.cashBookReport(ctx, params));
  if (key === 'account-statement') return successResponse(res, await svc.accountStatementReport(ctx, params));
  return successResponse(res, await svc.incomeExpenseReport(ctx, params));
});
