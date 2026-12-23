import { useQuery } from '@tanstack/react-query';
import apiClient from '../../../api/client';
import type { ManualPayStatus, ManualProvider as PlatformProvider } from '../../../api/platformBilling.api';

/** Parent fee TrxIDs: mobile wallets only (bank transfer is for PeopleNIT's own bills). */
export type ManualProvider = Exclude<PlatformProvider, 'BANK'>;

// P1b: parent pays the SCHOOL's bKash / Nagad / Rocket number and submits the
// TrxID; a fee collector approves or rejects it. Backend: /fees/manual/*.

export const FEE_MANUAL_SETTINGS_KEY = 'fee-manual-settings';
export const FEE_MANUAL_LIST_KEY = 'fee-manual-submissions';
export const FEE_MANUAL_MINE_KEY = 'fee-manual-mine';
export const FEE_MANUAL_PENDING_KEY = 'fee-manual-pending';

export interface FeeManualSettings {
  enabled: boolean;
  bkashNumber: string | null;
  nagadNumber: string | null;
  rocketNumber: string | null;
  instructions: string | null;
}

export interface FeeSubmission {
  id: string;
  provider: ManualProvider;
  senderNumber: string;
  trxId: string;
  amount: number;
  paidAt: string;
  status: ManualPayStatus;
  rejectReason: string | null;
  note: string | null;
  createdAt: string;
  reviewedAt: string | null;
  paymentId: string | null;
  studentId: string;
  /** trx-receipt: the TrxID did not match the provider's usual shape. */
  formatWarning: boolean;
  /** trx-receipt: the parent's payment screenshot (PRIVATE file). */
  screenshot: { fileId: string; url: string; contentType: string } | null;
  invoice: {
    id: string;
    invoiceNo: string;
    dueAmount: number;
    totalAmount: number;
    student: { firstName: string; lastName: string; studentId: string } | null;
  };
}

export interface FeeSubmissionList {
  rows: FeeSubmission[];
  total: number;
  pending: number;
  page: number;
  pageSize: number;
}

export interface SubmitFeeTrxInput {
  invoiceId: string;
  provider: ManualProvider;
  senderNumber: string;
  trxId: string;
  amount: number;
  paidAt: string;
  note?: string;
  screenshotFileId?: string;
}

export const feeManualPayApi = {
  settings: async (): Promise<FeeManualSettings> => (await apiClient.get('/fees/manual/settings')).data.data,
  saveSettings: async (body: FeeManualSettings): Promise<FeeManualSettings> => (await apiClient.put('/fees/manual/settings', body)).data.data,
  submit: async (body: SubmitFeeTrxInput): Promise<{ id: string; status: ManualPayStatus; formatWarning: boolean }> => (await apiClient.post('/fees/manual/submissions', body)).data.data,
  mine: async (): Promise<FeeSubmission[]> => (await apiClient.get('/fees/manual/submissions/mine')).data.data,
  list: async (params: { status: ManualPayStatus | 'ALL'; page?: number; pageSize?: number }): Promise<FeeSubmissionList> =>
    (await apiClient.get('/fees/manual/submissions', { params })).data.data,
  approve: async (id: string): Promise<{ paymentId: string; receiptNo: string | null; excess: number }> =>
    (await apiClient.post(`/fees/manual/submissions/${id}/approve`)).data.data,
  reject: async (id: string, reason: string) => (await apiClient.post(`/fees/manual/submissions/${id}/reject`, { reason })).data.data,
};

export function useFeeManualSettings(enabled = true) {
  return useQuery({ queryKey: [FEE_MANUAL_SETTINGS_KEY], queryFn: feeManualPayApi.settings, enabled, staleTime: 60_000 });
}

/** Pending count for the staff tab badge (one row is enough: the response carries `pending`). */
export function useFeeManualPendingCount(enabled = true) {
  return useQuery({
    queryKey: [FEE_MANUAL_PENDING_KEY],
    queryFn: async () => (await feeManualPayApi.list({ status: 'PENDING', pageSize: 1 })).pending,
    enabled,
    refetchInterval: 60_000,
  });
}

export const PROVIDER_LABEL: Record<ManualProvider, string> = { BKASH: 'bKash', NAGAD: 'Nagad', ROCKET: 'Rocket' };

export function receivingNumbers(s: FeeManualSettings | undefined): Array<{ provider: ManualProvider; number: string }> {
  if (!s) return [];
  const all: Array<[ManualProvider, string | null]> = [
    ['BKASH', s.bkashNumber],
    ['NAGAD', s.nagadNumber],
    ['ROCKET', s.rocketNumber],
  ];
  return all.filter((x): x is [ManualProvider, string] => !!x[1]).map(([provider, number]) => ({ provider, number }));
}

/** A datetime-local value taken as Asia/Dhaka time → ISO UTC string. */
export const dhakaLocalToIso = (v: string) => new Date(`${v}:00+06:00`).toISOString();
