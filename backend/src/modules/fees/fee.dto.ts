import { z } from 'zod';
import { HAS_BANGLA_LETTER } from '../../utils/bdFields';

// Track D: fee head type (board / BD school fee heads)
export const FEE_HEAD_TYPES = [
  'TUITION', 'ADMISSION', 'SESSION', 'DEVELOPMENT', 'EXAM', 'BOARD_REGISTRATION', 'ID_CARD', 'TRANSPORT', 'HOSTEL', 'OTHER',
] as const;

export const CreateFeeCategorySchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
  amount: z.number().positive('Amount must be positive'),
  frequency: z.enum(['MONTHLY', 'TERM', 'ONE_TIME', 'ANNUAL']),
  feeHeadType: z.preprocess((v) => (v === '' ? null : v), z.enum(FEE_HEAD_TYPES).nullable().optional()),
  nameBn: z.preprocess(
    (v) => (v === '' ? null : v),
    z.string().trim().max(100).refine((t) => HAS_BANGLA_LETTER.test(t), 'Use Bangla script for the Bangla name').nullable().optional(),
  ),
});

export const UpdateFeeCategorySchema = CreateFeeCategorySchema.partial();

export const CreateInvoiceItemSchema = z
  .object({
    feeCategoryId: z.string().min(1, 'Fee Category ID is required'),
    description: z.string().min(1, 'Description is required'),
    amount: z.number().nonnegative(),
    discount: z.number().nonnegative().default(0),
  })
  // money-fixes 12: a line can never go below zero (it would quietly
  // discount the other lines of the invoice).
  .refine((i) => Math.round(i.discount * 100) <= Math.round(i.amount * 100), {
    message: 'Discount cannot be more than the line amount',
    path: ['discount'],
  });

export const CreateInvoiceSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
  dueDate: z.string().datetime('Invalid due date format'),
  notes: z.string().optional(),
  items: z.array(CreateInvoiceItemSchema).min(1, 'At least one item is required'),
  // Wave C: apply the student's active concessions as line discounts (default on).
  applyConcessions: z.boolean().optional(),
});

export const RecordPaymentSchema = z.object({
  amount: z.number().positive('Payment amount must be positive'),
  // Wallet payments (bKash/Nagad TrxIDs) go through the counter or the TrxID
  // approval, which check for reuse; this endpoint records Cash / Bank only.
  method: z.enum(['CASH', 'BANK_TRANSFER']),
  transactionRef: z.string().optional(),
  notes: z.string().optional(),
});

// Wave C — online payments. `method` and `callbackUrl` are the original
// fields; `amount` (partial payment, defaults to the full due) is new.
export const InitiateOnlinePaymentSchema = z.object({
  method: z.enum(['BKASH', 'NAGAD', 'SSLCOMMERZ']),
  callbackUrl: z.string().max(2000).optional(),
  amount: z.number().positive().optional(),
});

export const DemoConfirmSchema = z.object({
  outcome: z.enum(['success', 'failure']),
});

export const TxnIdParamSchema = z.object({ txnId: z.string().min(1) });
export const PaymentIdParamSchema = z.object({ paymentId: z.string().min(1) });
