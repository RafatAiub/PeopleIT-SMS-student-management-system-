import { EmailPriority, type NotificationChannel } from '@prisma/client';
import { prisma } from '../../../config/prisma';
import { logger } from '../../../utils/logger';
import { normalizeBdMobile } from '../../../utils/phone';
import { maskPhone, sendSms } from '../../../utils/sms.service';
import { sendEmail } from '../../email/sender';
import { buildEmailLayout } from '../../email/layout';
import { renderPlainBodyToHtml } from '../../email/components';
import * as notificationRepository from '../../notifications/notifications.repository';
import { getSettings, type MonthlySettings } from './studentFees.settings';
import { num } from './studentFees.shared';
import {
  EMAIL_SUBJECTS,
  dateText,
  dhakaPeriod,
  monthText,
  pickTemplate,
  renderGuardianTemplate,
  takaText,
  type GuardianLang,
  type GuardianMessageKind,
} from './studentFees.p2b.logic';

// =============================================================================
// P2b: SMS / email to the student's guardian when a new invoice is created
// (single, bulk wizard, monthly generator) and when a payment is recorded —
// each switched on in Settings → Fees (default OFF).
//
// - Recipient: the primary guardian; if they have no valid BD mobile (or no
//   email), the next guardian that has one. Never the student.
// - SMS goes through sendSms with the institutionId, so it is paid from the
//   school's SMS credits (P5) and its honest SENT / SKIPPED / FAILED status is
//   recorded in NotificationDelivery.
// - One message per invoice (or payment) per channel: the dedupe key is the
//   invoice / payment id, so a retry or a second call never sends again.
// - Fire-and-forget: a slow gateway never delays or fails the invoice/payment.
// =============================================================================

type Outcome = 'SENT' | 'SKIPPED' | 'FAILED' | 'DUPLICATE';

export interface GuardianNotifySummary {
  enabled: boolean;
  sms: Record<Outcome, number>;
  email: Record<Outcome, number>;
}

const empty = (): Record<Outcome, number> => ({ SENT: 0, SKIPPED: 0, FAILED: 0, DUPLICATE: 0 });

const TEMPLATE_KEY: Record<GuardianMessageKind, string> = { INVOICE: 'GUARDIAN_INVOICE', PAYMENT: 'GUARDIAN_PAYMENT' };

export const guardianDedupeKey = (institutionId: string, kind: GuardianMessageKind, refId: string, channel: NotificationChannel) =>
  [institutionId, TEMPLATE_KEY[kind], refId, channel].join(':');

// ── Fire-and-forget bookkeeping (tests await flushGuardianNotifications) ──
const pending = new Set<Promise<unknown>>();
function track(p: Promise<unknown>) {
  pending.add(p);
  void p.finally(() => pending.delete(p));
}
export async function flushGuardianNotifications(): Promise<void> {
  while (pending.size) await Promise.allSettled([...pending]);
}

// ── Guardian contact ─────────────────────────────────────────────────────────

const guardianSelect = {
  isPrimary: true,
  guardian: { select: { phone: true, email: true, firstName: true, lastName: true, institutionId: true, deletedAt: true } },
} as const;

interface GuardianLink {
  isPrimary: boolean;
  guardian: { phone: string; email: string | null; firstName: string; lastName: string; institutionId: string; deletedAt: Date | null } | null;
}

/** Primary guardian first, then the others; tenant-checked, trashed guardians skipped. */
export function guardianContact(institutionId: string, links: GuardianLink[]) {
  const live = links.filter((l) => l.guardian && l.guardian.institutionId === institutionId && !l.guardian.deletedAt);
  const ordered = [...live.filter((l) => l.isPrimary), ...live.filter((l) => !l.isPrimary)];
  let phone: string | null = null;
  let email: { address: string; name: string } | null = null;
  for (const l of ordered) {
    if (!phone) phone = normalizeBdMobile(l.guardian!.phone);
    if (!email && l.guardian!.email && /\S+@\S+\.\S+/.test(l.guardian!.email)) {
      email = { address: l.guardian!.email.trim(), name: `${l.guardian!.firstName} ${l.guardian!.lastName}`.trim() };
    }
  }
  return { phone, email };
}

// ── Senders (idempotent per refId + channel) ────────────────────────────────

/** SENT or SKIPPED already recorded for this invoice/payment + channel: never again. */
async function alreadyDone(dedupeKey: string) {
  const row = await notificationRepository.findDeliveryByDedupeKey(dedupeKey);
  return !!row && (row.status === 'SENT' || row.status === 'SKIPPED');
}

