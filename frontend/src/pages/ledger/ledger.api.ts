import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';

// =============================================================================
// T8 general ledger — data layer (GET/POST /api/v1/ledger/...). Every school
// has it (no module switch); ADMIN and ACCOUNTANT only.
// =============================================================================

const KEY = ['ledger'] as const;

export type AccountType = 'CASH' | 'BANK' | 'MOBILE_WALLET' | 'ONLINE' | 'OTHER';
export type EntryKind = 'INCOME' | 'EXPENSE' | 'TRANSFER';
export type EntryStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type RowType = 'INCOME' | 'EXPENSE' | 'TRANSFER';
export type ReportKey = 'day-book' | 'cash-book' | 'account-statement' | 'income-expense';
export type ExportFormat = 'xlsx' | 'csv' | 'pdf';

export const ACCOUNT_TYPES: AccountType[] = ['CASH', 'BANK', 'MOBILE_WALLET', 'ONLINE', 'OTHER'];
export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  CASH: 'Cash',
  BANK: 'Bank',
  MOBILE_WALLET: 'Mobile wallet (bKash/Nagad)',
  ONLINE: 'Online gateway',
  OTHER: 'Other',
};

export const SOURCE_LABEL: Record<string, string> = {
  FEE_PAYMENT: 'Fee payment',
  FEE_REVERSAL: 'Fee reversal',
  FEE_REFUND: 'Fee refund',
  DONATION: 'Donation',
  DONATION_REFUND: 'Donation refund',
  DONATION_PAYOUT: 'Fund payout',
  PAYROLL: 'Salary',
  SMS_PURCHASE: 'SMS credits',
  PURCHASE: 'Stock purchase',
  MANUAL: 'Manual entry',
  TRANSFER: 'Transfer',
  OPENING: 'Opening balance',
};

export interface Account {
  id: string;
  name: string;
  nameBn: string | null;
  type: AccountType;
  provider: string | null;
  walletKind: 'PERSONAL' | 'MERCHANT' | null;
  accountNumber: string | null;
  methods: string[];
  openingBalance: number;
  openingDate: string | null;
  isActive: boolean;
  sortOrder: number;
  balance: number;
  isDefault: boolean;
  hasEntries: boolean;
}

export interface Category {
  id: string;
  type: 'INCOME' | 'EXPENSE';
  name: string;
  nameBn: string | null;
  isActive: boolean;
  sortOrder: number;
  entryCount: number;
}

export interface Entry {
  id: string;
  kind: EntryKind;
  status: EntryStatus;
  date: string;
  amount: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  branchId: string | null;
  party: string | null;
  reference: string | null;
  attachmentUrl: string | null;
  note: string | null;
  rejectReason: string | null;
  deletedAt: string | null;
  locked: boolean;
  account: { id: string; name: string; nameBn: string | null };
  toAccount: { id: string; name: string; nameBn: string | null } | null;
  category: { id: string; name: string; nameBn: string | null; type: string } | null;
}

export interface Bi {
  en: string;
  bn: string;
}

export interface LedgerRow {
  id: string;
  date: string;
  source: string;
  type: RowType;
  direction: 'IN' | 'OUT';
  amount: number;
  in: number;
  out: number;
  accountId: string;
  account: { id: string; name: string; nameBn: string | null } | null;
  categoryKey: string;
  category: Bi;
  party: string | null;
  reference: string | null;
  description: string | null;
  entryId: string | null;
}

export interface StatementLine {
  id: string;
  date: string;
  source: string;
  type: string;
  accountId: string;
  category: Bi;
  party: string | null;
  reference: string | null;
  description: string | null;
  in: number;
  out: number;
  balance: number;
  entryId: string | null;
  account?: string | null;
}

export interface Summary {
  today: string;
  month: string;
  thisMonth: { income: number; expense: number; net: number };
  lastMonth: { income: number; expense: number; net: number };
  balances: Array<{ id: string; name: string; nameBn: string | null; balance: number }>;
  totalBalance: number;
  pendingApprovals: number;
  lockBeforeDate: string | null;
  recent: LedgerRow[];
}

export interface Settings {
  requireExpenseApproval: boolean;
  lockBeforeDate: string | null;
  defaultAccountId: string | null;
}

export interface Options {
  accounts: Array<{ id: string; name: string; nameBn: string | null; type: AccountType; isActive: boolean }>;
  categories: Array<{ key: string; type: 'INCOME' | 'EXPENSE' | 'TRANSFER'; name: string; nameBn: string | null; system: boolean }>;
  branches: Array<{ id: string; name: string }>;
}

export interface DayBook {
  from: string;
  to: string;
  items: LedgerRow[];
  total: number;
  totalIn: number;
  totalOut: number;
  net: number;
}

export interface CashBook {
  from: string;
  to: string;
  opening: number;
  closing: number;
  totalIn: number;
  totalOut: number;
  days: Array<{ date: string; opening: number; receipts: number; payments: number; closing: number; lines: StatementLine[] }>;
}

export interface Statement {
  from: string;
  to: string;
  account: { id: string; name: string; nameBn?: string | null };
  opening: number;
  closing: number;
  totalIn: number;
  totalOut: number;
  lines: StatementLine[];
}

