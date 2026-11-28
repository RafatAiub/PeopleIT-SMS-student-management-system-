import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useModuleEnabled } from '@/hooks/useModules';

// =============================================================================
// T9 parent–teacher appointments — data layer (/api/v1/appointments/...).
// Every query is disabled while the school has the module switched off.
// =============================================================================

export const MODULE_KEY = 'appointments';
const KEY = ['appointments'] as const;

export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED' | 'ATTENDED' | 'NO_SHOW';
export type Mode = 'IN_PERSON' | 'ONLINE';

export interface AppointmentSettings {
  autoConfirm: boolean;
  cancelCutoffHours: number;
  bookingWindowDays: number;
  allowGuardians: boolean;
  allowStudents: boolean;
  blockHolidays: boolean;
  remindersEnabled: boolean;
  notifyInApp: boolean;
  notifyEmail: boolean;
  notifySms: boolean;
  timeZone: string;
}

export interface TeacherOption {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface ChildTeacher extends TeacherOption {
  isClassTeacher: boolean;
  subjects: string[];
}

export interface MyTeachers {
  canBook: boolean;
  settings: { cancelCutoffHours: number; bookingWindowDays: number; timeZone: string };
  children: Array<{
    student: { id: string; firstName: string; lastName: string; avatarUrl: string | null; className: string | null; sectionName: string | null };
    teachers: ChildTeacher[];
  }>;
}

export interface AvailabilityRule {
  id: string;
  teacherId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  capacity: number;
  mode: Mode;
  location: string | null;
  meetingUrl: string | null;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
}

export interface DayOff {
  id: string;
  teacherId: string;
  date: string;
  reason: string | null;
}

export interface PtmEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  capacity: number;
  mode: Mode;
  location: string | null;
  meetingUrl: string | null;
  teacherIds: string[];
  active: boolean;
  slotsPerTeacher: number;
  totalSlots: number;
  bookings: number;
}

export interface Slot {
  teacherId: string;
  date: string;
  startTime: string;
  endTime: string;
  startAt: string;
  endAt: string;
  capacity: number;
  booked: number;
  available: number;
  mode: Mode;
  location: string | null;
  meetingUrl: string | null;
  source: 'WEEKLY' | 'PTM';
}

interface BookingBase {
  id: string;
  teacherId: string;
  studentId: string;
  status: AppointmentStatus;
  startAt: string;
  endAt: string;
  date: string;
  startTime: string;
  endTime: string;
  mode: Mode;
  location: string | null;
  meetingUrl: string | null;
  reason: string | null;
  note: string | null;
  cancelReason: string | null;
  rescheduledFromId: string | null;
}

export interface FamilyBooking extends BookingBase {
  teacher?: { id: string; name: string; avatarUrl: string | null };
  student?: { id: string; firstName: string; lastName: string };
  canChange: boolean;
}

export interface StaffBooking extends BookingBase {
  staffNote: string | null;
  teacher: { id: string; name: string };
  student: { id: string; firstName: string; lastName: string; studentId: string; avatarUrl: string | null; className: string | null; sectionName: string | null };
  guardian: { name: string; phone: string | null } | null;
  bookedBy: string | null;
}

export const STATUS_META: Record<AppointmentStatus, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary' }> = {
  PENDING: { label: 'Waiting for teacher', variant: 'warning' },
  CONFIRMED: { label: 'Confirmed', variant: 'success' },
  DECLINED: { label: 'Declined', variant: 'danger' },
  CANCELLED: { label: 'Cancelled', variant: 'neutral' },
  ATTENDED: { label: 'Attended', variant: 'info' },
  NO_SHOW: { label: 'No-show', variant: 'danger' },
};

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function apiErrorMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { data?: { message?: string; errors?: { message?: string }[] } } };
  const first = Array.isArray(e?.response?.data?.errors) ? e.response?.data?.errors?.[0]?.message : undefined;
  return e?.response?.data?.message && e.response.data.message !== 'Validation failed' ? e.response.data.message : first || e?.response?.data?.message || fallback;
}

const useOn = () => useModuleEnabled(MODULE_KEY);

async function getData<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await apiClient.get(`/appointments${url}`, { params });
  return data?.data as T;
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

// ── Settings ─────────────────────────────────────────────────────────────────

export function useAppointmentSettings(enabled = true) {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'settings'], enabled: on && enabled, queryFn: () => getData<AppointmentSettings>('/settings') });
}

export function useSaveAppointmentSettings() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async (body: Partial<AppointmentSettings>) => (await apiClient.put('/appointments/settings', body)).data?.data as AppointmentSettings,
    onSuccess: inv,
  });
}

// ── Teachers ─────────────────────────────────────────────────────────────────

export function useTeachers() {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'teachers'], enabled: on, queryFn: () => getData<{ teachers: TeacherOption[]; myTeacherId: string | null }>('/teachers') });
}

