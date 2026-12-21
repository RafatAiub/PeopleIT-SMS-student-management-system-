import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import * as svc from './coaching.service';
import { runCoachingReminders } from './coaching.reminders';

// =============================================================================
// Coaching mode controllers — thin: parse, call the service, respond.
// =============================================================================

type Handler = (req: Request, res: Response) => Promise<unknown>;

const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

const ctxOf = (req: Request): svc.CoachingCtx => ({
  institutionId: req.tenantId as string, // requireTenant runs first
  userId: req.user!.sub,
  role: req.user!.role,
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as any;

export const options = wrap(async (req, res) => successResponse(res, await svc.options(ctxOf(req))));
export const searchStudents = wrap(async (req, res) => successResponse(res, await svc.searchStudents(ctxOf(req), q(req).search)));

export const listBatches = wrap(async (req, res) => successResponse(res, await svc.listBatches(ctxOf(req), q(req))));
export const getBatch = wrap(async (req, res) => successResponse(res, await svc.getBatch(ctxOf(req), req.params.id)));
export const createBatch = wrap(async (req, res) => successResponse(res, await svc.createBatch(ctxOf(req), req.body), 'Batch created', 201));
export const updateBatch = wrap(async (req, res) => successResponse(res, await svc.updateBatch(ctxOf(req), req.params.id, req.body), 'Batch saved'));
export const deleteBatch = wrap(async (req, res) => successResponse(res, await svc.deleteBatch(ctxOf(req), req.params.id), 'Batch deleted'));

export const enrol = wrap(async (req, res) => successResponse(res, await svc.enrol(ctxOf(req), req.params.id, req.body), 'Student enrolled', 201));
export const drop = wrap(async (req, res) => successResponse(res, await svc.drop(ctxOf(req), req.params.id), 'Student removed from batch'));
export const generateInvoices = wrap(async (req, res) =>
  successResponse(res, await svc.generateInvoices(ctxOf(req), req.params.id), 'Invoices created', 201),
);
export const enrolFromEnquiry = wrap(async (req, res) =>
  successResponse(res, await svc.enrolFromEnquiry(ctxOf(req), req.params.id, req.body), 'Student enrolled', 201),
);

export const runReminders = wrap(async (req, res) =>
  successResponse(res, await runCoachingReminders(ctxOf(req).institutionId, { dryRun: Boolean(req.body?.dryRun) })),
);

export const tutorPay = wrap(async (req, res) => successResponse(res, await svc.tutorPay(ctxOf(req), q(req))));
export const tutorPayCsv = wrap(async (req, res) => {
  const csv = await svc.tutorPayCsv(ctxOf(req), q(req));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="tutor-pay-${q(req).month}.csv"`);
  // BOM so Excel opens Bangla names correctly.
  res.send(`﻿${csv}`);
});
