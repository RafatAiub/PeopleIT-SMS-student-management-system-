import { z } from 'zod';
import { isPlausibleTrxId } from './trxFormat';

const PROVIDERS = ['BKASH', 'NAGAD', 'ROCKET'] as const;

// ── Settings ──────────────────────────────────────────────────────────────────

export const UpdateFeeManualPaySettingsSchema = z.object({
  enabled: z.boolean(),
  bkashNumber: z.string().trim().max(20).nullable().optional(),
  nagadNumber: z.string().trim().max(20).nullable().optional(),
  rocketNumber: z.string().trim().max(20).nullable().optional(),
  instructions: z.string().trim().max(1000).nullable().optional(),
});
export type UpdateFeeManualPaySettingsDto = z.infer<typeof UpdateFeeManualPaySettingsSchema>;

// ── Submit ────────────────────────────────────────────────────────────────────

// trx-receipt: the provider's usual shape is only a warning (checkTrxId in the
// service). Here we refuse only what cannot be a TrxID at all.
export const SubmitFeePaymentSchema = z
  .object({
    invoiceId: z.string().min(1),
    provider: z.enum(PROVIDERS),
    senderNumber: z
      .string()
      .trim()
      .regex(/^(?:\+?88)?01[3-9]\d{8}$/, 'Enter the number you paid from (01XXXXXXXXX)'),
    trxId: z
      .string()
      .transform((v) => v.replace(/[\s-]+/g, '').toUpperCase()),
    amount: z.number().positive().max(1_000_000),
    paidAt: z.string().datetime(),
    note: z.string().trim().max(500).optional(),
    screenshotFileId: z.string().trim().min(1).max(60).optional(),
  })
  .superRefine((v, ctx) => {
    if (!isPlausibleTrxId(v.trxId)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['trxId'], message: 'Enter the TrxID from the payment SMS (letters and numbers only)' });
    }
    if (new Date(v.paidAt).getTime() > Date.now() + 10 * 60_000) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['paidAt'], message: 'Payment time cannot be in the future' });
    }
  });
export type SubmitFeePaymentDto = z.infer<typeof SubmitFeePaymentSchema>;

// ── List query ────────────────────────────────────────────────────────────────

export const ListSubmissionsQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'ALL']).default('PENDING'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  studentId: z.string().optional(),
});
export type ListSubmissionsQueryDto = z.infer<typeof ListSubmissionsQuerySchema>;

// ── Review ────────────────────────────────────────────────────────────────────

export const RejectSubmissionSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});
export type RejectSubmissionDto = z.infer<typeof RejectSubmissionSchema>;
