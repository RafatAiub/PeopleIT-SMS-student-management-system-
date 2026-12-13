import { z } from 'zod';
import { ListToolsQueryShape } from '../data-tools/dataTools.where';
import { banglaNameSchema, bdLocalMobileRequired, nidSchema } from '../../utils/bdFields';

// =============================================================================
// Guardian DTOs — Zod validation schemas
// =============================================================================

export const CreateGuardianDto = z.object({
  firstName: z.string().min(1, 'First name is required').max(100),
  lastName: z.string().min(1, 'Last name is required').max(100),
  relationship: z.string().min(1, 'Relationship is required').max(50),
  // Track D: BD mobile (stored as 01XXXXXXXXX)
  phone: bdLocalMobileRequired,
  email: z.string().email().optional(),
  address: z.string().max(500).optional(),
  occupation: z.string().max(100).optional(),
  // Track D: 10, 13 or 17 digits
  nidNumber: nidSchema,
  nameBn: banglaNameSchema,
  dateOfBirth: z.coerce.date().optional().nullable(),
  gender: z.preprocess((val) => typeof val === 'string' ? val.toUpperCase() : val, z.enum(['MALE', 'FEMALE', 'OTHER'])).optional().nullable(),
  avatarUrl: z.string().optional().nullable(),
  // T17 custom properties (validated by the property engine)
  customFields: z.record(z.unknown()).optional().nullable(),
});

export const UpdateGuardianDto = CreateGuardianDto.partial();

export const GuardianQueryDto = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().optional(),
  // Track G: field/property filters and sort (see data-tools).
  ...ListToolsQueryShape,
});

export const GuardianIdParamDto = z.object({
  id: z.string().min(1, 'Invalid guardian ID'),
});

export const LinkGuardianDto = z.object({
  guardianId: z.string().min(1, 'Invalid guardian ID'),
  relationship: z.string().max(50).optional(),
  isPrimary: z.boolean().default(false),
});

export const LinkParamsDto = z.object({
  id: z.string().min(1, 'Invalid student ID'),
  guardianId: z.string().min(1, 'Invalid guardian ID'),
});

export type CreateGuardianDtoType = z.infer<typeof CreateGuardianDto>;
export type UpdateGuardianDtoType = z.infer<typeof UpdateGuardianDto>;
export type GuardianQueryDtoType = z.infer<typeof GuardianQueryDto>;
export type LinkGuardianDtoType = z.infer<typeof LinkGuardianDto>;
