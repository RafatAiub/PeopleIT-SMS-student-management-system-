// Pricing and plans (2026-12-19): public price list, upgrade requests, the
// super-admin price editor, one-click upgrade and the money summary.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from './client';
import type { PriceSlab } from '@/lib/pricing';

export interface PriceList {
  slabs: PriceSlab[];
  supportPhone: string | null;
  supportWhatsapp: string | null;
  freeStudentCap: number;
}

export interface UpgradeRequestRow {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionPhone: string | null;
  requestedBy: string | null;
  requesterPhone: string | null;
  requesterEmail: string | null;
  note: string | null;
  status: 'OPEN' | 'DONE' | 'DISMISSED';
  createdAt: string;
}

export interface PlatformMoneySummary {
  period: string;
  payingSchools: number;
  freeSchools: number;
  trialsEndingSoon: number;
  expectedThisMonth: number;
  overdueAmount: number;
  openUpgradeRequests: number;
}

export const PRICING_KEY = ['public', 'pricing'] as const;
const SUMMARY_KEY = ['platform', 'money-summary'] as const;
const REQUESTS_KEY = ['platform', 'upgrade-requests'] as const;

/** Public price list (no sign-in needed). */
export function usePublicPricing() {
  return useQuery({
    queryKey: PRICING_KEY,
    queryFn: async (): Promise<PriceList> => (await apiClient.get('/public/pricing')).data.data,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
}

export function useRequestUpgrade() {
  return useMutation({
    mutationFn: async (note?: string) => (await apiClient.post('/billing/platform/upgrade-requests', { note: note || null })).data.data,
  });
}

export function useSavePriceList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { slabs: PriceSlab[]; supportPhone: string | null; supportWhatsapp: string | null }) =>
      (await apiClient.put('/billing/platform-admin/price-list', body)).data.data as PriceList,
    onSuccess: () => qc.invalidateQueries({ queryKey: PRICING_KEY }),
  });
}

export function usePlatformSummary() {
  return useQuery({
    queryKey: SUMMARY_KEY,
    queryFn: async (): Promise<PlatformMoneySummary> => (await apiClient.get('/billing/platform-admin/summary')).data.data,
  });
}

export function useUpgradeRequests() {
  return useQuery({
    queryKey: REQUESTS_KEY,
    queryFn: async (): Promise<UpgradeRequestRow[]> =>
      (await apiClient.get('/billing/platform-admin/upgrade-requests', { params: { status: 'OPEN' } })).data.data,
  });
}

export function useUpgradeInstitution() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { institutionId: string; firstMonthFree: boolean }) =>
      (await apiClient.post(`/billing/platform-admin/institutions/${v.institutionId}/upgrade`, { firstMonthFree: v.firstMonthFree })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SUMMARY_KEY });
      qc.invalidateQueries({ queryKey: REQUESTS_KEY });
    },
  });
}
