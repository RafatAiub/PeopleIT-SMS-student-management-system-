import { FeeRepository } from './fee.repository';
import { generateInvoiceNumber, generateInvoiceNumberFromDbMax } from '../../utils/invoiceNumber';
import { Prisma } from '@prisma/client';
import * as onlinePayments from './online/onlinePayment.service';
import { withReceiptNumber } from './receipts/receiptNumber';
import { applyConcessions, type AppliedConcession } from './concessions/concession.calc';
import { getActiveConcessionRulesSafe } from './concessions/concession.service';
import { NotFoundError, BadRequestError, ConflictError } from '../../utils/AppError';
import * as studentRepository from '../students/student.repository';
import * as guardianRepository from '../guardians/guardian.repository';
import { scheduleFeeDueReminders } from '../../queues/reminderQueue';
import { notifySafe } from '../notifications/notifications.service';
import { notifyGuardiansOnInvoicesSafe, notifyGuardiansOnPaymentsSafe } from './student-fees/studentFees.guardianNotify';
import { UserRole } from '@prisma/client';

export type RequestingUser = { sub: string; role: string };

export class FeeService {
  // STUDENT/GUARDIAN callers may only reach invoices for themselves / their
  // own linked children — never trust a client-supplied studentId/invoice id
  // for these roles. ADMIN/SUPER_ADMIN/ACCOUNTANT remain tenant-scoped only.
  // Throws NotFoundError (not ForbiddenError) to avoid confirming that a
  // given invoice id exists at all for another family.
  static async assertInvoiceAccess(
    tenantId: string,
    invoice: { studentId: string },
    requester: RequestingUser,
  ) {
    if (requester.role === UserRole.STUDENT) {
      const student = await studentRepository.findByUserId(tenantId, requester.sub);
      if (!student || student.id !== invoice.studentId) {
        throw new NotFoundError('Invoice not found');
      }
    } else if (requester.role === UserRole.GUARDIAN) {
      const linkedStudentIds = await guardianRepository.findLinkedStudentIdsByUserId(tenantId, requester.sub);
      if (!linkedStudentIds.includes(invoice.studentId)) {
        throw new NotFoundError('Invoice not found');
      }
    }
  }

  static async createCategory(tenantId: string, data: {
    name: string;
    description?: string;
    amount: number;
    frequency: string;
    feeHeadType?: string | null; // Track D
    nameBn?: string | null;
  }) {
    return FeeRepository.createCategory(tenantId, data);
  }

  static async updateCategory(tenantId: string, id: string, data: {
    name?: string;
    description?: string;
    amount?: number;
    frequency?: string;
    isActive?: boolean;
    feeHeadType?: string | null; // Track D
    nameBn?: string | null;
  }) {
    const category = await FeeRepository.getCategoryById(tenantId, id);
    if (!category) throw new NotFoundError('Fee category not found');
    return FeeRepository.updateCategory(tenantId, id, data);
  }

  static async listCategories(tenantId: string, includeInactive = false) {
    const categories = await FeeRepository.listCategories(tenantId, includeInactive);
    const activeCategories = categories.filter((c) => c.isActive);
    const summary = {
      totalCategories: categories.length,
      activeCount: activeCategories.length,
      revenuePotential: activeCategories.reduce((sum, c) => sum + Number(c.amount), 0),
    };
    return { categories, summary };
  }

  static async deleteCategory(tenantId: string, id: string) {
    const category = await FeeRepository.getCategoryById(tenantId, id);
    if (!category) throw new NotFoundError('Fee category not found');

    const usageCount = await FeeRepository.countInvoiceItemsForCategory(tenantId, id);
    if (usageCount > 0) {
      throw new ConflictError(
        'This fee category has linked invoices and cannot be deleted. Deactivate it instead',
      );
    }

    return FeeRepository.deleteCategory(tenantId, id);
  }

