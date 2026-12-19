import { z } from 'zod';
import { normalizeBdMobile } from '../../utils/phone';
import { PERIOD_RE } from './platformBilling.logic';

// =============================================================================
// P1 platform billing DTOs. Money is accepted as a number (taka, max 2
// decimals) and converted to paisa in the service.
// =============================================================================

const money = z.coerce
  .number()
  .min(0, 'Amount cannot be negative')
  .max(10_000_000, 'Amount is too large')
  .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, 'At most 2 decimal places');

const positiveMoney = money.refine((v) => v > 0, 'Amount must be greater than zero');

const period = z.string().trim().regex(PERIOD_RE, 'Use YYYY-MM');
const isoDay = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const UpsertBillingProfileDto = z
  .object({
    isActive: z.boolean().default(true),
    pricingModel: z.enum(['FLAT', 'PER_STUDENT', 'SLAB']),
    flatAmount: money.nullable().optional(),
    perStudentRate: money.nullable().optional(),
    minimumCharge: money.default(0),
    discountType: z.enum(['PERCENT', 'FIXED']).nullable().optional(),
    discountValue: money.nullable().optional(),
    discountNote: optionalText(200),
    dueDay: z.coerce.number().int().min(1).max(28).default(10),
    billingStartMonth: period,
    serviceStartDate: isoDay.nullable().optional(),
    firstMonthMode: z.enum(['PRORATE', 'FREE', 'FULL']).default('PRORATE'),
    freeMonths: z.coerce.number().int().min(0).max(24).default(0),
    remindSms: z.boolean().default(true),
    remindEmail: z.boolean().default(true),
    smsLanguage: z.enum(['bn', 'en']).default('bn'),
    autoRestrictAfterDays: z.coerce.number().int().min(1).max(365).nullable().optional(),
    billingPhone: z
      .string()
      .trim()
      .max(20)
      .nullable()
      .optional()
      .refine((v) => !v || normalizeBdMobile(v) !== null, 'Enter a valid Bangladeshi mobile number (01XXXXXXXXX)'),
    billingEmail: z.string().trim().toLowerCase().email('Enter a valid email').max(200).nullable().optional().or(z.literal('')),
    notes: optionalText(2000),
    reason: optionalText(500),
  })
  .superRefine((v, ctx) => {
    if (v.pricingModel === 'FLAT' && !(Number(v.flatAmount) > 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['flatAmount'], message: 'Monthly amount is required for flat pricing' });
    }
    if (v.pricingModel === 'PER_STUDENT' && !(Number(v.perStudentRate) > 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['perStudentRate'], message: 'Rate per student is required' });
    }
    if (v.discountType === 'PERCENT' && Number(v.discountValue) > 100) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['discountValue'], message: 'A percentage discount cannot exceed 100' });
    }
    if (v.discountType && !(Number(v.discountValue) > 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['discountValue'], message: 'Enter the discount amount' });
    }
  });
export type UpsertBillingProfileDtoType = z.infer<typeof UpsertBillingProfileDto>;

export const SetOverrideDto = z
  .object({
    level: z.enum(['ACTIVE', 'RESTRICTED', 'DISABLED']).nullable(),
    reason: z.string().trim().max(500).optional(),
    keep: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.level && !(v.reason && v.reason.length >= 3)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['reason'], message: 'A reason is required' });
    }
  });
export type SetOverrideDtoType = z.infer<typeof SetOverrideDto>;

export const GenerateInvoicesDto = z.object({
  institutionId: z.string().trim().min(1).optional(),
  period: period.optional(),
});
export type GenerateInvoicesDtoType = z.infer<typeof GenerateInvoicesDto>;

export const InvoiceLineInputDto = z.object({
  description: z.string().trim().min(1).max(200),
  quantity: z.coerce.number().min(0).max(1_000_000),
  // Negative = a discount line.
  unitPrice: z.coerce
    .number()
    .min(-10_000_000)
    .max(10_000_000)
    .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, 'At most 2 decimal places'),
});

export const EditInvoiceLinesDto = z.object({
  lines: z.array(InvoiceLineInputDto).min(1).max(30),
  dueDate: isoDay.optional(),
  reason: z.string().trim().min(3, 'A reason is required').max(500),
});
export type EditInvoiceLinesDtoType = z.infer<typeof EditInvoiceLinesDto>;

