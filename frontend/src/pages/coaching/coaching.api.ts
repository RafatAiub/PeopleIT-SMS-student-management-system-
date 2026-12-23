import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useModuleEnabled } from '@/hooks/useModules';

// =============================================================================
// Coaching mode — data layer (/api/v1/coaching/...). Every query is disabled
// while the school has the module off. Course fees are ordinary fee invoices:
// they are paid, approved and receipted on the Fees pages.
// =============================================================================

export const MODULE_KEY = 'coaching';
const KEY = ['coaching'] as const;

export const WEEKDAYS = ['SAT', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type FeeType = 'ONE_TIME' | 'INSTALMENTS';
/** PER_SESSION / PER_HOUR are paid from recorded sessions (module tutor_payouts). */
export type TutorPayType = 'NONE' | 'PER_STUDENT' | 'FIXED' | 'PER_SESSION' | 'PER_HOUR';

export interface Instalment {
  label: string;
  amount: number;
  dueDate: string;
}

export interface Batch {
  id: string;
  name: string;
  course: string;
  subjectId: string | null;
  teacher: { id: string; name: string } | null;
  days: Weekday[];
  startTime: string | null;
  endTime: string | null;
  startDate: string | null;
  endDate: string | null;
  seatLimit: number | null;
  activeCount: number;
  seatsLeft: number | null;
  feeAmount: number;
  feeType: FeeType;
  instalments: Instalment[] | null;
  feeCategoryId: string | null;
  tutorPayType: TutorPayType;
  tutorPayRate: number;
  smsReminders: boolean;
  isActive: boolean;
}

export interface RosterInvoice {
  seq: number;
  invoiceId: string;
  invoiceNo: string | null;
  amount: number;
  dueDate: string;
  status: string;
  paidAmount: number;
}

export interface RosterRow {
  enrolmentId: string;
  studentId: string;
  studentCode: string | null;
  name: string;
  phone: string | null;
  status: 'ACTIVE' | 'DROPPED';
  enrolledAt: string;
  droppedAt: string | null;
  invoices: RosterInvoice[];
}

export interface BatchDetail extends Batch {
  roster: RosterRow[];
}

export interface BatchInput {
  name: string;
  course: string;
  subjectId?: string | null;
  teacherId?: string | null;
  days: Weekday[];
  startTime?: string | null;
  endTime?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  seatLimit?: number | null;
  feeAmount: number;
  feeType: FeeType;
  instalments?: Instalment[] | null;
  feeCategoryId?: string | null;
  tutorPayType: TutorPayType;
  tutorPayRate: number;
  smsReminders?: boolean;
  isActive?: boolean;
}

export interface Options {
  teachers: { id: string; name: string; role: string }[];
  feeHeads: { id: string; name: string; nameBn: string | null }[];
  subjects: { id: string; name: string }[];
}

export interface StudentHit {
  id: string;
  studentCode: string;
  name: string;
  phone: string | null;
}

export interface TutorPayReport {
  month: string;
  total: number;
  rows: {
    teacherId: string;
    teacherName: string;
    total: number;
    batches: { batchId: string; name: string; course: string; payType: TutorPayType; rate: number; activeStudents: number; amount: number }[];
  }[];
}

export interface ReminderRun {
  dryRun: boolean;
  planLocked: boolean;
  due: number;
  sent: number;
  skipped: number;
  failed: number;
  noPhone: number;
  alreadySent: number;
  /** Not texted: the family got a fee SMS inside the shared reminder gap. */
  recentlyReminded?: number;
}

/* -- helpers ---------------------------------------------------------------- */

const useOn = () => useModuleEnabled(MODULE_KEY);

async function getData<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await apiClient.get(url, { params });
  return data?.data as T;
}
async function send<T = unknown>(method: 'post' | 'patch' | 'delete', url: string, body?: unknown): Promise<T> {
  const { data } = method === 'delete' ? await apiClient.delete(url) : await apiClient[method](url, body ?? {});
  return data?.data as T;
}
function useInvalidating<TVars, TResult = unknown>(fn: (vars: TVars) => Promise<TResult>, extraKeys: string[] = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      for (const k of extraKeys) qc.invalidateQueries({ queryKey: [k] });
    },
  });
}

export function apiMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { data?: { message?: string } } } | undefined;
  return e?.response?.data?.message || fallback;
}

/* -- queries ---------------------------------------------------------------- */

export const useBatches = (status: 'active' | 'archived' | 'all' = 'active', search = '') => {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'batches', status, search],
    enabled: on,
    queryFn: () => getData<Batch[]>('/coaching/batches', { status, search: search || undefined }),
  });
};

export const useBatch = (id: string | undefined) => {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'batch', id], enabled: on && !!id, queryFn: () => getData<BatchDetail>(`/coaching/batches/${id}`) });
};

export const useCoachingOptions = (enabled = true) => {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'options'], enabled: on && enabled, staleTime: 60_000, queryFn: () => getData<Options>('/coaching/options') });
};

export const useStudentSearch = (search: string, enabled = true) => {
  const on = useOn();
  const q = search.trim();
  return useQuery({
    queryKey: [...KEY, 'students', q],
    enabled: on && enabled && q.length >= 2,
    queryFn: () => getData<StudentHit[]>('/coaching/students', { search: q }),
  });
};

export const useTutorPay = (month: string) => {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'tutor-pay', month], enabled: on && !!month, queryFn: () => getData<TutorPayReport>('/coaching/tutor-pay', { month }) });
};

/* -- mutations -------------------------------------------------------------- */

export const useSaveBatch = () =>
  useInvalidating(({ id, body }: { id?: string; body: Partial<BatchInput> }) =>
    id ? send<BatchDetail>('patch', `/coaching/batches/${id}`, body) : send<Batch>('post', '/coaching/batches', body),
  );

export const useDeleteBatch = () => useInvalidating((id: string) => send('delete', `/coaching/batches/${id}`));

export const useEnrol = () =>
  useInvalidating(({ batchId, studentId, generateInvoices }: { batchId: string; studentId: string; generateInvoices: boolean }) =>
    send<{ invoices: unknown[] }>('post', `/coaching/batches/${batchId}/enrol`, { studentId, generateInvoices }),
  );

export const useDrop = () => useInvalidating((enrolmentId: string) => send('post', `/coaching/enrolments/${enrolmentId}/drop`));

export const useGenerateInvoices = () =>
  useInvalidating((enrolmentId: string) => send<{ created: unknown[] }>('post', `/coaching/enrolments/${enrolmentId}/invoices`));

export const useEnquiryEnrol = () =>
  useInvalidating(
    ({ enquiryId, batchId }: { enquiryId: string; batchId: string }) =>
      send<{ studentId: string; invoices: unknown[] }>('post', `/coaching/enquiries/${enquiryId}/enrol`, { batchId }),
    ['enquiries', 'enquiry-board', 'enquiry-funnel'],
  );

/** Instalment SMS follow-up: dryRun = counts only; otherwise sends what is due now. */
export const useRunReminders = () => useInvalidating((dryRun: boolean) => send<ReminderRun>('post', '/coaching/reminders/run', { dryRun }));

export async function downloadTutorPayCsv(month: string) {
  const res = await apiClient.get('/coaching/tutor-pay.csv', { params: { month }, responseType: 'blob' });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tutor-pay-${month}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
