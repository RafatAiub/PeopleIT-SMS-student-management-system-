import { z } from 'zod';
import { FEE_TYPES, TUTOR_PAY_TYPES, WEEKDAYS } from './coaching.logic';

// =============================================================================
// Coaching mode — request schemas. Every id is re-checked against the caller's
// institution in the service.
// =============================================================================

const id = z.string().trim().min(1).max(64);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Not a real date');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const money = z.coerce.number().min(0).max(10_000_000);
const optId = id.optional().nullable().transform((v) => v ?? null);

export const IdParamDto = z.object({ id });

const instalment = z.object({
  label: z.string().trim().min(1).max(60),
  amount: z.coerce.number().positive().max(10_000_000),
  dueDate: day,
});

const batchFields = {
  name: z.string().trim().min(1).max(120),
  course: z.string().trim().min(1).max(120),
  subjectId: optId,
  teacherId: optId,
  days: z.array(z.enum(WEEKDAYS)).max(7).transform((d) => [...new Set(d)]),
  startTime: time.optional().nullable(),
  endTime: time.optional().nullable(),
  startDate: day.optional().nullable(),
  endDate: day.optional().nullable(),
  seatLimit: z.coerce.number().int().min(1).max(10_000).optional().nullable(),
  feeAmount: money,
  feeType: z.enum(FEE_TYPES),
  instalments: z.array(instalment).max(24).optional().nullable(),
  feeCategoryId: optId,
  tutorPayType: z.enum(TUTOR_PAY_TYPES),
  tutorPayRate: money,
  smsReminders: z.boolean(),
  isActive: z.boolean(),
};

export const CreateBatchDto = z.object({
  ...batchFields,
  days: batchFields.days.default([]),
  feeType: batchFields.feeType.default('ONE_TIME'),
  tutorPayType: batchFields.tutorPayType.default('NONE'),
  tutorPayRate: batchFields.tutorPayRate.default(0),
  smsReminders: batchFields.smsReminders.default(false),
  isActive: batchFields.isActive.default(true),
});
export type CreateBatchDtoType = z.infer<typeof CreateBatchDto>;

export const UpdateBatchDto = z.object(batchFields).partial();
export type UpdateBatchDtoType = z.infer<typeof UpdateBatchDto>;

export const BatchQueryDto = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'archived', 'all']).optional(),
});
export type BatchQueryDtoType = z.infer<typeof BatchQueryDto>;

export const EnrolDto = z.object({
  studentId: id,
  generateInvoices: z.boolean().optional().default(true),
});
export type EnrolDtoType = z.infer<typeof EnrolDto>;

export const EnquiryEnrolDto = z.object({
  batchId: id,
  /** Overrides for the student name split from the enquiry. */
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().max(80).optional(),
  generateInvoices: z.boolean().optional().default(true),
});
export type EnquiryEnrolDtoType = z.infer<typeof EnquiryEnrolDto>;

export const StudentSearchDto = z.object({ search: z.string().trim().max(100).optional() });

export const ReminderRunDto = z.object({ dryRun: z.boolean().optional().default(false) });
export type ReminderRunDtoType = z.infer<typeof ReminderRunDto>;

export const MonthQueryDto = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM') });
export type MonthQueryDtoType = z.infer<typeof MonthQueryDto>;
