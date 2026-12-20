import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useModuleEnabled } from '@/hooks/useModules';

// =============================================================================
// Admit cards + seat plans — data layer (/api/v1/admit-cards/...).
// Queries are disabled while the school has the module switched off.
// =============================================================================

export const MODULE_KEY = 'admit_cards';
const KEY = ['admit-cards'] as const;

export interface ExamRoom {
  id: string;
  name: string;
  building: string | null;
  rows: number;
  benchesPerRow: number;
  seatsPerBench: number;
  isActive: boolean;
  sortOrder: number;
  capacity: number;
}
export type RoomPayload = Pick<ExamRoom, 'name' | 'building' | 'rows' | 'benchesPerRow' | 'seatsPerBench'> & { isActive?: boolean };

export interface Candidate {
  id: string;
  studentCode: string;
  name: string;
  roll: string | null;
  className: string | null;
  sectionName: string | null;
  hasPhoto: boolean;
  seat: string | null;
  blocked: boolean;
  blockedReason: string | null;
}

export interface PlanSeat {
  seatNo: number;
  row: number;
  bench: number;
  seat: number;
  label: string;
  student: { id: string; studentCode: string; name: string; roll: string | null; className: string | null; sectionName: string | null };
}
export interface PlanRoom {
  id: string;
  name: string;
  building: string | null;
  rows: number;
  benchesPerRow: number;
  seatsPerBench: number;
  capacity: number;
  seats: PlanSeat[];
  summary: { className: string; sectionName: string | null; count: number; rolls: string }[];
}
export interface SeatPlanView {
  exam: { id: string; name: string };
  plan: { id: string; mixClasses: boolean; updatedAt: string } | null;
  rooms: PlanRoom[];
  total: number;
  sameClassBenches?: number;
}

/** Error text from a JSON or a Blob (PDF request) error body. */
export async function apiError(error: unknown, fallback: string): Promise<string> {
  const e = error as { response?: { data?: unknown } };
  let data = e?.response?.data as { message?: string; errors?: { message?: string }[] } | Blob | undefined;
  if (data instanceof Blob) {
    try {
      data = JSON.parse(await data.text());
    } catch {
      return fallback;
    }
  }
  const d = data as { message?: string; errors?: { message?: string }[] } | undefined;
  const first = Array.isArray(d?.errors) ? d?.errors?.[0]?.message : undefined;
  return d?.message && d.message !== 'Validation failed' ? d.message : first || d?.message || fallback;
}

async function getData<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await apiClient.get(url, { params });
  return data?.data as T;
}

export function useRooms() {
  const on = useModuleEnabled(MODULE_KEY);
  return useQuery({ queryKey: [...KEY, 'rooms'], enabled: on, queryFn: () => getData<ExamRoom[]>('/admit-cards/rooms') });
}

export function useSaveRoom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: RoomPayload & { id?: string }) =>
      id ? (await apiClient.put(`/admit-cards/rooms/${id}`, body)).data.data : (await apiClient.post('/admit-cards/rooms', body)).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, 'rooms'] }),
  });
}

export function useDeleteRoom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/admit-cards/rooms/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, 'rooms'] }),
  });
}

export function useCandidates(examId: string, classId?: string, sectionId?: string) {
  const on = useModuleEnabled(MODULE_KEY);
  return useQuery({
    queryKey: [...KEY, 'candidates', examId, classId ?? '', sectionId ?? ''],
    enabled: on && !!examId && !!classId,
    queryFn: () => getData<Candidate[]>(`/admit-cards/exams/${examId}/students`, { classId, sectionId }),
  });
}

export function useSeatPlan(examId: string) {
  const on = useModuleEnabled(MODULE_KEY);
  return useQuery({ queryKey: [...KEY, 'plan', examId], enabled: on && !!examId, queryFn: () => getData<SeatPlanView>(`/admit-cards/exams/${examId}/seat-plan`) });
}

export function useGeneratePlan(examId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { roomIds?: string[]; classIds?: string[]; mixClasses: boolean }) =>
      (await apiClient.post(`/admit-cards/exams/${examId}/seat-plan`, body)).data.data as SeatPlanView,
    onSuccess: (data) => {
      qc.setQueryData([...KEY, 'plan', examId], data);
      qc.invalidateQueries({ queryKey: [...KEY, 'candidates', examId] });
    },
  });
}

/** Put a student on a seat; whoever sits there takes the student's old seat. */
export function useMoveSeat(examId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { studentId: string; roomId: string; seatNo: number }) =>
      (await apiClient.put(`/admit-cards/exams/${examId}/seat-plan/move`, body)).data.data as SeatPlanView,
    onSuccess: (data) => {
      qc.setQueryData([...KEY, 'plan', examId], data);
      qc.invalidateQueries({ queryKey: [...KEY, 'candidates', examId] });
    },
  });
}

export function useDeletePlan(examId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => apiClient.delete(`/admit-cards/exams/${examId}/seat-plan`),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY] }),
  });
}

async function openPdf(url: string, params: Record<string, unknown>): Promise<{ skipped: number }> {
  const res = await apiClient.get(url, { params, responseType: 'blob' });
  const blob = new Blob([res.data], { type: 'application/pdf' });
  const href = window.URL.createObjectURL(blob);
  window.open(href, '_blank', 'noopener');
  setTimeout(() => window.URL.revokeObjectURL(href), 60_000);
  return { skipped: Number(res.headers?.['x-admit-card-skipped'] ?? 0) };
}

export type CardLang = 'en' | 'bn' | 'both';

export const admitCardPdf = (examId: string, p: { classId?: string; sectionId?: string; studentIds?: string[]; perPage: 2 | 4; lang: CardLang }) =>
  openPdf(`/admit-cards/exams/${examId}/pdf`, {
    classId: p.classId || undefined,
    sectionId: p.sectionId || undefined,
    studentIds: p.studentIds?.length ? p.studentIds.join(',') : undefined,
    perPage: String(p.perPage),
    lang: p.lang,
  });

export const seatPlanPdf = (examId: string, type: 'list' | 'door', roomId?: string) =>
  openPdf(`/admit-cards/exams/${examId}/seat-plan/pdf`, { type, roomId: roomId || undefined });