  static async createInvoice(
    tenantId: string,
    data: {
      studentId: string;
      dueDate: string;
      notes?: string;
      applyConcessions?: boolean;
      items: {
        feeCategoryId: string;
        description: string;
        amount: number;
        discount: number;
      }[];
    }
  ) {
    // Verify the student belongs to the caller's tenant before ever billing
    // them — studentId is client-supplied and must never be trusted across
    // institutions.
    const student = await studentRepository.findById(tenantId, data.studentId);
    if (!student) {
      throw new NotFoundError('Student not found');
    }

    // F7: every feeCategoryId is client-supplied — verify each one belongs
    // to this tenant before billing against it.
    const categoryIds = [...new Set(data.items.map((item) => item.feeCategoryId))];
    if (categoryIds.length > 0) {
      const validCategories = await FeeRepository.findCategoriesByIds(tenantId, categoryIds);
      const validIds = new Set(validCategories.map((c) => c.id));
      const invalidId = categoryIds.find((id) => !validIds.has(id));
      if (invalidId) {
        throw new BadRequestError(`Fee category '${invalidId}' does not belong to your institution`);
      }
    }

    // Wave C: active student concessions are applied automatically as line
    // discounts (on top of any manual discount), unless the caller opts out
    // with applyConcessions: false. The lookup never throws — before the
    // concession tables exist it simply yields no concessions.
    let items = data.items;
    let appliedConcessions: AppliedConcession[] = [];
    if (data.applyConcessions !== false) {
      const rules = (await getActiveConcessionRulesSafe(tenantId, [data.studentId])).get(data.studentId) ?? [];
      if (rules.length > 0) {
        const result = applyConcessions(data.items, rules);
        items = result.items.map((i) => ({
          feeCategoryId: i.feeCategoryId,
          description: i.description,
          amount: i.amount,
          discount: i.discount,
        }));
        appliedConcessions = result.applied;
      }
    }

    // Sum net total amount (in paisa to avoid float drift)
    const totalAmount =
      items.reduce((sum, item) => sum + Math.round(item.amount * 100) - Math.round(item.discount * 100), 0) / 100;

    if (totalAmount <= 0) {
      throw new BadRequestError('Invoice total amount must be greater than zero');
    }

    // U6: invoiceNo is generated via a per-tenant Redis counter folded into a
    // tenant-tagged number, but a fallback timestamp-based number (or a
    // Redis counter falling out of sync) could still collide — retry once
    // against the DB's own current max on a unique-constraint violation.
    let invoiceNo = await generateInvoiceNumber(tenantId);
    let invoice;
    try {
      invoice = await FeeRepository.createInvoice(
        tenantId,
        {
          studentId: data.studentId,
          invoiceNo,
          totalAmount,
          dueDate: new Date(data.dueDate),
          notes: data.notes,
        },
        items,
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        invoiceNo = await generateInvoiceNumberFromDbMax(tenantId);
        invoice = await FeeRepository.createInvoice(
          tenantId,
          {
            studentId: data.studentId,
            invoiceNo,
            totalAmount,
            dueDate: new Date(data.dueDate),
            notes: data.notes,
          },
          items,
        );
      } else {
        throw error;
      }
    }

    // Schedule a fee-due reminder for the due date itself (BullMQ delay).
    // Never blocks or fails invoice creation; the worker skips the reminder
    // if the invoice is paid, cancelled or deleted by then. Same helper as
    // bulk invoicing, so both paths behave identically.
    if (invoice) {
      scheduleFeeDueReminders([
        {
          institutionId: tenantId,
          invoiceId: invoice.id,
          studentId: data.studentId,
          invoiceNo,
          dueAmount: totalAmount,
          dueDate: data.dueDate,
        },
      ]);
    }

    // Tell the student an invoice exists — addressed to the student's own
    // login, not a linked guardian account, since guardians typically share
    // the student's login rather than having their own. notifySafe never
    // throws and is not awaited — a notification failure must not roll back
    // or slow a created invoice.
    const studentUserId = await studentRepository.findUserIdForStudent(tenantId, data.studentId);
    notifySafe({
      institutionId: tenantId,
      type: 'INVOICE_ISSUED',
      recipientUserIds: studentUserId ? [studentUserId] : [],
      contextId: invoice?.id,
      data: { link: '/fees', invoiceId: invoice?.id },
      vars: {
        invoiceNo,
        studentName: `${student.firstName} ${student.lastName}`,
        amount: totalAmount.toFixed(2),
        dueDate: new Date(data.dueDate).toDateString(),
      },
    });
    // P2b: guardian SMS/email (Settings → Fees; off by default).
    if (invoice) notifyGuardiansOnInvoicesSafe(tenantId, [invoice.id]);

    return invoice ? { ...invoice, appliedConcessions } : invoice;
  }

  static async getInvoice(tenantId: string, id: string, requester: RequestingUser) {
    const invoice = await FeeRepository.getInvoiceById(tenantId, id);
    if (!invoice) throw new NotFoundError('Invoice not found');
    await FeeService.assertInvoiceAccess(tenantId, invoice, requester);
    return invoice;
  }

