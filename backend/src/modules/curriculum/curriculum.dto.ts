import { z } from 'zod';
import { HAS_BANGLA_LETTER } from '../../utils/bdFields';

export const SubjectOfferingQueryDto = z.object({
  className: z.string().min(1, 'className is required'),
  group: z.enum(['NONE', 'SCIENCE', 'COMMERCE', 'ARTS']).optional(),
});

export type SubjectOfferingQueryDtoType = z.infer<typeof SubjectOfferingQueryDto>;

// ── Subject CRUD (SubjectOffering — the class↔subject link — stays
// read-only; only the Subject catalogue itself is admin-manageable here) ──
export const CreateSubjectDto = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  // Track D: board subject code (e.g. "101") and Bangla name
  code: z.preprocess(
    (v) => (v === '' ? null : v),
    z.string().trim().regex(/^[A-Za-z0-9-]{1,10}$/, 'Subject code: up to 10 letters or digits').nullable().optional(),
  ),
  nameBn: z.preprocess(
    (v) => (v === '' ? null : v),
    z.string().trim().max(100).refine((t) => HAS_BANGLA_LETTER.test(t), 'Use Bangla script for the Bangla name').nullable().optional(),
  ),
});
export type CreateSubjectDtoType = z.infer<typeof CreateSubjectDto>;

export const UpdateSubjectDto = CreateSubjectDto.partial();
export type UpdateSubjectDtoType = z.infer<typeof UpdateSubjectDto>;

export const SubjectIdParamDto = z.object({
  id: z.string().min(1, 'Invalid subject ID'),
});
export type SubjectIdParamDtoType = z.infer<typeof SubjectIdParamDto>;

// ── Track D: subject type + board mark distribution on one offering ───────
export const SUBJECT_TYPES = ['COMPULSORY', 'GROUP', 'OPTIONAL_4TH', 'CO_CURRICULAR', 'RELIGION'] as const;
const part = z.preprocess((v) => (v === '' ? null : v), z.coerce.number().min(0).max(1000).nullable().optional());

export const UpdateOfferingDto = z
  .object({
    subjectType: z.preprocess((v) => (v === '' ? null : v), z.enum(SUBJECT_TYPES).nullable().optional()),
    cqMax: part,
    mcqMax: part,
    practicalMax: part,
    caMax: part,
    cqPass: part,
    mcqPass: part,
    practicalPass: part,
  })
  .superRefine((d, ctx) => {
    const pairs = [['cqPass', 'cqMax'], ['mcqPass', 'mcqMax'], ['practicalPass', 'practicalMax']] as const;
    for (const [pass, max] of pairs) {
      const p = d[pass];
      const m = d[max];
      if (p != null && m != null && p > m) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [pass], message: 'Pass mark cannot exceed the part maximum' });
      }
    }
  });
export type UpdateOfferingDtoType = z.infer<typeof UpdateOfferingDto>;

export const OfferingIdParamDto = z.object({ id: z.string().min(1, 'Invalid offering ID') });
