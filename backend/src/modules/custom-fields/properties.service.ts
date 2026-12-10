import { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { prisma } from '../../config/prisma';
import { ConflictError, ForbiddenError, NotFoundError, PermissionDeniedError, ValidationError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { getAccess } from '../permissions/permissions.access';
import { hasRight, type Rights } from '../permissions/permissions.catalog';
import { delegate, getAdapter, listAdapters, scopedFrom, type EntityAdapter } from './properties.entities';
import {
  NUMERIC_TYPES,
  OPTION_TYPES,
  PROPERTY_KEY_PATTERN,
  appliesToBranch,
  canEditProperty,
  canViewProperty,
  checkAutoIdFormat,
  checkFormula,
  coerceValue,
  configOf,
  formatAutoId,
  isBlank,
  keyFromLabel,
  normalizeOptions,
  optionsOf,
  presentValues,
  rolesOf,
  typeChangeCheck,
  validatePropertyValues,
  type PropertyChange,
  type PropertyConfig,
  type PropertyDef,
  type PropertyIssue,
  type PropertyValues,
} from './properties.logic';
import type { CreatePropertyDtoType, ListPropertiesQueryDtoType, UpdatePropertyDtoType } from './properties.dto';

// =============================================================================
// T17 property engine service. Extends the Wave C custom fields
// (CustomFieldDefinition + <Model>.customFields JSON) to every object in
// properties.entities.ts. Every query is scoped by institutionId.
// =============================================================================

export interface PropertyActor {
  userId: string | null;
  role: string;
  /** T6 branch limit (null = every branch). */
  branchIds?: string[] | null;
  governed?: boolean;
  rights?: Rights;
}

/** Background jobs and internal callers: full rights. */
export const SYSTEM_ACTOR: PropertyActor = { userId: null, role: 'ADMIN', branchIds: null, governed: false };

export async function actorOf(req: Request): Promise<PropertyActor> {
  const user = req.user;
  if (!user) return SYSTEM_ACTOR;
  const access = req.access ?? (req.tenantId ? await getAccess(user.sub, req.tenantId, user.role) : undefined);
  return {
    userId: user.sub,
    role: user.role,
    branchIds: access?.branchIds ?? null,
    governed: access?.governed ?? false,
    rights: access?.rights,
  };
}

const isAdmin = (role: string) => role === 'ADMIN' || role === 'SUPER_ADMIN';

export function adapterOrThrow(entity: string): EntityAdapter {
  const adapter = getAdapter(entity);
  if (!adapter) throw new ValidationError(`Unknown object "${entity}"`);
  return adapter;
}

/** Object-level rights for the generic values endpoints. */
export function assertObjectAccess(adapter: EntityAdapter, actor: PropertyActor, action: 'view' | 'edit'): void {
  if (isAdmin(actor.role)) return;
  const granted = !!adapter.feature && !!actor.governed && hasRight(actor.rights, adapter.feature, action);
  // T6 elevation: a right ticked for the role opens what ADMIN may use.
  if (!adapter.roles.includes(actor.role)) {
    if (granted) return;
    throw new ForbiddenError('You do not have access to this record');
  }
  if (adapter.feature && actor.governed && !granted) throw new PermissionDeniedError(adapter.feature, action);
}

// ── definitions ─────────────────────────────────────────────────────────────

const definitionSelect = {
  id: true,
  entity: true,
  key: true,
  label: true,
  labelBn: true,
  type: true,
  options: true,
  required: true,
  sortOrder: true,
  groupId: true,
  description: true,
  placeholder: true,
  helpText: true,
  defaultValue: true,
  isUnique: true,
  isSystem: true,
  archivedAt: true,
  visibility: true,
  viewRoles: true,
  editRoles: true,
  branchIds: true,
  showOnCreate: true,
  showOnEdit: true,
  showInTable: true,
  validation: true,
  config: true,
  createdById: true,
  updatedById: true,
  createdAt: true,
  updatedAt: true,
} as const;

type DefinitionRow = Prisma.CustomFieldDefinitionGetPayload<{ select: typeof definitionSelect }>;

/**
 * All definitions of an object (archived included), ordered. Before the
 * migration is applied the table/columns may be missing: [] keeps object
 * writes working exactly as before.
 */
export async function loadDefinitions(institutionId: string, entity: string): Promise<DefinitionRow[]> {
  try {
    return await prisma.customFieldDefinition.findMany({
      where: { institutionId, entity },
      select: definitionSelect,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2021' || error.code === 'P2022')) return [];
    throw error;
  }
}

/** Client shape: options always as [{value,label,labelBn}], config without the server counter. */
export function toDefinitionDto(row: DefinitionRow) {
  const { counter: _counter, ...config } = configOf(row) as PropertyConfig;
  return { ...row, options: optionsOf(row), config: Object.keys(config).length ? config : null };
}

/** Number of records with a value, per key (one query per object). */
export async function usageCounts(institutionId: string, adapter: EntityAdapter): Promise<Record<string, number>> {
  const rows = await prisma.$queryRaw<{ k: string; n: bigint | number }[]>(Prisma.sql`
    SELECT e.key AS k, count(*) AS n
    FROM ${Prisma.raw(adapter.fromSql)}
    CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(t."customFields") = 'object' THEN t."customFields" ELSE '{}'::jsonb END) e
    WHERE ${Prisma.raw(adapter.institutionColumn)} = ${institutionId}
      AND e.value NOT IN ('null'::jsonb, '[]'::jsonb, '""'::jsonb)
    GROUP BY e.key`);
  return Object.fromEntries(rows.map((r) => [r.k, Number(r.n)]));
}

async function usageOf(institutionId: string, entity: string, key: string): Promise<number> {
  return (await usageCounts(institutionId, adapterOrThrow(entity)))[key] ?? 0;
}

export async function listDefinitions(institutionId: string, query: ListPropertiesQueryDtoType, actor: PropertyActor) {
  const adapter = adapterOrThrow(query.entity);
  const manager = isAdmin(actor.role) || (actor.governed && hasRight(actor.rights, 'properties', 'view'));
  const [rows, groups, usage] = await Promise.all([
    loadDefinitions(institutionId, adapter.key),
    prisma.propertyGroup.findMany({ where: { institutionId, entity: adapter.key }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    manager ? usageCounts(institutionId, adapter) : Promise.resolve({} as Record<string, number>),
  ]);
  const search = query.search?.toLowerCase();
  const definitions = rows
    .filter((d) => query.includeArchived || !d.archivedAt)
    .filter((d) => manager || canViewProperty(d, actor.role))
    .filter((d) => !query.type || d.type === query.type)
    .filter((d) => !query.groupId || (query.groupId === 'none' ? !d.groupId : d.groupId === query.groupId))
    .filter(
      (d) =>
        !search ||
        d.label.toLowerCase().includes(search) ||
        d.key.includes(search) ||
        (d.labelBn ?? '').toLowerCase().includes(search) ||
        (d.description ?? '').toLowerCase().includes(search),
    )
    .map((d) => ({
      ...toDefinitionDto(d),
      usage: usage[d.key] ?? 0,
      canView: canViewProperty(d, actor.role),
      canEdit: canEditProperty(d, actor.role),
    }));
  return { definitions, groups };
}

async function findDefinition(institutionId: string, id: string): Promise<DefinitionRow> {
  const row = await prisma.customFieldDefinition.findFirst({ where: { id, institutionId }, select: definitionSelect });
  if (!row) throw new NotFoundError('Property not found');
  return row;
}

const SENSITIVE = /\b(nid|national[ _]?id|passport|birth[ _]?(reg|certificate)|bank|account[ _]?(no|number)|salary|tin)\b/i;
const UNIQUE_TYPES = ['text', 'phone', 'email', 'url', 'number', 'autoId'];
const NO_DEFAULT_TYPES = ['file', 'image', 'user', 'record', 'autoId', 'formula'];

type ConfigInput = Omit<PropertyConfig, 'options'> & { options?: unknown[] };

interface DefinitionInput {
  type: string;
  label: string;
  options?: string[] | null;
  config?: ConfigInput | null;
  isUnique?: boolean;
  defaultValue?: unknown;
  validation?: Record<string, unknown> | null;
  groupId?: string | null;
  branchIds?: string[] | null;
  viewRoles?: string[] | null;
  editRoles?: string[] | null;
  visibility?: string;
}

/** Semantic checks shared by create and update. Returns the cleaned config. */
async function checkDefinition(
  institutionId: string,
  entity: string,
  key: string,
  input: DefinitionInput,
  previousConfig: PropertyConfig,
): Promise<{ config: PropertyConfig | null; legacyOptions: string[] | null }> {
  const issues: PropertyIssue[] = [];
  const type = input.type;
  const config = { ...(input.config ?? {}) } as PropertyConfig;

  // Options (config.options wins; legacy string[] still accepted).
  let legacyOptions: string[] | null = null;
  if (OPTION_TYPES.includes(type as never)) {
    const { options, error } = normalizeOptions(input.config?.options ?? input.options ?? previousConfig.options ?? []);
    if (error) issues.push({ field: 'config.options', message: error });
    if (options.length === 0) issues.push({ field: 'config.options', message: 'Add at least one option' });
    config.options = options;
    legacyOptions = options.map((o) => o.value);
  } else delete config.options;

  if (type === 'record') {
    const target = config.target ?? previousConfig.target;
    if (!target || !getAdapter(target)) issues.push({ field: 'config.target', message: 'Choose which object this property links to' });
    else config.target = target;
  } else delete config.target;

  if (type === 'autoId') {
    const format = config.format ?? previousConfig.format ?? '{0000}';
    const err = checkAutoIdFormat(format);
    if (err) issues.push({ field: 'config.format', message: err });
    config.format = format;
    // The counter survives edits; it never goes backwards.
    if (previousConfig.counter) config.counter = previousConfig.counter;
  } else {
    delete config.format;
    delete config.counter;
  }

  if (type === 'formula') {
    const expression = config.expression ?? previousConfig.expression ?? '';
    const defs = await loadDefinitions(institutionId, entity);
    const numericKeys = defs.filter((d) => !d.archivedAt && d.key !== key && NUMERIC_TYPES.includes(d.type as never)).map((d) => d.key);
    const err = checkFormula(expression, numericKeys);
    if (err) issues.push({ field: 'config.expression', message: err });
    config.expression = expression;
  } else delete config.expression;

  if (type !== 'file') delete config.maxFiles;

  if (input.isUnique && !UNIQUE_TYPES.includes(type)) {
    issues.push({ field: 'isUnique', message: `A ${type} property can't be unique` });
  }

  if (input.defaultValue !== undefined && input.defaultValue !== null && input.defaultValue !== '') {
    if (NO_DEFAULT_TYPES.includes(type)) issues.push({ field: 'defaultValue', message: `A ${type} property can't have a default value` });
    else {
      const { error } = coerceValue({ key, label: input.label, type, required: false, config, options: legacyOptions, validation: input.validation }, input.defaultValue);
      if (error) issues.push({ field: 'defaultValue', message: `Default value: ${error}` });
    }
  }

  const pattern = input.validation?.pattern;
  if (typeof pattern === 'string' && pattern) {
    try {
      new RegExp(pattern, 'u');
    } catch {
      issues.push({ field: 'validation.pattern', message: 'The pattern is not a valid regular expression' });
    }
  }

  if (input.groupId) {
    const group = await prisma.propertyGroup.findFirst({ where: { id: input.groupId, institutionId, entity }, select: { id: true } });
    if (!group) issues.push({ field: 'groupId', message: 'Group not found for this object' });
  }

  if (input.branchIds?.length) {
    const found = await prisma.branch.count({ where: { institutionId, id: { in: input.branchIds } } });
    if (found !== new Set(input.branchIds).size) issues.push({ field: 'branchIds', message: 'One or more branches were not found' });
  }

  if (input.editRoles?.some((r) => r === 'STUDENT' || r === 'GUARDIAN')) {
    issues.push({ field: 'editRoles', message: 'Students and guardians can only be given view access' });
  }

  if (issues.length) throw new ValidationError('Property validation failed', issues);
  return { config: Object.keys(config).length ? config : null, legacyOptions };
}

const jsonOrNull = (v: unknown) => (v === undefined || v === null ? Prisma.DbNull : (v as Prisma.InputJsonValue));
const listOrNull = (v: string[] | null | undefined) => (v && v.length ? (v as Prisma.InputJsonValue) : Prisma.DbNull);

export async function createDefinition(institutionId: string, data: CreatePropertyDtoType, actor: PropertyActor) {
  const adapter = adapterOrThrow(data.entity);
  const key = data.key ?? keyFromLabel(data.label);
  if (!PROPERTY_KEY_PATTERN.test(key)) throw new ValidationError('Choose a key made of lowercase letters, digits and underscores');
  if (await prisma.customFieldDefinition.findFirst({ where: { institutionId, entity: adapter.key, key }, select: { id: true } })) {
    throw new ConflictError(`A property with key '${key}' already exists on ${adapter.label}`);
  }
  // Sensitive data (NID, bank, salary…) starts admin-only unless chosen otherwise.
  const visibility = data.visibility ?? (SENSITIVE.test(`${key} ${data.label}`) ? 'ADMIN_ONLY' : 'ALL_STAFF');
  const { config, legacyOptions } = await checkDefinition(institutionId, adapter.key, key, { ...data, visibility }, {});

  const last = await prisma.customFieldDefinition.findFirst({
    where: { institutionId, entity: adapter.key },
    orderBy: { sortOrder: 'desc' },
    select: { sortOrder: true },
  });
  const created = await prisma.customFieldDefinition.create({
    data: {
      institutionId,
      entity: adapter.key,
      key,
      label: data.label,
      labelBn: data.labelBn || null,
      type: data.type,
      options: legacyOptions ? legacyOptions : Prisma.DbNull,
      required: data.type === 'autoId' || data.type === 'formula' ? false : data.required,
      sortOrder: data.sortOrder ?? (last ? last.sortOrder + 10 : 0),
      groupId: data.groupId || null,
      description: data.description || null,
      placeholder: data.placeholder || null,
      helpText: data.helpText || null,
      defaultValue: data.defaultValue === '' ? Prisma.DbNull : jsonOrNull(data.defaultValue),
      isUnique: data.type === 'autoId' ? true : data.isUnique,
      visibility,
      viewRoles: listOrNull(data.viewRoles),
      editRoles: listOrNull(data.editRoles),
      branchIds: listOrNull(data.branchIds),
      showOnCreate: data.showOnCreate,
      showOnEdit: data.showOnEdit,
      showInTable: data.showInTable,
      validation: jsonOrNull(data.validation),
      config: jsonOrNull(config),
      createdById: actor.userId,
      updatedById: actor.userId,
    },
    select: definitionSelect,
  });
  logger.info('Property created', { institutionId, entity: adapter.key, key });
  return toDefinitionDto(created);
}

export async function updateDefinition(institutionId: string, id: string, data: UpdatePropertyDtoType, actor: PropertyActor) {
  const existing = await findDefinition(institutionId, id);
  if (existing.isSystem && data.type && data.type !== existing.type) throw new ValidationError("A system property's type can't be changed");
  const type = data.type ?? existing.type;
  if (type !== existing.type) {
    const usage = await usageOf(institutionId, existing.entity, existing.key);
    const check = typeChangeCheck(existing.type, type, usage);
    if (!check.ok) throw new ValidationError(check.message, [{ field: 'type', message: check.message }]);
  }
  const previousConfig = configOf(existing);
  const label = data.label ?? existing.label;
  // A type that can't be unique (e.g. text → textarea) drops the unique rule.
  if (type !== existing.type && data.isUnique === undefined && existing.isUnique && !UNIQUE_TYPES.includes(type)) data = { ...data, isUnique: false };
  const { config, legacyOptions } = await checkDefinition(
    institutionId,
    existing.entity,
    existing.key,
    {
      type,
      label,
      options: data.options,
      config: data.config === undefined ? (previousConfig as ConfigInput) : data.config,
      isUnique: data.isUnique ?? existing.isUnique,
      defaultValue: data.defaultValue === undefined ? existing.defaultValue : data.defaultValue,
      validation: (data.validation === undefined ? existing.validation : data.validation) as Record<string, unknown> | null,
      groupId: data.groupId,
      branchIds: data.branchIds,
      viewRoles: data.viewRoles,
      editRoles: data.editRoles,
    },
    previousConfig,
  );

  if (data.isUnique && !existing.isUnique) {
    const dupes = await duplicateCount(institutionId, adapterOrThrow(existing.entity), existing.key);
    if (dupes > 0) throw new ValidationError(`${dupes} value(s) of ${existing.label} are shared by more than one record. Fix them before making it unique.`);
  }

  const set = <K extends keyof UpdatePropertyDtoType>(k: K) => data[k] !== undefined;
  const updated = await prisma.customFieldDefinition.update({
    where: { id: existing.id },
    data: {
      ...(set('label') ? { label: data.label } : {}),
      ...(set('labelBn') ? { labelBn: data.labelBn || null } : {}),
      ...(set('type') ? { type } : {}),
      ...(set('required') ? { required: type === 'autoId' || type === 'formula' ? false : data.required } : {}),
      ...(set('sortOrder') ? { sortOrder: data.sortOrder } : {}),
      ...(set('groupId') ? { groupId: data.groupId || null } : {}),
      ...(set('description') ? { description: data.description || null } : {}),
      ...(set('placeholder') ? { placeholder: data.placeholder || null } : {}),
      ...(set('helpText') ? { helpText: data.helpText || null } : {}),
      ...(set('defaultValue') ? { defaultValue: data.defaultValue === '' ? Prisma.DbNull : jsonOrNull(data.defaultValue) } : {}),
      ...(set('isUnique') || type === 'autoId' ? { isUnique: type === 'autoId' ? true : data.isUnique } : {}),
      ...(set('visibility') ? { visibility: data.visibility } : {}),
      ...(set('viewRoles') ? { viewRoles: listOrNull(data.viewRoles) } : {}),
      ...(set('editRoles') ? { editRoles: listOrNull(data.editRoles) } : {}),
      ...(set('branchIds') ? { branchIds: listOrNull(data.branchIds) } : {}),
      ...(set('showOnCreate') ? { showOnCreate: data.showOnCreate } : {}),
      ...(set('showOnEdit') ? { showOnEdit: data.showOnEdit } : {}),
      ...(set('showInTable') ? { showInTable: data.showInTable } : {}),
      ...(set('validation') ? { validation: jsonOrNull(data.validation) } : {}),
      options: legacyOptions ? legacyOptions : Prisma.DbNull,
      config: jsonOrNull(config),
      updatedById: actor.userId,
    },
    select: definitionSelect,
  });
  return toDefinitionDto(updated);
}

async function duplicateCount(institutionId: string, adapter: EntityAdapter, key: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ n: bigint | number }[]>(Prisma.sql`
    SELECT count(*) AS n FROM (
      SELECT t."customFields" -> ${key} AS v
      FROM ${scopedFrom(adapter, institutionId)}
        AND t."customFields" -> ${key} IS NOT NULL AND t."customFields" -> ${key} <> 'null'::jsonb
      GROUP BY 1 HAVING count(*) > 1
    ) d`);
  return Number(rows[0]?.n ?? 0);
}

export async function archiveDefinition(institutionId: string, id: string, actor: PropertyActor) {
  const existing = await findDefinition(institutionId, id);
  if (existing.isSystem) throw new ValidationError("System properties can't be archived");
  const row = await prisma.customFieldDefinition.update({
    where: { id: existing.id },
    data: { archivedAt: existing.archivedAt ?? new Date(), updatedById: actor.userId },
    select: definitionSelect,
  });
  return toDefinitionDto(row);
}

export async function restoreDefinition(institutionId: string, id: string, actor: PropertyActor) {
  const existing = await findDefinition(institutionId, id);
  const row = await prisma.customFieldDefinition.update({
    where: { id: existing.id },
    data: { archivedAt: null, updatedById: actor.userId },
    select: definitionSelect,
  });
  return toDefinitionDto(row);
}

/** Hard delete only while no record has a value; otherwise archive (409 with the usage count). */
export async function deleteDefinition(institutionId: string, id: string) {
  const existing = await findDefinition(institutionId, id);
  if (existing.isSystem) throw new ValidationError("System properties can't be deleted");
  const usage = await usageOf(institutionId, existing.entity, existing.key);
  if (usage > 0) {
    throw new ConflictError(`${usage} record(s) have a value for ${existing.label}. Archive it instead, so the values are kept.`);
  }
  await prisma.customFieldDefinition.deleteMany({ where: { id: existing.id, institutionId } });
  return { id: existing.id, usage };
}

export async function reorderDefinitions(institutionId: string, entity: string, ids: string[], groupId?: string | null) {
  const adapter = adapterOrThrow(entity);
  if (groupId) {
    const group = await prisma.propertyGroup.findFirst({ where: { id: groupId, institutionId, entity: adapter.key }, select: { id: true } });
    if (!group) throw new NotFoundError('Group not found');
  }
  await prisma.$transaction(
    ids.map((id, index) =>
      prisma.customFieldDefinition.updateMany({
        where: { id, institutionId, entity: adapter.key },
        data: { sortOrder: index * 10, ...(groupId !== undefined ? { groupId: groupId || null } : {}) },
      }),
    ),
  );
  return (await loadDefinitions(institutionId, adapter.key)).map(toDefinitionDto);
}

// ── groups ──────────────────────────────────────────────────────────────────

type GroupSeed = [string, string];
const DEFAULT_GROUPS: Record<string, GroupSeed[]> = {
  STUDENT: [
    ['Personal', 'ব্যক্তিগত'],
    ['Identity', 'পরিচয়'],
    ['Contact & address', 'যোগাযোগ ও ঠিকানা'],
    ['Academic', 'একাডেমিক'],
    ['Guardian', 'অভিভাবক'],
    ['Medical', 'স্বাস্থ্য'],
    ['Other', 'অন্যান্য'],
  ],
  GUARDIAN: [
    ['Personal', 'ব্যক্তিগত'],
    ['Identity', 'পরিচয়'],
    ['Contact & address', 'যোগাযোগ ও ঠিকানা'],
    ['Work', 'পেশা'],
    ['Other', 'অন্যান্য'],
  ],
  FAMILY: [
    ['Household', 'পরিবার'],
    ['Contact & address', 'যোগাযোগ ও ঠিকানা'],
    ['Other', 'অন্যান্য'],
  ],
  ENQUIRY: [
    ['Lead details', 'লিডের তথ্য'],
    ['Contact', 'যোগাযোগ'],
    ['Source', 'উৎস'],
    ['Other', 'অন্যান্য'],
  ],
  TEACHER: [
    ['Personal', 'ব্যক্তিগত'],
    ['Identity', 'পরিচয়'],
    ['Contact & address', 'যোগাযোগ ও ঠিকানা'],
    ['Employment', 'চাকরি'],
    ['Education', 'শিক্ষাগত যোগ্যতা'],
    ['Bank & salary', 'ব্যাংক ও বেতন'],
    ['Other', 'অন্যান্য'],
  ],
};
DEFAULT_GROUPS.STAFF = DEFAULT_GROUPS.TEACHER;
const GENERIC_GROUPS: GroupSeed[] = [
  ['General', 'সাধারণ'],
  ['Other', 'অন্যান্য'],
];

export function defaultGroupsFor(entity: string): GroupSeed[] {
  return DEFAULT_GROUPS[entity] ?? GENERIC_GROUPS;
}

export function listGroups(institutionId: string, entity: string) {
  return prisma.propertyGroup.findMany({ where: { institutionId, entity }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
}

/** Creates the default groups of an object when it has none yet (never runs automatically). */
export async function ensureDefaultGroups(institutionId: string, entity: string) {
  const adapter = adapterOrThrow(entity);
  const count = await prisma.propertyGroup.count({ where: { institutionId, entity: adapter.key } });
  if (count === 0) {
    await prisma.propertyGroup.createMany({
      data: defaultGroupsFor(adapter.key).map(([name, nameBn], i) => ({ institutionId, entity: adapter.key, name, nameBn, sortOrder: i * 10, isSystem: true })),
      skipDuplicates: true,
    });
  }
  return listGroups(institutionId, adapter.key);
}

export async function createGroup(institutionId: string, data: { entity: string; name: string; nameBn?: string | null }) {
  const adapter = adapterOrThrow(data.entity);
  if (await prisma.propertyGroup.findFirst({ where: { institutionId, entity: adapter.key, name: data.name }, select: { id: true } })) {
    throw new ConflictError(`A group called "${data.name}" already exists`);
  }
  const last = await prisma.propertyGroup.findFirst({ where: { institutionId, entity: adapter.key }, orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } });
  return prisma.propertyGroup.create({
    data: { institutionId, entity: adapter.key, name: data.name, nameBn: data.nameBn || null, sortOrder: last ? last.sortOrder + 10 : 0 },
  });
}

export async function updateGroup(institutionId: string, id: string, data: { name?: string; nameBn?: string | null }) {
  const group = await prisma.propertyGroup.findFirst({ where: { id, institutionId } });
  if (!group) throw new NotFoundError('Group not found');
  if (data.name && data.name !== group.name) {
    const clash = await prisma.propertyGroup.findFirst({ where: { institutionId, entity: group.entity, name: data.name }, select: { id: true } });
    if (clash) throw new ConflictError(`A group called "${data.name}" already exists`);
  }
  return prisma.propertyGroup.update({
    where: { id: group.id },
    data: { ...(data.name ? { name: data.name } : {}), ...(data.nameBn !== undefined ? { nameBn: data.nameBn || null } : {}) },
  });
}

/** Properties of a deleted group become ungrouped (FK SET NULL); nothing else changes. */
export async function deleteGroup(institutionId: string, id: string) {
  const group = await prisma.propertyGroup.findFirst({ where: { id, institutionId }, select: { id: true } });
  if (!group) throw new NotFoundError('Group not found');
  await prisma.$transaction([
    prisma.customFieldDefinition.updateMany({ where: { institutionId, groupId: group.id }, data: { groupId: null } }),
    prisma.propertyGroup.delete({ where: { id: group.id } }),
  ]);
}

export async function reorderGroups(institutionId: string, entity: string, ids: string[]) {
  const adapter = adapterOrThrow(entity);
  await prisma.$transaction(
    ids.map((id, index) => prisma.propertyGroup.updateMany({ where: { id, institutionId, entity: adapter.key }, data: { sortOrder: index * 10 } })),
  );
  return listGroups(institutionId, adapter.key);
}

// ── values ──────────────────────────────────────────────────────────────────

export interface WriteOptions {
  existing?: unknown;
  isCreate: boolean;
  actor?: PropertyActor;
  /** Branch of the record (branch-limited properties). */
  recordBranchId?: string | null;
  /** Excluded from uniqueness checks (the record being updated). */
  recordId?: string;
  /** 'all' (object forms, legacy behaviour) or 'sent' (partial PATCH). */
  requiredMode?: 'all' | 'sent';
}

const failed = (issues: PropertyIssue[]) => new ValidationError('Custom field validation failed', issues);

/** Next auto-ID: atomic counter in the definition's config (row lock), skipping values already taken. */
async function nextAutoId(institutionId: string, adapter: EntityAdapter, def: DefinitionRow): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const rows = await prisma.$queryRaw<{ counter: number }[]>(Prisma.sql`
      UPDATE "CustomFieldDefinition"
      SET "config" = jsonb_set(
        CASE WHEN jsonb_typeof("config") = 'object' THEN "config" ELSE '{}'::jsonb END,
        '{counter}',
        to_jsonb(COALESCE(("config" ->> 'counter')::int, 0) + 1)
      )
      WHERE "id" = ${def.id} AND "institutionId" = ${institutionId}
      RETURNING ("config" ->> 'counter')::int AS counter`);
    const counter = rows[0]?.counter;
    if (!counter) throw new NotFoundError('Property not found');
    const value = formatAutoId(configOf(def).format, counter);
    if (!(await valueTaken(institutionId, adapter, def.key, value))) return value;
  }
  throw new ConflictError(`Could not generate a free ${def.label}`);
}

async function valueTaken(institutionId: string, adapter: EntityAdapter, key: string, value: unknown, excludeId?: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT t."id" AS id FROM ${scopedFrom(adapter, institutionId)}
      AND t."customFields" -> ${key} = ${JSON.stringify(value)}::jsonb
      AND t."id" <> ${excludeId ?? ''}
    LIMIT 1`);
  return rows.length > 0;
}

/** Labels for user/record values and existence of files, users and records — changed keys only. */
async function checkReferences(
  institutionId: string,
  defs: DefinitionRow[],
  values: PropertyValues,
  changes: PropertyChange[],
): Promise<PropertyIssue[]> {
  const issues: PropertyIssue[] = [];
  const byKey = new Map(defs.map((d) => [d.key, d]));
  for (const change of changes) {
    const def = byKey.get(change.key);
    const value = values[change.key];
    if (!def || value === undefined || value === null) continue;
    const field = `customFields.${def.key}`;
    if (def.type === 'file' || def.type === 'image') {
      const ids = Array.isArray(value) ? (value as string[]) : [value as string];
      const found = await prisma.fileObject.count({ where: { institutionId, id: { in: ids }, deletedAt: null } });
      if (found !== ids.length) issues.push({ field, message: `${def.label}: file not found` });
    } else if (def.type === 'user') {
      const ref = value as { id: string; label: string };
      const user = await prisma.user.findFirst({
        where: { id: ref.id, institutionId, role: { notIn: ['STUDENT', 'GUARDIAN'] } },
        select: { firstName: true, lastName: true },
      });
      if (!user) issues.push({ field, message: `${def.label}: staff member not found` });
      else values[def.key] = { id: ref.id, label: `${user.firstName} ${user.lastName}`.trim() };
    } else if (def.type === 'record') {
      const target = getAdapter(configOf(def).target ?? '');
      const ref = value as { id: string; label: string };
      const row = target ? await delegate(target).findFirst({ where: target.where(institutionId, ref.id), select: target.select }) : null;
      if (!row || !target) issues.push({ field, message: `${def.label}: record not found` });
      else values[def.key] = { id: ref.id, label: target.labelOf(row) };
    }
  }
  return issues;
}

/**
 * Validates a submission for an object write and returns the JSON to store
 * (undefined = leave the column untouched) plus the changed keys.
 */
export async function prepareValues(
  entity: string,
  institutionId: string,
  submitted: unknown,
  opts: WriteOptions,
): Promise<{ values: PropertyValues | undefined; changes: PropertyChange[] }> {
  if (!opts.isCreate && submitted === undefined) return { values: undefined, changes: [] };
  const adapter = adapterOrThrow(entity);
  const defs = await loadDefinitions(institutionId, adapter.key);
  if (defs.length === 0) {
    if (submitted === undefined) return { values: undefined, changes: [] };
    const existing = opts.existing && typeof opts.existing === 'object' ? (opts.existing as PropertyValues) : {};
    return { values: existing, changes: [] };
  }
  const actor = opts.actor ?? SYSTEM_ACTOR;
  const applies = (d: PropertyDef) => appliesToBranch(d, opts.recordBranchId, actor.branchIds);
  const { values, issues, changes } = validatePropertyValues(defs, submitted ?? {}, {
    existing: opts.existing,
    isCreate: opts.isCreate,
    enforceRequired: true,
    requireOnlySent: opts.requiredMode === 'sent',
    canEdit: (d) => canEditProperty(d, actor.role),
    applies,
  });
  if (issues.length) throw failed(issues);

  const refIssues = await checkReferences(institutionId, defs, values, changes);
  if (refIssues.length) throw failed(refIssues);

  // Unique values (changed keys only).
  const uniqueIssues: PropertyIssue[] = [];
  for (const change of changes) {
    const def = defs.find((d) => d.key === change.key);
    if (!def?.isUnique || isBlank(values[def.key])) continue;
    if (await valueTaken(institutionId, adapter, def.key, values[def.key], opts.recordId)) {
      uniqueIssues.push({ field: `customFields.${def.key}`, message: `${def.label} "${String(values[def.key])}" is already used by another record` });
    }
  }
  if (uniqueIssues.length) throw new ConflictError(uniqueIssues.map((i) => i.message).join('; '));

  // Auto IDs: handed out once, when the record has none yet.
  for (const def of defs) {
    if (def.type !== 'autoId' || def.archivedAt || !applies(def) || !isBlank(values[def.key])) continue;
    values[def.key] = await nextAutoId(institutionId, adapter, def);
    changes.push({ key: def.key, oldValue: null, newValue: values[def.key] });
  }
  return { values, changes };
}

/** Writes one RecordActivity row per changed key. Best effort: never fails the save. */
export async function recordPropertyChanges(
  institutionId: string,
  entity: string,
  entityId: string,
  changes: PropertyChange[],
  actorId: string | null | undefined,
): Promise<void> {
  if (!changes.length) return;
  try {
    const defs = await loadDefinitions(institutionId, entity);
    const byKey = new Map(defs.map((d) => [d.key, d]));
    await prisma.recordActivity.createMany({
      data: changes.slice(0, 100).map((c) => ({
        institutionId,
        entityType: entity,
        entityId,
        action: 'property_changed',
        field: c.key,
        oldValue: jsonOrNull(c.oldValue),
        newValue: jsonOrNull(c.newValue),
        summary: `${byKey.get(c.key)?.label ?? c.key} changed`,
        actorId: actorId ?? null,
      })),
    });
  } catch (error) {
    logger.warn('Could not record property activity', { institutionId, entity, entityId, error: (error as Error).message });
  }
}

/** Any other timeline entry (document uploaded, status changed, note…). Best effort. */
export async function logRecordActivity(
  institutionId: string,
  entity: string,
  entityId: string,
  action: string,
  extra: { summary?: string; field?: string; oldValue?: unknown; newValue?: unknown; actorId?: string | null } = {},
): Promise<void> {
  try {
    await prisma.recordActivity.create({
      data: {
        institutionId,
        entityType: entity,
        entityId,
        action,
        field: extra.field ?? null,
        oldValue: jsonOrNull(extra.oldValue),
        newValue: jsonOrNull(extra.newValue),
        summary: extra.summary ?? null,
        actorId: extra.actorId ?? null,
      },
    });
  } catch (error) {
    logger.warn('Could not record activity', { institutionId, entity, entityId, error: (error as Error).message });
  }
}

/**
 * Returns a function that turns stored values into what this viewer may see
 * (hidden properties removed, formulas computed). Loads definitions once, so
 * it is cheap to apply to every row of a list.
 */
export async function viewerPresenter(institutionId: string, entity: string, actor: PropertyActor) {
  const defs = (await loadDefinitions(institutionId, entity)).filter((d) => !d.archivedAt);
  return (stored: unknown, recordBranchId?: string | null): Record<string, unknown> =>
    presentValues(defs, stored, (d) => canViewProperty(d, actor.role) && appliesToBranch(d, recordBranchId, actor.branchIds));
}

/** Convenience for one object row: replaces row.customFields with the viewer's values. */
export async function presentRow<T extends { customFields?: unknown } | null>(
  institutionId: string,
  entity: string,
  actor: PropertyActor,
  row: T,
  recordBranchId?: string | null,
): Promise<T> {
  if (!row || !('customFields' in row)) return row;
  const present = await viewerPresenter(institutionId, entity, actor);
  return { ...row, customFields: present(row.customFields, recordBranchId) };
}

export async function presentRows<T extends { customFields?: unknown }>(
  institutionId: string,
  entity: string,
  actor: PropertyActor,
  rows: T[],
  branchOf?: (row: T) => string | null | undefined,
): Promise<T[]> {
  if (!rows.length) return rows;
  const present = await viewerPresenter(institutionId, entity, actor);
  return rows.map((r) => ('customFields' in r ? { ...r, customFields: present(r.customFields, branchOf?.(r)) } : r));
}

async function loadRecord(institutionId: string, adapter: EntityAdapter, id: string) {
  const row = await delegate(adapter).findFirst({
    where: adapter.where(institutionId, id),
    select: { ...adapter.select, customFields: true },
  });
  if (!row) throw new NotFoundError('Record not found');
  return { row, branchId: adapter.branchOf?.(row) ?? null, label: adapter.labelOf(row) };
}

export async function getRecordValues(institutionId: string, entity: string, id: string, actor: PropertyActor) {
  const adapter = adapterOrThrow(entity);
  assertObjectAccess(adapter, actor, 'view');
  const { row, branchId, label } = await loadRecord(institutionId, adapter, id);
  const defs = (await loadDefinitions(institutionId, adapter.key)).filter((d) => !d.archivedAt);
  const applies = (d: PropertyDef) => appliesToBranch(d, branchId, actor.branchIds);
  const values = presentValues(defs, row.customFields, (d) => canViewProperty(d, actor.role) && applies(d));
  const editable = defs.filter((d) => applies(d) && canEditProperty(d, actor.role)).map((d) => d.key);
  return { record: { id, label, branchId }, values, editable };
}

export async function patchRecordValues(institutionId: string, entity: string, id: string, input: Record<string, unknown>, actor: PropertyActor) {
  const adapter = adapterOrThrow(entity);
  assertObjectAccess(adapter, actor, 'edit');
  const { row, branchId } = await loadRecord(institutionId, adapter, id);
  const { values, changes } = await prepareValues(adapter.key, institutionId, input, {
    existing: row.customFields,
    isCreate: false,
    actor,
    recordBranchId: branchId,
    recordId: id,
    requiredMode: 'sent',
  });
  if (values !== undefined && changes.length) {
    await delegate(adapter).update({ where: { id }, data: { customFields: values as Prisma.InputJsonValue } });
    await recordPropertyChanges(institutionId, adapter.key, id, changes, actor.userId);
  }
  return getRecordValues(institutionId, adapter.key, id, actor);
}

export async function listActivity(
  institutionId: string,
  entity: string,
  id: string,
  actor: PropertyActor,
  query: { limit: number; before?: string },
) {
  const adapter = adapterOrThrow(entity);
  assertObjectAccess(adapter, actor, 'view');
  const { branchId } = await loadRecord(institutionId, adapter, id);
  const defs = await loadDefinitions(institutionId, adapter.key);
  const byKey = new Map(defs.map((d) => [d.key, d]));
  const rows = await prisma.recordActivity.findMany({
    where: { institutionId, entityType: adapter.key, entityId: id, ...(query.before ? { createdAt: { lt: new Date(query.before) } } : {}) },
    orderBy: { createdAt: 'desc' },
    take: query.limit,
  });
  // Changes of properties the viewer can't see are hidden.
  const visible = rows.filter((r) => {
    if (r.action !== 'property_changed' || !r.field) return true;
    const def = byKey.get(r.field);
    return !!def && canViewProperty(def, actor.role) && appliesToBranch(def, branchId, actor.branchIds);
  });
  const actorIds = [...new Set(visible.map((r) => r.actorId).filter((x): x is string => !!x))];
  const users = actorIds.length
    ? await prisma.user.findMany({ where: { id: { in: actorIds }, institutionId }, select: { id: true, firstName: true, lastName: true } })
    : [];
  const names = new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));
  return visible.map((r) => {
    const def = r.field ? byKey.get(r.field) : undefined;
    return {
      ...r,
      fieldLabel: def?.label ?? null,
      fieldLabelBn: def?.labelBn ?? null,
      fieldType: def?.type ?? null,
      actorName: r.actorId ? names.get(r.actorId) ?? null : null,
    };
  });
}

export function listObjects() {
  return listAdapters().map((a) => ({ key: a.key, label: a.label, labelBn: a.labelBn, category: a.category }));
}

/** Roles a definition is limited to (for docs/UI). */
export function describeAccess(def: PropertyDef) {
  return { visibility: def.visibility ?? 'ALL_STAFF', viewRoles: rolesOf(def.viewRoles), editRoles: rolesOf(def.editRoles) };
}
