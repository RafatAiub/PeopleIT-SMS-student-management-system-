import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import * as svc from './appointments.service';

// =============================================================================
// T9 appointments controllers — thin: parse, call the service, respond.
// =============================================================================

type Handler = (req: Request, res: Response) => Promise<unknown>;

const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

const ctxOf = (req: Request): svc.Ctx => ({
  institutionId: req.tenantId as string, // requireTenant runs first
  userId: req.user!.sub,
  role: req.user!.role,
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as any;

// Settings
export const getSettings = wrap(async (req, res) => successResponse(res, await svc.getSettings(ctxOf(req).institutionId)));
export const updateSettings = wrap(async (req, res) => successResponse(res, await svc.updateSettings(ctxOf(req), req.body), 'Settings saved'));

// Teachers
export const listTeachers = wrap(async (req, res) => successResponse(res, await svc.listTeachers(ctxOf(req))));
export const myTeachers = wrap(async (req, res) => successResponse(res, await svc.myTeachers(ctxOf(req))));

// Availability
export const listAvailability = wrap(async (req, res) => successResponse(res, await svc.listAvailability(ctxOf(req), q(req).teacherId)));
export const createAvailability = wrap(async (req, res) => successResponse(res, await svc.createAvailability(ctxOf(req), req.body), 'Availability added', 201));
export const updateAvailability = wrap(async (req, res) => successResponse(res, await svc.updateAvailability(ctxOf(req), req.params.id, req.body), 'Availability saved'));
export const deleteAvailability = wrap(async (req, res) => successResponse(res, await svc.deleteAvailability(ctxOf(req), req.params.id), 'Availability removed'));

// Exceptions
export const listExceptions = wrap(async (req, res) => successResponse(res, await svc.listExceptions(ctxOf(req), q(req))));
export const createException = wrap(async (req, res) => successResponse(res, await svc.createException(ctxOf(req), req.body), 'Days off saved', 201));
export const deleteException = wrap(async (req, res) => successResponse(res, await svc.deleteException(ctxOf(req), req.params.id), 'Day off removed'));

// PTM days
export const listPtm = wrap(async (req, res) => successResponse(res, await svc.listPtm(ctxOf(req))));
export const createPtm = wrap(async (req, res) => successResponse(res, await svc.createPtm(ctxOf(req), req.body), 'PTM day created', 201));
export const updatePtm = wrap(async (req, res) => successResponse(res, await svc.updatePtm(ctxOf(req), req.params.id, req.body), 'PTM day saved'));
export const deletePtm = wrap(async (req, res) => successResponse(res, await svc.deletePtm(ctxOf(req), req.params.id), 'PTM day deleted'));

// Slots + bookings
export const listSlots = wrap(async (req, res) => successResponse(res, await svc.listSlots(ctxOf(req), q(req))));
export const createBooking = wrap(async (req, res) => successResponse(res, await svc.createBooking(ctxOf(req), req.body), 'Appointment booked', 201));
export const listBookings = wrap(async (req, res) => successResponse(res, await svc.listBookings(ctxOf(req), q(req))));
export const myBookings = wrap(async (req, res) => successResponse(res, await svc.myBookings(ctxOf(req))));
export const cancelBooking = wrap(async (req, res) => successResponse(res, await svc.cancelBooking(ctxOf(req), req.params.id, req.body.reason ?? null), 'Appointment cancelled'));
export const rescheduleBooking = wrap(async (req, res) => successResponse(res, await svc.rescheduleBooking(ctxOf(req), req.params.id, req.body.startAt), 'Appointment moved'));
export const decideBooking = wrap(async (req, res) => successResponse(res, await svc.decideBooking(ctxOf(req), req.params.id, req.body.decision, req.body.reason ?? null), 'Saved'));
export const recordOutcome = wrap(async (req, res) => successResponse(res, await svc.recordOutcome(ctxOf(req), req.params.id, req.body.outcome, req.body.staffNote), 'Saved'));
export const saveNotes = wrap(async (req, res) => successResponse(res, await svc.saveNotes(ctxOf(req), req.params.id, req.body.staffNote ?? null), 'Notes saved'));
export const studentHistory = wrap(async (req, res) => successResponse(res, await svc.studentHistory(ctxOf(req), req.params.studentId)));

export const downloadIcs = wrap(async (req, res) => {
  const { filename, body } = await svc.icsFor(ctxOf(req), req.params.id);
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(body);
});
