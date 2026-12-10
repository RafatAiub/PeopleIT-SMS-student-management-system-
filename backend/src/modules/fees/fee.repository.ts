import { prisma } from '../../config/prisma';
import { Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { BadRequestError, NotFoundError } from '../../utils/AppError';

/** The Invoice columns read under a row lock (raw query → Decimal-ish values). */
export interface LockedInvoice {
  id: string;
  status: string;
  totalAmount: Prisma.Decimal | string | number;
  paidAmount: Prisma.Decimal | string | number;
  dueAmount: Prisma.Decimal | string | number;
}

export class FeeRepository {
  static async createCategory(tenantId: string, data: {
    name: string;
    description?: string;
    amount: number;
    frequency: string;
    feeHeadType?: string | null; // Track D
    nameBn?: string | null;
  }) {
    return prisma.feeCategory.create({
      data: {
        ...data,
        amount: new Decimal(data.amount),
        institutionId: tenantId,
      },
    });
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
    return prisma.feeCategory.update({
      where: {
        id,
        institutionId: tenantId,
      },
      data: {
        ...data,
        amount: data.amount ? new Decimal(data.amount) : undefined,
      },
    });
  }

  static async getCategoryById(tenantId: string, id: string) {
    return prisma.feeCategory.findFirst({
      where: {
        id,
        institutionId: tenantId,
      },
    });
  }

  static async listCategories(tenantId: string, includeInactive: boolean) {
    const [categories, usage] = await Promise.all([
      prisma.feeCategory.findMany({
        where: {
          institutionId: tenantId,
          ...(includeInactive ? {} : { isActive: true }),
        },
        include: { _count: { select: { invoiceItems: true } } },
        orderBy: { name: 'asc' },
      }),
      // Revenue actually collected per category — counts only fully-paid
      // invoices, since partially-paid invoices can't be unambiguously
      // attributed across their line items.
      prisma.invoiceItem.groupBy({
        by: ['feeCategoryId'],
        where: { invoice: { institutionId: tenantId, status: 'PAID' } },
        _sum: { netAmount: true },
      }),
    ]);

    const revenueByCategory = new Map(usage.map((u) => [u.feeCategoryId, Number(u._sum.netAmount ?? 0)]));

    return categories.map(({ _count, ...cat }) => ({
      ...cat,
      linkedInvoiceCount: _count.invoiceItems,
      revenueCollected: revenueByCategory.get(cat.id) ?? 0,
    }));
  }

  static async countInvoiceItemsForCategory(tenantId: string, feeCategoryId: string) {
    return prisma.invoiceItem.count({
      where: { feeCategoryId, invoice: { institutionId: tenantId } },
    });
  }

  static async findCategoriesByIds(tenantId: string, ids: string[]) {
    return prisma.feeCategory.findMany({
      where: { id: { in: ids }, institutionId: tenantId },
      select: { id: true },
    });
  }

  static async deleteCategory(tenantId: string, id: string) {
    return prisma.feeCategory.delete({
      where: { id, institutionId: tenantId },
    });
  }

  static async createInvoice(
    tenantId: string,
    data: {
      studentId: string;
      invoiceNo: string;
      totalAmount: number;
      dueDate: Date;
      notes?: string;
    },
    items: {
      feeCategoryId: string;
      description: string;
      amount: number;
      discount: number;
    }[]
  ) {
    return prisma.$transaction((tx) => FeeRepository.createInvoiceTx(tx, tenantId, data, items));
  }

  /** Invoice + items creation inside a caller-owned transaction (used by bulk invoicing). */
  static async createInvoiceTx(
    tx: Prisma.TransactionClient,
    tenantId: string,
    data: {
      studentId: string;
      invoiceNo: string;
      totalAmount: number;
      dueDate: Date;
      notes?: string;
    },
    items: {
      feeCategoryId: string;
      description: string;
      amount: number;
      discount: number;
    }[]
  ) {
    const invoice = await tx.invoice.create({
      data: {
        institutionId: tenantId,
        studentId: data.studentId,
        invoiceNo: data.invoiceNo,
        totalAmount: new Decimal(data.totalAmount),
        dueAmount: new Decimal(data.totalAmount),
        paidAmount: new Decimal(0),
        dueDate: data.dueDate,
        status: 'UNPAID',
        notes: data.notes,
      },
    });

    const invoiceItemsData = items.map((item) => {
      const net = Math.round((item.amount - item.discount) * 100) / 100;
      return {
        invoiceId: invoice.id,
        feeCategoryId: item.feeCategoryId,
        description: item.description,
        amount: new Decimal(item.amount),
        discount: new Decimal(item.discount),
        netAmount: new Decimal(net),
      };
    });

    await tx.invoiceItem.createMany({
      data: invoiceItemsData,
    });

    return tx.invoice.findUnique({
      where: { id: invoice.id },
      include: { items: true },
    });
  }

  static async getInvoiceById(tenantId: string, id: string) {
    return prisma.invoice.findFirst({
      where: {
        id,
        institutionId: tenantId,
      },
      include: {
        items: true,
        // P2: reversed payments carry their reversal (reason, date).
        payments: { include: { reversal: { select: { reason: true, createdAt: true, appliedAmount: true } } }, orderBy: { paidAt: 'asc' } },
        // P2: billing month + late fines (STOP = future fines waived).
        feePeriod: { select: { period: true, kind: true } },
        fines: { select: { id: true, fineKey: true, amount: true, waivedAmount: true, waivedAt: true, waiveReason: true, invoiceItemId: true, createdAt: true } },
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            studentId: true,
            rollNumber: true,
          },
        },
      },
    });
  }

  static async getInvoiceByNo(tenantId: string, invoiceNo: string) {
    return prisma.invoice.findFirst({
      where: {
        invoiceNo,
        institutionId: tenantId,
      },
    });
  }

  private static buildInvoiceWhere(tenantId: string, filters: {
    studentId?: string;
    studentIdIn?: string[];
    status?: string;
    search?: string;
  }) {
    const where: any = { institutionId: tenantId };
    if (filters.studentId) where.studentId = filters.studentId;
    if (filters.studentIdIn) where.studentId = { in: filters.studentIdIn };
    if (filters.status) where.status = filters.status;
    if (filters.search) {
      where.OR = [
        { invoiceNo: { contains: filters.search, mode: 'insensitive' } },
        {
          student: {
            OR: [
              { firstName: { contains: filters.search, mode: 'insensitive' } },
              { lastName: { contains: filters.search, mode: 'insensitive' } },
              { studentId: { contains: filters.search, mode: 'insensitive' } }
            ]
          }
        }
      ];
    }
    return where;
  }

  static async getInvoiceSummary(tenantId: string, filters: {
    studentId?: string;
    studentIdIn?: string[];
    search?: string;
  }) {
    const where = FeeRepository.buildInvoiceWhere(tenantId, filters);

    const [totals, overdueCount] = await prisma.$transaction([
      prisma.invoice.aggregate({
        where,
        _sum: { totalAmount: true, paidAmount: true, dueAmount: true },
      }),
      prisma.invoice.count({ where: { ...where, status: 'OVERDUE' } }),
    ]);

    return {
      totalInvoiced: Number(totals._sum.totalAmount ?? 0),
      totalCollected: Number(totals._sum.paidAmount ?? 0),
      totalOutstanding: Number(totals._sum.dueAmount ?? 0),
      overdueCount,
    };
  }

  static async listInvoices(
    tenantId: string,
    filters: {
      studentId?: string;
      studentIdIn?: string[];
      status?: string;
      search?: string;
      page: number;
      pageSize: number;
    }
  ) {
    const where = FeeRepository.buildInvoiceWhere(tenantId, filters);

    const [total, invoices] = await prisma.$transaction([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
        where,
        select: {
          id: true,
          invoiceNo: true,
          totalAmount: true,
          paidAmount: true,
          dueAmount: true,
          dueDate: true,
          status: true,
          createdAt: true,
          feePeriod: { select: { period: true } }, // P2: billing month label
          student: {
            select: {
              firstName: true,
              lastName: true,
              studentId: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
    ]);

    return { total, invoices };
  }

  static async recordPayment(
    tenantId: string,
    invoiceId: string,
    paymentData: {
      amount: number;
      method: string;
      transactionRef?: string;
      notes?: string;
      recordedBy: string;
      receiptNo?: string;
    }
  ) {
    return prisma.$transaction(async (tx) => {
      // P0 cash race: lock the invoice row for the life of this transaction
      // and validate against the locked, current numbers. Two cashiers posting
      // at the same moment now serialise here — the second one sees the first
      // one's payment and is rejected instead of overpaying the invoice.
      const invoice = await FeeRepository.lockInvoiceForUpdate(tx, tenantId, invoiceId);
      if (!invoice) {
        throw new NotFoundError('Invoice not found');
      }
      FeeRepository.assertPaymentFits(invoice, paymentData.amount);

      const payment = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          amount: new Decimal(paymentData.amount),
          method: paymentData.method,
          transactionRef: paymentData.transactionRef,
          notes: paymentData.notes,
          recordedBy: paymentData.recordedBy,
          status: 'COMPLETED',
          ...(paymentData.receiptNo ? { receiptNo: paymentData.receiptNo } : {}),
        },
      });

      await FeeRepository.applyPaymentToInvoice(tx, invoiceId, paymentData.amount);

      return payment;
    });
  }

  /**
   * `SELECT … FOR UPDATE` on one tenant-scoped, non-deleted Invoice row. Must
   * be called inside a transaction; the lock is held until it commits or
   * rolls back. Returns null when the invoice doesn't exist for this tenant.
   */
  static async lockInvoiceForUpdate(
    tx: Prisma.TransactionClient,
    tenantId: string,
    invoiceId: string,
  ): Promise<LockedInvoice | null> {
    const rows = await tx.$queryRaw<LockedInvoice[]>`
      SELECT "id", "status", "totalAmount", "paidAmount", "dueAmount"
      FROM "Invoice"
      WHERE "id" = ${invoiceId} AND "institutionId" = ${tenantId} AND "deletedAt" IS NULL
      FOR UPDATE`;
    return rows[0] ?? null;
  }

  /**
   * Validates a manual (cash/bank) payment against the LOCKED invoice row.
   * Throws BadRequestError for a settled/cancelled invoice or an amount above
   * what is still due (computed from total − paid, the source of truth).
   */
  static assertPaymentFits(invoice: LockedInvoice, amount: number) {
    if (invoice.status === 'CANCELLED') {
      throw new BadRequestError('Invoice is cancelled');
    }
    const due = Decimal.sub(new Decimal(invoice.totalAmount), new Decimal(invoice.paidAmount));
    if (invoice.status === 'PAID' || due.lte(0)) {
      throw new BadRequestError('Invoice is already fully paid');
    }
    if (!(amount > 0)) {
      throw new BadRequestError('Payment amount must be greater than zero');
    }
    if (new Decimal(amount).gt(due)) {
      throw new BadRequestError('Payment amount exceeds invoice due amount');
    }
  }

  /**
   * Applies a payment amount to an invoice inside an existing transaction and
   * recomputes dueAmount/status. Shared by offline payments and gateway
   * credits so both follow exactly the same rules.
   */
  static async applyPaymentToInvoice(tx: Prisma.TransactionClient, invoiceId: string, amount: number) {
    // F9: apply the payment via an atomic increment rather than
    // read-modify-write on a previously fetched value — two concurrent
    // payments against the same invoice must never both compute their
    // newPaidAmount off the same stale paidAmount and silently lose one
    // payment's contribution.
    const updatedInvoice = await tx.invoice.update({
      where: { id: invoiceId },
      data: { paidAmount: { increment: amount } },
    });

    const newDueAmountRaw = Decimal.sub(updatedInvoice.totalAmount, updatedInvoice.paidAmount);
    const newDueAmount = newDueAmountRaw.lt(0) ? new Decimal(0) : newDueAmountRaw;

    let newStatus = 'UNPAID';
    if (newDueAmount.lte(0)) {
      newStatus = 'PAID';
    } else if (updatedInvoice.paidAmount.gt(0)) {
      newStatus = 'PARTIAL';
    }

    return tx.invoice.update({
      where: { id: invoiceId },
      data: {
        dueAmount: newDueAmount,
        status: newStatus,
      },
    });
  }
}
