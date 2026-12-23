import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';

// =============================================================================
// AI fee recovery — data layer (/api/v1/ai/fee-recovery...). Mirrors
// backend/src/modules/ai/feeRecovery.service.ts.
// =============================================================================

const KEY = ['ai', 'fee-recovery'] as const;

export type RecoveryLanguage = 'en' | 'bn';
export type RecoveryTone = 'formal' | 'friendly' | 'urgent';

export interface FeeRecoverySettings {
  autoPrepare: boolean;
  minDaysBetween: number;
  minAmount: number;
  language: RecoveryLanguage;
  tone: RecoveryTone;
}

export interface FamilyStudent {
  id: string;
  name: string;
  firstName: string;
  className: string | null;
  sectionName: string | null;
  amountDue: number;
}

export interface RecoveryDraft {
  id: string;
  entityId: string | null;
  status: 'DRAFT' | 'APPROVED' | 'PUBLISHED' | 'REJECTED';
  content: string;
  sendError: string | null;
  createdAt: string;
  reviewedAt: string | null;
  sms: { characters: number; encoding: 'GSM-7' | 'UCS-2'; segments: number; perSegment: number };
  family: {
    key: string;
    /** Masked. */
    phone: string | null;
    guardianName: string | null;
    students: FamilyStudent[];
    amount: number;
    oldestOverdueDays: number;
    lastRemindedAt: string | null;
  } | null;
}

export interface RecoveryOverview {
  summary: { families: number; students: number; amount: number };
  settings: FeeRecoverySettings;
  drafts: RecoveryDraft[];
  recent: RecoveryDraft[];
}

export interface PrepareResult {
  created: number;
  existing: number;
  skipped: { NO_PHONE: number; BELOW_MIN: number; RECENTLY_REMINDED: number };
  overLimit: number;
  demo: boolean;
  aiError?: string;
}

export interface ApproveResult {
  sent: number;
  failed: { id: string; error: string }[];
  alreadyDone: number;
  paidSince: number;
}

export function apiMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { data?: { message?: string } } } | undefined;
  return e?.response?.data?.message || fallback;
}

/** SMS segments for a text being edited (same rule as the server's smsInfo). */
const GSM7 =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM7_EXT = '^{}\\[~]|€';
export function smsSegments(text: string): { segments: number; characters: number; unicode: boolean } {
  const chars = Array.from(text);
  if (chars.every((c) => GSM7.includes(c) || GSM7_EXT.includes(c))) {
    const units = chars.reduce((s, c) => s + (GSM7_EXT.includes(c) ? 2 : 1), 0);
    return { segments: units === 0 ? 0 : units <= 160 ? 1 : Math.ceil(units / 153), characters: units, unicode: false };
  }
  const units = text.length;
  return { segments: units === 0 ? 0 : units <= 70 ? 1 : Math.ceil(units / 67), characters: units, unicode: true };
}

export const useFeeRecovery = () =>
  useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<RecoveryOverview> => (await apiClient.get('/ai/fee-recovery')).data.data,
  });

export const useFeeRecoveryCard = (enabled: boolean) =>
  useQuery({
    queryKey: [...KEY, 'card'],
    enabled,
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<{ pending: number; failed: number }> => (await apiClient.get('/ai/fee-recovery/card')).data.data,
  });

export const usePrepareRecovery = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<PrepareResult> => (await apiClient.post('/ai/fee-recovery/prepare', {})).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
};

export const useApproveRecovery = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { draftIds: string[]; edits?: Record<string, string> }): Promise<ApproveResult> =>
      (await apiClient.post('/ai/fee-recovery/approve', body)).data.data,
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
};

export const useRejectRecovery = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await apiClient.post(`/ai/fee-recovery/${id}/reject`, {})).data.data,
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
};

export const useSaveRecoverySettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Partial<FeeRecoverySettings>): Promise<FeeRecoverySettings> => (await apiClient.put('/ai/fee-recovery/settings', body)).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
};
