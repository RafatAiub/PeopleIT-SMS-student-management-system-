import type { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import { getAccess } from '../permissions/permissions.access';
import * as service from './staff-record.service';

// Track E — thin handlers; the service decides who sees what.

async function viewerOf(req: Request): Promise<service.Viewer> {
  const access = req.access ?? (await getAccess(req.user!.sub, req.tenantId!, req.user!.role));
  req.access = access;
  return service.viewerFrom(req.user!, req.tenantId!, access);
}

export async function getRecord(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.getStaffRecord(await viewerOf(req), req.params.userId));
  } catch (error) {
    next(error);
  }
}

export async function getStudentAssociations(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.getStudentAssociations(await viewerOf(req), req.params.studentId));
  } catch (error) {
    next(error);
  }
}
