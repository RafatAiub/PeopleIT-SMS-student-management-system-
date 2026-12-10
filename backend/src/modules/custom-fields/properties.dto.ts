import { z } from 'zod';
import { ENTITY_KEYS } from './properties.entities';
import { PROPERTY_KEY_PATTERN, PROPERTY_TYPES, VISIBILITIES } from './properties.logic';

// =============================================================================
// T17 property engine DTOs — /api/v1/properties
// =============================================================================

export const EntityEnum = z.enum(ENTITY_KEYS);
export const PropertyTypeEnum = z.enum(PROPERTY_TYPES);

/** Roles a property can be shown to / edited by (ADMIN always can). */
export const PROPERTY_ROLES = ['TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT', 'STUDENT', 'GUARDIAN'] as const;
const RoleList = z.array(z.enum(PROPERTY_ROLES)).max(PROPERTY_ROLES.length);

const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).optional().nullable();

const OptionDto = z.object({
  value: text(100).optional(),
  label: text(100).min(1, 'Every option needs a label'),
  labelBn: optText(100),
});

const ValidationDto = z
  .object({
    min: z.union([z.number(), z.string().max(30)]).optional().nullable(),
    max: z.union([z.number(), z.string().max(30)]).optional().nullable(),
    minLength: z.number().int().min(0).max(5000).optional().nullable(),
    maxLength: z.number().int().min(1).max(5000).optional().nullable(),
    pattern: z.string().max(200).optional().nullable(),
    decimals: z.number().int().min(0).max(6).optional().nullable(),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/, 'Currency must be a 3-letter code like BDT')
      .transform((s) => s.toUpperCase())
      .optional()
      .nullable(),
  })
  .strip();

// `counter` is server-owned and never accepted from a client.
const ConfigDto = z
  .object({
    options: z.array(OptionDto).max(200).optional(),
    target: EntityEnum.optional(),
    format: z.string().trim().max(40).optional(),
    expression: z.string().trim().max(500).optional(),
    maxFiles: z.number().int().min(1).max(20).optional(),
  })
  .strip();

const common = {
  label: text(100).min(1, 'Label is required'),
  labelBn: optText(100),
  type: PropertyTypeEnum,
  groupId: z.string().min(1).max(40).optional().nullable(),
  description: optText(500),
  placeholder: optText(150),
  helpText: optText(500),
  required: z.boolean(),
  isUnique: z.boolean(),
  defaultValue: z.unknown().optional(),
  visibility: z.enum(VISIBILITIES),
  viewRoles: RoleList.optional().nullable(),
  editRoles: RoleList.optional().nullable(),
  branchIds: z.array(z.string().min(1).max(40)).max(100).optional().nullable(),
  showOnCreate: z.boolean(),
  showOnEdit: z.boolean(),
  showInTable: z.boolean(),
  validation: ValidationDto.optional().nullable(),
  config: ConfigDto.optional().nullable(),
  /** Legacy (pre-T17) option list: plain strings. */
  options: z.array(text(100).min(1)).max(200).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).max(100000),
};

export const CreatePropertyDto = z.object({
  entity: EntityEnum,
  key: z
    .string()
    .trim()
    .regex(PROPERTY_KEY_PATTERN, 'Key must be lowercase letters, digits and underscores, starting with a letter')
    .optional(),
  ...common,
  required: common.required.default(false),
  isUnique: common.isUnique.default(false),
  visibility: common.visibility.optional(),
  showOnCreate: common.showOnCreate.default(true),
  showOnEdit: common.showOnEdit.default(true),
  showInTable: common.showInTable.default(false),
  sortOrder: common.sortOrder.optional(),
});

// key and entity are immutable: stored values are keyed by them.
export const UpdatePropertyDto = z.object(common).partial();

export const ListPropertiesQueryDto = z.object({
  entity: EntityEnum,
  search: z.string().trim().max(100).optional(),
  type: PropertyTypeEnum.optional(),
  groupId: z.string().max(40).optional(),
  includeArchived: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});

export const ReorderPropertiesDto = z.object({
  entity: EntityEnum,
  /** Property ids in their new order (within groupId when given). */
  ids: z.array(z.string().min(1).max(40)).min(1).max(500),
  /** Moves every listed property into this group (null = no group). */
  groupId: z.string().min(1).max(40).optional().nullable(),
});

export const GroupDto = z.object({
  entity: EntityEnum,
  name: text(80).min(1, 'Group name is required'),
  nameBn: optText(80),
});
export const UpdateGroupDto = z.object({ name: text(80).min(1).optional(), nameBn: optText(80) });
export const EntityQueryDto = z.object({ entity: EntityEnum });
export const EntityBodyDto = z.object({ entity: EntityEnum });
export const ReorderGroupsDto = z.object({ entity: EntityEnum, ids: z.array(z.string().min(1).max(40)).min(1).max(100) });

export const IdParamDto = z.object({ id: z.string().min(1).max(40) });
export const RecordParamDto = z.object({ entity: EntityEnum, id: z.string().min(1).max(40) });
export const PatchValuesDto = z.object({ values: z.record(z.unknown()) });
export const ActivityQueryDto = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  before: z.string().datetime().optional(),
});

export type CreatePropertyDtoType = z.infer<typeof CreatePropertyDto>;
export type UpdatePropertyDtoType = z.infer<typeof UpdatePropertyDto>;
export type ListPropertiesQueryDtoType = z.infer<typeof ListPropertiesQueryDto>;
