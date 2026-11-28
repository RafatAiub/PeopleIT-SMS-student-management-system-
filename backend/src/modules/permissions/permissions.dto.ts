import { z } from 'zod';
import { STAFF_ROLES } from './permissions.catalog';

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

/** A grid as sent by the editor; cleaned again by sanitizeRights(). */
export const RightsDto = z.record(z.string().max(40), z.array(z.string().max(20)).max(10));

export const StaffRoleParamDto = z.object({ role: z.enum(STAFF_ROLES as unknown as [string, ...string[]]) });
export const IdParamDto = z.object({ id: z.string().min(1).max(60) });

export const PutRoleRightsDto = z.object({ rights: RightsDto });

export const CreateCustomRoleDto = z.object({
  name: z.string().trim().min(2, 'Role name is too short').max(80),
  nameBn: z.preprocess(emptyToNull, z.string().trim().max(80).optional().nullable()),
  description: z.preprocess(emptyToNull, z.string().trim().max(300).optional().nullable()),
  baseRole: z.enum(STAFF_ROLES as unknown as [string, ...string[]]),
  /** Omitted ⇒ start from the base role's current grid. */
  rights: RightsDto.optional(),
});

export const UpdateCustomRoleDto = CreateCustomRoleDto.partial();

export const PutUserAccessDto = z
  .object({
    /** null clears the custom role; omitted leaves it unchanged. */
    customRoleId: z.preprocess(emptyToNull, z.string().min(1).max(60).nullable().optional()),
    /** [] ⇒ every branch (no limit); omitted leaves it unchanged. */
    branchIds: z.array(z.string().min(1).max(60)).max(50).optional(),
  })
  .refine((v) => v.customRoleId !== undefined || v.branchIds !== undefined, { message: 'Nothing to change' });

export type CreateCustomRoleDtoType = z.infer<typeof CreateCustomRoleDto>;
export type UpdateCustomRoleDtoType = z.infer<typeof UpdateCustomRoleDto>;
export type PutUserAccessDtoType = z.infer<typeof PutUserAccessDto>;
