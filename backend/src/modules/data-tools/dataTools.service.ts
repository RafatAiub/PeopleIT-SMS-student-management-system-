import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { ForbiddenError, NotFoundError, PermissionDeniedError, ValidationError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { hasRight } from '../permissions/permissions.catalog';
import { delegate, getAdapter, scopedFrom } from '../custom-fields/properties.entities';
import {
  loadDefinitions,
  prepareValues,
  recordPropertyChanges,
  type PropertyActor,
} from '../custom-fields/properties.service';
import {
  appliesToBranch,
  canEditProperty,
  canViewProperty,
  coerceValue,
  isBlank,
  optionsOf,
  validatePropertyValues,
  READ_ONLY_TYPES,
  type PropertyDef,
  type PropertyType,
} from '../custom-fields/properties.logic';
import * as studentService from '../students/student.service';
import * as guardianService from '../guardians/guardian.service';
import * as enquiryService from '../enquiries/enquiries.service';
import { toolsFor, type EntityTools, type StandardField } from './dataTools.fields';
import {
  CUSTOM_PREFIX,
  OPS_BY_KIND,
  coerceStandardValue,
  customSql,
  guessMapping,
  kindOfPropertyType,
  mapRow,
  parseFilterParam,
  parseSort,
  standardWhere,
  validateFilters,
  type FilterField,
  type FilterSpec,
} from './dataTools.logic';

// =============================================================================
// Track G data tools service: list filters (standard + custom properties),
// saved views, bulk edit / delete and the Students import wizard. Every query
// is scoped by institutionId; list reads also go through the T6 branch
// middleware because the final query is a Prisma read.
// =============================================================================

type Where = Record<string, unknown>;
const isAdmin = (role: string) => role === 'ADMIN' || role === 'SUPER_ADMIN';

export function toolsOrThrow(entity: string): EntityTools {
  const tools = toolsFor(entity);
  if (!tools) throw new ValidationError(`Unknown list "${entity}"`);
  return tools;
}

/** May this actor use the list at all (views, filters)? Mirrors the list route. */
export function assertCanRead(tools: EntityTools, actor: PropertyActor): void {
  if (isAdmin(actor.role)) return;
  const granted = !!actor.governed && hasRight(actor.rights, tools.feature, 'view');
  if (actor.governed && !granted) throw new PermissionDeniedError(tools.feature, 'view');
  if (!tools.readRoles.includes(actor.role as never) && !granted) throw new ForbiddenError('You do not have access to this list');
}

// ── fields ──────────────────────────────────────────────────────────────────

type Def = Awaited<ReturnType<typeof loadDefinitions>>[number];

async function activeDefs(institutionId: string, entity: string): Promise<Def[]> {
  return (await loadDefinitions(institutionId, entity)).filter((d) => !d.archivedAt);
}

/** Fields this viewer may filter by: every standard field + visible properties. */
export async function filterFields(institutionId: string, tools: EntityTools, role: string): Promise<Map<string, FilterField>> {
  const map = new Map<string, FilterField>();
  for (const f of tools.fields) map.set(f.key, { id: f.key, source: 'standard', kind: f.type, std: f });
  for (const d of await activeDefs(institutionId, tools.entity)) {
    const kind = kindOfPropertyType(d.type);
    if (!kind || !canViewProperty(d, role)) continue;
    const id = `${CUSTOM_PREFIX}${d.key}`;
    map.set(id, { id, source: 'custom', kind, key: d.key, label: d.label });
  }
  return map;
}

const BULK_PROPERTY_SKIP = new Set(['file', 'image', 'user', 'record']);
const IMPORT_PROPERTY_SKIP = new Set(['file', 'image', 'user', 'record']);

/** GET /data-tools/:entity/fields — what the filter builder, bulk edit and import offer. */
export async function describeFields(institutionId: string, entity: string, actor: PropertyActor) {
  const tools = toolsOrThrow(entity);
  assertCanRead(tools, actor);
  const defs = await activeDefs(institutionId, tools.entity);
  const canEditList = canAct(tools, actor, 'edit');
  const standard = tools.fields.map((f) => ({
    id: f.key,
    source: 'standard' as const,
    label: f.label,
    labelBn: f.labelBn,
    kind: f.type,
    ops: OPS_BY_KIND[f.type],
    options: f.options ?? null,
    optionsFrom: f.optionsFrom ?? null,
    sortable: !!f.sortable,
    bulkEditable: !!f.bulkEditable && canEditList,
    nullable: f.nullable,
  }));
  const custom = defs
    .filter((d) => canViewProperty(d, actor.role))
    .map((d) => {
      const kind = kindOfPropertyType(d.type);
      const editable = canEditList && canEditProperty(d, actor.role);
      return {
        id: `${CUSTOM_PREFIX}${d.key}`,
        source: 'custom' as const,
        key: d.key,
        label: d.label,
        labelBn: d.labelBn,
        type: d.type,
        kind,
        ops: kind ? OPS_BY_KIND[kind] : [],
        options: optionsOf(d),
        filterable: !!kind,
        bulkEditable: editable && !BULK_PROPERTY_SKIP.has(d.type) && !d.isUnique,
        importable: editable && !IMPORT_PROPERTY_SKIP.has(d.type),
        required: d.required,
      };
    });
  return {
    entity: tools.entity,
    standard,
    custom,
    canEdit: canEditList,
    canShare: canShare(tools, actor),
    canDelete: canAct(tools, actor, 'delete'),
    canImport: !!tools.importRoles && canAct(tools, actor, 'create'),
    importTargets: tools.importRoles ? importTargets(defs, actor) : [],
  };
}

/** Same rule as requireRight + requireRole on the routes (used for UI hints). */
function canAct(tools: EntityTools, actor: PropertyActor, action: 'edit' | 'delete' | 'create'): boolean {
  if (isAdmin(actor.role)) return true;
  const roles = action === 'edit' ? tools.editRoles : action === 'delete' ? tools.deleteRoles : tools.importRoles ?? [];
  const granted = !!actor.governed && hasRight(actor.rights, tools.feature, action);
  if (actor.governed && !granted) return false;
  return roles.includes(actor.role as never) || granted;
}

// ── list filters ────────────────────────────────────────────────────────────

export interface ListToolsQuery {
  filters?: unknown;
  sortBy?: unknown;
  sortDir?: unknown;
}

/**
 * Turns ?filters=<json>&sortBy=&sortDir= into a Prisma where fragment (to be
 * ANDed with the list's own where) and an orderBy. Custom-property conditions
 * run as one raw JSONB query each, scoped to the school, and come back as
 * `id IN (…)`; the list's Prisma read then applies branch scoping and trash.
 */
export async function buildListQuery(
  entity: string,
  institutionId: string,
  query: ListToolsQuery,
  actor: PropertyActor,
): Promise<{ where?: Where; orderBy?: Record<string, 'asc' | 'desc'> }> {
  const tools = toolsOrThrow(entity);
  const sort = parseSort(query.sortBy, query.sortDir, tools.fields);
  const orderBy = sort ? { [sort.field]: sort.dir } : undefined;
  const raw = parseFilterParam(query.filters);
  if (!raw.conditions.length) return { orderBy };
  const where = await compileFilters(tools, institutionId, raw, actor);
  return { where, orderBy };
}

export async function compileFilters(tools: EntityTools, institutionId: string, raw: FilterSpec, actor: PropertyActor): Promise<Where | undefined> {
  const fields = await filterFields(institutionId, tools, actor.role);
  const { spec, issues } = validateFilters(raw, fields);
  if (issues.length) {
    throw new ValidationError('Filter is not valid', issues.map((i) => ({ field: `filters.${i.index}`, message: i.message })));
  }
  if (!spec.conditions.length) return undefined;
  const adapter = getAdapter(tools.entity)!;
  const parts: Where[] = [];
  for (const c of spec.conditions) {
    const field = fields.get(c.field)!;
    if (field.source === 'standard') {
      parts.push(standardWhere(field.std, c));
    } else {
      const rows = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT t."id" AS id FROM ${scopedFrom(adapter, institutionId)} AND ${customSql(field.key, field.kind, c)}`);
      parts.push({ id: { in: rows.map((r) => r.id) } });
    }
  }
  return spec.match === 'any' ? { OR: parts } : { AND: parts };
}

// ── saved views ─────────────────────────────────────────────────────────────

export interface ViewInput {
  entity?: string;
  name?: string;
  filters?: unknown;
  columns?: string[] | null;
  sort?: { field: string; dir: 'asc' | 'desc' } | null;
  isShared?: boolean;
  sortOrder?: number;
}

const MAX_VIEWS = 50;

/** Shared views appear as tabs for the whole school, so only admins may share. */
function canShare(_tools: EntityTools, actor: PropertyActor): boolean {
  return isAdmin(actor.role);
}

async function cleanViewInput(institutionId: string, tools: EntityTools, input: ViewInput, actor: PropertyActor) {
  const out: Prisma.SavedViewUncheckedUpdateInput = {};
  if (input.name !== undefined) out.name = input.name.trim();
  if (input.filters !== undefined) {
    const raw = parseFilterParam(input.filters);
    const { spec, issues } = validateFilters(raw, await filterFields(institutionId, tools, actor.role));
    if (issues.length) throw new ValidationError('Filter is not valid', issues.map((i) => ({ field: `filters.${i.index}`, message: i.message })));
    out.filters = spec as unknown as Prisma.InputJsonValue;
  }
  if (input.columns !== undefined) out.columns = input.columns ? (input.columns as Prisma.InputJsonValue) : Prisma.DbNull;
  if (input.sort !== undefined) {
    const sort = input.sort ? parseSort(input.sort.field, input.sort.dir, tools.fields) : null;
    out.sort = sort && input.sort ? ({ field: input.sort.field, dir: sort.dir } as Prisma.InputJsonValue) : Prisma.DbNull;
  }
  if (input.isShared !== undefined) {
    if (input.isShared && !canShare(tools, actor)) throw new ForbiddenError('Only admins can share a view with the whole school');
    out.isShared = input.isShared;
  }
  if (input.sortOrder !== undefined) out.sortOrder = input.sortOrder;
  return out;
}

export async function listViews(institutionId: string, entity: string, actor: PropertyActor) {
  const tools = toolsOrThrow(entity);
  assertCanRead(tools, actor);
  const views = await prisma.savedView.findMany({
    where: { institutionId, entity: tools.entity, OR: [{ userId: actor.userId ?? '' }, { isShared: true }] },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  return views.map((v) => ({ ...v, mine: v.userId === actor.userId, canManage: v.userId === actor.userId || isAdmin(actor.role) }));
}

export async function createView(institutionId: string, input: ViewInput & { entity: string; name: string }, actor: PropertyActor) {
  const tools = toolsOrThrow(input.entity);
  assertCanRead(tools, actor);
  if (!actor.userId) throw new ForbiddenError('Sign in to save a view');
  const count = await prisma.savedView.count({ where: { institutionId, entity: tools.entity, userId: actor.userId } });
  if (count >= MAX_VIEWS) throw new ValidationError(`You can keep at most ${MAX_VIEWS} views per list`);
  const data = await cleanViewInput(institutionId, tools, input, actor);
  const view = await prisma.savedView.create({
    data: {
      institutionId,
      userId: actor.userId,
      entity: tools.entity,
      name: input.name.trim(),
      filters: (data.filters as Prisma.InputJsonValue | undefined) ?? Prisma.DbNull,
      columns: (data.columns as Prisma.InputJsonValue | undefined) ?? Prisma.DbNull,
      sort: (data.sort as Prisma.InputJsonValue | undefined) ?? Prisma.DbNull,
      isShared: (data.isShared as boolean | undefined) ?? false,
      sortOrder: (data.sortOrder as number | undefined) ?? count * 10 + 10,
    },
  });
  return { ...view, mine: true, canManage: true };
}

/** A view of this school the actor can see; managing needs ownership or ADMIN. */
async function findView(institutionId: string, id: string, actor: PropertyActor, manage: boolean) {
  const view = await prisma.savedView.findFirst({ where: { id, institutionId } });
  if (!view || (view.userId !== actor.userId && !view.isShared)) throw new NotFoundError('View not found');
  if (manage && view.userId !== actor.userId && !isAdmin(actor.role)) throw new ForbiddenError('Only the owner or an admin can change this view');
  return view;
}

export async function updateView(institutionId: string, id: string, input: ViewInput, actor: PropertyActor) {
  const view = await findView(institutionId, id, actor, true);
  const tools = toolsOrThrow(view.entity);
  assertCanRead(tools, actor);
  const data = await cleanViewInput(institutionId, tools, input, actor);
  const updated = await prisma.savedView.update({ where: { id: view.id }, data });
  return { ...updated, mine: updated.userId === actor.userId, canManage: true };
}

export async function deleteView(institutionId: string, id: string, actor: PropertyActor) {
  const view = await findView(institutionId, id, actor, true);
  await prisma.savedView.deleteMany({ where: { id: view.id, institutionId } });
  return { id: view.id };
}

// ── bulk edit ───────────────────────────────────────────────────────────────

export interface BulkResult {
  updated: number;
  unchanged: number;
  notFound: string[];
  failed: { id: string; message: string }[];
}

type RecordRow = { id: string; customFields?: unknown } & Record<string, unknown>;

/** Records of this school (and the actor's branches, via the Prisma middleware). */
async function loadRecords(tools: EntityTools, institutionId: string, ids: string[], extraSelect: Record<string, unknown>): Promise<RecordRow[]> {
  const adapter = getAdapter(tools.entity)!;
  return delegate(adapter).findMany({
    where: { institutionId, id: { in: ids } },
    select: { ...adapter.select, id: true, ...extraSelect },
  });
}

export async function bulkUpdate(
  entity: string,
  institutionId: string,
  input: { ids: string[]; field: string; value: unknown },
  actor: PropertyActor,
): Promise<BulkResult> {
  const tools = toolsOrThrow(entity);
  const ids = [...new Set(input.ids)];
  const result: BulkResult = { updated: 0, unchanged: 0, notFound: [], failed: [] };

  if (input.field.startsWith(CUSTOM_PREFIX)) {
    const key = input.field.slice(CUSTOM_PREFIX.length);
    const def = (await activeDefs(institutionId, tools.entity)).find((d) => d.key === key);
    if (!def || !canViewProperty(def, actor.role)) throw new ValidationError(`Unknown property "${key}"`);
    // Each property's own edit rights (editRoles, admin-only, read-only types).
    if (!canEditProperty(def, actor.role)) throw new ForbiddenError(`You can't change ${def.label}`);
    if (READ_ONLY_TYPES.includes(def.type as PropertyType) || BULK_PROPERTY_SKIP.has(def.type)) {
      throw new ValidationError(`${def.label} can't be changed in bulk`);
    }
    if (def.isUnique && ids.length > 1 && !isBlank(input.value)) {
      throw new ValidationError(`${def.label} must be unique, so the same value can't go on several records`);
    }
    const { error } = coerceValue(def as PropertyDef, input.value);
    if (error) throw new ValidationError(error, [{ field: `customFields.${key}`, message: error }]);

    const adapter = getAdapter(tools.entity)!;
    const rows = await loadRecords(tools, institutionId, ids, { customFields: true });
    const found = new Set(rows.map((r) => r.id));
    result.notFound = ids.filter((id) => !found.has(id));
    for (const row of rows) {
      try {
        const branchId = adapter.branchOf?.(row) ?? null;
        if (!appliesToBranch(def, branchId, actor.branchIds)) {
          result.failed.push({ id: row.id, message: `${def.label} does not apply to this record's branch` });
          continue;
        }
        const { values, changes } = await prepareValues(tools.entity, institutionId, { [key]: input.value }, {
          existing: row.customFields,
          isCreate: false,
          actor,
          recordBranchId: branchId,
          recordId: row.id,
          requiredMode: 'sent',
        });
        if (values === undefined || !changes.length) {
          result.unchanged++;
          continue;
        }
        await delegate(adapter).updateMany({ where: { id: row.id, institutionId }, data: { customFields: values as Prisma.InputJsonValue } });
        await recordPropertyChanges(institutionId, tools.entity, row.id, changes, actor.userId);
        result.updated++;
      } catch (e) {
        result.failed.push({ id: row.id, message: (e as Error).message });
      }
    }
  } else {
    const f = tools.fields.find((x) => x.key === input.field);
    if (!f || !f.bulkEditable) throw new ValidationError(`"${input.field}" can't be changed in bulk`);
    const { value, error } = coerceStandardValue(f, input.value);
    if (error) throw new ValidationError(error, [{ field: f.key, message: error }]);
    const rows = await loadRecords(tools, institutionId, ids, { [f.column]: true });
    const found = new Set(rows.map((r) => r.id));
    result.notFound = ids.filter((id) => !found.has(id));
    const changed = rows.filter((r) => !sameStd(r[f.column], value));
    result.unchanged = rows.length - changed.length;
    if (changed.length) {
      const adapter = getAdapter(tools.entity)!;
      const res = await delegate(adapter).updateMany({
        where: { institutionId, id: { in: changed.map((r) => r.id) } },
        data: { [f.column]: value },
      });
      result.updated = res.count;
      await logStandardChanges(institutionId, tools.entity, f, changed, value, actor.userId);
    }
  }
  logger.info('Bulk edit', { institutionId, entity: tools.entity, field: input.field, updated: result.updated, failed: result.failed.length });
  return result;
}

function sameStd(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return (a ?? null) === (b ?? null);
}

const jsonVal = (v: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull =>
  v === null || v === undefined ? Prisma.DbNull : ((v instanceof Date ? v.toISOString() : v) as Prisma.InputJsonValue);

/** One RecordActivity row per changed record (bulk edit of a standard field). */
async function logStandardChanges(
  institutionId: string,
  entity: string,
  f: StandardField,
  rows: RecordRow[],
  value: unknown,
  actorId: string | null,
): Promise<void> {
  try {
    await prisma.recordActivity.createMany({
      data: rows.map((r) => ({
        institutionId,
        entityType: entity,
        entityId: r.id,
        action: 'updated',
        field: f.key,
        oldValue: jsonVal(r[f.column]),
        newValue: jsonVal(value),
        summary: `${f.label} changed (bulk edit)`,
        actorId,
      })),
    });
  } catch (error) {
    logger.warn('Could not record bulk edit activity', { institutionId, entity, error: (error as Error).message });
  }
}

// ── bulk delete (to the trash, like the single delete) ──────────────────────

export async function bulkDelete(entity: string, institutionId: string, ids: string[], actor: PropertyActor) {
  const tools = toolsOrThrow(entity);
  const who = { userId: actor.userId, role: actor.role };
  const deleted: string[] = [];
  const failed: { id: string; message: string }[] = [];
  for (const id of [...new Set(ids)]) {
    try {
      if (tools.entity === 'STUDENT') await studentService.deleteStudent(institutionId, id, who);
      else if (tools.entity === 'GUARDIAN') await guardianService.deleteGuardian(institutionId, id, who);
      else await enquiryService.deleteEnquiry(institutionId, id, who);
      deleted.push(id);
    } catch (e) {
      failed.push({ id, message: (e as Error).message });
    }
  }
  logger.info('Bulk delete', { institutionId, entity: tools.entity, deleted: deleted.length, failed: failed.length });
  return { deleted: deleted.length, deletedIds: deleted, failed };
}

// ── import (Students) ───────────────────────────────────────────────────────

const STUDENT_IMPORT_FIELDS: { id: string; label: string; labelBn: string; required?: boolean; aliases?: string[] }[] = [
  { id: 'studentId', label: 'Admission no', labelBn: 'ভর্তি নং', required: true, aliases: ['student id', 'admission number', 'reg no'] },
  { id: 'firstName', label: 'First name', labelBn: 'নামের প্রথম অংশ', required: true },
  { id: 'lastName', label: 'Last name', labelBn: 'নামের শেষ অংশ', required: true, aliases: ['surname'] },
  { id: 'className', label: 'Class', labelBn: 'শ্রেণি' },
  { id: 'sectionName', label: 'Section', labelBn: 'সেকশন' },
  { id: 'rollNumber', label: 'Roll', labelBn: 'রোল', aliases: ['roll no'] },
  { id: 'gender', label: 'Gender', labelBn: 'লিঙ্গ' },
  { id: 'dateOfBirth', label: 'Date of birth', labelBn: 'জন্ম তারিখ', aliases: ['dob', 'birth date'] },
  { id: 'phone', label: 'Phone', labelBn: 'ফোন', aliases: ['mobile'] },
  { id: 'email', label: 'Email', labelBn: 'ইমেইল' },
  { id: 'bloodGroup', label: 'Blood group', labelBn: 'রক্তের গ্রুপ', aliases: ['blood'] },
];

function importTargets(defs: Def[], actor: PropertyActor) {
  return [
    ...STUDENT_IMPORT_FIELDS.map((f) => ({ ...f, source: 'standard' as const, type: 'text' })),
    ...defs
      .filter((d) => canEditProperty(d, actor.role) && !IMPORT_PROPERTY_SKIP.has(d.type))
      .map((d) => ({ id: `${CUSTOM_PREFIX}${d.key}`, label: d.label, labelBn: d.labelBn ?? '', required: d.required, source: 'custom' as const, type: d.type })),
  ];
}

export const MAX_IMPORT_ROWS = 2000;

export interface ImportInput {
  rows: Record<string, unknown>[];
  mapping: Record<string, string>;
  dryRun: boolean;
}

export interface ImportResult {
  dryRun: boolean;
  total: number;
  valid: number;
  created: number;
  errorCount: number;
  errors: { row: number; issues: string[] }[];
  preview: Record<string, unknown>[];
}

/** Suggested mapping for the wizard (pure; exposed for the UI). */
export async function suggestMapping(institutionId: string, headers: string[], actor: PropertyActor) {
  const defs = await activeDefs(institutionId, 'STUDENT');
  return guessMapping(headers, importTargets(defs, actor));
}

/**
 * Students import: maps CSV columns to standard fields and custom properties,
 * validates every row (dry run) and, when dryRun is false, creates the valid
 * rows. Standard fields reuse the classic bulk import's validation.
 */
export async function importStudents(institutionId: string, input: ImportInput, actor: PropertyActor): Promise<ImportResult> {
  if (input.rows.length > MAX_IMPORT_ROWS) throw new ValidationError(`At most ${MAX_IMPORT_ROWS} rows per import`);
  const defs = await activeDefs(institutionId, 'STUDENT');
  const targets = new Map(importTargets(defs, actor).map((t) => [t.id, t]));
  const badTargets = [...new Set(Object.values(input.mapping).filter((t) => t && !targets.has(t)))];
  if (badTargets.length) throw new ValidationError(`Unknown or read-only column target: ${badTargets.join(', ')}`);
  const mappedTargets = new Set(Object.values(input.mapping).filter(Boolean));
  const missing = STUDENT_IMPORT_FIELDS.filter((f) => f.required && !mappedTargets.has(f.id)).map((f) => f.label);
  if (missing.length) throw new ValidationError(`Map a column to: ${missing.join(', ')}`);

  const mapped = input.rows.map((r) => mapRow(r ?? {}, input.mapping));
  const standard = mapped.map((m) => Object.fromEntries(Object.entries(m).filter(([k]) => !k.startsWith(CUSTOM_PREFIX))));
  const custom = mapped.map((m) =>
    Object.fromEntries(Object.entries(m).filter(([k]) => k.startsWith(CUSTOM_PREFIX)).map(([k, v]) => [k.slice(CUSTOM_PREFIX.length), v])),
  );

  const { errors, validRows } = await studentService.validateBulkImportRows(institutionId, standard);
  const issuesByRow = new Map<number, string[]>(errors.map((e) => [e.row, [...e.issues]]));
  const addIssue = (row: number, msg: string) => issuesByRow.set(row, [...(issuesByRow.get(row) ?? []), msg]);

  // Branch-limited staff may only import into their own branches.
  if (actor.branchIds?.length) {
    for (const v of validRows) {
      if (v.data.branchId && !actor.branchIds.includes(v.data.branchId)) addIssue(v.row, `class '${v.data.className}' is outside your branches`);
    }
  }

  // Custom properties: types, options, required, edit rights.
  const customValues = new Map<number, Record<string, unknown>>();
  custom.forEach((cf, i) => {
    const row = i + 1;
    const branchId = validRows.find((v) => v.row === row)?.data.branchId ?? null;
    const { values, issues } = validatePropertyValues(defs as PropertyDef[], cf, {
      isCreate: true,
      enforceRequired: true,
      canEdit: (d) => canEditProperty(d, actor.role),
      applies: (d) => appliesToBranch(d, branchId, actor.branchIds),
    });
    for (const iss of issues) addIssue(row, `${iss.field.replace('customFields.', '')}: ${iss.message}`);
    customValues.set(row, values);
  });

  // Unique properties: duplicates inside the file and against the school's records.
  for (const def of defs.filter((d) => d.isUnique && d.type !== 'autoId')) {
    const seen = new Map<string, number>();
    const fileValues: string[] = [];
    customValues.forEach((vals, row) => {
      const v = vals[def.key];
      if (isBlank(v)) return;
      const s = String(v);
      if (seen.has(s)) addIssue(row, `${def.label} "${s}" is repeated in this file (row ${seen.get(s)})`);
      else seen.set(s, row);
      fileValues.push(s);
    });
    if (!fileValues.length) continue;
    const taken = await prisma.$queryRaw<{ v: string }[]>(Prisma.sql`
      SELECT t."customFields" ->> ${def.key} AS v FROM ${scopedFrom(getAdapter('STUDENT')!, institutionId)}
        AND t."deletedAt" IS NULL AND t."customFields" ->> ${def.key} IN (${Prisma.join(fileValues)})`);
    const takenSet = new Set(taken.map((t) => t.v));
    seen.forEach((row, s) => {
      if (takenSet.has(s)) addIssue(row, `${def.label} "${s}" is already used by another student`);
    });
  }

  const okRows = validRows.filter((v) => !issuesByRow.has(v.row));
  const errorList = [...issuesByRow.entries()].sort((a, b) => a[0] - b[0]).map(([row, issues]) => ({ row, issues }));
  const result: ImportResult = {
    dryRun: input.dryRun,
    total: input.rows.length,
    valid: okRows.length,
    created: 0,
    errorCount: errorList.length,
    errors: errorList.slice(0, 500),
    preview: okRows.slice(0, 20).map((v) => ({ row: v.row, ...mapped[v.row - 1] })),
  };
  if (input.dryRun || !okRows.length) return result;

  // Commit: auto IDs and reference checks through the property engine, then
  // chunked creates (never one huge transaction).
  const toCreate: { row: number; data: Prisma.StudentUncheckedCreateInput }[] = [];
  for (const v of okRows) {
    try {
      const { values } = await prepareValues('STUDENT', institutionId, customValues.get(v.row) ?? {}, {
        isCreate: true,
        actor,
        recordBranchId: v.data.branchId,
      });
      toCreate.push({
        row: v.row,
        data: studentService.importRowCreateData(institutionId, v.data, values && Object.keys(values).length ? (values as Prisma.InputJsonValue) : undefined),
      });
    } catch (e) {
      result.errors.push({ row: v.row, issues: [(e as Error).message] });
      result.errorCount++;
    }
  }
  const CHUNK = 200;
  for (let i = 0; i < toCreate.length; i += CHUNK) {
    const chunk = toCreate.slice(i, i + CHUNK);
    const created = await prisma.$transaction(chunk.map((c) => prisma.student.create({ data: c.data, select: { id: true } })));
    result.created += created.length;
    await prisma.recordActivity
      .createMany({
        data: created.map((s) => ({ institutionId, entityType: 'STUDENT', entityId: s.id, action: 'created', summary: 'Imported from a spreadsheet', actorId: actor.userId })),
      })
      .catch(() => undefined);
  }
  if (actor.userId) {
    await prisma.auditLog
      .create({
        data: {
          institutionId,
          userId: actor.userId,
          action: 'BULK_IMPORT_COMPLETED',
          resource: 'Student',
          metadata: { successCount: result.created, errorCount: result.errorCount, totalRows: result.total, wizard: true },
        },
      })
      .catch(() => undefined);
  }
  logger.info('Student import (wizard) completed', { institutionId, created: result.created, errors: result.errorCount });
  return result;
}
