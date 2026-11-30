import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import * as svc from './hifz.service';

// =============================================================================
// Hifz (T15) controllers — thin: parse, call the service, respond.
// =============================================================================

type Handler = (req: Request, res: Response) => Promise<unknown>;

const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

const ctxOf = (req: Request): svc.HifzCtx => ({
  institutionId: req.tenantId as string, // requireTenant runs first
  userId: req.user!.sub,
  role: req.user!.role,
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as any;

export const quran = wrap(async (_req, res) => successResponse(res, svc.quranReference()));
export const getSettings = wrap(async (req, res) => successResponse(res, await svc.getSettings(ctxOf(req).institutionId)));
export const updateSettings = wrap(async (req, res) => successResponse(res, await svc.updateSettings(ctxOf(req), req.body), 'Settings saved'));

export const listHalaqas = wrap(async (req, res) => successResponse(res, await svc.listHalaqas(ctxOf(req), q(req))));
export const createHalaqa = wrap(async (req, res) => successResponse(res, await svc.createHalaqa(ctxOf(req), req.body), 'Halaqa created', 201));
export const updateHalaqa = wrap(async (req, res) => successResponse(res, await svc.updateHalaqa(ctxOf(req), req.params.id, req.body), 'Halaqa saved'));
export const deleteHalaqa = wrap(async (req, res) => successResponse(res, await svc.deleteHalaqa(ctxOf(req), req.params.id), 'Halaqa deleted'));

export const listHalaqaStudents = wrap(async (req, res) => successResponse(res, await svc.listHalaqaStudents(ctxOf(req), req.params.id)));
export const addStudents = wrap(async (req, res) => successResponse(res, await svc.addStudents(ctxOf(req), req.params.id, req.body), 'Students added', 201));
export const updateEnrollment = wrap(async (req, res) => successResponse(res, await svc.updateEnrollment(ctxOf(req), req.params.id, req.body), 'Enrollment saved'));
export const deleteEnrollment = wrap(async (req, res) => successResponse(res, await svc.deleteEnrollment(ctxOf(req), req.params.id), 'Student removed'));

export const getDaily = wrap(async (req, res) => successResponse(res, await svc.getDaily(ctxOf(req), q(req))));
export const saveDaily = wrap(async (req, res) => successResponse(res, await svc.saveDaily(ctxOf(req), req.body), 'Saved'));
export const deleteEntry = wrap(async (req, res) => {
  await svc.deleteEntry(ctxOf(req), req.params.id);
  res.status(204).end();
});

export const studentProgress = wrap(async (req, res) => successResponse(res, await svc.studentProgress(ctxOf(req), req.params.studentId)));
export const setPara = wrap(async (req, res) =>
  successResponse(res, await svc.setPara(ctxOf(req), req.params.studentId, Number(req.params.para), req.body), 'Para saved'),
);

export const monthlyReport = wrap(async (req, res) => successResponse(res, await svc.monthlyReport(ctxOf(req), q(req))));
export const monthlyCsv = wrap(async (req, res) => {
  const csv = await svc.monthlyCsv(ctxOf(req), q(req));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="hifz-${q(req).month}.csv"`);
  // BOM so Excel opens Bangla names correctly.
  res.send(`﻿${csv}`);
});

export const me = wrap(async (req, res) => successResponse(res, await svc.myProgress(ctxOf(req), q(req))));
