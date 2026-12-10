import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import { ValidationError } from '../../utils/AppError';
import * as service from './customFields.service';
import { actorOf } from './properties.service';

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>): Handler =>
  async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      next(error);
    }
  };

function tenant(req: Request): string {
  if (!req.tenantId) throw new ValidationError('Select an institution first');
  return req.tenantId;
}

export const list = wrap(async (req, res) => {
  const { entity } = req.query as { entity?: string };
  successResponse(res, await service.listDefinitions(tenant(req), entity ?? 'STUDENT'));
});

export const create = wrap(async (req, res) => {
  successResponse(res, await service.createDefinition(tenant(req), req.body, await actorOf(req)), 'Custom field created', 201);
});

export const update = wrap(async (req, res) => {
  successResponse(res, await service.updateDefinition(tenant(req), req.params.id, req.body, await actorOf(req)), 'Custom field updated');
});

export const remove = wrap(async (req, res) => {
  await service.deleteDefinition(tenant(req), req.params.id, await actorOf(req));
  successResponse(res, null, 'Custom field deleted');
});

export const reorder = wrap(async (req, res) => {
  successResponse(res, await service.reorderDefinitions(tenant(req), req.body.ids, req.body.entity ?? 'STUDENT'), 'Order saved');
});