async function sendGuardianSms(p: { institutionId: string; kind: GuardianMessageKind; refId: string; phone: string | null; body: string }): Promise<Outcome> {
  const dedupeKey = guardianDedupeKey(p.institutionId, p.kind, p.refId, 'SMS');
  const skeleton = { institutionId: p.institutionId, channel: 'SMS' as const, recipient: p.phone ?? `ref-${p.refId}`, templateKey: TEMPLATE_KEY[p.kind] };
  if (await alreadyDone(dedupeKey)) return 'DUPLICATE';
  if (!p.phone) {
    await notificationRepository.recordSkippedDelivery(dedupeKey, skeleton, 'no valid BD mobile number for any guardian');
    return 'SKIPPED';
  }
  const delivery = await notificationRepository.upsertQueuedDelivery(dedupeKey, skeleton);
  if (delivery.status === 'SENT' || delivery.status === 'SKIPPED') return 'DUPLICATE';
  if (!(await notificationRepository.claimForSend(delivery.id))) return 'DUPLICATE';

  const result = await sendSms(p.phone, p.body, {
    institutionId: p.institutionId,
    purpose: p.kind === 'INVOICE' ? 'FEE_INVOICE' : 'FEE_RECEIPT',
    sourceRef: p.refId,
  });
  if (result.status === 'SENT') await notificationRepository.markDeliverySent(delivery.id, result.message.slice(0, 190));
  else if (result.status === 'SKIPPED') {
    await notificationRepository.markDeliverySkipped(delivery.id, result.reason === 'INSUFFICIENT_CREDITS' ? result.message : `SKIPPED: ${result.message}`);
  } else await notificationRepository.markDeliveryFailed(delivery.id, result.message);
  logger.info('Guardian fee SMS', { institutionId: p.institutionId, kind: p.kind, refId: p.refId, to: maskPhone(p.phone), status: result.status });
  return result.status;
}

async function sendGuardianEmail(p: {
  institutionId: string;
  kind: GuardianMessageKind;
  refId: string;
  to: { address: string; name: string } | null;
  subject: string;
  body: string;
}): Promise<Outcome> {
  const dedupeKey = guardianDedupeKey(p.institutionId, p.kind, p.refId, 'EMAIL');
  const skeleton = { institutionId: p.institutionId, channel: 'EMAIL' as const, recipient: p.to?.address ?? `ref-${p.refId}`, templateKey: TEMPLATE_KEY[p.kind] };
  if (await alreadyDone(dedupeKey)) return 'DUPLICATE';
  if (!p.to) {
    await notificationRepository.recordSkippedDelivery(dedupeKey, skeleton, 'no email address for any guardian');
    return 'SKIPPED';
  }
  const delivery = await notificationRepository.upsertQueuedDelivery(dedupeKey, skeleton);
  if (delivery.status === 'SENT' || delivery.status === 'SKIPPED') return 'DUPLICATE';
  if (!(await notificationRepository.claimForSend(delivery.id))) return 'DUPLICATE';

  const branding = await notificationRepository.findInstitutionBranding(p.institutionId);
  const html = buildEmailLayout({
    preheader: p.subject,
    heading: p.subject,
    bodyHtml: renderPlainBodyToHtml(p.body),
    institution: { name: branding.name, logoUrl: branding.logoUrl, color: branding.color },
  });
  const result = await sendEmail({
    to: p.to.address,
    toName: p.to.name,
    subject: p.subject,
    html,
    text: p.body,
    template: `fees.${TEMPLATE_KEY[p.kind].toLowerCase()}`,
    priority: EmailPriority.P1_TRANSACTIONAL,
    institutionId: p.institutionId,
    fromName: branding.name,
    replyTo: branding.contactEmail ?? undefined,
    idempotencyKey: `${dedupeKey}:${p.to.address.toLowerCase()}`,
  });
  if (result.status === 'SENT') {
    await notificationRepository.markDeliverySent(delivery.id, result.logId);
    return 'SENT';
  }
  if (result.status === 'FAILED') {
    await notificationRepository.markDeliveryFailed(delivery.id, result.error ?? 'email send failed');
    return 'FAILED';
  }
  await notificationRepository.markDeliverySkipped(delivery.id, `${result.status}: ${result.error ?? 'nothing transmitted'}`, result.logId);
  return 'SKIPPED';
}

const lang = (s: MonthlySettings): GuardianLang => s.guardianNotifyLanguage;
const templateFor = (s: MonthlySettings, kind: GuardianMessageKind) => {
  const l = lang(s);
  const saved =
    kind === 'INVOICE'
      ? l === 'BN' ? s.guardianInvoiceTemplateBn : s.guardianInvoiceTemplateEn
      : l === 'BN' ? s.guardianPaymentTemplateBn : s.guardianPaymentTemplateEn;
  return pickTemplate(kind, l, saved);
};

// ── New invoice ──────────────────────────────────────────────────────────────

