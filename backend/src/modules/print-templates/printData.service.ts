import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { BadRequestError, NotFoundError } from '../../utils/AppError';
import { FeeService } from '../fees/fee.service';
import type { PrintInstitution, PrintSource } from './printDocument.model';

// =============================================================================
// P3: loads invoices / payments into PrintSource objects. Every query is
// scoped by institutionId; STUDENT/GUARDIAN callers go through the fee
// module's assertInvoiceAccess (404 for anything not theirs).
// =============================================================================

export type Requester = { sub: string; role: string };

const OPEN_STATUSES = ['UNPAID', 'PARTIAL', 'OVERDUE'];
export const BULK_PDF_LIMIT = 500;
export const EXPORT_LIMIT = 20_000;

export interface InvoiceFilters {
  invoiceIds?: string[];
  status?: string;
  search?: string;
  classId?: string;
  sectionId?: string;
  /** Billing month YYYY-MM (P2 InvoicePeriod). */
  period?: string;
  /** Issue date range, YYYY-MM-DD (inclusive). */
  from?: string;
  to?: string;
}

export const isStaff = (role: string) => role === UserRole.SUPER_ADMIN || role === UserRole.ADMIN || role === UserRole.ACCOUNTANT;

export async function loadInstitution(tenantId: string): Promise<PrintInstitution> {
  const inst = await prisma.institution.findUnique({
    where: { id: tenantId },
    select: { name: true, nameBn: true, address: true, phone: true, contactPhone: true, email: true, contactEmail: true, eiin: true, logoUrl: true },
  });
  if (!inst) throw new NotFoundError('Institution not found');
  return {
    name: inst.name,
    nameBn: inst.nameBn,
    address: inst.address,
    phone: inst.contactPhone ?? inst.phone,
    email: inst.contactEmail ?? inst.email,
    eiin: inst.eiin,
    logoUrl: inst.logoUrl,
  };
}

/** Prisma where for the staff invoice list / bulk print / export filters. */
export function buildInvoiceWhere(tenantId: string, f: InvoiceFilters): Prisma.InvoiceWhereInput {
  const where: Prisma.InvoiceWhereInput = { institutionId: tenantId };
  if (f.invoiceIds?.length) where.id = { in: f.invoiceIds };
  if (f.status) where.status = f.status;
  const student: Prisma.StudentWhereInput = {};
  if (f.classId) student.classId = f.classId;
  if (f.sectionId) student.sectionId = f.sectionId;
  if (Object.keys(student).length) where.student = student;
  if (f.period) where.feePeriod = { period: f.period };
  if (f.from || f.to) {
    where.createdAt = {
      ...(f.from ? { gte: new Date(`${f.from}T00:00:00+06:00`) } : {}),
      ...(f.to ? { lte: new Date(`${f.to}T23:59:59.999+06:00`) } : {}),
    };
  }
  if (f.search) {
    where.OR = [
      { invoiceNo: { contains: f.search, mode: 'insensitive' } },
      {
        student: {
          OR: [
            { firstName: { contains: f.search, mode: 'insensitive' } },
            { lastName: { contains: f.search, mode: 'insensitive' } },
            { studentId: { contains: f.search, mode: 'insensitive' } },
          ],
        },
      },
    ];
  }
  return where;
}

const invoiceInclude = {
  items: { select: { description: true, amount: true, discount: true, netAmount: true } },
  payments: { where: { status: 'COMPLETED' }, orderBy: { paidAt: 'asc' as const }, select: { paidAt: true, method: true, receiptNo: true, amount: true } },
  feePeriod: { select: { period: true } },
  student: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      studentId: true,
      rollNumber: true,
      avatarUrl: true,
      class: { select: { name: true } },
      section: { select: { name: true } },
      guardians: {
        orderBy: { isPrimary: 'desc' as const },
        take: 1,
        select: { guardian: { select: { firstName: true, lastName: true } } },
      },
    },
  },
} satisfies Prisma.InvoiceInclude;

type InvoiceRow = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

/** Unpaid balance per student across open invoices. */
async function openDuesByStudent(tenantId: string, studentIds: string[]): Promise<Map<string, number>> {
  if (studentIds.length === 0) return new Map();
  const rows = await prisma.invoice.groupBy({
    by: ['studentId'],
    where: { institutionId: tenantId, studentId: { in: studentIds }, status: { in: OPEN_STATUSES } },
    _sum: { dueAmount: true },
  });
  return new Map(rows.map((r) => [r.studentId, Number(r._sum.dueAmount ?? 0)]));
}

