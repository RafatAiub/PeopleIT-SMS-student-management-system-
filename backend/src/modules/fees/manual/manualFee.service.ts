import { ManualPayStatus, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../../../config/prisma';
import { BadRequestError, ConflictError, NotFoundError, ValidationError } from '../../../utils/AppError';
import { logger } from '../../../utils/logger';
import { withReceiptNumber } from '../receipts/receiptNumber';
import { FeeRepository } from '../fee.repository';
import { FeeService } from '../fee.service';
import { overpaymentMarker } from '../reconciliation/reconciliation.service';
import { notify, notifySafe } from '../../notifications/notifications.service';
import { notifyGuardiansOnPaymentsSafe } from '../student-fees/studentFees.guardianNotify';
import * as studentRepository from '../../students/student.repository';
import * as guardianRepository from '../../guardians/guardian.repository';
import { FILES_BASE } from '../../files/files.service';
import { keyBelongsTo } from '../../files/files.logic';
import { checkTrxId } from './trxFormat';
import { findTrxUse, lockTrx, trxInUseMessage } from './trxReuse';
import { institutionTz } from '../../fee-dues/dues.sql';
import { dbDay, localDay } from '../../ledger/ledger.logic';
import type {
  ListSubmissionsQueryDto,
  RejectSubmissionDto,
  SubmitFeePaymentDto,
  UpdateFeeManualPaySettingsDto,
} from './manualFee.dto';

// =============================================================================
// P1b: parent pays the school's own bKash/Nagad/Rocket number, submits the
// TrxID; a fee collector checks the statement and approves (→ Payment +
// invoice credit) or rejects with a reason.
// =============================================================================

type Requester = { sub: string; role: string };

// BANK is platform-bills only (SubmitFeePaymentSchema refuses it); the label keeps the type complete.
const PROVIDER_LABEL = { BKASH: 'bKash', NAGAD: 'Nagad', ROCKET: 'Rocket', BANK: 'Bank transfer' } as const;

export function normalizeBdMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.startsWith('880') ? `0${digits.slice(3)}` : digits;
}

// ── Settings ──────────────────────────────────────────────────────────────────

export async function getSettings(tenantId: string) {
  const row = await prisma.feeManualPaySettings.findUnique({ where: { institutionId: tenantId } });
  return {
    enabled: row?.enabled ?? false,
    bkashNumber: row?.bkashNumber ?? null,
    nagadNumber: row?.nagadNumber ?? null,
    rocketNumber: row?.rocketNumber ?? null,
    instructions: row?.instructions ?? null,
  };
}

export async function updateSettings(tenantId: string, dto: UpdateFeeManualPaySettingsDto) {
  const clean = (v: string | null | undefined) => (v ? normalizeBdMobile(v) || null : null);
  const data = {
    enabled: dto.enabled,
    bkashNumber: clean(dto.bkashNumber),
    nagadNumber: clean(dto.nagadNumber),
    rocketNumber: clean(dto.rocketNumber),
    instructions: dto.instructions?.trim() || null,
  };
  if (data.enabled && !data.bkashNumber && !data.nagadNumber && !data.rocketNumber) {
    throw new BadRequestError('Add at least one bKash, Nagad or Rocket number before turning this on');
  }
  await prisma.feeManualPaySettings.upsert({
    where: { institutionId: tenantId },
    create: { institutionId: tenantId, ...data },
    update: data,
  });
  return getSettings(tenantId);
}

// ── Submit (guardian / student / staff on behalf) ─────────────────────────────

function isUniqueOn(error: unknown, field: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') return false;
  const target = (error.meta as { target?: unknown } | undefined)?.target;
  return (Array.isArray(target) ? target.join(',') : String(target ?? '')).includes(field);
}

