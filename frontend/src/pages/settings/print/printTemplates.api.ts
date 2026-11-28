// P3 print designs — API hooks. Backend: /api/v1/print-templates (printTemplate.routes.ts).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../../api/client';
import type { DocModel, InvoiceExportFilters, PrintDocType, PrintTemplateView, TemplateSettings } from './printDesign.logic';
import { bulkPrintBody, exportQuery } from './printDesign.logic';

export const PRINT_TEMPLATES_KEY = 'print-templates';

export function usePrintTemplates(docType: PrintDocType) {
  return useQuery({
    queryKey: [PRINT_TEMPLATES_KEY, docType],
    queryFn: async (): Promise<PrintTemplateView[]> => (await apiClient.get('/print-templates', { params: { docType } })).data.data,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: [PRINT_TEMPLATES_KEY] });
}

export function useSaveTemplate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: { id: string | null; docType: PrintDocType; name: string; isDefault?: boolean; settings: TemplateSettings }): Promise<PrintTemplateView> => {
      const { id, docType, ...body } = input;
      const res = id ? await apiClient.put(`/print-templates/${id}`, body) : await apiClient.post('/print-templates', { docType, ...body });
      return res.data.data;
    },
    onSuccess: invalidate,
  });
}

export function useTemplateAction() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: { action: 'default' | 'reset' | 'delete'; id: string }) => {
      if (input.action === 'delete') return (await apiClient.delete(`/print-templates/${input.id}`)).data.data;
      return (await apiClient.post(`/print-templates/${input.id}/${input.action}`)).data.data;
    },
    onSuccess: invalidate,
  });
}

export function useUseBuiltIn() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (docType: PrintDocType) => (await apiClient.post('/print-templates/use-built-in', { docType })).data.data,
    onSuccess: invalidate,
  });
}

/** Live preview model (JSON) for the designer. */
export function usePreviewModel(docType: PrintDocType, settings: TemplateSettings | null, data: 'latest' | 'sample') {
  return useQuery({
    queryKey: [PRINT_TEMPLATES_KEY, 'preview', docType, data, settings],
    enabled: !!settings,
    placeholderData: (prev) => prev,
    staleTime: 60_000,
    queryFn: async (): Promise<{ model: DocModel; sample: boolean }> =>
      (await apiClient.post('/print-templates/preview', { docType, settings, data, format: 'model' })).data.data,
  });
}

// ── PDFs and files ──────────────────────────────────────────────────────

async function blob(promise: Promise<{ data: Blob }>): Promise<Blob> {
  return (await promise).data;
}

export const fetchInvoicePdf = (invoiceId: string) => blob(apiClient.get(`/print-templates/invoices/${invoiceId}/pdf`, { responseType: 'blob' }));
export const fetchReceiptPdf = (paymentId: string) => blob(apiClient.get(`/fees/payments/${paymentId}/receipt/pdf`, { responseType: 'blob' }));
export const fetchPreviewPdf = (docType: PrintDocType, settings: TemplateSettings, data: 'latest' | 'sample') =>
  blob(apiClient.post('/print-templates/preview', { docType, settings, data, format: 'pdf' }, { responseType: 'blob' }));
export const fetchBulkPdf = (selectedIds: string[], filters: InvoiceExportFilters, perPage: 1 | 2) =>
  blob(apiClient.post('/print-templates/invoices/bulk-pdf', bulkPrintBody(selectedIds, filters, perPage), { responseType: 'blob' }));
export const fetchInvoiceExport = (format: 'xlsx' | 'csv', filters: InvoiceExportFilters) =>
  blob(apiClient.get(`/print-templates/invoices/export?${exportQuery(format, filters)}`, { responseType: 'blob' }));

export function saveBlob(file: Blob, filename: string) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Error responses come back as Blobs when responseType is 'blob' — read the message out. */
export async function blobErrorMessage(error: unknown, fallback: string): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (error as any)?.response?.data;
  if (data instanceof Blob) {
    try {
      return JSON.parse(await data.text())?.message || fallback;
    } catch {
      return fallback;
    }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (error as any)?.response?.data?.message || fallback;
}
