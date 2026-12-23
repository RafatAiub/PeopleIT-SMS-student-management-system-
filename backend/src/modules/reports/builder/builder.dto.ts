import { z } from 'zod';

// Report builder request shapes. Shape only: whether a source, column or
// operator is allowed is decided by validateConfig (builder.logic.ts)
// against the whitelist in sources.ts. Failures → 422.

export const FILTER_OPS = ['eq', 'contains', 'in', 'between', 'empty', 'not_empty'] as const;
export const AGGS = ['count', 'sum', 'avg'] as const;
export const MAX_COLUMNS = 30;
export const MAX_FILTERS = 20;
export const MAX_IN_VALUES = 100;

const key = z.string().trim().min(1).max(80);
const scalar = z.union([z.string().max(200), z.number().finite(), z.boolean(), z.null()]);

export const FilterDto = z.object({
  column: key,
  op: z.enum(FILTER_OPS),
  value: z.union([scalar, z.array(scalar).max(MAX_IN_VALUES)]).optional(),
});

export const BuilderConfigDto = z.object({
  source: key,
  columns: z.array(key).min(1, 'Pick at least one column').max(MAX_COLUMNS, `At most ${MAX_COLUMNS} columns`),
  filters: z.array(FilterDto).max(MAX_FILTERS).default([]),
  sort: z.object({ column: key, dir: z.enum(['asc', 'desc']).default('asc') }).optional(),
  groupBy: z.object({ column: key, agg: z.enum(AGGS).default('count'), aggColumn: key.optional() }).optional(),
});

export const ExportQueryDto = z.object({ format: z.enum(['csv', 'xlsx']).default('csv'), lang: z.enum(['en', 'bn']).default('en') });

export const SourceQueryDto = z.object({ source: key });

export const SavedReportCreateDto = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  config: BuilderConfigDto,
  isShared: z.boolean().default(false),
});

export const SavedReportUpdateDto = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    config: BuilderConfigDto.optional(),
    isShared: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });

export type BuilderConfigInput = z.input<typeof BuilderConfigDto>;
export type BuilderConfigDtoType = z.infer<typeof BuilderConfigDto>;
export type FilterDtoType = z.infer<typeof FilterDto>;
export type SavedReportCreateDtoType = z.infer<typeof SavedReportCreateDto>;
export type SavedReportUpdateDtoType = z.infer<typeof SavedReportUpdateDto>;