export async function submitPayment(tenantId: string, requester: Requester, dto: SubmitFeePaymentDto) {
  const settings = await getSettings(tenantId);
  if (!settings.enabled) throw new BadRequestError('This school does not accept bKash/Nagad TrxID submissions yet');
  const receiver = { BKASH: settings.bkashNumber, NAGAD: settings.nagadNumber, ROCKET: settings.rocketNumber }[dto.provider];
  if (!receiver) throw new BadRequestError(`This school has no ${PROVIDER_LABEL[dto.provider]} number set up`);

  const invoice = await prisma.invoice.findFirst({
    where: { id: dto.invoiceId, institutionId: tenantId },
    select: { id: true, studentId: true, dueAmount: true, status: true },
  });
  if (!invoice) throw new NotFoundError('Invoice not found');
  await FeeService.assertInvoiceAccess(tenantId, invoice, requester);
  if (invoice.status === 'PAID' || Number(invoice.dueAmount) <= 0) throw new BadRequestError('This invoice is already fully paid');
  if (invoice.status === 'CANCELLED') throw new BadRequestError('This invoice has been cancelled');
  if (dto.amount > Number(invoice.dueAmount) + 0.001) {
    throw new BadRequestError(`Amount is more than what is due (৳${Number(invoice.dueAmount).toFixed(2)})`);
  }

  const screenshotFileId = dto.screenshotFileId
    ? await assertReceiptFile(tenantId, dto.screenshotFileId, requester.sub, invoice.studentId)
    : null;
  const formatWarning = !checkTrxId(dto.provider, dto.trxId).ok;

  try {
    const submission = await prisma.$transaction(async (tx) => {
      const created = await tx.studentFeeSubmission.create({
        data: {
          institutionId: tenantId,
          invoiceId: invoice.id,
          studentId: invoice.studentId,
          provider: dto.provider,
          senderNumber: normalizeBdMobile(dto.senderNumber),
          trxId: dto.trxId,
          trxKey: dto.trxId,
          amount: new Prisma.Decimal(dto.amount),
          paidAt: new Date(dto.paidAt),
          note: dto.note ?? null,
          submittedById: requester.sub,
          screenshotFileId,
          formatWarning,
        },
        select: { id: true, status: true, formatWarning: true },
      });
      // Tie the screenshot to the child so the family and fee staff can open it.
      if (screenshotFileId) {
        await tx.fileObject.updateMany({
          where: { id: screenshotFileId, institutionId: tenantId, entityId: null },
          data: { entityType: 'student', entityId: invoice.studentId },
        });
      }
      return created;
    });
    logger.info('Student fee TrxID submitted', { submissionId: submission.id, invoiceId: invoice.id, provider: dto.provider, formatWarning, screenshot: !!screenshotFileId });
    return submission;
  } catch (error) {
    if (isUniqueOn(error, 'trxKey')) throw new ConflictError('This TrxID has already been submitted');
    throw error;
  }
}

/**
 * trx-receipt: the screenshot must be a READY fee_receipt file of this school,
 * uploaded by the person submitting, and not tied to another student. A file
 * someone else uploaded is reported as not found (404), never as forbidden.
 */
async function assertReceiptFile(tenantId: string, fileId: string, submitterId: string, studentId: string): Promise<string> {
  const f = await prisma.fileObject.findFirst({
    where: { id: fileId, institutionId: tenantId, status: 'READY' },
    select: { id: true, key: true, purpose: true, uploadedById: true, entityType: true, entityId: true },
  });
  if (!f || !keyBelongsTo(f.key, tenantId) || f.uploadedById !== submitterId) throw new NotFoundError('Screenshot not found');
  if (f.purpose !== 'fee_receipt') throw new ValidationError('This file is not a payment screenshot');
  if ((f.entityType || f.entityId) && !(f.entityType === 'student' && f.entityId === studentId)) throw new NotFoundError('Screenshot not found');
  return f.id;
}

// ── Lists ─────────────────────────────────────────────────────────────────────

