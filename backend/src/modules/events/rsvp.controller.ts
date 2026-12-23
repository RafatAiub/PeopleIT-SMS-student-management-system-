import { Request, Response, NextFunction } from 'express';
import * as rsvpService from './rsvp.service';
import { successResponse } from '../../utils/response';

type Handler = (req: Request, res: Response) => Promise<void>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

const ctxOf = (req: Request): rsvpService.RsvpCtx => ({
  institutionId: req.tenantId!,
  userId: req.user!.sub,
  role: req.user!.role,
});

export const setRsvp = wrap(async (req, res) => {
  successResponse(res, await rsvpService.setRsvp(ctxOf(req), req.params.id, req.body), 'Answer saved');
});

export const signUp = wrap(async (req, res) => {
  successResponse(res, await rsvpService.signUp(ctxOf(req), req.params.id, req.params.slotId), 'Signed up');
});

export const cancelSignUp = wrap(async (req, res) => {
  successResponse(res, await rsvpService.cancelSignUp(ctxOf(req), req.params.id, req.params.slotId), 'Sign-up cancelled');
});

export const listRsvps = wrap(async (req, res) => {
  successResponse(res, await rsvpService.listRsvps(req.tenantId!, req.params.id));
});

export const rsvpCsv = wrap(async (req, res) => {
  const { csv } = await rsvpService.rsvpCsv(req.tenantId!, req.params.id);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="event-rsvps-${req.params.id}.csv"`);
  // BOM so Excel opens Bangla names correctly.
  res.send(`\uFEFF${csv}`);
});

export const sendReminder = wrap(async (req, res) => {
  const result = await rsvpService.sendReminder(req.tenantId!, req.params.id, req.user!.sub);
  successResponse(res, result, `Reminder sent to ${result.sent}`);
});
