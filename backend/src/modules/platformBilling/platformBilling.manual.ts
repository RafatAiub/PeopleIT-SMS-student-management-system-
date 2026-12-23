import { EmailPriority, Prisma, UserRole, type ManualPaymentSubmission } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { normalizeBdMobile } from '../../utils/phone';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/AppError';
import { sendSms } from '../../utils/sms.service';
import { getPlatformInstitutionId } from '../../config/platformInstitution';
import { sendEmail } from '../email/sender';
import { buildEmailLayout } from '../email/layout';
import { bnParagraph, button, infoTable, paragraph } from '../email/components';
import { ensureWallet } from '../sms-credits/smsWallet.service';
import { recordManualCreditInTx } from '../sms-credits/smsCredits.payments';
import { duePaisa, formatTaka, paisaToDecimalString, paisaToNumber, toPaisa, UNPAID_STATUSES } from './platformBilling.logic';
import { recordManualPaymentInTx } from './platformBilling.payments';
import { afterSettlement } from './platformBilling.service';
import { downgradeIfStillUnpaid, restoreAfterPayment } from './selfServe.service';
import { sendPaymentReceipt, resolveBillingContacts } from './platformBilling.reminders';
import { actorName, isUniqueViolation, writeAudit } from './platformBilling.shared';
import { checkTrxId, isPlausibleTrxId } from '../fees/manual/trxFormat';
import {
  amountProblem,
  availableProviders,
  bankSenderProblem,
  DEFAULT_INSTRUCTIONS_BN,
  DEFAULT_INSTRUCTIONS_EN,
  isValidTrxId,
  manualValId,
  MAX_PENDING_PER_SCHOOL,
  normalizeTrxId,
  paidAtProblem,
  parseDhakaDateTime,
  platformMethodFor,
  PROVIDER_LABEL,
  TRX_HINT,
  type ManualProvider,
} from './platformBilling.manual.logic';
import type { ManualPayApproveDtoType, ManualPayListQueryDtoType, ManualPaySettingsDtoType, ManualPaySubmitDtoType } from './platformBilling.dto';

// =============================================================================
// P1b manual bKash / Nagad / Rocket payments with TrxID verification.
//
//  1. SUPER_ADMIN sets PeopleNIT's receiving numbers + instructions (one row).
//  2. A school ADMIN sends money from their phone, then submits provider,
//     sender number, TrxID, amount and time — for a platform invoice or an SMS
//     pack. Routes live under /api/v1/billing, so RESTRICTED/DISABLED schools
//     can still submit. A TrxID can be live only once per provider
//     platform-wide (unique (provider, trxKey); trxKey is cleared on reject).
//  3. SUPER_ADMIN approves → ONE transaction claims the submission
//     (PENDING → APPROVED, so a double click / two admins credit once) and
//     credits through the existing manual paths (invoice row lock, never over
//     the due, receipt, audit) — or rejects with a reason.
// =============================================================================

const SETTINGS_ID = 'default';
const MONEY = (p: number) => new Prisma.Decimal(paisaToDecimalString(p));
const appUrl = (path: string) => `${env.FRONTEND_URL.replace(/\/+$/, '')}${path}`;

// ── Settings ────────────────────────────────────────────────────────────────

async function loadSettings() {
  return prisma.platformManualPaySettings.findUnique({ where: { id: SETTINGS_ID } });
}

function numberFor(s: NonNullable<Awaited<ReturnType<typeof loadSettings>>>, p: ManualProvider) {
  if (p === 'BKASH') return { number: s.bkashNumber, type: s.bkashType };
  if (p === 'NAGAD') return { number: s.nagadNumber, type: s.nagadType };
  if (p === 'BANK') return { number: s.bankAccountNumber, type: s.bankName };
  return { number: s.rocketNumber, type: s.rocketType };
}

