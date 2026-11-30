import { useQuery } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { cashBookTotals, countFrom } from './today.logic';

// =============================================================================
// Principal "Today" screen — data layer. Existing endpoints only; every hook is
// an independent query so one failing endpoint never takes the page down.
// Reused as-is elsewhere: useDuesWidget + useDefaulters (pages/fees/dues),
// useTaskSummary (pages/admissions/crm.api), useDiscountRequests (pages/fees/studentFees).
// =============================================================================

const KEY = ['today'] as const;
const base = { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } as const;

/** Fees collected on `day` (school-local YYYY-MM-DD): the cash-book report for a one-day range. */
export const useCollectedToday = (day: string, enabled: boolean) =>
  useQuery({
    ...base,
    queryKey: [...KEY, 'collected', day],
    enabled,
    queryFn: async () => cashBookTotals((await apiClient.get('/fee-dues/reports/cash-book', { params: { from: day, to: day } })).data?.data),
  });

export interface AttendanceToday { present: number; absent: number; late: number; halfDay: number; totalMarked: number; percentPresent: number }

/** Today's student attendance — same query key as the classic dashboard, so the cache is shared. */
export const useStudentAttendanceToday = (enabled: boolean) =>
  useQuery({
    ...base,
    queryKey: ['reports', 'admin-overview'],
    enabled,
    queryFn: async (): Promise<{ attendanceToday: AttendanceToday }> => (await apiClient.get('/reports/admin-overview')).data.data,
    select: (d) => d.attendanceToday,
  });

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

/** Staff attendance register for `day`: how many are marked absent, and how many are not marked yet. */
export const useStaffAbsentToday = (day: string, enabled: boolean) =>
  useQuery({
    ...base,
    queryKey: [...KEY, 'staff-absent', day],
    enabled,
    queryFn: async (): Promise<{ absent: number; unmarked: number; total: number }> => {
      const d = (await apiClient.get('/staff-attendance/register', { params: { date: day } })).data?.data;
      return { absent: d?.counts?.absent ?? 0, unmarked: d?.unmarked ?? 0, total: d?.staff?.length ?? 0 };
    },
  });

/** Enquiries still in the NEW stage (nobody has contacted them). */
export const useUncontactedEnquiries = (enabled: boolean) =>
  useQuery({
    ...base,
    queryKey: [...KEY, 'enquiries-new'],
    enabled,
    queryFn: async (): Promise<number> => countFrom((await apiClient.get('/enquiries', { params: { status: 'NEW', page: 1, pageSize: 1 } })).data) ?? 0,
  });

export const usePendingLeave = (enabled: boolean) =>
  useQuery({
    ...base,
    queryKey: [...KEY, 'leave-pending'],
    enabled,
    queryFn: async (): Promise<number> => countFrom((await apiClient.get('/leave/requests', { params: { status: 'PENDING', page: 1, pageSize: 1 } })).data) ?? 0,
  });

/** Online admission applications waiting for review. */
export const usePendingRegistrations = (enabled: boolean) =>
  useQuery({
    ...base,
    queryKey: [...KEY, 'registrations-pending'],
    enabled,
    queryFn: async (): Promise<number> => countFrom((await apiClient.get('/students', { params: { status: 'PENDING', page: 1, limit: 1 } })).data) ?? 0,
  });

/** Self-registered user accounts waiting for approval. */
export const usePendingUserAccounts = (enabled: boolean) =>
  useQuery({
    ...base,
    queryKey: [...KEY, 'user-accounts-pending'],
    enabled,
    queryFn: async (): Promise<number> => countFrom((await apiClient.get('/users/pending-registrations')).data) ?? 0,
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
