import { z } from 'zod';
import { DOCUMENT_CATEGORIES, ENTITY_TYPES, FILE_PURPOSES } from './files.logic';

const id = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, 'Invalid id');
const category = z.enum(DOCUMENT_CATEGORIES as [string, ...string[]]);

export const UploadUrlSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().trim().max(150).optional().default(''),
  size: z.coerce.number().int().positive(),
  purpose: z.enum(FILE_PURPOSES),
  entityType: z.enum(ENTITY_TYPES).optional(),
  entityId: id.optional(),
  category: category.optional(),
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().max(2000).optional(),
});
export type UploadUrlBody = z.input<typeof UploadUrlSchema>;

export const UpdateFileSchema = z
  .object({
    title: z.string().trim().max(200).nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    category: category.nullable().optional(),
  })
  .refine((v) => v.title !== undefined || v.description !== undefined || v.category !== undefined, 'Nothing to update');
export type UpdateFileBody = z.infer<typeof UpdateFileSchema>;

export const ListFilesSchema = z.object({
  purpose: z.enum(FILE_PURPOSES).optional(),
  entityType: z.enum(ENTITY_TYPES).optional(),
  entityId: id.optional(),
  category: category.optional(),
  search: z.string().trim().max(100).optional(),
  deleted: z
    .union([z.literal('1'), z.literal('true'), z.literal('0'), z.literal('false')])
    .optional()
    .transform((v) => v === '1' || v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});
export type ListFilesQuery = z.infer<typeof ListFilesSchema>;