/** Super-admin view (always the full row, defaults when never saved). */
export async function getAdminSettings() {
  const s = await loadSettings();
  return {
    enabled: s?.enabled ?? false,
    bkashNumber: s?.bkashNumber ?? null,
    bkashType: s?.bkashType ?? 'PERSONAL',
    nagadNumber: s?.nagadNumber ?? null,
    nagadType: s?.nagadType ?? 'PERSONAL',
    rocketNumber: s?.rocketNumber ?? null,
    rocketType: s?.rocketType ?? 'PERSONAL',
    bankName: s?.bankName ?? null,
    bankAccountName: s?.bankAccountName ?? null,
    bankAccountNumber: s?.bankAccountNumber ?? null,
    bankBranch: s?.bankBranch ?? null,
    instructionsEn: s?.instructionsEn ?? null,
    instructionsBn: s?.instructionsBn ?? null,
    defaultInstructionsEn: DEFAULT_INSTRUCTIONS_EN,
    defaultInstructionsBn: DEFAULT_INSTRUCTIONS_BN,
    updatedAt: s?.updatedAt ?? null,
  };
}

export async function updateSettings(actorUserId: string, dto: ManualPaySettingsDtoType) {
  const before = await loadSettings();
  const data = {
    enabled: dto.enabled,
    bkashNumber: dto.bkashNumber ? normalizeBdMobile(dto.bkashNumber)!.replace(/^88/, '') : null,
    bkashType: dto.bkashType ?? 'PERSONAL',
    nagadNumber: dto.nagadNumber ? normalizeBdMobile(dto.nagadNumber)!.replace(/^88/, '') : null,
    nagadType: dto.nagadType ?? 'PERSONAL',
    rocketNumber: dto.rocketNumber ? dto.rocketNumber.replace(/[\s-]/g, '') : null,
    rocketType: dto.rocketType ?? 'PERSONAL',
    bankName: dto.bankName || null,
    bankAccountName: dto.bankAccountName || null,
    bankAccountNumber: dto.bankAccountNumber || null,
    bankBranch: dto.bankBranch || null,
    instructionsEn: dto.instructionsEn || null,
    instructionsBn: dto.instructionsBn || null,
    updatedById: actorUserId,
  };
  await prisma.platformManualPaySettings.upsert({ where: { id: SETTINGS_ID }, create: { id: SETTINGS_ID, ...data }, update: data });
  const anchor = await getPlatformInstitutionId().catch(() => null);
  if (anchor) {
    await writeAudit(prisma, {
      institutionId: anchor,
      userId: actorUserId,
      action: 'PLATFORM_MANUAL_PAY_SETTINGS',
      resource: 'PlatformManualPaySettings',
      resourceId: SETTINGS_ID,
      metadata: { before: before ? { ...before, createdAt: undefined, updatedAt: undefined } : null, after: data },
    });
  } else {
    logger.info('Audit (no platform institution): PLATFORM_MANUAL_PAY_SETTINGS', { actorUserId, after: data });
  }
  return getAdminSettings();
}

/** What a school sees: only when switched on, only providers with a number. */
export async function getSchoolOptions() {
  const s = await loadSettings();
  const providers = availableProviders(s);
  return {
    enabled: providers.length > 0,
    providers: s
      ? providers.map((p) => ({
          provider: p,
          label: PROVIDER_LABEL[p],
          ...numberFor(s, p),
          trxHint: TRX_HINT[p],
          ...(p === 'BANK' ? { bankName: s.bankName, accountName: s.bankAccountName, branch: s.bankBranch } : {}),
        }))
      : [],
    instructionsEn: s?.instructionsEn || DEFAULT_INSTRUCTIONS_EN,
    instructionsBn: s?.instructionsBn || DEFAULT_INSTRUCTIONS_BN,
  };
}

// ── Views ───────────────────────────────────────────────────────────────────

type SubmissionWithSchool = ManualPaymentSubmission & { institution?: { name: string; slug: string } | null };

