import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useModuleEnabled } from '@/hooks/useModules';

// =============================================================================
// Tutor sessions & payouts — data layer (/api/v1/coaching/tutor-payouts/...).
// Queries are off while either module (coaching, tutor_payouts) is off.
// =============================================================================

const KEY = ['tutor-payouts'] as const;

export type SessionStatus = 'SUBMITTED' | 'APPROVED' | 'REJECTED';
export type PayoutStatus = 'DRAFT' | 'APPROVED' | 'PAID';
export type PayoutMethod = 'CASH' | 'BKASH' | 'NAGAD' | 'BANK';
export const PAYOUT_METHODS: PayoutMethod[] = ['CASH', 'BKASH', 'NAGAD', 'BANK'];

export interface TutorSession {
  id: string;
  batchId: string;
  batchName: string;
  course: string;
  tutorUserId: string;
  tutorName: string;
  date: string;
  startTime: string;
  endTime: string;
  minutes: number;
  topic: string | null;
  note: string | null;
  status: SessionStatus;
  rejectReason: string | null;
}

export interface PayoutLine {
  batchId: string | null;
  label: string;
  payType: 'FIXED' | 'PER_STUDENT' | 'PER_SESSION' | 'PER_HOUR';
  qty: number;
  rate: number;
  amount: number;
}

export interface Adjustment {
  label: string;
  amount: number;
  reason: string;
}

export interface Payout {
  id: string;
  tutorUserId: string;
  tutorName: string;
  month: string;
  lines: PayoutLine[];
  adjustments: Adjustment[];
  linesTotal: number;
  total: number;
  status: PayoutStatus;
  approvedAt: string | null;
  paidAt: string | null;
  method: PayoutMethod | null;
  reference: string | null;
  ledgerEntryId: string | null;
  school?: string;
}

export interface PayoutList {
  month: string;
  payouts: Payout[];
  pendingSessions: number;
  totals: { all: number; draft: number; approved: number; paid: number };
}

export interface TutorOptions {
  batches: { id: string; name: string; course: string; teacherId: string | null; tutorPayType: string; tutorPayRate: number; startTime: string | null; endTime: string | null }[];
  tutors: { id: string; name: string; role: string }[];
  canManage: boolean;
}

export interface MinePayload {
  month: string;
  school: string;
  payouts: Payout[];
  sessions: TutorSession[];
}

export interface SessionInput {
  batchId: string;
  tutorUserId?: string | null;
  date: string;
  startTime: string;
  endTime: string;
  topic?: string | null;
  note?: string | null;
}

const useOn = () => {
  const coaching = useModuleEnabled('coaching');
  const tutor = useModuleEnabled('tutor_payouts');
  return coaching && tutor;
};

async function getData<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await apiClient.get(`/coaching/tutor-payouts${url}`, { params });
  return data?.data as T;
}
async function send<T = unknown>(method: 'post' | 'patch' | 'delete', url: string, body?: unknown): Promise<T> {
  const full = `/coaching/tutor-payouts${url}`;
  const { data } = method === 'delete' ? await apiClient.delete(full) : await apiClient[method](full, body ?? {});
  return data?.data as T;
}
function useInvalidating<TVars, TResult = unknown>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

export function apiMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { data?: { message?: string } } } | undefined;
  return e?.response?.data?.message || fallback;
}

export const thisMonth = () => new Date().toISOString().slice(0, 7);

/* -- queries ---------------------------------------------------------------- */

export const useTutorOptions = () => {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'options'], enabled: on, staleTime: 60_000, queryFn: () => getData<TutorOptions>('/options') });
};

export const useSessions = (month: string, status?: SessionStatus) => {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'sessions', month, status ?? 'all'],
    enabled: on && !!month,
    queryFn: () => getData<TutorSession[]>('/sessions', { month, status }),
  });
};

export const usePayouts = (month: string, enabled = true) => {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'payouts', month], enabled: on && enabled && !!month, queryFn: () => getData<PayoutList>('/', { month }) });
};

export const useMine = (month: string) => {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'mine', month], enabled: on && !!month, queryFn: () => getData<MinePayload>('/mine', { month }) });
};

/* -- mutations -------------------------------------------------------------- */

export const useSaveSession = () =>
  useInvalidating(({ id, body }: { id?: string; body: Partial<SessionInput> }) =>
    id ? send<TutorSession>('patch', `/sessions/${id}`, body) : send<TutorSession>('post', '/sessions', body),
  );
export const useDeleteSession = () => useInvalidating((id: string) => send('delete', `/sessions/${id}`));
export const useApproveSession = () => useInvalidating((id: string) => send<TutorSession>('post', `/sessions/${id}/approve`));
export const useRejectSession = () => useInvalidating(({ id, reason }: { id: string; reason: string }) => send<TutorSession>('post', `/sessions/${id}/reject`, { reason }));

export const useGeneratePayouts = () =>
  useInvalidating((month: string) =>
    apiClient.post('/coaching/tutor-payouts/generate', {}, { params: { month } }).then((r) => r.data?.data as { created: number; refreshed: number; removed: number; locked: number }),
  );
export const useRegeneratePayout = () => useInvalidating((id: string) => send<Payout>('post', `/${id}/regenerate`));
export const useAdjustPayout = () => useInvalidating(({ id, adjustments }: { id: string; adjustments: Adjustment[] }) => send<Payout>('patch', `/${id}`, { adjustments }));
export const useApprovePayout = () => useInvalidating((id: string) => send<Payout>('post', `/${id}/approve`));
export const useUnapprovePayout = () => useInvalidating((id: string) => send<Payout>('post', `/${id}/unapprove`));
export const usePayPayout = () =>
  useInvalidating(({ id, method, paidAt, reference }: { id: string; method: PayoutMethod; paidAt: string; reference?: string }) =>
    send<Payout>('post', `/${id}/pay`, { method, paidAt, reference: reference || null }),
  );
