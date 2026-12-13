import { z } from 'zod';

// Track G: dependency-free helpers for list repositories (no service imports,
// so repositories can use them without an import cycle).

export interface ListTools {
  toolsWhere?: Record<string, unknown>;
  toolsOrderBy?: Record<string, 'asc' | 'desc'>;
}

/** ANDs the tools' where with a list's own where. */
export function withTools<W extends object>(where: W, tools: ListTools): W {
  return tools.toolsWhere ? ({ AND: [where, tools.toolsWhere] } as unknown as W) : where;
}

/** Extra query params of every filterable list (spread into its Zod query DTO). */
export const ListToolsQueryShape = {
  /** JSON: { match: 'all' | 'any', conditions: [{ field, op, value }] } */
  filters: z.string().max(10000).optional(),
  sortBy: z.string().max(60).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
};
