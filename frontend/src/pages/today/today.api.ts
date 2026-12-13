import { useQuery } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { countFrom } from './today.logic';

// =============================================================================
// Principal "Today" screen — data layer.
// Every counter comes from ONE request (GET /today/summary). The server leaves
// a section null when this user may not see it and lists it in `failed` when
// it could not be computed, so one broken counter never takes the page down.
// The AI cards (risk, absence streaks) score every student and stay separate.
// =============================================================================

const KEY = ['today'] as const;
const base = { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } as const;

export interface AttendanceToday { present: number; absent: number; late: number; halfDay: number; totalMarked: number; percentPresent: number }

export interface TrxRow {
  id: string;
  studentName: string;
  studentCode: string | null;
  familyName: string | null;
  amount: number;
  provider: 'BKASH' | 'NAGAD' | 'ROCKET' | string;
  trxId: string;
  paidAt: string;
  submittedAt: string;
}

export interface TodaySummary {
  date: string;
  collectedToday: { amount: number; payments: number } | null;
  monthFees: { collectedThisMonth: number; billedThisMonth: number; collectedForThisMonth: number } | null;
  studentsOverdue: { students: number; amount: number } | null;
  familiesOverdue: { families: number; amount: number } | null;
  trxPending: { count: number; latest: TrxRow[] } | null;
  attendance: AttendanceToday | null;
  staffAttendance: { absent: number; unmarked: number; total: number } | null;
  enquiries: { uncontacted: number } | null;
  tasks: { open: number; today: number; overdue: number } | null;
  leavePending: number | null;
  discountRequestsPending: number | null;
  onlineRegistrationsPending: number | null;
  accountSignupsPending: number | null;
  failed: string[];
}

export type SectionKey = Exclude<keyof TodaySummary, 'date' | 'failed'>;

export const TODAY_SUMMARY_KEY = [...KEY, 'summary'] as const;

export const useTodaySummary = () =>
  useQuery({
    ...base,
    queryKey: TODAY_SUMMARY_KEY,
    queryFn: async (): Promise<TodaySummary> => (await apiClient.get('/today/summary')).data.data,
  });

/** One section of the summary, shaped like a query result so each card keeps its own loading / error state. */
export interface Section<T> { data: T | undefined; isLoading: boolean; isError: boolean; refetch: () => unknown }

export function useSection<K extends SectionKey>(key: K): Section<NonNullable<TodaySummary[K]>> {
  const q = useTodaySummary();
  const failed = q.isError || !!q.data?.failed.includes(key);
  const value = q.data?.[key];
  return {
    data: failed || value === null || value === undefined ? undefined : (value as NonNullable<TodaySummary[K]>),
    isLoading: q.isLoading,
    isError: failed,
    refetch: q.refetch,
  };
}

/** True once the summary says this user may see `key` (not null, or null only because it failed). */
export function useHasSection(key: SectionKey): boolean {
  const q = useTodaySummary();
  if (q.isLoading) return true;
  if (!q.data) return true; // request failed: show the card in its error state
  return q.data[key] !== null || q.data.failed.includes(key);
}

export interface StreakStudent { studentId: string; firstName: string; lastName: string; className: string | null; sectionName: string | null; run?: { length: number; ongoing: boolean } }

/**
 * Students absent 3+ school days in a row and still absent (AI attendance patterns, CONSECUTIVE).
 * The endpoint also returns finished runs inside its look-back window, so we keep only `ongoing`
 * ones, longest first. It reads the first 50 patterns; `total` is the ongoing count among them.
 */
export const useAbsenceStreaks = (enabled: boolean) =>
  useQuery({
    ...base,
    queryKey: [...KEY, 'streaks'],
    enabled,
    queryFn: async (): Promise<{ total: number; students: StreakStudent[] }> => {
      const res = (await apiClient.get('/ai/attendance-patterns', { params: { type: 'CONSECUTIVE', page: 1, pageSize: 50 } })).data;
      const ongoing = ((res?.data ?? []) as StreakStudent[]).filter((s) => s.run?.ongoing).sort((a, b) => (b.run?.length ?? 0) - (a.run?.length ?? 0));
      return { total: ongoing.length, students: ongoing.slice(0, 3) };
    },
  });

export interface RiskStudent { studentId: string; firstName: string; lastName: string; className: string | null; sectionName: string | null; score: number; reason: string }

/** Top at-risk students (AI academic risk scoring, HIGH level). */
export const useTopRisk = (enabled: boolean) =>
  useQuery({
    ...base,
    queryKey: [...KEY, 'risk'],
    enabled,
    queryFn: async (): Promise<{ high: number; students: RiskStudent[] }> => {
      const res = (await apiClient.get('/ai/risk-scoring', { params: { level: 'HIGH', page: 1, pageSize: 3 } })).data;
      return { high: res?.summary?.HIGH ?? countFrom(res) ?? 0, students: res?.data ?? [] };
    },
  });
