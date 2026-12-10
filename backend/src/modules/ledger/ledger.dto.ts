import { z } from 'zod';
import { isOwnFileUrl } from '../../utils/url';

// T8 ledger — request validation.

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const id = z.string().min(1).max(64);
const money = z.coerce.number().positive().max(1_000_000_000).refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'At most 2 decimals');
const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).optional().nullable().transform((v) => (v === undefined ? undefined : v || null));
const httpUrl = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => /^https?:\/\//i.test(v) || isOwnFileUrl(v), 'Use an uploaded file or an http(s) link')
  .optional()
  .nullable()
  .or(z.literal('').transform(() => null));
const intQ = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const method = z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9 _-]+$/);

export const IdParamDto = z.object({ id });

export const AccountDto = z.object({
  name: text(80).min(1),
  nameBn: optText(80),
  type: z.enum(['CASH', 'BANK', 'MOBILE_WALLET', 'ONLINE', 'OTHER']),
  provider: optText(60),
  walletKind: z.enum(['PERSONAL', 'MERCHANT']).optional().nullable(),
  accountNumber: optText(60),
  methods: z.array(method).max(20).optional(),
  openingBalance: z.coerce.number().min(-1_000_000_000).max(1_000_000_000).optional(),
  openingDate: day.optional().nullable(),
  isActive: z.boolean().optional(),
  sortOrder: intQ(0, 1000).optional(),
});
export const UpdateAccountDto = AccountDto.partial();

export const CategoryDto = z.object({
  type: z.enum(['INCOME', 'EXPENSE']),
  name: text(80).min(1),
  nameBn: optText(80),
  isActive: z.boolean().optional(),
  sortOrder: intQ(0, 1000).optional(),
});
export const UpdateCategoryDto = CategoryDto.omit({ type: true }).partial();

export const EntryDto = z
  .object({
    kind: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
    date: day,
    amount: money,
    accountId: id,
    toAccountId: id.optional().nullable(),
    categoryId: id.optional().nullable(),
    branchId: id.optional().nullable(),
    party: optText(120),
    reference: optText(120),
    attachmentUrl: httpUrl,
    note: optText(1000),
  })
  .superRefine((d, ctx) => {
    if (d.kind === 'TRANSFER' && !d.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Choose the account the money went to' });
    if (d.kind === 'TRANSFER' && d.toAccountId === d.accountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Choose two different accounts' });
    if (d.kind !== 'TRANSFER' && !d.categoryId) ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Choose a category' });
  });

export const UpdateEntryDto = z.object({
  date: day.optional(),
  amount: money.optional(),
  accountId: id.optional(),
  toAccountId: id.optional().nullable(),
  categoryId: id.optional().nullable(),
  branchId: id.optional().nullable(),
  party: optText(120),
  reference: optText(120),
  attachmentUrl: httpUrl,
  note: optText(1000),
});

export const EntryListQueryDto = z.object({
  kind: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']).optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  deleted: z.enum(['true', 'false']).optional(),
  from: day.optional(),
  to: day.optional(),
  categoryId: id.optional(),
  accountId: id.optional(),
  search: text(100).optional(),
  page: intQ(1, 100000).optional(),
  pageSize: intQ(1, 200).optional(),
});

export const RejectDto = z.object({ reason: text(500).min(1) });

export const SettingsDto = z.object({
  requireExpenseApproval: z.boolean().optional(),
  lockBeforeDate: day.optional().nullable(),
  defaultAccountId: id.optional().nullable(),
});

const SOURCES = ['FEE_PAYMENT', 'FEE_REVERSAL', 'FEE_REFUND', 'DONATION', 'DONATION_REFUND', 'DONATION_PAYOUT', 'PAYROLL', 'SMS_PURCHASE', 'PURCHASE', 'MANUAL', 'TRANSFER'] as const;

export const REPORT_KEYS = ['day-book', 'cash-book', 'account-statement', 'income-expense'] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];

export const ReportParamDto = z.object({ key: z.enum(REPORT_KEYS) });

export const ReportQueryDto = z.object({
  from: day.optional(),
  to: day.optional(),
  accountId: id.optional(),
  categoryKey: z.string().max(80).optional(),
  type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']).optional(),
  source: z.enum(SOURCES).optional(),
  branchId: id.optional(),
  search: text(100).optional(),
  page: intQ(1, 100000).optional(),
  pageSize: intQ(1, 500).optional(),
  format: z.enum(['json', 'xlsx', 'csv', 'pdf']).optional(),
  lang: z.enum(['en', 'bn']).optional(),
});
