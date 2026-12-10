import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useModuleEnabled } from '@/hooks/useModules';
import type { EntryPayload, EntryStatus, EntryType, ParaStatus } from './hifz.logic';

// =============================================================================
// T15 Hifz tracker - data layer (/api/v1/hifz/...), typed from
// docs/features/T15-hifz.md. Every query is disabled while the school has the
// module off.
// =============================================================================

export const MODULE_KEY = 'islamic.hifz';
const KEY = ['hifz'] as const;

export type Direction = 'FORWARD' | 'BACKWARD';
export type EnrollmentStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'LEFT';

export interface Surah {
  number: number;
  nameAr: string;
  nameEn: string;
  nameBn: string;
  ayahCount: number;
}
export interface Quran {
  surahs: Surah[];
  juz: { juz: number; surah: number; ayah: number }[];
}

export interface Grade {
  key: string;
  label: string;
  labelBn: string;
}
export interface HifzConfig {
  usesSabqi: boolean;
  usesManzil: boolean;
  defaultDirection: Direction;
  grades: Grade[];
  notifyGuardianOnPara: boolean;
  dailySmsToGuardian: boolean;
}

export interface Halaqa {
  id: string;
  name: string;
  nameBn?: string | null;
  teacherId?: string | null;
  branchId?: string | null;
  scheduleNote?: string | null;
  active: boolean;
  teacher?: { id: string; name: string } | null;
  studentCount: number;
}

export interface StudentRef {
  id: string;
  name: string;
  rollNo?: string | null;
  photo?: string | null;
  className?: string | null;
  sectionName?: string | null;
}

export interface Enrollment {
  id: string;
  halaqaId: string;
  studentId: string;
  startDate: string;
  direction: Direction;
  status: EnrollmentStatus;
  completedAt?: string | null;
  note?: string | null;
  // Track D: level at admission
  entryParas?: number | null;
  nazeraCompleted?: boolean | null;
  tajweedLevel?: TajweedLevel | null;
}
export type TajweedLevel = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED';
export interface RosterRow extends Enrollment {
  student: StudentRef;
  memorizedParas: number;
  percent: number;
}

export interface Entry {
  id: string;
  studentId: string;
  type: EntryType;
  status: EntryStatus;
  date: string;
  halaqaId: string | null;
  fromSurah?: number | null;
  fromAyah?: number | null;
  toSurah?: number | null;
  toAyah?: number | null;
  para?: number | null;
  pages?: number | null;
  lines?: number | null;
  mistakes?: number | null;
  hesitations?: number | null;
  grade?: string | null;
  note?: string | null;
  recordedBy?: { id: string; name: string };
}

export interface DailyRow {
  enrollmentId: string;
  student: StudentRef;
  entries: Partial<Record<EntryType, Entry>>;
  lastSabaq?: Entry | null;
}
export interface Daily {
  date: string;
  halaqa: Halaqa;
  rows: DailyRow[];
}

export interface ParaCell {
  para: number;
  status: ParaStatus;
  completedAt?: string;
  testScore?: number;
}
export interface Progress {
  student: { id: string; name: string; rollNo?: string; photo?: string };
  enrollment: (Enrollment & { halaqa: { id: string; name: string; teacher?: { id: string; name: string } } }) | null;
  paras: ParaCell[];
  memorizedParas: number;
  percent: number;
  currentPosition: { surah: number; ayah: number; para: number } | null;
  ayahsLast30Days: number;
  estimatedCompletion: string | null;
  heatmap: { date: string; status: EntryStatus; grade?: string }[];
  recent: Entry[];
}

export interface MonthlyRow {
  student: StudentRef;
  daysPresent: number;
  daysAbsent: number;
  sabaqDays: number;
  newAyahs: number;
  parasCompleted: number;
  avgMistakes: number;
  grades: Record<string, number>;
}
export interface MonthlyReport {
  month: string;
  rows: MonthlyRow[];
}

/* -- helpers ---------------------------------------------------------------- */

const useOn = () => useModuleEnabled(MODULE_KEY);

async function getData<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await apiClient.get(url, { params });
  return data?.data as T;
}
async function send<T = unknown>(method: 'post' | 'put' | 'patch' | 'delete', url: string, body?: unknown): Promise<T> {
  const { data } = method === 'delete' ? await apiClient.delete(url) : await apiClient[method](url, body ?? {});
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

/* -- queries ---------------------------------------------------------------- */

export const useQuran = () => {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'quran'], enabled: on, staleTime: Infinity, queryFn: () => getData<Quran>('/hifz/quran') });
};

export const useHifzSettings = () => {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'settings'], enabled: on, queryFn: () => getData<HifzConfig>('/hifz/settings') });
};

export const useHalaqas = (active?: boolean) => {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'halaqas', active ?? 'all'],
    enabled: on,
    queryFn: () => getData<Halaqa[]>('/hifz/halaqas', active === undefined ? undefined : { active }),
  });
};

export const useHalaqaStudents = (halaqaId: string | undefined) => {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'roster', halaqaId],
    enabled: on && !!halaqaId,
    queryFn: () => getData<RosterRow[]>(`/hifz/halaqas/${halaqaId}/students`),
  });
};

