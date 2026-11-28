import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { rights, requireRight } from '../../middleware/permission.middleware';
import * as c from './printTemplate.controller';
import {
  BulkPdfDto, CreateTemplateDto, ExportQueryDto, IdParamDto, ListQueryDto, PaymentParamDto, PreviewDto, SingleDocQueryDto,
  UpdateTemplateDto, UseBuiltInDto,
} from './printTemplate.dto';

// =============================================================================
// P3 print designs — /api/v1/print-templates
//   Designs (create/edit/default/reset/delete, preview): SUPER_ADMIN, ADMIN
//   Design list (read):                                   + ACCOUNTANT
//   Bulk print + export:                                  SUPER_ADMIN, ADMIN, ACCOUNTANT
//   Single invoice / receipt PDF:                         + GUARDIAN, STUDENT (own only)
// The fee module also serves the receipt PDF at
// GET /api/v1/fees/payments/:paymentId/receipt/pdf (same handler).
// =============================================================================

const ADMIN = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN);
const STAFF = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT);
const ALL = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT, UserRole.GUARDIAN, UserRole.STUDENT);

export const printTemplatesRouter = Router();
printTemplatesRouter.use(
  authenticate,
  setTenant,
  auditLog,
  // T6 role grid (printDesigns). One invoice / receipt PDF is part of "Fees:
  // View" instead (gated per route below), so it is skipped here.
  rights('printDesigns', {
    skip: [{ method: 'GET', path: /^\/(invoices|receipts)\/[^/]+\/pdf$/ }],
    rules: [
      { method: 'GET', path: /^\/invoices\/export$/, action: 'export' },
      { method: 'POST', path: /^\/invoices\/bulk-pdf$/, action: 'export' },
      { method: 'POST', path: /^\/preview$/, action: 'edit' },
      { method: 'POST', path: /^\/[^/]+\/(default|reset)$/, action: 'edit' },
    ],
  }),
);
const FEES_VIEW = requireRight('fees', 'view');

// Literal paths first so they are never captured as :id.
printTemplatesRouter.post('/preview', ADMIN, validate({ body: PreviewDto }), c.preview);
printTemplatesRouter.post('/use-built-in', ADMIN, validate({ body: UseBuiltInDto }), c.useBuiltIn);
printTemplatesRouter.get('/invoices/export', STAFF, validate({ query: ExportQueryDto }), c.exportInvoices);
printTemplatesRouter.post('/invoices/bulk-pdf', STAFF, validate({ body: BulkPdfDto }), c.bulkInvoicePdf);
printTemplatesRouter.get('/invoices/:id/pdf', FEES_VIEW, ALL, validate({ params: IdParamDto, query: SingleDocQueryDto }), c.invoicePdf);
printTemplatesRouter.get('/receipts/:paymentId/pdf', FEES_VIEW, ALL, validate({ params: PaymentParamDto, query: SingleDocQueryDto }), c.receiptPdf);

printTemplatesRouter.get('/', STAFF, validate({ query: ListQueryDto }), c.list);
printTemplatesRouter.post('/', ADMIN, validate({ body: CreateTemplateDto }), c.create);
printTemplatesRouter.get('/:id', STAFF, validate({ params: IdParamDto }), c.get);
printTemplatesRouter.put('/:id', ADMIN, validate({ params: IdParamDto, body: UpdateTemplateDto }), c.update);
printTemplatesRouter.delete('/:id', ADMIN, validate({ params: IdParamDto }), c.remove);
printTemplatesRouter.post('/:id/default', ADMIN, validate({ params: IdParamDto }), c.makeDefault);
printTemplatesRouter.post('/:id/reset', ADMIN, validate({ params: IdParamDto }), c.reset);
