import type { Request } from 'express';
import { actorOf } from '../custom-fields/properties.service';
import { buildListQuery } from './dataTools.service';
import type { ListTools } from './dataTools.where';

// Track G: the extra query params every filterable list accepts, and the
// helper its controller calls. The repository ANDs `toolsWhere` with its own
// where and prefers `toolsOrderBy` over its default order.


export type { ListTools } from './dataTools.where';
export { ListToolsQueryShape } from './dataTools.where';

export async function listToolsOf(req: Request, entity: string): Promise<ListTools> {
  const q = req.query as Record<string, unknown>;
  if (!q.filters && !q.sortBy) return {};
  const { where, orderBy } = await buildListQuery(entity, req.tenantId!, q, await actorOf(req));
  return { toolsWhere: where, toolsOrderBy: orderBy };
}
