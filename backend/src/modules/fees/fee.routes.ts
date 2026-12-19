// ⚠️ APPROVAL GATE: This file contains billing & fee logic and needs review.
import { Router } from 'express';
import { FeeController } from './fee.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { validate } from '../../middleware/validate.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { rights } from '../../middleware/permission.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import { UserRole } from '@prisma/client';
import {
  CreateFeeCategorySchema,
  UpdateFeeCategorySchema,
  CreateInvoiceSchema,
  RecordPaymentSchema,
  InitiateOnlinePaymentSchema,
  DemoConfirmSchema,
  TxnIdParamSchema,
  PaymentIdParamSchema,
} from './fee.dto';
import concessionRouter from './concessions/concession.routes';
import studentFeesRouter from './student-fees/studentFees.routes';
import manualFeeRouter from './manual/manualFee.routes';
import { BulkInvoiceDto, ListBatchesQueryDto } from './bulk/bulk.dto';
import { ReconciliationQueryDto } from './reconciliation/reconciliation.service';
import { receiptPdf } from '../print-templates/printTemplate.controller'; // P3
import { ensureOverdueFresh } from './overdue/overdue.service'; // B120

const ALL_FEE_ROLES = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT, UserRole.GUARDIAN, UserRole.STUDENT];
import { requireFeature } from '../saas/entitlements.middleware';
const STAFF_FEE_ROLES = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT];

const router = Router();

// Secure all routes with authentication and tenant resolution
router.use(
  authenticate,
  setTenant,
  requireFeature('fees'), // free plan: fees locked (2026-12-19)
  auditLog,
  // T6 role grid (fees). Taking a payment is the "approve" (collect) right.
  rights('fees', {
    // P2/P2b discounts, refunds, reversals and fine waivers are gated per
    // route by the 'feeAdjustments' row (student-fees/studentFees.routes.ts).
    skip: [
      { path: /^\/discount-requests(\/|$)/ },
      { path: /^\/payments\/[^/]+\/(refunds|reverse)$/ },
      { path: /^\/invoices\/[^/]+\/fines\/[^/]+\/waive$/ },
    ],
    rules: [
      { method: 'POST', path: /\/payments\/(offline|online)$/, action: 'approve' },
      { method: 'POST', path: /\/demo-confirm$/, action: 'approve' },
      { method: 'POST', path: /^\/invoices\/mark-overdue$/, action: 'edit' },
      // P2 collect-fee counter: taking money is the "Collect payments" right.
      { method: 'POST', path: /^\/counter\/collect$/, action: 'approve' },
      // P2 cancelling an invoice takes it out of the books.
      { method: 'POST', path: /^\/invoices\/[^/]+\/cancel$/, action: 'delete' },
      { method: 'POST', path: /^\/profiles\/[^/]+\/end$/, action: 'edit' },
      { method: 'POST', path: /^\/monthly\/preview$/, action: 'view' },
      // P1b: accepting / refusing a parent's TrxID is taking a payment.
      { method: 'POST', path: /^\/manual\/submissions\/[^/]+\/(approve|reject)$/, action: 'approve' },
    ],
  }),
);

// Fee Categories CRUD
router.post(
  '/categories',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  validate({ body: CreateFeeCategorySchema }),
  FeeController.createCategory
);

router.put(
  '/categories/:id',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  validate({ body: UpdateFeeCategorySchema }),
  FeeController.updateCategory
);

router.get(
  '/categories',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT),
  FeeController.listCategories
);

router.delete(
  '/categories/:id',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  FeeController.deleteCategory
);

// -- Wave C: concessions (sub-router inherits auth/tenant/audit above) --
router.use('/concessions', concessionRouter);

// -- P1b: parent bKash/Nagad/Rocket TrxID submissions --
router.use('/manual', manualFeeRouter);

// -- P2: student fee profile, monthly invoices, counter, cancel/reverse/
// refund, late fines (literal paths only; inherits auth/tenant/audit) --
router.use(studentFeesRouter);

// -- Wave C: bulk invoicing, overdue sweep, batches --
// Registered before '/invoices/:id' so these literal paths are never
// captured as an invoice id.
router.post(
  '/invoices/bulk/preview',
  requireRole(...STAFF_FEE_ROLES),
  validate({ body: BulkInvoiceDto }),
  FeeController.previewBulkInvoices
);

router.post(
  '/invoices/bulk',
  requireRole(...STAFF_FEE_ROLES),
  validate({ body: BulkInvoiceDto }),
  FeeController.generateBulkInvoices
);

router.get(
  '/invoices/batches',
  requireRole(...STAFF_FEE_ROLES),
  validate({ query: ListBatchesQueryDto }),
  FeeController.listInvoiceBatches
);

router.post(
  '/invoices/mark-overdue',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  FeeController.markOverdue
);

// -- Wave C: online payment helpers, receipts, reconciliation --
router.get('/payments/gateways', requireRole(...ALL_FEE_ROLES), FeeController.listGateways);

router.get(
  '/payments/online/:txnId',
  requireRole(...ALL_FEE_ROLES),
  validate({ params: TxnIdParamSchema }),
  FeeController.getOnlineTransaction
);

// Demo-only: rejected (403) whenever the transaction's gateway has real
// credentials configured or the transaction is not a demo transaction.
router.post(
  '/payments/online/:txnId/demo-confirm',
  requireRole(...ALL_FEE_ROLES),
  validate({ params: TxnIdParamSchema, body: DemoConfirmSchema }),
  FeeController.confirmDemoTransaction
);

router.get(
  '/payments/:paymentId/receipt',
  requireRole(...ALL_FEE_ROLES),
  validate({ params: PaymentIdParamSchema }),
  FeeController.getReceipt
);
// P3: the same receipt as a PDF in the school's default print design.
router.get('/payments/:paymentId/receipt/pdf', requireRole(...ALL_FEE_ROLES), validate({ params: PaymentIdParamSchema }), receiptPdf);

router.get(
  '/reconciliation',
  requireRole(...STAFF_FEE_ROLES),
  validate({ query: ReconciliationQueryDto }),
  FeeController.reconciliation
);

// Invoices CRUD
router.post(
  '/invoices',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT),
  validate({ body: CreateInvoiceSchema }),
  FeeController.createInvoice
);

// T5: delete an unpaid or cancelled invoice = move it to the trash.
// Paid / part-paid invoices (or ones with payments in progress) refuse (409).
router.delete(
  '/invoices/:id',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT),
  FeeController.deleteInvoice
);
router.get(
  '/invoices/:id',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT, UserRole.GUARDIAN, UserRole.STUDENT),
  FeeController.getInvoice
);

router.get(
  '/invoices',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT, UserRole.GUARDIAN, UserRole.STUDENT),
  // B120: mark past-due invoices OVERDUE before listing (throttled, idempotent).
  async (req, _res, next) => {
    if (req.tenantId) await ensureOverdueFresh(req.tenantId);
    next();
  },
  FeeController.listInvoices
);

// Payments (Offline entry and online generation)
router.post(
  '/invoices/:id/payments/offline',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT),
  validate({ body: RecordPaymentSchema }),
  FeeController.recordOfflinePayment
);

router.post(
  '/invoices/:id/payments/online',
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT, UserRole.GUARDIAN, UserRole.STUDENT),
  validate({ body: InitiateOnlinePaymentSchema }),
  FeeController.initiateOnlinePayment
);

export default router;