export const ReasonDto = z.object({ reason: z.string().trim().min(3, 'A reason is required').max(500) });
export type ReasonDtoType = z.infer<typeof ReasonDto>;

export const ListInvoicesQueryDto = z.object({
  status: z.string().trim().optional(), // comma-separated
  period: period.optional(),
  institutionId: z.string().trim().optional(),
  q: z.string().trim().max(100).optional(),
  overdueOnly: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  format: z.enum(['csv', 'xlsx']).optional(),
});
export type ListInvoicesQueryDtoType = z.infer<typeof ListInvoicesQueryDto>;

export const ManualPaymentDto = z.object({
  method: z.enum(['CASH', 'BANK_TRANSFER', 'BKASH_PERSONAL', 'NAGAD_PERSONAL', 'OTHER']),
  amount: positiveMoney,
  reference: optionalText(120),
  note: optionalText(500),
  paidAt: isoDay.optional(),
  notify: z.boolean().default(true),
});
export type ManualPaymentDtoType = z.infer<typeof ManualPaymentDto>;

export const CheckoutDto = z
  .object({
    gateway: z.enum(['BKASH', 'SSLCOMMERZ']),
    invoiceId: z.string().trim().min(1).optional(),
    payAll: z.boolean().optional(),
  })
  .refine((v) => !!v.invoiceId || v.payAll === true, { message: 'Choose an invoice or pay all', path: ['invoiceId'] });
export type CheckoutDtoType = z.infer<typeof CheckoutDto>;

export const DemoConfirmDto = z.object({ outcome: z.enum(['success', 'failure']) });

export const CollectionsQueryDto = z.object({
  q: z.string().trim().max(100).optional(),
  assignee: z.string().trim().optional(), // user id | 'me' | 'none'
  accessLevel: z.enum(['ACTIVE', 'RESTRICTED', 'DISABLED']).optional(),
  overdueOnly: z.enum(['true', 'false']).optional(),
  sort: z.enum(['amount', 'daysOverdue', 'nextFollowUp', 'name', 'lastContact']).default('daysOverdue'),
});
export type CollectionsQueryDtoType = z.infer<typeof CollectionsQueryDto>;

export const AddActivityDto = z
  .object({
    type: z.enum(['CALL', 'NOTE', 'PROMISE_TO_PAY']),
    callOutcome: z.enum(['REACHED', 'NO_ANSWER', 'PROMISED', 'REFUSED', 'WRONG_NUMBER']).optional(),
    body: optionalText(2000),
    promiseDate: isoDay.optional(),
    nextFollowUpAt: isoDay.nullable().optional(),
    assigneeUserId: z.string().trim().nullable().optional(),
    invoiceId: z.string().trim().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'CALL' && !v.callOutcome) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['callOutcome'], message: 'Choose the call outcome' });
    }
    if (v.type === 'PROMISE_TO_PAY' && !v.promiseDate) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['promiseDate'], message: 'Enter the promised payment date' });
    }
    if (v.type === 'NOTE' && !v.body) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['body'], message: 'Write the note' });
    }
  });
export type AddActivityDtoType = z.infer<typeof AddActivityDto>;

// ── P1b manual bKash / Nagad payments ───────────────────────────────────────

const bdMobile = z
  .string()
  .trim()
  .max(20)
  .refine((v) => normalizeBdMobile(v) !== null, 'Enter a valid Bangladeshi mobile number (01XXXXXXXXX)');
const optionalMobile = z
  .string()
  .trim()
  .max(20)
  .nullable()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => !v || normalizeBdMobile(v) !== null, 'Enter a valid Bangladeshi mobile number (01XXXXXXXXX)');
const receiverType = z.enum(['PERSONAL', 'MERCHANT', 'AGENT']).nullable().optional();

