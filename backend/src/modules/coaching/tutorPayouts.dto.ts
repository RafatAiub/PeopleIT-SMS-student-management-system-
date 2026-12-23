import { z } from 'zod';
import { PAYOUT_METHODS } from './tutorPayouts.logic';

// =============================================================================
// Tutor sessions and payouts — request schemas. Every id is re-checked
// against the caller's institution in the service. Invalid body → 422.
// =============================================================================

const id = z.string().trim().min(1).max(64);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s, 'Not a real date');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) =>
  text(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const IdParamDto = z.object({ id });
export const MonthQueryDto = z.object({ month });
export type MonthQueryDtoType = z.infer<typeof MonthQueryDto>;

export const SessionQueryDto = z.object({
  month: month.optional(),
  batchId: id.optional(),
  tutorUserId: id.optional(),
  status: z.enum(['SUBMITTED', 'APPROVED', 'REJECTED']).optional(),
});
export type SessionQueryDtoType = z.infer<typeof SessionQueryDto>;

export const CreateSessionDto = z.object({
  batchId: id,
  /** Staff only: who ran it (a substitute). Defaults to the batch tutor, or to the tutor themself. */
  tutorUserId: id.optional().nullable(),
  date: day,
  startTime: time,
  endTime: time,
  topic: optText(200),
  note: optText(1000),
});
export type CreateSessionDtoType = z.infer<typeof CreateSessionDto>;

export const UpdateSessionDto = z.object({
  date: day.optional(),
  startTime: time.optional(),
  endTime: time.optional(),
  topic: optText(200),
  note: optText(1000),
});
export type UpdateSessionDtoType = z.infer<typeof UpdateSessionDto>;

export const RejectSessionDto = z.object({ reason: text(500).min(1, 'Give a reason') });

const adjustment = z.object({
  label: text(80).min(1, 'Give the adjustment a name'),
  // Negative = deduction (advance, absence). Rounded to the paisa.
  amount: z.coerce
    .number()
    .min(-10_000_000)
    .max(10_000_000)
    .transform((n) => Math.round(n * 100) / 100),
  reason: z.string().max(300),
});

export const AdjustPayoutDto = z.object({ adjustments: z.array(adjustment).max(20) });
export type AdjustPayoutDtoType = z.infer<typeof AdjustPayoutDto>;

export const PayPayoutDto = z.object({
  method: z.enum(PAYOUT_METHODS),
  paidAt: day,
  reference: optText(120),
});
export type PayPayoutDtoType = z.infer<typeof PayPayoutDto>;