function toSource(row: InvoiceRow, institution: PrintInstitution, dues: Map<string, number>): PrintSource {
  const s = row.student;
  const ownOpenDue = OPEN_STATUSES.includes(row.status) ? Number(row.dueAmount) : 0;
  const guardian = s?.guardians[0]?.guardian;
  return {
    docType: 'INVOICE',
    institution,
    student: s
      ? {
          name: `${s.firstName} ${s.lastName}`.trim(),
          studentId: s.studentId,
          roll: s.rollNumber,
          className: s.class?.name ?? null,
          sectionName: s.section?.name ?? null,
          guardianName: guardian ? `${guardian.firstName} ${guardian.lastName}`.trim() : null,
          photoUrl: s.avatarUrl,
        }
      : null,
    invoice: {
      id: row.id,
      invoiceNo: row.invoiceNo,
      createdAt: row.createdAt,
      dueDate: row.dueDate,
      status: row.status,
      month: row.feePeriod?.period ?? null,
      totalAmount: Number(row.totalAmount),
      paidAmount: Number(row.paidAmount),
      dueAmount: Number(row.dueAmount),
      previousDues: Math.max(0, Math.round(((dues.get(row.studentId) ?? 0) - ownOpenDue) * 100) / 100),
      items: row.items.map((i) => ({ description: i.description, amount: Number(i.amount), discount: Number(i.discount), netAmount: Number(i.netAmount) })),
      payments: row.payments.map((p) => ({ paidAt: p.paidAt, method: p.method, receiptNo: p.receiptNo, amount: Number(p.amount) })),
      notes: row.notes,
    },
  };
}

/** One invoice, access-checked for the requester. */
export async function loadInvoiceSource(tenantId: string, invoiceId: string, requester: Requester): Promise<PrintSource> {
  const row = await prisma.invoice.findFirst({ where: { id: invoiceId, institutionId: tenantId }, include: invoiceInclude });
  if (!row) throw new NotFoundError('Invoice not found');
  await FeeService.assertInvoiceAccess(tenantId, row, requester);
  const [institution, dues] = await Promise.all([loadInstitution(tenantId), openDuesByStudent(tenantId, [row.studentId])]);
  return toSource(row, institution, dues);
}

/** Many invoices (staff only — the route enforces the role), in list order. */
export async function loadInvoiceSources(tenantId: string, filters: InvoiceFilters): Promise<PrintSource[]> {
  const where = buildInvoiceWhere(tenantId, filters);
  const count = await prisma.invoice.count({ where });
  if (count === 0) throw new NotFoundError('No invoices match');
  if (count > BULK_PDF_LIMIT) throw new BadRequestError(`Too many invoices (${count}). Print at most ${BULK_PDF_LIMIT} at a time — narrow the filters.`);
  const rows = await prisma.invoice.findMany({
    where,
    include: invoiceInclude,
    orderBy: [{ student: { class: { name: 'asc' } } }, { student: { rollNumber: 'asc' } }, { createdAt: 'asc' }],
  });
  const [institution, dues] = await Promise.all([loadInstitution(tenantId), openDuesByStudent(tenantId, [...new Set(rows.map((r) => r.studentId))])]);
  if (filters.invoiceIds?.length) {
    const order = new Map(filters.invoiceIds.map((id, i) => [id, i]));
    rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }
  return rows.map((r) => toSource(r, institution, dues));
}

/** One payment's receipt, access-checked for the requester. */
export async function loadReceiptSource(tenantId: string, paymentId: string, requester: Requester): Promise<PrintSource> {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, invoice: { institutionId: tenantId } },
    include: { feePaymentTransaction: { select: { isDemo: true } } },
  });
  if (!payment) throw new NotFoundError('Payment not found');
  const base = await loadInvoiceSource(tenantId, payment.invoiceId, requester);
  // The collector's name is printed on the paper receipt, so it is shown to guardians too.
  const recorder = await prisma.user.findFirst({ where: { id: payment.recordedBy }, select: { firstName: true, lastName: true } });
  return {
    ...base,
    docType: 'RECEIPT',
    payment: {
      receiptNo: payment.receiptNo,
      amount: Number(payment.amount),
      method: payment.method,
      transactionRef: payment.transactionRef,
      paidAt: payment.paidAt,
      collector: recorder ? `${recorder.firstName} ${recorder.lastName}`.trim() : null,
      notes: payment.notes,
      demo: payment.feePaymentTransaction?.isDemo ?? false,
    },
  };
}

/** The school's most recent invoice / payment, for the designer preview (null → sample data). */
export async function loadLatestSource(tenantId: string, docType: 'INVOICE' | 'RECEIPT', requester: Requester): Promise<PrintSource | null> {
  if (docType === 'RECEIPT') {
    const p = await prisma.payment.findFirst({
      where: { invoice: { institutionId: tenantId }, status: 'COMPLETED' },
      orderBy: { paidAt: 'desc' },
      select: { id: true },
    });
    return p ? loadReceiptSource(tenantId, p.id, requester) : null;
  }
  const inv = await prisma.invoice.findFirst({ where: { institutionId: tenantId }, orderBy: { createdAt: 'desc' }, select: { id: true } });
  return inv ? loadInvoiceSource(tenantId, inv.id, requester) : null;
}
