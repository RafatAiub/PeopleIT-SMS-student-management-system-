import { z } from 'zod';
import { COMMENT_MAX, MAX_ATTACHMENTS, POST_MAX } from './classDiscussions.logic';

// =============================================================================
// Class discussions — request schemas. Every id is re-checked against the
// caller's institution in the service. Invalid body → 422.
// =============================================================================

const id = z.string().trim().min(1).max(64);
const body = (max: number) =>
  z
    .string()
    .max(max * 2) // the trimmed/tidied length is checked below
    .transform((s) => s.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim())
    .refine((s) => s.length > 0, 'Write something first')
    .refine((s) => s.length <= max, `At most ${max} characters`);

export const IdParamDto = z.object({ id });

export const FeedQueryDto = z.object({
  classId: id,
  /** Staff: narrow to one section (class-wide posts are always included). */
  sectionId: id.optional(),
  /** Cursor: ISO time of the last post on the previous page. */
  before: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});
export type FeedQueryDtoType = z.infer<typeof FeedQueryDto>;

export const CreatePostDto = z.object({
  classId: id,
  sectionId: id.optional().nullable(),
  body: body(POST_MAX),
  attachmentFileIds: z.array(id).max(MAX_ATTACHMENTS).optional().default([]),
  commentsOff: z.boolean().optional().default(false),
});
export type CreatePostDtoType = z.infer<typeof CreatePostDto>;

export const UpdatePostDto = z
  .object({
    body: body(POST_MAX).optional(),
    pinned: z.boolean().optional(),
    commentsOff: z.boolean().optional(),
  })
  .refine((v) => v.body !== undefined || v.pinned !== undefined || v.commentsOff !== undefined, 'Nothing to change');
export type UpdatePostDtoType = z.infer<typeof UpdatePostDto>;

export const CreateCommentDto = z.object({ body: body(COMMENT_MAX) });
export type CreateCommentDtoType = z.infer<typeof CreateCommentDto>;

export const HideCommentDto = z.object({ hidden: z.boolean() });