  static async listInvoices(
    tenantId: string,
    filters: {
      studentId?: string;
      status?: string;
      search?: string;
      page?: number;
      pageSize?: number;
    },
    requester: RequestingUser,
  ) {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 10;

    // STUDENT/GUARDIAN: force the studentId scope server-side, ignoring
    // whatever the client supplied in the query string.
    let scopedFilters: { studentId?: string; studentIdIn?: string[]; status?: string; search?: string };
    if (requester.role === UserRole.STUDENT) {
      const student = await studentRepository.findByUserId(tenantId, requester.sub);
      scopedFilters = {
        status: filters.status,
        search: filters.search,
        studentId: student?.id ?? '__no-match__',
      };
    } else if (requester.role === UserRole.GUARDIAN) {
      const linkedStudentIds = await guardianRepository.findLinkedStudentIdsByUserId(tenantId, requester.sub);
      scopedFilters = {
        status: filters.status,
        search: filters.search,
        studentIdIn: linkedStudentIds.length > 0 ? linkedStudentIds : ['__no-match__'],
      };
    } else {
      scopedFilters = { studentId: filters.studentId, status: filters.status, search: filters.search };
    }

    const [{ total, invoices }, summary] = await Promise.all([
      FeeRepository.listInvoices(tenantId, { ...scopedFilters, page, pageSize }),
      FeeRepository.getInvoiceSummary(tenantId, {
        studentId: scopedFilters.studentId,
        studentIdIn: scopedFilters.studentIdIn,
        search: scopedFilters.search,
      }),
    ]);

    return { total, invoices, summary };
  }

  static async initiateOnlinePayment(
    tenantId: string,
    invoiceId: string,
    input: { method: string; callbackUrl?: string; amount?: number },
    requester: RequestingUser,
  ) {
    // Response keeps the original { success, message, paymentUrl, transactionId }
    // fields and adds demo, txnId, checkoutPath, gateway, amount, invoiceNo.
    return onlinePayments.initiateOnlinePayment(tenantId, invoiceId, input, requester, FeeService.assertInvoiceAccess);
  }

  static async recordOfflinePayment(
    tenantId: string,
    invoiceId: string,
    userId: string,
    data: {
      amount: number;
      method: 'CASH' | 'BANK_TRANSFER';
      transactionRef?: string;
      notes?: string;
    }
  ) {
    const invoice = await FeeRepository.getInvoiceById(tenantId, invoiceId);
    if (!invoice) throw new NotFoundError('Invoice not found');

    const dueAmount = Number(invoice.dueAmount);

    // Server-side is the real guard here — the client's HTML `max` attribute
    // is bypassable, and this is money. Reject payments against an invoice
    // that's already fully settled before even looking at the submitted
    // amount, so the client gets an unambiguous "already paid" message
    // instead of a confusing "amount exceeds due" error on a $0 due amount.
    if (dueAmount <= 0 || invoice.status === 'PAID') {
      throw new BadRequestError('Invoice is already fully paid');
    }

    // Defense-in-depth: the Zod DTO already requires amount > 0, but the
    // service layer must never rely solely on request-layer validation for
    // a money-handling path.
    if (data.amount <= 0) {
      throw new BadRequestError('Payment amount must be greater than zero');
    }

    if (data.amount > dueAmount) {
      throw new BadRequestError('Payment amount exceeds invoice due amount');
    }

    // The checks above are a fast path on a possibly-stale read. P0: the
    // AUTHORITATIVE check runs again inside FeeRepository.recordPayment's
    // transaction, against the invoice row locked with SELECT … FOR UPDATE —
    // so two simultaneous cash entries can never overpay an invoice.
    //
    // Wave C: every payment gets a tenant-prefixed receipt number
    // (RCP-<TAG>-YYYY-NNNNNN), retried on a unique collision.
    const payment = await withReceiptNumber(tenantId, (receiptNo) =>
      FeeRepository.recordPayment(tenantId, invoiceId, {
        amount: data.amount,
        method: data.method,
        transactionRef: data.transactionRef,
        notes: data.notes,
        recordedBy: userId,
        receiptNo,
      }),
    );

    // Receipt confirmation to the student's own login (see the note in
    // createInvoice on why the student, not a linked guardian, is the
    // delivery target). contextId is the payment id, so a retried request
    // cannot send a second receipt for the same payment.
    const studentUserId = await studentRepository.findUserIdForStudent(
      tenantId,
      invoice.studentId,
    );
    notifySafe({
      institutionId: tenantId,
      type: 'PAYMENT_RECEIVED',
      recipientUserIds: studentUserId ? [studentUserId] : [],
      contextId: payment.id,
      data: { link: '/fees', invoiceId },
      vars: {
        invoiceNo: invoice.invoiceNo,
        studentName: `${invoice.student?.firstName ?? ''} ${invoice.student?.lastName ?? ''}`.trim(),
        amount: data.amount.toFixed(2),
        dueAmount: (dueAmount - data.amount).toFixed(2),
      },
    });
    notifyGuardiansOnPaymentsSafe(tenantId, [payment.id]); // P2b

    return payment;
  }
}