const LIST_SELECT = {
  id: true,
  provider: true,
  senderNumber: true,
  trxId: true,
  amount: true,
  paidAt: true,
  status: true,
  rejectReason: true,
  note: true,
  createdAt: true,
  reviewedAt: true,
  paymentId: true,
  studentId: true,
  formatWarning: true,
  screenshotFileId: true,
  invoice: {
    select: {
      id: true,
      invoiceNo: true,
      dueAmount: true,
      totalAmount: true,
      student: { select: { firstName: true, lastName: true, studentId: true } },
    },
  },
} satisfies Prisma.StudentFeeSubmissionSelect;

type ListRow = Prisma.StudentFeeSubmissionGetPayload<{ select: typeof LIST_SELECT }>;

type Screenshot = { fileId: string; url: string; contentType: string };

/** READY screenshot files for these rows (same school only). */
async function screenshotsFor(tenantId: string, rows: ListRow[]): Promise<Map<string, Screenshot>> {
  const ids = [...new Set(rows.map((r) => r.screenshotFileId).filter((v): v is string => !!v))];
  if (!ids.length) return new Map();
  const files = await prisma.fileObject.findMany({
    where: { id: { in: ids }, institutionId: tenantId, status: 'READY' },
    select: { id: true, key: true, contentType: true },
  });
  return new Map(
    files.filter((f) => keyBelongsTo(f.key, tenantId)).map((f) => [f.id, { fileId: f.id, url: `${FILES_BASE}/${f.id}/open`, contentType: f.contentType }]),
  );
}

function toDto(r: ListRow, shots: Map<string, Screenshot>) {
  const { screenshotFileId, ...rest } = r;
  return {
    ...rest,
    amount: Number(r.amount),
    screenshot: (screenshotFileId && shots.get(screenshotFileId)) || null,
    invoice: { ...r.invoice, dueAmount: Number(r.invoice.dueAmount), totalAmount: Number(r.invoice.totalAmount) },
  };
}

