import { prisma } from '../../../config/prisma';
import { BadRequestError, NotFoundError } from '../../../utils/AppError';
import { applyDiscountTx, discountLimitFor, lockAll, siblingIds } from './studentFees.counter';
import { isPayable, toPaisa } from './studentFees.logic';
import { dec, num, writeAudit, type FeeCtx } from './studentFees.shared';
import type { DiscountRequestDtoType } from './studentFees.dto';

// =============================================================================
// P2b: counter discounts above the cashier's limit, saved as PENDING when the
// school turned on "require admin approval". An ADMIN approves (the discount
// is applied atomically with the same locked counter-discount logic) or
// rejects. Every step is audit-logged.
// =============================================================================

export async function createDiscountRequests(ctx: FeeCtx, dto: DiscountRequestDtoType) {
  const limit = await discountLimitFor(ctx);
  if (!limit) throw new BadRequestError('No approval is needed — give the discount at the counter');
  if (!limit.requireApproval) throw new BadRequestError('Discount approval is switched off. Ask an admin to give this discount.');
  if (new Set(dto.discounts.map((d) => d.invoiceId)).size !== dto.discounts.length) throw new BadRequestError('An invoice has two discounts');

  const student = await prisma.student.findFirst({ where: { id: dto.studentId, institutionId: ctx.institutionId }, select: { id: true } });
  if (!student) throw new NotFoundError('Student not found');
  const allowed = new Set([dto.studentId, ...(await siblingIds(ctx.institutionId, dto.studentId))]);
  const invoices = await prisma.invoice.findMany({
    where: { institutionId: ctx.institutionId, id: { in: dto.discounts.map((d) => d.invoiceId) } },
    select: { id: true, studentId: true, dueAmount: true, status: true },
  });
  if (invoices.length !== dto.discounts.length) throw new NotFoundError('Invoice not found');
  for (const d of dto.discounts) {
    const inv = invoices.find((i) => i.id === d.invoiceId)!;
    if (!allowed.has(inv.studentId)) throw new BadRequestError('Invoices must belong to this student or a sibling');
    if (!isPayable({ dueAmount: num(inv.dueAmount), status: inv.status })) throw new BadRequestError('A discount can only be given on an unpaid invoice');
    if (toPaisa(d.amount) > toPaisa(num(inv.dueAmount))) throw new BadRequestError('The discount is more than the invoice due');
  }

  const rows = await prisma.$transaction(async (tx) => {
    const out = [];
    for (const d of dto.discounts) {
      const inv = invoices.find((i) => i.id === d.invoiceId)!;
      const r = await tx.feeDiscountRequest.create({
        data: { institutionId: ctx.institutionId, invoiceId: d.invoiceId, studentId: inv.studentId, amount: dec(d.amount), reason: dto.reason, requestedByUserId: ctx.userId },
      });
      await writeAudit(tx, {
        institutionId: ctx.institutionId,
        userId: ctx.userId,
        action: 'CREATE',
        resource: 'FeeDiscountRequest',
        resourceId: r.id,
        metadata: { invoiceId: d.invoiceId, amount: d.amount, reason: dto.reason },
      });
      out.push(r);
    }
    return out;
  });
  return { created: rows.length, ids: rows.map((r) => r.id) };
}

