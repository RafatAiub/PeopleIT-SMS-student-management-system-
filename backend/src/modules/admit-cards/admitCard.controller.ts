import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import { sendFeeRestricted } from '../fee-dues/restriction.middleware';
import * as svc from './admitCard.service';

type Handler = (req: Request, res: Response) => Promise<void>;
const handle = (fn: Handler) => async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

const safeName = (s: string) => s.replace(/[^\w.-]+/g, '-').slice(0, 60);

export const listRooms = handle(async (req, res) => {
  successResponse(res, await svc.listRooms(req.tenantId!));
});
export const createRoom = handle(async (req, res) => {
  successResponse(res, await svc.createRoom(req.tenantId!, req.body), 'Room added', 201);
});
export const updateRoom = handle(async (req, res) => {
  successResponse(res, await svc.updateRoom(req.tenantId!, req.params.id, req.body), 'Room saved');
});
export const deleteRoom = handle(async (req, res) => {
  await svc.deleteRoom(req.tenantId!, req.params.id);
  successResponse(res, null, 'Room deleted');
});

export const listCandidates = handle(async (req, res) => {
  successResponse(res, await svc.listCandidates(req.tenantId!, req.params.examId, req.query as { classId?: string; sectionId?: string }));
});

export const admitCardsPdf = handle(async (req, res) => {
  const result = await svc.admitCardsPdf(req.tenantId!, req.params.examId, req.query as never);
  if (!result.pdf) {
    sendFeeRestricted(res, result.blockedCheck!);
    return;
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="admit-cards-${safeName(req.params.examId)}.pdf"`);
  // How many students were left out for unpaid fees (the page lists who and why).
  res.setHeader('X-Admit-Card-Skipped', String(result.skipped.length));
  res.setHeader('Access-Control-Expose-Headers', 'X-Admit-Card-Skipped');
  res.send(result.pdf);
});

export const getPlan = handle(async (req, res) => {
  successResponse(res, await svc.getPlan(req.tenantId!, req.params.examId));
});
export const generatePlan = handle(async (req, res) => {
  successResponse(res, await svc.generatePlan(req.tenantId!, req.user!.sub, req.params.examId, req.body), 'Seat plan generated', 201);
});
export const moveSeat = handle(async (req, res) => {
  successResponse(res, await svc.moveSeat(req.tenantId!, req.params.examId, req.body), 'Seat changed');
});
export const deletePlan = handle(async (req, res) => {
  await svc.deletePlan(req.tenantId!, req.params.examId);
  successResponse(res, null, 'Seat plan deleted');
});
export const seatPlanPdf = handle(async (req, res) => {
  const q = req.query as { type: 'list' | 'door'; roomId?: string };
  const pdf = await svc.seatPlanPdf(req.tenantId!, req.params.examId, q);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="seat-plan-${q.type}-${safeName(req.params.examId)}.pdf"`);
  res.send(pdf);
});

/** Public (no login): the admit card QR verify link. */
export const verifyAdmitCard = handle(async (req, res) => {
  successResponse(res, await svc.verifyAdmitCard(req.params.token));
});