function view(s: SubmissionWithSchool) {
  const amount = Number(s.amount);
  const expected = Number(s.expectedAmount);
  return {
    id: s.id,
    institutionId: s.institutionId,
    institutionName: s.institution?.name ?? null,
    institutionSlug: s.institution?.slug ?? null,
    kind: s.kind,
    invoiceId: s.invoiceId,
    invoiceNumber: s.invoiceNumber,
    packId: s.packId,
    packName: s.packName,
    packUnits: s.packUnits,
    provider: s.provider,
    receiverNumber: s.receiverNumber,
    receiverType: s.receiverType,
    senderNumber: s.senderNumber,
    trxId: s.trxId,
    amount,
    expectedAmount: expected,
    partial: s.kind === 'INVOICE' && amount < expected,
    paidAt: s.paidAt,
    screenshotUrl: s.screenshotUrl,
    formatWarning: s.formatWarning,
    note: s.note,
    status: s.status,
    rejectReason: s.rejectReason,
    reviewNote: s.reviewNote,
    creditedAmount: s.creditedAmount === null ? null : Number(s.creditedAmount),
    platformPaymentId: s.platformPaymentId,
    smsPurchaseId: s.smsPurchaseId,
    reviewedAt: s.reviewedAt,
    createdAt: s.createdAt,
  };
}

export async function listMySubmissions(institutionId: string) {
  const rows = await prisma.manualPaymentSubmission.findMany({ where: { institutionId }, orderBy: { createdAt: 'desc' }, take: 50 });
  return rows.map(view);
}

