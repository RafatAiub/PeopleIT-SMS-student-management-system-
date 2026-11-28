import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import { ForbiddenError } from '../../utils/AppError';
import * as templates from './printTemplate.service';
import * as data from './printData.service';
import { buildDocModel, type PrintSource } from './printDocument.model';
import { renderDocumentsPdf } from './printDocument.pdf';
import { buildSettings, type PrintDocType } from './printTemplate.settings';
import { sampleSource } from './printSample';
import { EXPORT_CONTENT_TYPES, loadExportRows, toCsv, toXlsx, type InvoiceExportFormat } from './invoiceExport';

// =============================================================================
// P3 print designs + every invoice/receipt PDF — /api/v1/print-templates
// =============================================================================

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const q = (req: Request) => req.query as any;

const safeName = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80) || 'document';

function sendPdf(res: Response, pdf: Buffer, filename: string, download: boolean) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${safeName(filename)}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(pdf);
}

/** Only staff may choose a non-default design. */
function templateIdFor(req: Request): string | undefined {
  const id = q(req).templateId ?? req.body?.templateId;
  if (id && !data.isStaff(req.user!.role)) throw new ForbiddenError('Only staff can choose a print design');
  return id;
}

// ── Designs CRUD ─────────────────────────────────────────────────────────
export const list = wrap(async (req, res) => successResponse(res, await templates.listTemplates(req.tenantId!, q(req).docType)));
export const get = wrap(async (req, res) => successResponse(res, await templates.getTemplate(req.tenantId!, req.params.id)));
export const create = wrap(async (req, res) => successResponse(res, await templates.createTemplate(req.tenantId!, req.user!.sub, req.body), 'Print design saved', 201));
export const update = wrap(async (req, res) => successResponse(res, await templates.updateTemplate(req.tenantId!, req.user!.sub, req.params.id, req.body), 'Print design saved'));
export const remove = wrap(async (req, res) => {
  await templates.deleteTemplate(req.tenantId!, req.params.id);
  successResponse(res, { id: req.params.id }, 'Print design deleted');
});
export const makeDefault = wrap(async (req, res) => successResponse(res, await templates.setDefault(req.tenantId!, req.user!.sub, req.params.id), 'Default design set'));
export const reset = wrap(async (req, res) => successResponse(res, await templates.resetTemplate(req.tenantId!, req.user!.sub, req.params.id), 'Design reset to the standard layout'));
export const useBuiltIn = wrap(async (req, res) => {
  await templates.useBuiltInDefault(req.tenantId!, req.body.docType);
  successResponse(res, await templates.listTemplates(req.tenantId!, req.body.docType), 'Standard design is now the default');
});

// ── Live preview ─────────────────────────────────────────────────────────
export const preview = wrap(async (req, res) => {
  const docType = req.body.docType as PrintDocType;
  const settings = buildSettings(docType, req.body.settings);
  let source: PrintSource | null = null;
  if (req.body.data === 'latest') source = await data.loadLatestSource(req.tenantId!, docType, req.user!).catch(() => null);
  const isSample = !source;
  if (!source) source = sampleSource(docType, await data.loadInstitution(req.tenantId!));
  const model = buildDocModel(source, settings);
  if (req.body.format === 'pdf') {
    sendPdf(res, await renderDocumentsPdf([model]), `preview-${docType.toLowerCase()}.pdf`, false);
    return;
  }
  successResponse(res, { model, sample: isSample });
});

// ── Real documents ───────────────────────────────────────────────────────
export const invoicePdf = wrap(async (req, res) => {
  const templateId = templateIdFor(req);
  const source = await data.loadInvoiceSource(req.tenantId!, req.params.id, req.user!);
  const settings = await templates.resolveSettings(req.tenantId!, 'INVOICE', templateId);
  sendPdf(res, await renderDocumentsPdf([buildDocModel(source, settings)]), `invoice-${source.invoice.invoiceNo}.pdf`, q(req).download === '1');
});

export const receiptPdf = wrap(async (req, res) => {
  const templateId = templateIdFor(req);
  const source = await data.loadReceiptSource(req.tenantId!, req.params.paymentId, req.user!);
  const settings = await templates.resolveSettings(req.tenantId!, 'RECEIPT', templateId);
  const no = source.payment?.receiptNo ?? source.invoice.invoiceNo;
  sendPdf(res, await renderDocumentsPdf([buildDocModel(source, settings)]), `receipt-${no}.pdf`, q(req).download === '1');
});

export const bulkInvoicePdf = wrap(async (req, res) => {
  const { perPage, templateId, ...filters } = req.body;
  const sources = await data.loadInvoiceSources(req.tenantId!, filters);
  const settings = await templates.resolveSettings(req.tenantId!, 'INVOICE', templateId);
  const pdf = await renderDocumentsPdf(sources.map((s) => buildDocModel(s, settings)), { perPage });
  res.setHeader('X-Document-Count', String(sources.length));
  sendPdf(res, pdf, `invoices-${new Date().toISOString().slice(0, 10)}.pdf`, true);
});

export const exportInvoices = wrap(async (req, res) => {
  const { format, ...filters } = q(req) as { format: InvoiceExportFormat } & Record<string, string>;
  const rows = await loadExportRows(req.tenantId!, filters);
  const body = format === 'csv' ? toCsv(rows) : await toXlsx(rows);
  res.setHeader('Content-Type', EXPORT_CONTENT_TYPES[format]);
  res.setHeader('Content-Disposition', `attachment; filename="invoices-${new Date().toISOString().slice(0, 10)}.${format}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(body);
});
