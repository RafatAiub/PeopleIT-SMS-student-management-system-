import { z } from 'zod';

// =============================================================================
// school-groups — request schemas. Invalid input → 422. A school is never
// named in the body of a school-side action: the caller's own institution
// (from the token) is always the one that accepts, declines or leaves.
// =============================================================================

const id = z.string().trim().min(1).max(64);
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const GroupIdParamDto = z.object({ id });
export const GroupSchoolParamDto = z.object({ id, institutionId: id });
export const GroupMemberParamDto = z.object({ id, userId: id });

export const CreateGroupDto = z.object({ name: z.string().trim().min(2).max(120) });
export type CreateGroupDtoType = z.infer<typeof CreateGroupDto>;

export const UpdateGroupDto = CreateGroupDto;
export type UpdateGroupDtoType = CreateGroupDtoType;

export const AddSchoolDto = z.object({ institutionId: id });
export const AddMemberDto = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

export const DashboardQueryDto = z
  .object({ from: dateKey.optional(), to: dateKey.optional() })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: '"from" must be on or before "to"', path: ['from'] });
export type DashboardQueryDtoType = z.infer<typeof DashboardQueryDto>;