export async function listSubmissions(tenantId: string, query: ListSubmissionsQueryDto) {
  const where: Prisma.StudentFeeSubmissionWhereInput = {
    institutionId: tenantId,
    ...(query.status !== 'ALL' ? { status: query.status as ManualPayStatus } : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
  };
  const [rows, total, pending] = await Promise.all([
    prisma.studentFeeSubmission.findMany({
      where,
      orderBy: { createdAt: query.status === 'PENDING' ? 'asc' : 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: LIST_SELECT,
    }),
    prisma.studentFeeSubmission.count({ where }),
    prisma.studentFeeSubmission.count({ where: { institutionId: tenantId, status: 'PENDING' } }),
  ]);
  const shots = await screenshotsFor(tenantId, rows);
  return { rows: rows.map((r) => toDto(r, shots)), total, pending, page: query.page, pageSize: query.pageSize };
}

/** The guardian's / student's own submissions, so they can see status and any reject reason. */
export async function listMySubmissions(tenantId: string, requester: Requester) {
  let studentIds: string[];
  if (requester.role === UserRole.STUDENT) {
    const student = await studentRepository.findByUserId(tenantId, requester.sub);
    studentIds = student ? [student.id] : [];
  } else if (requester.role === UserRole.GUARDIAN) {
    studentIds = await guardianRepository.findLinkedStudentIdsByUserId(tenantId, requester.sub);
  } else {
    studentIds = [];
  }
  const rows = await prisma.studentFeeSubmission.findMany({
    where: {
      institutionId: tenantId,
      OR: [{ submittedById: requester.sub }, ...(studentIds.length ? [{ studentId: { in: studentIds } }] : [])],
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: LIST_SELECT,
  });
  const shots = await screenshotsFor(tenantId, rows);
  return rows.map((r) => toDto(r, shots));
}

// ── Approve ───────────────────────────────────────────────────────────────────

export async function approveSubmission(tenantId: string, submissionId: string, reviewedById: string) {
  const sub = await prisma.studentFeeSubmission.findFirst({
    where: { id: submissionId, institutionId: tenantId },
    include: {
      invoice: {
        select: {
          id: true,
          invoiceNo: true,
          studentId: true,
          student: { select: { userId: true, firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!sub) throw new NotFoundError('Submission not found');
  if (sub.status !== 'PENDING') throw new BadRequestError(`This submission is already ${sub.status.toLowerCase()}`);

  const amount = Number(sub.amount);
  const label = PROVIDER_LABEL[sub.provider];
  // money-fixes 7: the parent's transfer date may fall in a month the ledger
  // has already closed. Then the payment is booked on the approval date and
  // the parent's date is kept in the note, so closed months never change.
  const [lockRow, inst] = await Promise.all([
    prisma.ledgerSettings.findUnique({ where: { institutionId: tenantId }, select: { lockBeforeDate: true } }),
    institutionTz(tenantId),
  ]);
  const lockDay = dbDay(lockRow?.lockBeforeDate ?? null);
  const parentDay = localDay(sub.paidAt, inst.tz);
  const intoLockedMonth = !!lockDay && parentDay < lockDay;
  const paidAt = intoLockedMonth ? new Date() : sub.paidAt;
  const dateNote = intoLockedMonth ? ` (parent paid on ${parentDay}; books locked before ${lockDay}, so booked on the approval date)` : '';
  let excess = 0;
  let newDue = 0;

  const payment = await withReceiptNumber(tenantId, (receiptNo) =>
    prisma.$transaction(async (tx) => {
      // Claim first: a second reviewer approving at the same moment loses here.
      const claim = await tx.studentFeeSubmission.updateMany({
        where: { id: sub.id, institutionId: tenantId, status: 'PENDING' },
        data: { status: 'APPROVED', reviewedById, reviewedAt: new Date() },
      });
      if (claim.count !== 1) throw new ConflictError('Someone else has already reviewed this submission');

      // money-fixes 3: the same TrxID may already have paid for something
      // (a counter "bKash personal" payment, another approved submission).
      if (sub.provider !== 'BANK') {
        await lockTrx(tx, tenantId, sub.provider, sub.trxId);
        const used = await findTrxUse(tx, tenantId, sub.provider, sub.trxId, { includeSubmissions: false });
        if (used) throw new ConflictError(trxInUseMessage(sub.provider, sub.trxId, used));
      }

      const locked = await FeeRepository.lockInvoiceForUpdate(tx, tenantId, sub.invoiceId);
      if (!locked || locked.status === 'CANCELLED') throw new BadRequestError('This invoice has been cancelled');
      const due = Math.max(Number(locked.totalAmount) - Number(locked.paidAmount), 0);
      const applied = Math.min(amount, due);
      excess = Math.round((amount - applied) * 100) / 100;
      newDue = Math.round((due - applied) * 100) / 100;

      const baseNote = `${label} Send Money — TrxID ${sub.trxId}, from ${sub.senderNumber}${dateNote}`;
      const created = await tx.payment.create({
        data: {
          invoiceId: sub.invoiceId,
          amount: sub.amount,
          method: sub.provider,
          transactionRef: sub.trxId,
          paidAt,
          recordedBy: reviewedById,
          status: 'COMPLETED',
          receiptNo,
          notes: excess > 0 ? `${baseNote} ${overpaymentMarker(excess)}` : baseNote,
        },
        select: { id: true, receiptNo: true },
      });
      if (applied > 0) await FeeRepository.applyPaymentToInvoice(tx, sub.invoiceId, applied);
      await tx.studentFeeSubmission.update({ where: { id: sub.id }, data: { paymentId: created.id } });
      return created;
    }),
  );

  logger.info('Student fee TrxID approved', { submissionId: sub.id, paymentId: payment.id, excess });

  const studentUserId = sub.invoice.student?.userId ?? null;
  notifySafe({
    institutionId: tenantId,
    type: 'PAYMENT_RECEIVED',
    recipientUserIds: studentUserId ? [studentUserId] : [],
    contextId: payment.id,
    data: { link: '/fees', invoiceId: sub.invoiceId },
    vars: {
      invoiceNo: sub.invoice.invoiceNo,
      studentName: `${sub.invoice.student?.firstName ?? ''} ${sub.invoice.student?.lastName ?? ''}`.trim(),
      amount: amount.toFixed(2),
      dueAmount: newDue.toFixed(2),
    },
  });
  notifyGuardiansOnPaymentsSafe(tenantId, [payment.id]);

  return { paymentId: payment.id, receiptNo: payment.receiptNo, excess };
}

// ── Reject ────────────────────────────────────────────────────────────────────

export async function rejectSubmission(tenantId: string, submissionId: string, reviewedById: string, dto: RejectSubmissionDto) {
  // trxKey → NULL frees the TrxID so a corrected submission can reuse it.
  const result = await prisma.studentFeeSubmission.updateMany({
    where: { id: submissionId, institutionId: tenantId, status: 'PENDING' },
    data: { status: 'REJECTED', rejectReason: dto.reason, trxKey: null, reviewedById, reviewedAt: new Date() },
  });
  if (result.count !== 1) {
    const exists = await prisma.studentFeeSubmission.findFirst({ where: { id: submissionId, institutionId: tenantId }, select: { status: true } });
    if (!exists) throw new NotFoundError('Submission not found');
    throw new BadRequestError(`This submission is already ${exists.status.toLowerCase()}`);
  }
  logger.info('Student fee TrxID rejected', { submissionId });
  await notifyRejection(tenantId, submissionId, dto.reason);
  return { status: 'REJECTED' as const };
}

/**
 * Track H: tell the family why their TrxID was rejected. Recipients are the
 * student's linked guardians with a login, plus whoever submitted it if that
 * was the student or a guardian (never staff). In-app is written now;
 * email/SMS are queued through notify() and only go out when the channel is
 * configured. Never throws: the rejection is already saved.
 */
export async function notifyRejection(tenantId: string, submissionId: string, reason: string): Promise<string[]> {
  try {
    const sub = await prisma.studentFeeSubmission.findFirst({
      where: { id: submissionId, institutionId: tenantId },
      select: {
        id: true,
        provider: true,
        trxId: true,
        amount: true,
        submittedById: true,
        invoice: {
          select: {
            invoiceNo: true,
            student: {
              select: {
                firstName: true,
                lastName: true,
                userId: true,
                guardians: { select: { guardian: { select: { userId: true, institutionId: true, deletedAt: true } } } },
              },
            },
          },
        },
      },
    });
    if (!sub) return [];
    const student = sub.invoice.student;
    const guardianUserIds = student.guardians
      .map((g) => g.guardian)
      .filter((g) => g && g.institutionId === tenantId && !g.deletedAt && g.userId)
      .map((g) => g!.userId as string);

    const recipients = new Set(guardianUserIds);
    // The submitter, only when it is the family (a student or guardian of this school).
    const submitter = await prisma.user.findFirst({
      where: { id: sub.submittedById, institutionId: tenantId, role: { in: [UserRole.GUARDIAN, UserRole.STUDENT] } },
      select: { id: true, role: true },
    });
    if (submitter && (submitter.role === UserRole.GUARDIAN || submitter.id === student.userId)) recipients.add(submitter.id);
    // No guardian login at all: fall back to the student's own account.
    if (recipients.size === 0 && student.userId) recipients.add(student.userId);
    if (recipients.size === 0) {
      logger.warn('TrxID rejection notice skipped: no guardian or student account', { submissionId });
      return [];
    }

    await notify({
      institutionId: tenantId,
      type: 'FEE_TRX_REJECTED',
      recipientUserIds: [...recipients],
      contextId: sub.id,
      data: { link: '/fees', submissionId: sub.id },
      vars: {
        providerName: PROVIDER_LABEL[sub.provider],
        trxId: sub.trxId,
        amount: Number(sub.amount).toFixed(2),
        invoiceNo: sub.invoice.invoiceNo,
        studentName: `${student.firstName} ${student.lastName}`.trim(),
        reason,
      },
    });
    return [...recipients];
  } catch (error) {
    logger.error('TrxID rejection notice failed', { submissionId, error: error instanceof Error ? error.message : String(error) });
    return [];
  }
}
