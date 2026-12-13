import { z } from 'zod';

export const CreateExamBaseDto = z.object({
  name: z.string().min(1, 'Exam name is required').max(100),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  isActive: z.boolean().default(true),
});

export const CreateExamDto = CreateExamBaseDto.refine((data) => {
  return data.endDate >= data.startDate;
}, {
  message: 'End date must be greater than or equal to start date',
  path: ['endDate'],
});

export const UpdateExamDto = CreateExamBaseDto.partial();

export const ExamQueryDto = z.object({
  search: z.string().optional(),
  isActive: z.coerce.boolean().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export const SingleExamResultEntryDto = z.object({
  studentId: z.string().min(1, 'Invalid student ID'),
  subject: z.string().min(1, 'Subject is required').max(100),
  marksObtained: z.number().min(0, 'Marks cannot be negative').max(1000),
  maxMarks: z.number().min(1, 'Max marks must be at least 1').max(1000).default(100),
  // grade is always server-computed from marks — see computeGrade() in
  // utils/grading.ts — never accepted as client input.
  remarks: z.string().max(200).optional().nullable(),
  // Track D: board-style parts (all optional). When any part is sent, the
  // parts must add up to marksObtained.
  cqMarks: z.number().min(0).max(1000).optional().nullable(),
  mcqMarks: z.number().min(0).max(1000).optional().nullable(),
  practicalMarks: z.number().min(0).max(1000).optional().nullable(),
  caMarks: z.number().min(0).max(1000).optional().nullable(),
  isAbsent: z.boolean().optional(),
}).refine((data) => {
  return data.marksObtained <= data.maxMarks;
}, {
  message: 'Marks obtained cannot exceed max marks',
  path: ['marksObtained'],
}).refine((data) => {
  const parts = [data.cqMarks, data.mcqMarks, data.practicalMarks, data.caMarks].filter((v): v is number => typeof v === 'number');
  if (parts.length === 0) return true;
  const sum = parts.reduce((a, b) => a + b, 0);
  return Math.abs(sum - data.marksObtained) < 0.01;
}, {
  message: 'CQ + MCQ + practical + CA must add up to marks obtained',
  path: ['marksObtained'],
}).refine((data) => !data.isAbsent || data.marksObtained === 0, {
  message: 'An absent student must have 0 marks',
  path: ['marksObtained'],
});

export const SubmitExamResultsDto = z.object({
  examId: z.string().min(1, 'Invalid exam ID'),
  results: z.array(SingleExamResultEntryDto).nonempty('At least one result record is required'),
});

export const ExamResultQueryDto = z.object({
  examId: z.string().min(1).optional(),
  studentId: z.string().min(1).optional(),
  subject: z.string().optional(),
  classId: z.string().min(1).optional(),
  sectionId: z.string().min(1).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(1000).default(20),
});

// Staff-facing class/section marksheet (distinct from the STUDENT/GUARDIAN
// self-service GET /results/me). classId/sectionId (not className/sectionName)
// to match ExamResultQueryDto's existing convention above — Student's
// classId/sectionId are real cuid FKs, not free-text names.
export const MarksheetQueryDto = z.object({
  examId: z.string().min(1, 'Invalid exam ID'),
  classId: z.string().min(1, 'Invalid class ID'),
  sectionId: z.string().min(1, 'Invalid section ID').optional(),
});

// Class/section can be addressed by id or by name (the marks-entry UI works
// with names, the student module with ids) — at least one class selector.
const ClassScopeFields = {
  classId: z.string().min(1).optional(),
  className: z.string().trim().min(1).max(100).optional(),
  sectionId: z.string().min(1).optional(),
  sectionName: z.string().trim().min(1).max(100).optional(),
};
const requireClass = (d: { classId?: string; className?: string }) => Boolean(d.classId || d.className);
const requireClassMessage = { message: 'classId or className is required', path: ['className'] };

export const MeritListQueryDto = z
  .object({
    examId: z.string().min(1, 'Invalid exam ID'),
    ...ClassScopeFields,
    rankBy: z.enum(['total', 'percent']).default('total'),
  })
  .refine(requireClass, requireClassMessage);

export const ClassAnalyticsQueryDto = z
  .object({
    examId: z.string().min(1, 'Invalid exam ID'),
    ...ClassScopeFields,
  })
  .refine(requireClass, requireClassMessage);

export const StudentIdParamDto = z.object({
  // A cuid, or "me" for the signed-in STUDENT.
  studentId: z.string().min(1, 'Invalid student ID'),
});

export const ExamIdParamDto = z.object({
  id: z.string().min(1, 'Invalid exam ID'),
});

export const ResultIdParamDto = z.object({
  id: z.string().min(1, 'Invalid result ID'),
});

export type CreateExamDtoType = z.infer<typeof CreateExamDto>;
export type UpdateExamDtoType = z.infer<typeof UpdateExamDto>;
export type ExamQueryDtoType = z.infer<typeof ExamQueryDto>;
export type SingleExamResultEntryDtoType = z.infer<typeof SingleExamResultEntryDto>;
export type SubmitExamResultsDtoType = z.infer<typeof SubmitExamResultsDto>;
export type ExamResultQueryDtoType = z.infer<typeof ExamResultQueryDto>;
export type MarksheetQueryDtoType = z.infer<typeof MarksheetQueryDto>;
export type MeritListQueryDtoType = z.infer<typeof MeritListQueryDto>;
export type ClassAnalyticsQueryDtoType = z.infer<typeof ClassAnalyticsQueryDto>;