export async function listSubmissions(q: ManualPayListQueryDtoType) {
  const where: Prisma.ManualPaymentSubmissionWhereInput = {
    ...(q.status !== 'ALL' ? { status: q.status } : {}),
    ...(q.institutionId ? { institutionId: q.institutionId } : {}),
    ...(q.q
      ? {
          OR: [
            { trxId: { contains: q.q.toUpperCase() } },
            { senderNumber: { contains: q.q.replace(/\D/g, '') || q.q } },
            { invoiceNumber: { contains: q.q, mode: 'insensitive' } },
            { institution: { name: { contains: q.q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const [rows, pending] = await Promise.all([
    prisma.manualPaymentSubmission.findMany({
      where,
      orderBy: q.status === 'PENDING' ? { createdAt: 'asc' } : { createdAt: 'desc' },
      take: 200,
      include: { institution: { select: { name: true, slug: true } } },
    }),
    prisma.manualPaymentSubmission.count({ where: { status: 'PENDING' } }),
  ]);
  // Live due for pending invoice submissions, so the reviewer sees a mismatch.
  const invoiceIds = rows.filter((r) => r.status === 'PENDING' && r.invoiceId).map((r) => r.invoiceId!);
  const invoices = invoiceIds.length
    ? await prisma.platformInvoice.findMany({ where: { id: { in: invoiceIds } }, select: { id: true, total: true, paidAmount: true, waivedAmount: true, status: true } })
    : [];
  const byId = new Map(invoices.map((i) => [i.id, i]));
  return {
    pending,
    rows: rows.map((r) => {
      const inv = r.invoiceId ? byId.get(r.invoiceId) : undefined;
      return {
        ...view(r),
        currentDue: inv ? paisaToNumber(UNPAID_STATUSES.includes(inv.status) ? duePaisa(inv) : 0) : null,
        invoiceStatus: inv?.status ?? null,
      };
    }),
  };
}

export async function pendingCount() {
  return { count: await prisma.manualPaymentSubmission.count({ where: { status: 'PENDING' } }) };
}

// ── Submit (school ADMIN) ───────────────────────────────────────────────────

export async function submit(institutionId: string, userId: string, dto: ManualPaySubmitDtoType, now: Date = new Date()) {
  const settings = await loadSettings();
  const provider = dto.provider as ManualProvider;
  if (!availableProviders(settings).includes(provider)) {
    throw new BadRequestError(`${PROVIDER_LABEL[provider]} manual payment is not available. Please contact PeopleNIT`);
  }
  const trxId = normalizeTrxId(dto.trxId);
  // trx-receipt: a wallet TrxID outside the usual shape is a warning for the reviewer, not a block.
  // Bank references keep their own check.
  let formatWarning = false;
  if (provider === 'BANK') {
    if (!isValidTrxId(provider, trxId)) throw new BadRequestError(`This does not look like a ${PROVIDER_LABEL[provider]} TrxID (${TRX_HINT[provider]})`);
  } else {
    if (!isPlausibleTrxId(trxId)) throw new BadRequestError('Enter the TrxID from the payment SMS (letters and numbers only)');
    formatWarning = !checkTrxId(provider, trxId).ok;
  }
  let sender: string | null;
  if (provider === 'BANK') {
    const problem = bankSenderProblem(dto.senderNumber);
    if (problem) throw new BadRequestError(problem);
    sender = dto.senderNumber.trim();
  } else {
    sender = normalizeBdMobile(dto.senderNumber);
  }
  if (!sender) throw new BadRequestError('Enter a valid Bangladeshi mobile number (01XXXXXXXXX)');
  const paidAt = parseDhakaDateTime(dto.paidAt);
  if (!paidAt) throw new BadRequestError('Enter when you paid (date and time)');
  const paidProblem = paidAtProblem(paidAt, now);
  if (paidProblem) throw new BadRequestError(paidProblem);
  const amount = toPaisa(dto.amount);

  let target: { invoiceId?: string; invoiceNumber?: string; packId?: string; packName?: string; packUnits?: number; expected: number };
  if (dto.kind === 'INVOICE') {
    const inv = await prisma.platformInvoice.findFirst({ where: { id: dto.invoiceId, institutionId } });
    if (!inv) throw new NotFoundError('Invoice not found');
    const due = UNPAID_STATUSES.includes(inv.status) ? duePaisa(inv) : 0;
    if (due <= 0) throw new BadRequestError('Nothing is due on this bill');
    // Money already waiting for verification counts against the due.
    const waiting = await prisma.manualPaymentSubmission.aggregate({ where: { invoiceId: inv.id, status: 'PENDING' }, _sum: { amount: true } });
    const open = due - toPaisa(waiting._sum.amount ?? 0);
    if (open <= 0) throw new BadRequestError('A payment for this bill is already waiting for verification');
    target = { invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, expected: open };
  } else {
    const pack = await prisma.smsCreditPack.findFirst({ where: { id: dto.packId, isActive: true } });
    if (!pack) throw new NotFoundError('This SMS pack is not available');
    target = { packId: pack.id, packName: pack.name, packUnits: pack.units, expected: toPaisa(pack.priceBdt) };
  }
  const problem = amountProblem(dto.kind, amount, target.expected);
  if (problem) throw new BadRequestError(problem);

  const pendingHere = await prisma.manualPaymentSubmission.count({ where: { institutionId, status: 'PENDING' } });
  if (pendingHere >= MAX_PENDING_PER_SCHOOL) throw new BadRequestError('Several payments are already waiting for verification. Please wait for PeopleNIT to check them');

  // The same TrxID recorded by hand on a credited payment is a duplicate too.
  const valId = manualValId(provider, trxId);
  const usedElsewhere =
    (await prisma.platformPayment.findFirst({ where: { OR: [{ gatewayValId: valId }, { reference: trxId, status: 'SUCCESS' }] }, select: { id: true } })) ??
    (await prisma.smsCreditPurchase.findFirst({ where: { OR: [{ gatewayValId: valId }, { reference: trxId, status: 'SUCCESS' }] }, select: { id: true } }));
  if (usedElsewhere) throw new ConflictError('This TrxID has already been used for a payment');

  const receiver = settings ? numberFor(settings, provider) : { number: null, type: null };
  let row: ManualPaymentSubmission;
  try {
    row = await prisma.manualPaymentSubmission.create({
      data: {
        institutionId,
        kind: dto.kind,
        invoiceId: target.invoiceId ?? null,
        invoiceNumber: target.invoiceNumber ?? null,
        packId: target.packId ?? null,
        packName: target.packName ?? null,
        packUnits: target.packUnits ?? null,
        provider,
        receiverNumber: receiver.number,
        receiverType: receiver.type,
        senderNumber: sender,
        trxId,
        trxKey: trxId,
        amount: MONEY(amount),
        expectedAmount: MONEY(target.expected),
        paidAt,
        screenshotUrl: dto.screenshotUrl ?? null,
        formatWarning,
        note: dto.note ?? null,
        submittedById: userId,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error, 'trxKey')) throw new ConflictError('This TrxID has already been submitted');
    throw error;
  }
  await writeAudit(prisma, {
    institutionId,
    userId,
    action: 'PLATFORM_MANUAL_PAY_SUBMIT',
    resource: 'ManualPaymentSubmission',
    resourceId: row.id,
    metadata: { kind: row.kind, provider, trxId, amount: paisaToNumber(amount), invoiceNumber: row.invoiceNumber, packId: row.packId },
  });
  notifySuperAdminsOfSubmission(row).catch((e) => logger.error('P1b: super-admin notice failed', { id: row.id, error: (e as Error).message }));
  // Self-serve: paying a bill puts a school that dropped to Free back on the paid plan at once (checked later).
  if (row.kind === 'INVOICE' && row.invoiceId) await restoreAfterPayment(institutionId, row.invoiceId);
  return view(row);
}

// ── Review (SUPER_ADMIN) ────────────────────────────────────────────────────

async function withReceiptRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      if (attempt < 5 && isUniqueViolation(error, 'receiptNumber')) continue;
      throw error;
    }
  }
}

export interface ApproveResult {
  id: string;
  status: 'APPROVED';
  alreadyProcessed: boolean;
  creditedAmount: number | null;
  receiptNumber: string | null;
  partial: boolean;
}

export async function approve(actorUserId: string, id: string, dto: ManualPayApproveDtoType, now: Date = new Date()): Promise<ApproveResult> {
  const sub = await prisma.manualPaymentSubmission.findUnique({ where: { id } });
  if (!sub) throw new NotFoundError('Submission not found');
  const already = async (): Promise<ApproveResult> => {
    const fresh = await prisma.manualPaymentSubmission.findUniqueOrThrow({ where: { id } });
    if (fresh.status === 'REJECTED') throw new ConflictError('This submission was already rejected');
    const receipt = fresh.platformPaymentId
      ? (await prisma.platformPayment.findUnique({ where: { id: fresh.platformPaymentId }, select: { receiptNumber: true } }))?.receiptNumber ?? null
      : fresh.smsPurchaseId
        ? (await prisma.smsCreditPurchase.findUnique({ where: { id: fresh.smsPurchaseId }, select: { receiptNumber: true } }))?.receiptNumber ?? null
        : null;
    const credited = fresh.creditedAmount === null ? null : Number(fresh.creditedAmount);
    return { id, status: 'APPROVED', alreadyProcessed: true, creditedAmount: credited, receiptNumber: receipt, partial: credited !== null && credited < Number(fresh.expectedAmount) };
  };
  if (sub.status !== 'PENDING') return already();

  const provider = sub.provider as ManualProvider;
  const submitted = toPaisa(sub.amount);
  const credit = sub.kind === 'INVOICE' && dto.creditAmount !== undefined ? toPaisa(dto.creditAmount) : submitted;
  if (credit > submitted) throw new BadRequestError('You cannot credit more than the school sent');
  if (sub.kind === 'SMS_PACK' && dto.creditAmount !== undefined && toPaisa(dto.creditAmount) !== submitted) {
    throw new BadRequestError('An SMS pack is credited in full or rejected');
  }
  const name = await actorName(actorUserId);
  const label = `${PROVIDER_LABEL[provider]} ${sub.receiverType ?? ''} TrxID ${sub.trxId} from ${sub.senderNumber}`.replace(/\s+/g, ' ');
  if (sub.kind === 'SMS_PACK') await ensureWallet(sub.institutionId);

  const outcome = await withReceiptRetry(() =>
    prisma.$transaction(async (tx) => {
      // The claim: only one approver moves PENDING → APPROVED.
      const claim = await tx.manualPaymentSubmission.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'APPROVED', reviewedById: actorUserId, reviewedAt: now, reviewNote: dto.note ?? null, creditedAmount: MONEY(credit) },
      });
      if (claim.count !== 1) return null;

      if (sub.kind === 'INVOICE') {
        const r = await recordManualPaymentInTx(tx, {
          actorUserId,
          actorName: name,
          invoiceId: sub.invoiceId!,
          institutionId: sub.institutionId,
          method: platformMethodFor(provider),
          amountPaisa: credit,
          reference: sub.trxId,
          note: `Manual ${label} (verified)${credit < submitted ? ` — credited ৳${paisaToNumber(credit)} of ৳${paisaToNumber(submitted)} sent` : ''}${dto.note ? `. ${dto.note}` : ''}`,
          paidAt: sub.paidAt,
          gatewayValId: manualValId(provider, sub.trxId),
          now,
        });
        await tx.manualPaymentSubmission.update({ where: { id }, data: { platformPaymentId: r.payment.id } });
        await writeAudit(tx, {
          institutionId: sub.institutionId,
          userId: actorUserId,
          action: 'PLATFORM_MANUAL_PAY_APPROVE',
          resource: 'ManualPaymentSubmission',
          resourceId: id,
          metadata: { kind: sub.kind, provider, trxId: sub.trxId, submitted: paisaToNumber(submitted), credited: paisaToNumber(credit), dueBefore: paisaToNumber(r.due), receiptNumber: r.payment.receiptNumber, invoiceNumber: r.invoiceNumber },
        });
        return { receiptNumber: r.payment.receiptNumber, paymentId: r.payment.id, purchaseId: null as string | null, partial: credit < r.due };
      }

      const pack = sub.packId ? await tx.smsCreditPack.findUnique({ where: { id: sub.packId } }) : null;
      const units = sub.packUnits ?? pack?.units;
      if (!units) throw new BadRequestError('The SMS pack no longer exists. Reject this submission and credit by hand');
      const r = await recordManualCreditInTx(
        tx,
        actorUserId,
        sub.institutionId,
        {
          units,
          amount: paisaToNumber(submitted),
          packId: pack ? pack.id : null,
          reference: sub.trxId,
          reason: `SMS pack ${units} paid by ${label} (verified)`,
          gatewayValId: manualValId(provider, sub.trxId),
          paidAt: sub.paidAt,
        },
        now,
      );
      await tx.manualPaymentSubmission.update({ where: { id }, data: { smsPurchaseId: r.id } });
      await writeAudit(tx, {
        institutionId: sub.institutionId,
        userId: actorUserId,
        action: 'PLATFORM_MANUAL_PAY_APPROVE',
        resource: 'ManualPaymentSubmission',
        resourceId: id,
        metadata: { kind: sub.kind, provider, trxId: sub.trxId, amount: paisaToNumber(submitted), units, receiptNumber: r.receiptNumber },
      });
      return { receiptNumber: r.receiptNumber, paymentId: null as string | null, purchaseId: r.id, partial: false };
    }),
  ).catch((error) => {
    if (isUniqueViolation(error, 'gatewayValId')) throw new ConflictError('This TrxID has already been credited');
    throw error;
  });

  if (!outcome) return already();

  if (outcome.paymentId) {
    await afterSettlement(sub.institutionId, actorUserId, `manual payment ${outcome.receiptNumber}`, now).catch((e) =>
      logger.error('afterSettlement failed', { error: (e as Error).message }),
    );
    sendPaymentReceipt(outcome.paymentId).catch((e) => logger.error('P1b receipt notice failed', { id, error: (e as Error).message }));
  }
  notifySchoolOfDecision(sub, 'APPROVED', { receiptNumber: outcome.receiptNumber, credited: credit }).catch((e) =>
    logger.error('P1b: school approval notice failed', { id, error: (e as Error).message }),
  );
  return { id, status: 'APPROVED', alreadyProcessed: false, creditedAmount: paisaToNumber(credit), receiptNumber: outcome.receiptNumber, partial: outcome.partial };
}

export async function reject(actorUserId: string, id: string, reason: string, now: Date = new Date()) {
  const sub = await prisma.manualPaymentSubmission.findUnique({ where: { id } });
  if (!sub) throw new NotFoundError('Submission not found');
  const updated = await prisma.$transaction(async (tx) => {
    const claim = await tx.manualPaymentSubmission.updateMany({
      where: { id, status: 'PENDING' },
      // trxKey cleared: the school may submit the same TrxID again, corrected.
      data: { status: 'REJECTED', trxKey: null, rejectReason: reason, reviewedById: actorUserId, reviewedAt: now },
    });
    if (claim.count !== 1) return false;
    await writeAudit(tx, {
      institutionId: sub.institutionId,
      userId: actorUserId,
      action: 'PLATFORM_MANUAL_PAY_REJECT',
      resource: 'ManualPaymentSubmission',
      resourceId: id,
      metadata: { kind: sub.kind, provider: sub.provider, trxId: sub.trxId, amount: Number(sub.amount), reason },
    });
    return true;
  });
  if (!updated) {
    const fresh = await prisma.manualPaymentSubmission.findUniqueOrThrow({ where: { id } });
    if (fresh.status === 'REJECTED') return { id, status: 'REJECTED' as const, alreadyProcessed: true };
    throw new ConflictError('This submission was already approved');
  }
  notifySchoolOfDecision(sub, 'REJECTED', { reason }).catch((e) => logger.error('P1b: school rejection notice failed', { id, error: (e as Error).message }));
  // Self-serve: "Not received" on a bill already past due moves the school to Free now.
  const movedToFree = sub.kind === 'INVOICE' && sub.invoiceId ? await downgradeIfStillUnpaid(sub.institutionId, sub.invoiceId, actorUserId, now) : false;
  return { id, status: 'REJECTED' as const, alreadyProcessed: false, movedToFree };
}

// ── Notifications ───────────────────────────────────────────────────────────

function whatFor(s: Pick<ManualPaymentSubmission, 'kind' | 'invoiceNumber' | 'packUnits'>, lang: 'en' | 'bn') {
  if (s.kind === 'INVOICE') return lang === 'en' ? `bill ${s.invoiceNumber}` : `বিল ${s.invoiceNumber}`;
  return lang === 'en' ? `SMS pack (${s.packUnits} SMS)` : `এসএমএস প্যাক (${s.packUnits} এসএমএস)`;
}

async function notifySuperAdminsOfSubmission(s: ManualPaymentSubmission) {
  const admins = await prisma.user.findMany({ where: { role: UserRole.SUPER_ADMIN, isActive: true }, select: { id: true, email: true }, take: 20 });
  if (admins.length === 0) return;
  const school = await prisma.institution.findUnique({ where: { id: s.institutionId }, select: { name: true } });
  const amount = formatTaka(toPaisa(s.amount));
  const title = `Payment to verify: ${school?.name ?? 'School'} — ৳${amount}`;
  const body = `${PROVIDER_LABEL[s.provider as ManualProvider]} TrxID ${s.trxId} from ${s.senderNumber} for ${whatFor(s, 'en')}. Check the statement, then approve or reject.`;
  const anchor = await getPlatformInstitutionId().catch(() => s.institutionId);
  const link = '/super-admin/billing?tab=verifications';
  await prisma.notification.createMany({
    data: admins.map((a) => ({ institutionId: anchor, recipientUserId: a.id, type: 'PLATFORM_MANUAL_PAY_SUBMITTED', title, body, data: { link, submissionId: s.id } })),
  });
  const html = buildEmailLayout({
    preheader: body,
    heading: 'New bKash / Nagad payment to verify',
    bodyHtml: [
      paragraph(body),
      infoTable([
        { label: 'School', value: school?.name ?? '' },
        { label: 'For', value: whatFor(s, 'en') },
        { label: 'Amount', value: `BDT ${amount}` },
        { label: 'Method', value: `${PROVIDER_LABEL[s.provider as ManualProvider]} → ${s.receiverNumber ?? ''}` },
        { label: 'Sender', value: s.senderNumber },
        { label: 'TrxID', value: s.trxId },
      ]),
      button(appUrl(link), 'Open pending verifications'),
    ].join('\n'),
  });
  for (const a of admins) {
    await sendEmail({
      to: a.email,
      subject: title,
      html,
      text: `${title}\n\n${body}\n\n${appUrl(link)}`,
      template: 'platform-manual-pay-submitted',
      priority: EmailPriority.P1_TRANSACTIONAL,
      institutionId: null,
      fromName: 'PeopleNIT Billing',
      idempotencyKey: `p1b:submitted:${s.id}:${a.id}`,
    }).catch((e) => logger.warn('P1b: super-admin email failed', { error: (e as Error).message }));
  }
}

async function notifySchoolOfDecision(
  s: ManualPaymentSubmission,
  decision: 'APPROVED' | 'REJECTED',
  extra: { reason?: string; receiptNumber?: string | null; credited?: number },
) {
  const link = s.kind === 'INVOICE' ? '/billing' : '/sms';
  const amount = formatTaka(toPaisa(s.amount));
  const provider = PROVIDER_LABEL[s.provider as ManualProvider];
  const en =
    decision === 'APPROVED'
      ? `Your ${provider} payment of ৳${amount} (TrxID ${s.trxId}) for ${whatFor(s, 'en')} was verified${extra.receiptNumber ? `. Receipt ${extra.receiptNumber}` : ''}.`
      : `Your ${provider} payment of ৳${amount} (TrxID ${s.trxId}) for ${whatFor(s, 'en')} could not be verified. Reason: ${extra.reason}`;
  const bn =
    decision === 'APPROVED'
      ? `${whatFor(s, 'bn')}-এর জন্য আপনার ৳${amount} ${provider} পেমেন্ট (TrxID ${s.trxId}) যাচাই হয়েছে।`
      : `${whatFor(s, 'bn')}-এর জন্য আপনার ৳${amount} ${provider} পেমেন্ট (TrxID ${s.trxId}) যাচাই করা যায়নি। কারণ: ${extra.reason}`;
  const title =
    decision === 'APPROVED' ? 'Payment verified / পেমেন্ট যাচাই হয়েছে' : 'Payment not verified / পেমেন্ট যাচাই হয়নি';

  const admins = await prisma.user.findMany({ where: { institutionId: s.institutionId, role: UserRole.ADMIN, isActive: true }, select: { id: true } });
  if (admins.length) {
    await prisma.notification.createMany({
      data: admins.map((a) => ({ institutionId: s.institutionId, recipientUserId: a.id, type: 'PLATFORM_MANUAL_PAY_' + decision, title, body: `${en}\n${bn}`, data: { link, submissionId: s.id } })),
    });
  }
  // Approved invoices already get the P1 receipt SMS + email; everything else
  // gets this notice from PeopleNIT's own SMS/email (never school credits).
  if (decision === 'APPROVED' && s.kind === 'INVOICE') return;
  const profile = await prisma.institutionBillingProfile.findUnique({ where: { institutionId: s.institutionId } });
  const contacts = await resolveBillingContacts(s.institutionId, profile);
  const html = buildEmailLayout({
    preheader: en,
    heading: decision === 'APPROVED' ? 'Payment verified' : 'Payment not verified',
    bodyHtml: [bnParagraph(bn), paragraph(en), button(appUrl(link), decision === 'APPROVED' ? 'Open / খুলুন' : 'Submit again / আবার জমা দিন')].join('\n'),
  });
  for (const email of contacts.emails) {
    await sendEmail({
      to: email,
      subject: title,
      html,
      text: `${bn}\n\n${en}\n\n${appUrl(link)}`,
      template: `platform-manual-pay-${decision.toLowerCase()}`,
      priority: EmailPriority.P1_TRANSACTIONAL,
      institutionId: s.institutionId,
      fromName: 'PeopleNIT Billing',
      idempotencyKey: `p1b:${decision}:${s.id}:${email}`,
    }).catch((e) => logger.warn('P1b: school email failed', { error: (e as Error).message }));
  }
  const smsText = profile?.smsLanguage === 'en' ? `PeopleNIT: ${en}` : `PeopleNIT: ${bn}`;
  for (const phone of contacts.phones) {
    await sendSms(phone, smsText.slice(0, 300), { institutionId: s.institutionId, billing: 'PLATFORM', purpose: 'PLATFORM_BILLING', sourceRef: s.id }).catch((e) =>
      logger.warn('P1b: school SMS failed', { error: (e as Error).message }),
    );
  }
}
