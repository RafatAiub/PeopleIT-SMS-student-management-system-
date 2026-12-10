import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { translate } from '@/i18n';
import type { PropertyDefinition, PropertyGroup, PropertyValues, RecordActivityItem } from './properties';

// =============================================================================
// T17 property engine — API hooks (/api/v1/properties).
// =============================================================================

export const PROPERTIES_KEY = 'properties';

export function apiErrorMessage(error: unknown, fallback: string): string {
  const data = (error as { response?: { data?: { message?: string; errors?: { message?: string }[] } } })?.response?.data;
  const first = Array.isArray(data?.errors) ? data?.errors[0]?.message : undefined;
  return first || data?.message || fallback;
}

/** Field-level errors from a 422 ({ field: 'customFields.<key>', message }) keyed by property key. */
export function fieldErrors(error: unknown): Record<string, string> {
  const errs = (error as { response?: { data?: { errors?: { field?: string; message?: string }[] } } })?.response?.data?.errors;
  const out: Record<string, string> = {};
  if (Array.isArray(errs)) {
    for (const e of errs) {
      const m = /^customFields\.(.+)$/.exec(e.field ?? '');
      if (m && e.message) out[m[1]] = e.message;
    }
  }
  return out;
}

export interface DefinitionsResponse {
  definitions: PropertyDefinition[];
  groups: PropertyGroup[];
}

export interface DefinitionsFilter {
  search?: string;
  type?: string;
  groupId?: string;
  includeArchived?: boolean;
}

/** Definitions + groups of one object. Readable by every staff role (hidden properties are left out by the server). */
export function usePropertyDefinitions(entity: string | undefined, filter: DefinitionsFilter = {}, enabled = true) {
  return useQuery({
    queryKey: [PROPERTIES_KEY, 'definitions', entity, filter],
    enabled: enabled && !!entity,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<DefinitionsResponse> => {
      const res = await apiClient.get('/properties/definitions', {
        params: {
          entity,
          ...(filter.search ? { search: filter.search } : {}),
          ...(filter.type ? { type: filter.type } : {}),
          ...(filter.groupId ? { groupId: filter.groupId } : {}),
          ...(filter.includeArchived ? { includeArchived: 'true' } : {}),
        },
      });
      return res.data.data ?? { definitions: [], groups: [] };
    },
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: [PROPERTIES_KEY] });
}

export type PropertyPayload = Partial<Omit<PropertyDefinition, 'id' | 'usage' | 'canView' | 'canEdit' | 'createdAt' | 'updatedAt' | 'archivedAt' | 'isSystem'>>;

export function useCreateProperty() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (dto: PropertyPayload & { entity: string; label: string; type: string }) =>
      (await apiClient.post('/properties/definitions', dto)).data.data as PropertyDefinition,
    onSuccess: () => {
      invalidate();
      toast.success(translate('Property created'));
    },
  });
}

export function useUpdateProperty() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: PropertyPayload }) =>
      (await apiClient.put(`/properties/definitions/${id}`, data)).data.data as PropertyDefinition,
    onSuccess: () => {
      invalidate();
      toast.success(translate('Property updated'));
    },
  });
}

export function useArchiveProperty() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, restore }: { id: string; restore?: boolean }) =>
      (await apiClient.post(`/properties/definitions/${id}/${restore ? 'restore' : 'archive'}`)).data.data as PropertyDefinition,
    onSuccess: (_d, v) => {
      invalidate();
      toast.success(translate(v.restore ? 'Property restored' : 'Property archived'));
    },
    onError: (e) => toast.error(apiErrorMessage(e, translate('Could not save. Try again.'))),
  });
}

export function useDeleteProperty() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/properties/definitions/${id}`),
    onSuccess: () => {
      invalidate();
      toast.success(translate('Property deleted'));
    },
    onError: (e) => toast.error(apiErrorMessage(e, translate('Could not delete. Try again.'))),
  });
}

export function useReorderProperties() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (dto: { entity: string; ids: string[]; groupId?: string | null }) => apiClient.put('/properties/definitions/reorder', dto),
    onSettled: () => invalidate(),
    onError: (e) => toast.error(apiErrorMessage(e, translate('Could not save the new order.'))),
  });
}

// ── groups ──

export function useCreateGroup() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (dto: { entity: string; name: string; nameBn?: string | null }) => (await apiClient.post('/properties/groups', dto)).data.data as PropertyGroup,
    onSuccess: () => {
      invalidate();
      toast.success(translate('Group created'));
    },
    onError: (e) => toast.error(apiErrorMessage(e, translate('Could not save. Try again.'))),
  });
}

export function useUpdateGroup() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { name?: string; nameBn?: string | null } }) =>
      (await apiClient.put(`/properties/groups/${id}`, data)).data.data as PropertyGroup,
    onSuccess: () => invalidate(),
    onError: (e) => toast.error(apiErrorMessage(e, translate('Could not save. Try again.'))),
  });
}

export function useDeleteGroup() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/properties/groups/${id}`),
    onSuccess: () => {
      invalidate();
      toast.success(translate('Group deleted'));
    },
    onError: (e) => toast.error(apiErrorMessage(e, translate('Could not delete. Try again.'))),
  });
}

export function useReorderGroups() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (dto: { entity: string; ids: string[] }) => apiClient.put('/properties/groups/reorder', dto),
    onSettled: () => invalidate(),
    onError: (e) => toast.error(apiErrorMessage(e, translate('Could not save the new order.'))),
  });
}

/** Creates the default groups of an object (only when it has none). */
export function useEnsureDefaultGroups() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (entity: string) => (await apiClient.post('/properties/groups/defaults', { entity })).data.data as PropertyGroup[],
    onSuccess: () => invalidate(),
  });
}

// ── record values and activity ──

export interface RecordValuesResponse {
  record: { id: string; label: string; branchId: string | null };
  values: PropertyValues;
  editable: string[];
}

export function useRecordValues(entity: string, id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [PROPERTIES_KEY, 'values', entity, id],
    enabled: enabled && !!id,
    queryFn: async (): Promise<RecordValuesResponse> => (await apiClient.get(`/properties/${entity}/${id}/values`)).data.data,
  });
}

/** PATCH partial values of any record. Throws so forms can show field errors (see fieldErrors). */
export function usePatchRecordValues(entity: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: PropertyValues }) =>
      (await apiClient.patch(`/properties/${entity}/${id}/values`, { values })).data.data as RecordValuesResponse,
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: [PROPERTIES_KEY, 'values', entity, v.id] });
      qc.invalidateQueries({ queryKey: [PROPERTIES_KEY, 'activity', entity, v.id] });
    },
  });
}

export function useRecordActivity(entity: string, id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [PROPERTIES_KEY, 'activity', entity, id],
    enabled: enabled && !!id,
    queryFn: async (): Promise<RecordActivityItem[]> => (await apiClient.get(`/properties/${entity}/${id}/activity`, { params: { limit: 50 } })).data.data ?? [],
  });
}
