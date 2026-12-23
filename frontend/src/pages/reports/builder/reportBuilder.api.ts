import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useModuleEnabled } from '@/hooks/useModules';
import { translate } from '@/i18n';
import { fileNameFrom, saveBlob } from '@/pages/fees/dues/dues.logic';

// =============================================================================
// Report builder — data layer for /api/v1/reports/builder/*
// (backend/src/modules/reports/builder/builder.routes.ts). The server owns the
// whitelist: sources and columns come from GET /sources, never from here.
// =============================================================================

const KEY = ['report-builder'] as const;
const BASE = '/reports/builder';

export type ColumnType = 'text' | 'number' | 'date' | 'enum' | 'bool';
export type FilterOp = 'eq' | 'contains' | 'in' | 'between' | 'empty' | 'not_empty';
export type Agg = 'count' | 'sum' | 'avg';
export type Cell = string | number | boolean | null;

export interface BuilderColumn {
  key: string;
  label: string;
  labelBn: string;
  type: ColumnType;
  options: string[] | null;
  ops: FilterOp[];
  sortable: boolean;
  custom: boolean;
}

export interface BuilderSource {
  key: string;
  label: string;
  labelBn: string;
  columns: BuilderColumn[];
}

export interface BuilderFilter {
  column: string;
  op: FilterOp;
  value?: Cell | Cell[];
}

export interface BuilderConfig {
  source: string;
  columns: string[];
  filters: BuilderFilter[];
  sort?: { column: string; dir: 'asc' | 'desc' };
  groupBy?: { column: string; agg: Agg; aggColumn?: string };
}

export interface ReportResult {
  columns: { key: string; label: string; labelBn?: string; type?: ColumnType }[];
  rows: Record<string, Cell>[];
  total: number;
  truncated: boolean;
  partial?: boolean;
}

export interface SavedReport {
  id: string;
  name: string;
  reportKey: string;
  source: string | null;
  config: BuilderConfig;
  isShared: boolean;
  isOwner: boolean;
  ownerName: string;
  scheduleCount: number;
}

export interface Recipient {
  id: string;
  name: string;
  email: string;
  role: string;
}

export const PREVIEW_LIMIT = 100;
export const MAX_EXPORT_ROWS = 50_000;
export const MAX_COLUMNS = 30;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const apiError = (e: any, fallback: string): string => e?.response?.data?.message || fallback;

export function useBuilderSources() {
  const enabled = useModuleEnabled('report_builder');
  return useQuery({
    queryKey: [...KEY, 'sources'],
    queryFn: async (): Promise<BuilderSource[]> => (await apiClient.get(`${BASE}/sources`)).data.data,
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function usePreviewReport() {
  return useMutation({
    mutationFn: async (config: BuilderConfig): Promise<ReportResult> => (await apiClient.post(`${BASE}/preview`, config)).data.data,
  });
}

/** Downloads the export; on failure shows the server's message (the error body arrives as a Blob). */
export async function exportReport(config: BuilderConfig, format: 'csv' | 'xlsx', lang: 'en' | 'bn') {
  let res;
  try {
    res = await apiClient.post(`${BASE}/export`, config, { params: { format, lang }, responseType: 'blob' });
  } catch (e) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = (e as any)?.response?.data;
    let message = translate('Could not export the report.');
    if (data instanceof Blob) {
      try {
        message = JSON.parse(await data.text())?.message || message;
      } catch {
        /* keep the generic message */
      }
    }
    toast.error(message);
    return;
  }
  saveBlob(res.data, fileNameFrom(res.headers['content-disposition'], `report.${format}`));
  if (res.headers['x-report-truncated'] === '1') {
    toast(translate('Only the first {n} rows were exported.', { n: MAX_EXPORT_ROWS.toLocaleString('en-IN') }));
  }
}

export function useSavedReports() {
  const enabled = useModuleEnabled('report_builder');
  return useQuery({
    queryKey: [...KEY, 'saved'],
    queryFn: async (): Promise<SavedReport[]> => (await apiClient.get(`${BASE}/saved`)).data.data,
    enabled,
  });
}

export function useSaveReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: { id?: string; name: string; config: BuilderConfig; isShared: boolean }): Promise<SavedReport> =>
      id ? (await apiClient.put(`${BASE}/saved/${id}`, body)).data.data : (await apiClient.post(`${BASE}/saved`, body)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...KEY, 'saved'] });
      toast.success(translate('Report saved.'));
    },
    onError: (e) => toast.error(apiError(e, translate('Could not save the report.'))),
  });
}

export function useDeleteReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await apiClient.delete(`${BASE}/saved/${id}`)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...KEY, 'saved'] });
      qc.invalidateQueries({ queryKey: ['report-schedules'] });
      toast.success(translate('Report deleted.'));
    },
    onError: (e) => toast.error(apiError(e, translate('Could not delete the report.'))),
  });
}

/** Staff of the school who may see the source — the only allowed recipients. */
export function useBuilderRecipients(source: string | null, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, 'recipients', source],
    queryFn: async (): Promise<Recipient[]> => (await apiClient.get(`${BASE}/recipients`, { params: { source } })).data.data,
    enabled: enabled && !!source,
    staleTime: 60_000,
  });
}

export function useCreateBuilderSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { savedViewId: string; cron: string; recipients: string[]; isActive: boolean }) =>
      (await apiClient.post(`${BASE}/schedules`, { ...body, format: 'CSV' })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...KEY, 'saved'] });
      qc.invalidateQueries({ queryKey: ['report-schedules'] });
      toast.success(translate('Schedule created.'));
    },
    onError: (e) => toast.error(apiError(e, translate('Could not save the schedule.'))),
  });
}

// ── pure helpers (used by the page and its pieces) ──

export const colLabel = (c: { label: string; labelBn?: string }, lang: string) => (lang === 'bn' && c.labelBn ? c.labelBn : c.label);

export const OP_LABELS: Record<FilterOp, string> = {
  eq: 'equals',
  contains: 'contains text',
  in: 'is any of',
  between: 'is between',
  empty: 'is empty',
  not_empty: 'is not empty',
};

/** A filter is ready to send when its value matches its operator. */
export function filterReady(f: BuilderFilter): boolean {
  if (f.op === 'empty' || f.op === 'not_empty') return true;
  if (f.op === 'in') return Array.isArray(f.value) && f.value.length > 0;
  if (f.op === 'between') return Array.isArray(f.value) && f.value.length === 2 && f.value.some((v) => v !== null && v !== '');
  return f.value !== undefined && f.value !== null && f.value !== '';
}

/** Drops unfinished filters and a group-by that is missing its number column. */
export function cleanConfig(cfg: BuilderConfig): BuilderConfig {
  const out: BuilderConfig = { source: cfg.source, columns: cfg.columns, filters: cfg.filters.filter(filterReady) };
  if (cfg.sort?.column) out.sort = cfg.sort;
  if (cfg.groupBy?.column && (cfg.groupBy.agg === 'count' || cfg.groupBy.aggColumn)) {
    out.groupBy = cfg.groupBy.agg === 'count' ? { column: cfg.groupBy.column, agg: 'count' } : cfg.groupBy;
  }
  return out;
}
