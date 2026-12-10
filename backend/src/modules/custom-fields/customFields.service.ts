import { ConflictError } from '../../utils/AppError';
import * as engine from './properties.service';
import type { PropertyActor } from './properties.service';
import type { CustomFieldValues } from './customFields.validation';
import type { CreateCustomFieldDtoType, UpdateCustomFieldDtoType } from './customFields.dto';

// =============================================================================
// Wave C custom fields API (/api/v1/custom-fields) — kept working on top of
// the T17 property engine (properties.service.ts). Same request/response
// shapes as before: options are a string[] of values, archived properties are
// not listed, and DELETE archives a property that still has values.
// =============================================================================

type Row = Awaited<ReturnType<typeof engine.createDefinition>>;

/** Legacy shape: options as string[] (values). */
function legacy(row: Row) {
  return { ...row, options: row.options.length ? row.options.map((o) => o.value) : null };
}

export async function listDefinitions(institutionId: string, entity = 'STUDENT') {
  const rows = (await engine.loadDefinitions(institutionId, entity)).filter((d) => !d.archivedAt);
  return rows.map((r) => legacy(engine.toDefinitionDto(r)));
}

export async function createDefinition(institutionId: string, data: CreateCustomFieldDtoType, actor?: PropertyActor) {
  const created = await engine.createDefinition(
    institutionId,
    {
      entity: data.entity,
      key: data.key,
      label: data.label,
      type: data.type,
      required: data.required,
      sortOrder: data.sortOrder,
      options: data.options ?? null,
      isUnique: false,
      showOnCreate: true,
      showOnEdit: true,
      showInTable: false,
      // Wave C fields were visible to every staff member.
      visibility: 'ALL_STAFF',
    },
    actor ?? engine.SYSTEM_ACTOR,
  );
  return legacy(created);
}

export async function updateDefinition(institutionId: string, id: string, data: UpdateCustomFieldDtoType, actor?: PropertyActor) {
  const updated = await engine.updateDefinition(
    institutionId,
    id,
    {
      ...(data.label !== undefined ? { label: data.label } : {}),
      ...(data.type !== undefined ? { type: data.type } : {}),
      ...(data.required !== undefined ? { required: data.required } : {}),
      ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      ...(data.options !== undefined && data.options !== null
        ? { config: { options: data.options.map((o) => ({ value: o, label: o })) } }
        : {}),
    },
    actor ?? engine.SYSTEM_ACTOR,
  );
  return legacy(updated);
}

/** Unused property: deleted. In use: archived (values kept), as the old API never refused. */
export async function deleteDefinition(institutionId: string, id: string, actor?: PropertyActor) {
  try {
    await engine.deleteDefinition(institutionId, id);
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    await engine.archiveDefinition(institutionId, id, actor ?? engine.SYSTEM_ACTOR);
  }
}

export async function reorderDefinitions(institutionId: string, ids: string[], entity = 'STUDENT') {
  await engine.reorderDefinitions(institutionId, entity, ids);
  return listDefinitions(institutionId, entity);
}

// ── Used by the students module ────────────────────────────────────────────

/** Active STUDENT definitions ([] before the migration exists). */
export async function loadStudentDefinitions(institutionId: string) {
  return (await engine.loadDefinitions(institutionId, 'STUDENT')).filter((d) => !d.archivedAt);
}

/**
 * Validates submitted customFields for a student write. Returns the value to
 * persist (undefined = leave the column untouched) or throws a 422 listing
 * every invalid field. Runs through the T17 engine (all property types,
 * view/edit roles, unique values, auto IDs).
 */
export async function resolveStudentCustomFields(
  institutionId: string,
  submitted: unknown,
  opts: { existing?: unknown; isCreate: boolean; actor?: PropertyActor; recordBranchId?: string | null; recordId?: string },
): Promise<CustomFieldValues | undefined> {
  const { values } = await engine.prepareValues('STUDENT', institutionId, submitted, opts);
  return values as CustomFieldValues | undefined;
}
