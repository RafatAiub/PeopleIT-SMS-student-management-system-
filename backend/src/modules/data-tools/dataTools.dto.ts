import { z } from 'zod';
import { DATA_TOOL_ENTITIES } from './dataTools.fields';
import { MAX_IMPORT_ROWS } from './dataTools.service';

// Track G data tools — request shapes.

export const EntityParamDto = z.object({ entity: z.enum(DATA_TOOL_ENTITIES) });
export const ViewIdParamDto = z.object({ id: z.string().min(1).max(60) });
export const ViewsQueryDto = z.object({ entity: z.enum(DATA_TOOL_ENTITIES) });

const SortDto = z.object({ field: z.string().min(1).max(60), dir: z.enum(['asc', 'desc']) }).nullable();
const ColumnsDto = z.array(z.string().min(1).max(80)).max(100).nullable();
// Filters are validated against the list's fields by the service.
const FiltersDto = z.unknown();

export const CreateViewDto = z.object({
  entity: z.enum(DATA_TOOL_ENTITIES),
  name: z.string().trim().min(1, 'Give the view a name').max(80),
  filters: FiltersDto.optional(),
  columns: ColumnsDto.optional(),
  sort: SortDto.optional(),
  isShared: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(100000).optional(),
});

export const UpdateViewDto = CreateViewDto.omit({ entity: true }).partial();

const IdsDto = z.array(z.string().min(1).max(60)).min(1, 'Select at least one record').max(500, 'At most 500 records at once');

export const BulkUpdateDto = z.object({
  ids: IdsDto,
  field: z.string().min(1).max(60),
  value: z.unknown(),
});

export const BulkDeleteDto = z.object({ ids: IdsDto });

export const ImportDto = z.object({
  rows: z.array(z.record(z.unknown())).min(1, 'The file has no rows').max(MAX_IMPORT_ROWS, `At most ${MAX_IMPORT_ROWS} rows per import`),
  mapping: z.record(z.string().max(80)),
  dryRun: z.boolean().default(true),
});

export const SuggestMappingDto = z.object({ headers: z.array(z.string().max(200)).max(200) });
