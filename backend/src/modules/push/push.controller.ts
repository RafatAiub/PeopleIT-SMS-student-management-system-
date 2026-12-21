import { Request, Response, NextFunction } from 'express';
import * as pushService from './push.service';
import { successResponse } from '../../utils/response';

export function getPublicKey(_req: Request, res: Response): void {
  const key = pushService.publicKey();
  successResponse(res, { enabled: key !== null, publicKey: key });
}

export async function subscribe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await pushService.upsertSubscription(req.tenantId!, req.user!.sub, req.body, req.get('user-agent'), req.user!.sessionId);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}

export async function unsubscribe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await pushService.removeSubscription(req.tenantId!, req.user!.sub, req.body.endpoint);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