export async function notifyGuardiansOnInvoices(institutionId: string, invoiceIds: string[]): Promise<GuardianNotifySummary> {
  const summary: GuardianNotifySummary = { enabled: false, sms: empty(), email: empty() };
  const ids = [...new Set(invoiceIds.filter(Boolean))];
  if (ids.length === 0) return summary;
  const settings = await getSettings(institutionId);
  const smsOn = settings.notifyGuardianSmsOnInvoice;
  const emailOn = settings.notifyGuardianEmailOnInvoice;
  if (!smsOn && !emailOn) return summary;
  summary.enabled = true;

  const school = await notificationRepository.findInstitutionName(institutionId);
  const l = lang(settings);
  const tpl = templateFor(settings, 'INVOICE');
  // Chunked so a 2,000-student monthly run never loads everything at once.
  for (let i = 0; i < ids.length; i += 200) {
    const invoices = await prisma.invoice.findMany({
      where: { id: { in: ids.slice(i, i + 200) }, institutionId },
      select: {
        id: true,
        invoiceNo: true,
        totalAmount: true,
        dueAmount: true,
        dueDate: true,
        status: true,
        feePeriod: { select: { period: true } },
        student: { select: { firstName: true, lastName: true, guardians: { select: guardianSelect } } },
      },
    });
    for (const inv of invoices) {
      if (inv.status === 'CANCELLED') continue;
      const contact = guardianContact(institutionId, inv.student.guardians);
      const vars = {
        student: `${inv.student.firstName} ${inv.student.lastName}`.trim(),
        month: monthText(inv.feePeriod?.period ?? dhakaPeriod(inv.dueDate), l),
        amount: takaText(num(inv.dueAmount) || num(inv.totalAmount)),
        dueDate: dateText(inv.dueDate, l),
        school,
        invoiceNo: inv.invoiceNo,
      };
      const body = renderGuardianTemplate(tpl, vars);
      try {
        if (smsOn) summary.sms[await sendGuardianSms({ institutionId, kind: 'INVOICE', refId: inv.id, phone: contact.phone, body })]++;
        if (emailOn) {
          const subject = renderGuardianTemplate(EMAIL_SUBJECTS.INVOICE[l], vars);
          summary.email[await sendGuardianEmail({ institutionId, kind: 'INVOICE', refId: inv.id, to: contact.email, subject, body })]++;
        }
      } catch (error) {
        logger.error('Guardian invoice notification failed', { institutionId, invoiceId: inv.id, error: error instanceof Error ? error.message : String(error) });
      }
    }
  }
  return summary;
}

/** Never throws, never blocks: call after an invoice is committed. */
export function notifyGuardiansOnInvoicesSafe(institutionId: string, invoiceIds: string[]): void {
  if (!invoiceIds.length) return;
  track(
    notifyGuardiansOnInvoices(institutionId, invoiceIds).catch((error) =>
      logger.error('Guardian invoice notifications failed', { institutionId, error: error instanceof Error ? error.message : String(error) }),
    ),
  );
}

// ── Payment receipt ──────────────────────────────────────────────────────────

export async function notifyGuardiansOnPayments(institutionId: string, paymentIds: string[]): Promise<GuardianNotifySummary> {
  const summary: GuardianNotifySummary = { enabled: false, sms: empty(), email: empty() };
  const ids = [...new Set(paymentIds.filter(Boolean))];
  if (ids.length === 0) return summary;
  const settings = await getSettings(institutionId);
  if (!settings.notifyGuardianOnPayment) return summary;
  summary.enabled = true;

  const school = await notificationRepository.findInstitutionName(institutionId);
  const l = lang(settings);
  const tpl = templateFor(settings, 'PAYMENT');
  const payments = await prisma.payment.findMany({
    where: { id: { in: ids }, status: 'COMPLETED', invoice: { institutionId } },
    select: {
      id: true,
      amount: true,
      receiptNo: true,
      paidAt: true,
      invoice: {
        select: {
          invoiceNo: true,
          dueAmount: true,
          dueDate: true,
          feePeriod: { select: { period: true } },
          student: { select: { firstName: true, lastName: true, guardians: { select: guardianSelect } } },
        },
      },
    },
  });
  for (const p of payments) {
    const contact = guardianContact(institutionId, p.invoice.student.guardians);
    const vars = {
      student: `${p.invoice.student.firstName} ${p.invoice.student.lastName}`.trim(),
      month: monthText(p.invoice.feePeriod?.period ?? dhakaPeriod(p.invoice.dueDate), l),
      amount: takaText(num(p.amount)),
      dueDate: dateText(p.invoice.dueDate, l),
      school,
      invoiceNo: p.invoice.invoiceNo,
      receiptNo: p.receiptNo ?? p.invoice.invoiceNo,
      due: takaText(Math.max(0, num(p.invoice.dueAmount))),
    };
    const body = renderGuardianTemplate(tpl, vars);
    try {
      // One toggle for receipts: SMS to the guardian's mobile, plus an email
      // when a guardian has an address on file.
      summary.sms[await sendGuardianSms({ institutionId, kind: 'PAYMENT', refId: p.id, phone: contact.phone, body })]++;
      if (contact.email) {
        const subject = renderGuardianTemplate(EMAIL_SUBJECTS.PAYMENT[l], vars);
        summary.email[await sendGuardianEmail({ institutionId, kind: 'PAYMENT', refId: p.id, to: contact.email, subject, body })]++;
      }
    } catch (error) {
      logger.error('Guardian payment notification failed', { institutionId, paymentId: p.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return summary;
}

export function notifyGuardiansOnPaymentsSafe(institutionId: string, paymentIds: string[]): void {
  if (!paymentIds.length) return;
  track(
    notifyGuardiansOnPayments(institutionId, paymentIds).catch((error) =>
      logger.error('Guardian payment notifications failed', { institutionId, error: error instanceof Error ? error.message : String(error) }),
    ),
  );
}