export const useDaily = (halaqaId: string | undefined, date: string) => {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'daily', halaqaId, date],
    enabled: on && !!halaqaId && !!date,
    queryFn: () => getData<Daily>('/hifz/daily', { halaqaId, date }),
  });
};

export const useProgress = (studentId: string | undefined) => {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'progress', studentId],
    enabled: on && !!studentId,
    queryFn: () => getData<Progress>(`/hifz/students/${studentId}/progress`),
  });
};

export const useMonthlyReport = (halaqaId: string | undefined, month: string) => {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'monthly', halaqaId, month],
    enabled: on && !!halaqaId && !!month,
    queryFn: () => getData<MonthlyReport>('/hifz/reports/monthly', { halaqaId, month }),
  });
};

/** Student / guardian view. `studentId` picks the child for guardians. */
export const useMyHifz = (studentId?: string) => {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'mine', studentId ?? 'self'],
    enabled: on,
    queryFn: () => getData<Progress>('/hifz/me', studentId ? { studentId } : undefined),
  });
};

/* -- mutations -------------------------------------------------------------- */

export const useSaveSettings = () => useInvalidating((body: Partial<HifzConfig>) => send<HifzConfig>('put', '/hifz/settings', body));

export interface HalaqaInput {
  name: string;
  nameBn?: string;
  teacherId?: string | null;
  branchId?: string | null;
  scheduleNote?: string;
  active?: boolean;
}
export const useSaveHalaqa = () =>
  useInvalidating((v: { id?: string; body: HalaqaInput }) => (v.id ? send<Halaqa>('patch', `/hifz/halaqas/${v.id}`, v.body) : send<Halaqa>('post', '/hifz/halaqas', v.body)));
export const useDeleteHalaqa = () => useInvalidating((id: string) => send('delete', `/hifz/halaqas/${id}`));

export const useAddStudents = () =>
  useInvalidating((v: { halaqaId: string; studentIds: string[]; startDate: string; direction?: Direction }) =>
    send<Enrollment[]>('post', `/hifz/halaqas/${v.halaqaId}/students`, { studentIds: v.studentIds, startDate: v.startDate, direction: v.direction }),
  );
export const usePatchEnrollment = () =>
  useInvalidating((v: { id: string; body: { status?: EnrollmentStatus; halaqaId?: string; direction?: Direction; note?: string; entryParas?: number | null; nazeraCompleted?: boolean | null; tajweedLevel?: TajweedLevel | null } }) =>
    send<Enrollment>('patch', `/hifz/enrollments/${v.id}`, v.body),
  );

export const useSaveDaily = () =>
  useInvalidating((v: { halaqaId: string; date: string; entries: EntryPayload[] }) =>
    send<{ saved: number; entries: Entry[] }>('put', '/hifz/daily', v),
  );

export const useSetPara = () =>
  useInvalidating((v: { studentId: string; para: number; status: ParaStatus; testScore?: number; note?: string }) =>
    send('put', `/hifz/students/${v.studentId}/paras/${v.para}`, { status: v.status, testScore: v.testScore, note: v.note }),
  );

/** Downloads the monthly report as CSV (authenticated blob request). */
export async function downloadMonthlyCsv(halaqaId: string, month: string): Promise<void> {
  const res = await apiClient.get('/hifz/reports/monthly.csv', { params: { halaqaId, month }, responseType: 'blob' });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hifz-${month}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* -- pickers (existing endpoints) ------------------------------------------- */

export interface TeacherOption {
  id: string;
  name: string;
}
export const useTeacherOptions = (enabled = true) =>
  useQuery({
    queryKey: [...KEY, 'teacher-options'],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<TeacherOption[]> => {
      const { data } = await apiClient.get('/users', { params: { role: 'TEACHER', pageSize: 100 } });
      return ((data?.data ?? []) as { id: string; firstName: string; lastName: string }[]).map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`.trim() }));
    },
  });

export interface ClassOption {
  id: string;
  name: string;
}
export const useClassOptions = (enabled = true) =>
  useQuery({
    queryKey: [...KEY, 'class-options'],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ClassOption[]> => (await apiClient.get('/students/meta/classes')).data?.data ?? [],
  });
export const useSectionOptions = (classId: string | undefined) =>
  useQuery({
    queryKey: [...KEY, 'section-options', classId],
    enabled: !!classId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ClassOption[]> => (await apiClient.get('/students/meta/sections', { params: { classId } })).data?.data ?? [],
  });

export interface PickableStudent {
  id: string;
  firstName: string;
  lastName: string;
  rollNumber?: string | null;
}
export const useStudentsForPicker = (classId: string | undefined, sectionId: string | undefined, search: string) =>
  useQuery({
    queryKey: [...KEY, 'student-picker', classId, sectionId, search],
    enabled: !!classId || search.trim().length >= 2,
    queryFn: async (): Promise<PickableStudent[]> => {
      const params: Record<string, unknown> = { status: 'ACTIVE', pageSize: 200, page: 1 };
      if (classId) params.classId = classId;
      if (sectionId) params.sectionId = sectionId;
      if (search.trim()) params.search = search.trim();
      return (await apiClient.get('/students', { params })).data?.data ?? [];
    },
  });
