import { Request, Response, NextFunction } from 'express';
import * as noticesService from './notices.service';
import { successResponse, paginatedResponse } from '../../utils/response';
import { getAccess } from '../permissions/permissions.access';
import { hasRight } from '../permissions/permissions.catalog';

/** B001: who is asking, and whether they may manage every notice. */
async function viewerOf(req: Request): Promise<noticesService.NoticeViewer> {
  const role = req.user!.role;
  const access = req.access ?? (await getAccess(req.user!.sub, req.tenantId!, role));
  const canManage = role === 'ADMIN' || role === 'SUPER_ADMIN' || (access.governed && hasRight(access.rights, 'notices', 'edit'));
  return { userId: req.user!.sub, role, canManage };
}

export async function createNotice(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const notice = await noticesService.createNotice(req.tenantId!, req.body, req.user!.sub);
    successResponse(res, notice, 'Notice created successfully', 201);
  } catch (error) {
    next(error);
  }
}

export async function updateNotice(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const notice = await noticesService.updateNotice(req.tenantId!, req.params.id, req.body);
    successResponse(res, notice, 'Notice updated successfully');
  } catch (error) {
    next(error);
  }
}

export async function getNotice(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const notice = await noticesService.getNotice(req.tenantId!, req.params.id, await viewerOf(req));
    successResponse(res, notice);
  } catch (error) {
    next(error);
  }
}

export async function listNotices(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { notices, total } = await noticesService.listNotices(req.tenantId!, req.query as any, await viewerOf(req));
    paginatedResponse(
      res,
      notices,
      total,
      Number(req.query.page) || 1,
      Number(req.query.pageSize) || 20,
    );
  } catch (error) {
    next(error);
  }
}

export async function deleteNotice(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const trash = await noticesService.deleteNotice(req.tenantId!, req.params.id, { userId: req.user?.sub, role: req.user?.role });
    successResponse(res, { trash }, 'Notice moved to trash');
  } catch (error) {
    next(error);
  }
}