export async function listDiscountRequests(institutionId: string, status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL') {
  const rows = await prisma.feeDiscountRequest.findMany({
    where: { institutionId, ...(status === 'ALL' ? {} : { status }) },
    orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
    take: 100,
  });
  if (rows.length === 0) return [];
  const [invoices, students, users] = await Promise.all([
    prisma.invoice.findMany({ where: { institutionId, id: { in: rows.map((r) => r.invoiceId) } }, select: { id: true, invoiceNo: true, dueAmount: true, status: true, feePeriod: { select: { period: true } } } }),
    prisma.student.findMany({ where: { institutionId, id: { in: rows.map((r) => r.studentId) } }, select: { id: true, firstName: true, lastName: true, studentId: true } }),
    prisma.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.requestedByUserId, r.decidedByUserId]).filter((v): v is string => !!v))] } }, select: { id: true, firstName: true, lastName: true } }),
  ]);
  const name = (u?: { firstName: string; lastName: string } | null) => (u ? `${u.firstName} ${u.lastName}`.trim() : null);
  return rows.map((r) => {
    const inv = invoices.find((i) => i.id === r.invoiceId);
    const s = students.find((x) => x.id === r.studentId);
    return {
      id: r.id,
      status: r.status,
      amount: num(r.amount),
      appliedAmount: r.appliedAmount === null ? null : num(r.appliedAmount),
      reason: r.reason,
      decisionNote: r.decisionNote,
      createdAt: r.createdAt,
      decidedAt: r.decidedAt,
      invoiceId: r.invoiceId,
      invoiceNo: inv?.invoiceNo ?? null,
      period: inv?.feePeriod?.period ?? null,
      invoiceDue: inv ? num(inv.dueAmount) : null,
      invoiceStatus: inv?.status ?? null,
      studentId: r.studentId,
      studentName: s ? `${s.firstName} ${s.lastName}`.trim() : null,
      studentCode: s?.studentId ?? null,
      requestedBy: name(users.find((u) => u.id === r.requestedByUserId)),
      decidedBy: name(users.find((u) => u.id === r.decidedByUserId)),
    };
  });
}

/**
 * ADMIN approves: the request is claimed (PENDING → APPROVED) and the discount
 * applied in ONE transaction with the invoice row locked. If the invoice was
 * paid or its due dropped below the amount meanwhile, everything rolls back
 * and the request stays PENDING (the admin can reject it).
 */
export async function approveDiscountRequest(ctx: FeeCtx, id: string, note?: string) {
  const req = await prisma.feeDiscountRequest.findFirst({ where: { id, institutionId: ctx.institutionId } });
  if (!req) throw new NotFoundError('Discount request not found');
  if (req.status !== 'PENDING') throw new BadRequestError(`This request was already ${req.status.toLowerCase()}`);
  return prisma.$transaction(
    async (tx) => {
      await lockAll(tx, ctx.institutionId, [req.invoiceId]);
      const claimed = await tx.feeDiscountRequest.updateMany({
        where: { id, institutionId: ctx.institutionId, status: 'PENDING' },
        data: { status: 'APPROVED', decidedByUserId: ctx.userId, decidedAt: new Date(), decisionNote: note ?? null },
      });
      if (claimed.count !== 1) throw new BadRequestError('This request was already decided');
      const applied = await applyDiscountTx(tx, ctx, req.invoiceId, num(req.amount), `${req.reason} (approved request)`);
      await tx.feeDiscountRequest.update({ where: { id }, data: { appliedAmount: dec(applied) } });
      await writeAudit(tx, {
        institutionId: ctx.institutionId,
        userId: ctx.userId,
        action: 'APPROVE',
        resource: 'FeeDiscountRequest',
        resourceId: id,
        metadata: { invoiceId: req.invoiceId, amount: num(req.amount), applied, requestedBy: req.requestedByUserId, note: note ?? null },
      });
      return { id, status: 'APPROVED' as const, appliedAmount: applied };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

export async function rejectDiscountRequest(ctx: FeeCtx, id: string, note?: string) {
  const req = await prisma.feeDiscountRequest.findFirst({ where: { id, institutionId: ctx.institutionId }, select: { id: true, invoiceId: true, amount: true } });
  if (!req) throw new NotFoundError('Discount request not found');
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.feeDiscountRequest.updateMany({
      where: { id, institutionId: ctx.institutionId, status: 'PENDING' },
      data: { status: 'REJECTED', decidedByUserId: ctx.userId, decidedAt: new Date(), decisionNote: note ?? null },
    });
    if (claimed.count !== 1) throw new BadRequestError('This request was already decided');
    await writeAudit(tx, {
      institutionId: ctx.institutionId,
      userId: ctx.userId,
      action: 'REJECT',
      resource: 'FeeDiscountRequest',
      resourceId: id,
      metadata: { invoiceId: req.invoiceId, amount: num(req.amount), note: note ?? null },
    });
    return { id, status: 'REJECTED' as const };
  });
}