export const ManualPaySettingsDto = z
  .object({
    enabled: z.boolean(),
    bkashNumber: optionalMobile,
    bkashType: receiverType,
    nagadNumber: optionalMobile,
    nagadType: receiverType,
    rocketNumber: z
      .string()
      .trim()
      .max(20)
      .nullable()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => !v || /^01\d{9}\d?$/.test(v.replace(/[\s-]/g, '')), 'Enter the Rocket number (01XXXXXXXXX or 01XXXXXXXXXX)'),
    rocketType: receiverType,
    bankName: optionalText(100),
    bankAccountName: optionalText(100),
    bankAccountNumber: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .optional()
      .transform((v) => (v ? v.replace(/\s+/g, '') : null))
      .refine((v) => !v || /^[0-9A-Za-z-]{6,40}$/.test(v), 'Enter the bank account number'),
    bankBranch: optionalText(100),
    instructionsEn: optionalText(3000),
    instructionsBn: optionalText(3000),
  })
  .superRefine((v, ctx) => {
    if (v.enabled && !v.bkashNumber && !v.nagadNumber && !v.rocketNumber && !v.bankAccountNumber) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['bkashNumber'], message: 'Add at least one receiving number or bank account before turning manual payment on' });
    }
  });
export type ManualPaySettingsDtoType = z.infer<typeof ManualPaySettingsDto>;

export const ManualPaySubmitDto = z
  .object({
    kind: z.enum(['INVOICE', 'SMS_PACK']),
    invoiceId: z.string().trim().min(1).max(60).optional(),
    packId: z.string().trim().min(1).max(60).optional(),
    provider: z.enum(['BKASH', 'NAGAD', 'ROCKET', 'BANK']),
    // A mobile number for bKash / Nagad / Rocket; the sender's name or account for a bank transfer.
    senderNumber: z.string().trim().min(2).max(80),
    trxId: z.string().trim().min(6, 'Enter the TrxID').max(30),
    amount: positiveMoney,
    paidAt: z.string().trim().min(10).max(40),
    screenshotUrl: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => !v || /^https:\/\/[^\s]+$/i.test(v), 'Use a full https:// link'),
    note: optionalText(500),
  })
  .superRefine((v, ctx) => {
    if (v.provider !== 'BANK' && normalizeBdMobile(v.senderNumber) === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['senderNumber'], message: 'Enter a valid Bangladeshi mobile number (01XXXXXXXXX)' });
    }
    if (v.kind === 'INVOICE' && !v.invoiceId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['invoiceId'], message: 'Choose the bill you paid' });
    if (v.kind === 'SMS_PACK' && !v.packId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['packId'], message: 'Choose the SMS pack you paid for' });
  });
export type ManualPaySubmitDtoType = z.infer<typeof ManualPaySubmitDto>;

export const ManualPayApproveDto = z.object({
  // Invoices only: credit less than submitted (partial). Never above the due.
  creditAmount: positiveMoney.optional(),
  note: optionalText(500),
});
export type ManualPayApproveDtoType = z.infer<typeof ManualPayApproveDto>;

export const ManualPayListQueryDto = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'ALL']).default('PENDING'),
  institutionId: z.string().trim().optional(),
  q: z.string().trim().max(60).optional(),
});
export type ManualPayListQueryDtoType = z.infer<typeof ManualPayListQueryDto>;

// ── PeopleNIT price list (2026-12-19) ───────────────────────────────────────
// Row checks (sorted, first = 0, no negatives) live in priceList.logic
// validateSlabs, so the service returns one readable 400 message.
export const UpdatePriceListDto = z.object({
  slabs: z.array(z.object({ minStudents: z.number(), rate: z.number(), minimum: z.number() })).min(1).max(20),
  supportPhone: z.string().trim().max(20).nullable().optional(),
  supportWhatsapp: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional()
    .refine((v) => !v || /^\+?\d{10,15}$/.test(v.replace(/[\s-]/g, '')), 'Enter the WhatsApp number with country code, e.g. 8801711000000'),
});
export type UpdatePriceListDtoType = z.infer<typeof UpdatePriceListDto>;

// ── Plan upgrades (2026-12-19) ──────────────────────────────────────────────
export const UpgradeRequestDto = z.object({ note: z.string().trim().max(1000).nullable().optional() });
export const UpgradeRequestListDto = z.object({ status: z.enum(['OPEN', 'DONE', 'DISMISSED']).optional() });
export const UpgradeInstitutionDto = z.object({ firstMonthFree: z.boolean().default(true) });