export interface IncomeExpense {
  from: string;
  to: string;
  months: string[];
  income: Array<{ key: string; name: string; nameBn: string; months: Record<string, number>; total: number }>;
  expense: Array<{ key: string; name: string; nameBn: string; months: Record<string, number>; total: number }>;
  monthTotals: Array<{ month: string; income: number; expense: number; net: number }>;
  totalIncome: number;
  totalExpense: number;
  net: number;
}

export interface ReportFilters {
  from?: string;
  to?: string;
  accountId?: string;
  categoryKey?: string;
  type?: RowType | '';
  branchId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { data?: { message?: string; errors?: { message?: string }[] } } };
  const first = Array.isArray(e?.response?.data?.errors) ? e.response?.data?.errors?.[0]?.message : undefined;
  return e?.response?.data?.message && e.response.data.message !== 'Validation failed' ? e.response.data.message : first || e?.response?.data?.message || fallback;
}

export function cleanParams<T extends object>(p: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v !== undefined && v !== null));
}

async function getData<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await apiClient.get(url, { params });
  return data?.data as T;
}

/* ── Queries ──────────────────────────────────────────────────────────────── */

export const useLedgerSummary = (enabled = true) => useQuery({ queryKey: [...KEY, 'summary'], enabled, queryFn: () => getData<Summary>('/ledger/summary') });
export const useLedgerOptions = () => useQuery({ queryKey: [...KEY, 'options'], queryFn: () => getData<Options>('/ledger/options') });
export const useLedgerSettings = () => useQuery({ queryKey: [...KEY, 'settings'], queryFn: () => getData<Settings>('/ledger/settings') });
export const useAccounts = () => useQuery({ queryKey: [...KEY, 'accounts'], queryFn: () => getData<Account[]>('/ledger/accounts') });
export const useCategories = () =>
  useQuery({ queryKey: [...KEY, 'categories'], queryFn: () => getData<{ categories: Category[]; system: Array<{ key: string; type: string; en: string; bn: string }> }>('/ledger/categories') });

export function useEntries(params: { kind?: EntryKind; status?: EntryStatus | ''; deleted?: boolean; from?: string; to?: string; search?: string; page?: number; pageSize?: number }) {
  return useQuery({
    queryKey: [...KEY, 'entries', params],
    queryFn: async () => {
      const { deleted, ...rest } = params;
      const { data } = await apiClient.get('/ledger/entries', { params: cleanParams({ ...rest, deleted: deleted ? 'true' : undefined }) });
      return { items: (data?.data ?? []) as Entry[], total: (data?.meta?.total ?? 0) as number, sum: (data?.sum ?? 0) as number };
    },
  });
}

export function useReport<T>(key: ReportKey, filters: ReportFilters, enabled = true) {
  return useQuery({ queryKey: [...KEY, 'report', key, filters], enabled, queryFn: () => getData<T>(`/ledger/reports/${key}`, cleanParams(filters)) });
}

/* ── Mutations ────────────────────────────────────────────────────────────── */

function useInvalidating<TVars, TResult = unknown>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

const send = async (method: 'post' | 'put' | 'delete', url: string, body?: unknown) => {
  const { data } = method === 'delete' ? await apiClient.delete(url) : await apiClient[method](url, body ?? {});
  return data?.data;
};

export const useSaveAccount = () => useInvalidating((v: { id?: string; body: Record<string, unknown> }) => (v.id ? send('put', `/ledger/accounts/${v.id}`, v.body) : send('post', '/ledger/accounts', v.body)));
export const useDeleteAccount = () => useInvalidating((id: string) => send('delete', `/ledger/accounts/${id}`));
export const useSaveCategory = () => useInvalidating((v: { id?: string; body: Record<string, unknown> }) => (v.id ? send('put', `/ledger/categories/${v.id}`, v.body) : send('post', '/ledger/categories', v.body)));
export const useDeleteCategory = () => useInvalidating((id: string) => send('delete', `/ledger/categories/${id}`));
export const useSaveEntry = () =>
  useInvalidating((v: { id?: string; body: Record<string, unknown> }) => (v.id ? send('put', `/ledger/entries/${v.id}`, v.body) : send('post', '/ledger/entries', v.body)) as Promise<Entry>);
export const useDeleteEntry = () => useInvalidating((id: string) => send('delete', `/ledger/entries/${id}`));
export const useRestoreEntry = () => useInvalidating((id: string) => send('post', `/ledger/entries/${id}/restore`));
export const useApproveEntry = () => useInvalidating((id: string) => send('post', `/ledger/entries/${id}/approve`));
export const useRejectEntry = () => useInvalidating((v: { id: string; reason: string }) => send('post', `/ledger/entries/${v.id}/reject`, { reason: v.reason }));
export const useSaveSettings = () => useInvalidating((body: Partial<Settings>) => send('put', '/ledger/settings', body) as Promise<Settings>);

/** Downloads a report as xlsx / csv / pdf (authenticated blob request). */
export async function downloadReport(key: ReportKey, filters: ReportFilters, format: ExportFormat, lang: 'en' | 'bn'): Promise<void> {
  const rest: ReportFilters = { ...filters };
  delete rest.page;
  delete rest.pageSize;
  const res = await apiClient.get(`/ledger/reports/${key}`, { params: cleanParams({ ...rest, format, lang }), responseType: 'blob' });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ledger-${key}-${filters.from ?? ''}-${filters.to ?? ''}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
