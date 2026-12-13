import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import type { DataToolsEntity, FieldsResponse, FilterSpec, SavedView, SortSpec } from './dataTools';

// Track G data tools — API hooks (/api/v1/data-tools).

const KEY = 'data-tools';

export function useToolFields(entity: DataToolsEntity, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'fields', entity],
    enabled,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<FieldsResponse> => (await apiClient.get(`/data-tools/${entity}/fields`)).data.data,
  });
}

export function useSavedViews(entity: DataToolsEntity, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'views', entity],
    enabled,
    staleTime: 30 * 1000,
    queryFn: async (): Promise<SavedView[]> => (await apiClient.get('/data-tools/views', { params: { entity } })).data.data ?? [],
  });
}

export interface ViewBody {
  name?: string;
  filters?: FilterSpec;
  columns?: string[] | null;
  sort?: SortSpec | null;
  isShared?: boolean;
}

export function useViewMutations(entity: DataToolsEntity) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: [KEY, 'views', entity] });
  const create = useMutation({
    mutationFn: async (body: ViewBody & { name: string }): Promise<SavedView> => (await apiClient.post('/data-tools/views', { entity, ...body })).data.data,
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: async ({ id, ...body }: ViewBody & { id: string }): Promise<SavedView> => (await apiClient.put(`/data-tools/views/${id}`, body)).data.data,
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => (await apiClient.delete(`/data-tools/views/${id}`)).data.data,
    onSuccess: refresh,
  });
  return { create, update, remove };
}

export interface BulkResult {
  updated: number;
  unchanged: number;
  notFound: string[];
  failed: { id: string; message: string }[];
}

export async function bulkUpdate(entity: DataToolsEntity, ids: string[], field: string, value: unknown): Promise<BulkResult> {
  return (await apiClient.post(`/data-tools/${entity}/bulk-update`, { ids, field, value })).data.data;
}

export async function bulkDelete(entity: DataToolsEntity, ids: string[]): Promise<{ deleted: number; failed: { id: string; message: string }[] }> {
  return (await apiClient.post(`/data-tools/${entity}/bulk-delete`, { ids })).data.data;
}

export interface ImportResult {
  dryRun: boolean;
  total: number;
  valid: number;
  created: number;
  errorCount: number;
  errors: { row: number; issues: string[] }[];
  preview: Record<string, unknown>[];
}

export async function importRows(
  entity: DataToolsEntity,
  rows: Record<string, unknown>[],
  mapping: Record<string, string>,
  dryRun: boolean,
): Promise<ImportResult> {
  return (await apiClient.post(`/data-tools/${entity}/import`, { rows, mapping, dryRun })).data.data;
}