export function useMyTeachers() {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'my-teachers'], enabled: on, queryFn: () => getData<MyTeachers>('/my-teachers') });
}

// ── Availability + days off ──────────────────────────────────────────────────

export function useAvailability(teacherId: string | undefined, enabled = true) {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'availability', teacherId ?? 'me'],
    enabled: on && enabled,
    queryFn: () => getData<{ teacherId: string; rules: AvailabilityRule[] }>('/availability', teacherId ? { teacherId } : undefined),
  });
}

export function useSaveAvailability() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: Record<string, unknown> }) =>
      (id ? await apiClient.put(`/appointments/availability/${id}`, body) : await apiClient.post('/appointments/availability', body)).data?.data,
    onSuccess: inv,
  });
}

export function useDeleteAvailability() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: async (id: string) => apiClient.delete(`/appointments/availability/${id}`), onSuccess: inv });
}

export function useDaysOff(teacherId: string | undefined, enabled = true) {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'exceptions', teacherId ?? 'me'],
    enabled: on && enabled,
    queryFn: () => getData<DayOff[]>('/exceptions', teacherId ? { teacherId } : undefined),
  });
}

export function useAddDaysOff() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async (body: { teacherId?: string; date: string; endDate?: string; reason?: string | null }) =>
      (await apiClient.post('/appointments/exceptions', body)).data?.data as { days: number; affectedBookings: number },
    onSuccess: inv,
  });
}

export function useDeleteDayOff() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: async (id: string) => apiClient.delete(`/appointments/exceptions/${id}`), onSuccess: inv });
}

// ── PTM days ─────────────────────────────────────────────────────────────────

export function usePtmEvents() {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'ptm'], enabled: on, queryFn: () => getData<PtmEvent[]>('/ptm') });
}

export function useSavePtm() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: Record<string, unknown> }) =>
      (id ? await apiClient.put(`/appointments/ptm/${id}`, body) : await apiClient.post('/appointments/ptm', body)).data?.data as PtmEvent,
    onSuccess: inv,
  });
}

export function useDeletePtm() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: async (id: string) => apiClient.delete(`/appointments/ptm/${id}`), onSuccess: inv });
}

// ── Slots + bookings ─────────────────────────────────────────────────────────

export function useSlots(params: { teacherId?: string; studentId?: string; from?: string; to?: string; includeFull?: boolean }, enabled = true) {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'slots', params],
    enabled: on && enabled && Boolean(params.teacherId),
    queryFn: () =>
      getData<{ teacherId: string; from: string; to: string; timeZone: string; slots: Slot[] }>('/slots', {
        ...params,
        includeFull: params.includeFull ? 'true' : undefined,
      }),
  });
}

export function useMyBookings() {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'mine'],
    enabled: on,
    queryFn: () => getData<{ timeZone: string; cancelCutoffHours: number; upcoming: FamilyBooking[]; past: FamilyBooking[] }>('/bookings/mine'),
  });
}

export function useStaffBookings(params: { teacherId?: string; from?: string; to?: string; status?: string }, enabled = true) {
  const on = useOn();
  return useQuery({
    queryKey: [...KEY, 'bookings', params],
    enabled: on && enabled,
    queryFn: () => getData<{ from: string; to: string; timeZone: string; bookings: StaffBooking[] }>('/bookings', params),
  });
}

export function useStudentMeetings(studentId: string) {
  const on = useOn();
  return useQuery({ queryKey: [...KEY, 'history', studentId], enabled: on && Boolean(studentId), queryFn: () => getData<StaffBooking[]>(`/students/${studentId}/history`) });
}

export function useBook() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async (body: { studentId: string; teacherId: string; startAt: string; reason?: string | null; note?: string | null }) =>
      (await apiClient.post('/appointments/bookings', body)).data?.data as FamilyBooking,
    onSuccess: inv,
    onError: inv, // a taken slot: refresh the grid
  });
}

export function useBookingAction() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, action, body }: { id: string; action: 'cancel' | 'reschedule' | 'decision' | 'outcome'; body: Record<string, unknown> }) =>
      (await apiClient.post(`/appointments/bookings/${id}/${action}`, body)).data?.data,
    onSuccess: inv,
  });
}

export function useSaveNotes() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, staffNote }: { id: string; staffNote: string | null }) => (await apiClient.put(`/appointments/bookings/${id}/notes`, { staffNote })).data?.data,
    onSuccess: inv,
  });
}

/** Downloads the booking's .ics file through the authenticated client. */
export async function downloadIcs(id: string, date: string) {
  const res = await apiClient.get(`/appointments/bookings/${id}/ics`, { responseType: 'blob' });
  const url = URL.createObjectURL(new Blob([res.data], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `appointment-${date}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
