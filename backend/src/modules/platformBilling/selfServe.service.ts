// =============================================================================
// Self-serve (2026-12-20): a paid-plan school priced from the price list (SLAB)
// whose bill is past due, with no payment waiting to be checked, drops to the
// Free plan. Data is kept. A TrxID for the unpaid bill puts it straight back.
// =============================================================================
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { duePaisa, toPaisa, UNPAID_STATUSES } from './platformBilling.logic';
import { invalidatePlatformAccess } from './platformBilling.access';
import { writeAudit } from './platformBilling.shared';
import { FREE_PLAN_SLUG, STANDARD_PLAN_SLUG } from './priceList.service';

const TRIAL_BILL_REASON = 'Trial ended without payment';
/** Stamped on the billing profile (updatedById) by an automatic drop to Free; a super-admin edit replaces it. */
export const SELF_SERVE_DOWNGRADE_MARK = 'system:self-serve-downgrade';

async function planId(slug: string): Promise<string> {
  return (await prisma.plan.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id;
}

/** After this many "Not received" on one bill, a new TrxID no longer switches the school back on. */
export const MAX_REJECTS_BEFORE_NO_RESTORE = 3;

/** Paisa still owed on each bill, and paisa of TrxIDs waiting to be checked for it. */
async function pendingCover(institutionId: string, invoiceIds: string[]): Promise<Map<string, number>> {
  const pending = await prisma.manualPaymentSubmission.findMany({
    where: { institutionId, status: 'PENDING', invoiceId: { in: invoiceIds } },
    select: { invoiceId: true, amount: true },
  });
  const cover = new Map<string, number>();
  for (const p of pending) if (p.invoiceId) cover.set(p.invoiceId, (cover.get(p.invoiceId) ?? 0) + toPaisa(p.amount));
  return cover;
}

/**
 * Overdue bills of this school not covered by payments waiting to be checked.
 * A waiting TrxID protects a bill only when it covers what is still owed (review I-2).
 */
async function unprotectedOverdue(institutionId: string, now: Date) {
  const overdue = await prisma.platformInvoice.findMany({
    where: { institutionId, status: 'OVERDUE', dueDate: { lt: now } },
    select: { id: true, total: true, paidAmount: true, waivedAmount: true, status: true },
  });
  if (overdue.length === 0) return [];
  const cover = await pendingCover(institutionId, overdue.map((i) => i.id));
  return overdue.filter((i) => (cover.get(i.id) ?? 0) < duePaisa(i));
}

/** Puts one school on the Free plan and pauses its billing. */
export async function downgradeSchool(institutionId: string, reason: string, actorUserId: string | null, now: Date = new Date()): Promise<void> {
  const freeId = await planId(FREE_PLAN_SLUG);
  const [everPaid, trialAlreadyCancelled, waiting] = await Promise.all([
    prisma.platformInvoice.count({ where: { institutionId, status: { in: ['PAID', 'PARTIAL'] } } }),
    prisma.platformInvoice.count({ where: { institutionId, statusReason: TRIAL_BILL_REASON } }),
    prisma.manualPaymentSubmission.findMany({ where: { institutionId, status: 'PENDING', invoiceId: { not: null } }, select: { invoiceId: true } }),
  ]);
  const waitingIds = waiting.map((w) => w.invoiceId!);
  let cancelled = 0;
  await prisma.$transaction(async (tx) => {
    await tx.subscription.update({ where: { institutionId }, data: { planId: freeId, status: 'ACTIVE' } });
    // The mark tells restoreAfterPayment this was an automatic drop, not a super-admin pause.
    await tx.institutionBillingProfile.update({ where: { institutionId }, data: { isActive: false, updatedById: SELF_SERVE_DOWNGRADE_MARK } });
    if (everPaid === 0 && trialAlreadyCancelled === 0) {
      // The trial bill: the school never agreed to pay, so it owes nothing. Only once per
      // school (review C-1), and never a bill with a payment waiting to be checked (review I-3).
      const r = await tx.platformInvoice.updateMany({
        where: { institutionId, status: { in: UNPAID_STATUSES }, id: { notIn: waitingIds } },
        data: { status: 'CANCELLED', statusReason: TRIAL_BILL_REASON, cancelledAt: now },
      });
      cancelled = r.count;
    }
    await tx.platformCollectionActivity.create({
      data: {
        institutionId,
        type: 'ACCESS_CHANGE',
        body: `Moved to the Free plan: ${reason}${cancelled ? ` (${cancelled} trial bill cancelled)` : ''}`,
        metadata: { from: STANDARD_PLAN_SLUG, to: FREE_PLAN_SLUG, automatic: actorUserId === null, reason },
        actorUserId,
        actorName: actorUserId ? null : 'System',
      },
    });
  });
  await writeAudit(prisma, {
    institutionId, userId: actorUserId, action: 'PLAN_DOWNGRADE_UNPAID', resource: 'Subscription', resourceId: institutionId,
    metadata: { reason, cancelledBills: cancelled },
  }).catch((e) => logger.error('Audit write failed (downgrade)', { error: (e as Error).message }));
  invalidatePlatformAccess(institutionId);
}

/** Daily: every SLAB paid-plan school with an unprotected overdue bill → Free. */
export async function downgradeUnpaidSchools(now: Date = new Date()): Promise<number> {
  const candidates = await prisma.institutionBillingProfile.findMany({
    where: {
      isActive: true,
      pricingModel: 'SLAB',
      institution: { subscription: { plan: { slug: STANDARD_PLAN_SLUG } } },
    },
    select: { institutionId: true },
  });
  let count = 0;
  for (const c of candidates) {
    try {
      if ((await unprotectedOverdue(c.institutionId, now)).length === 0) continue;
      await downgradeSchool(c.institutionId, 'bill not paid by the due date', null, now);
      count++;
    } catch (error) {
      logger.error('Self-serve downgrade failed', { institutionId: c.institutionId, error: (error as Error).message });
    }
  }
  if (count > 0) logger.info('Self-serve: schools moved to the Free plan for non-payment', { count });
  return count;
}

/** After a "Not received": drop the school if that bill is past due and nothing else is waiting. */
export async function downgradeIfStillUnpaid(institutionId: string, invoiceId: string, actorUserId: string, now: Date = new Date()): Promise<boolean> {
  const [profile, sub] = await Promise.all([
    prisma.institutionBillingProfile.findUnique({ where: { institutionId }, select: { isActive: true, pricingModel: true } }),
    prisma.subscription.findUnique({ where: { institutionId }, select: { plan: { select: { slug: true } } } }),
  ]);
  if (!profile?.isActive || profile.pricingModel !== 'SLAB' || sub?.plan.slug !== STANDARD_PLAN_SLUG) return false;
  const open = await unprotectedOverdue(institutionId, now);
  if (!open.some((i) => i.id === invoiceId)) return false;
  await downgradeSchool(institutionId, 'payment not received', actorUserId, now);
  return true;
}

/**
 * A school the system dropped to Free that sent TrxIDs covering an unpaid bill is
 * back on the paid plan at once. Not after a super-admin pause, not for a part
 * payment, and not after repeated "Not received" on that bill (review I-2, I-3).
 */
export async function restoreAfterPayment(institutionId: string, invoiceId: string): Promise<boolean> {
  const [profile, sub, inv, rejects] = await Promise.all([
    prisma.institutionBillingProfile.findUnique({ where: { institutionId }, select: { isActive: true, pricingModel: true, updatedById: true } }),
    prisma.subscription.findUnique({ where: { institutionId }, select: { plan: { select: { slug: true } } } }),
    prisma.platformInvoice.findFirst({
      where: { id: invoiceId, institutionId, status: { in: UNPAID_STATUSES } },
      select: { id: true, total: true, paidAmount: true, waivedAmount: true, status: true },
    }),
    prisma.manualPaymentSubmission.count({ where: { institutionId, invoiceId, status: 'REJECTED' } }),
  ]);
  if (!profile || profile.isActive || profile.pricingModel !== 'SLAB' || sub?.plan.slug !== FREE_PLAN_SLUG) return false;
  if (profile.updatedById !== SELF_SERVE_DOWNGRADE_MARK || !inv || rejects >= MAX_REJECTS_BEFORE_NO_RESTORE) return false;
  if (((await pendingCover(institutionId, [inv.id])).get(inv.id) ?? 0) < duePaisa(inv)) return false;
  const standardId = await planId(STANDARD_PLAN_SLUG);
  await prisma.$transaction([
    prisma.subscription.update({ where: { institutionId }, data: { planId: standardId, status: 'ACTIVE' } }),
    prisma.institutionBillingProfile.update({ where: { institutionId }, data: { isActive: true } }),
  ]);
  await writeAudit(prisma, {
    institutionId, userId: null, action: 'PLAN_RESTORED_ON_PAYMENT', resource: 'Subscription', resourceId: institutionId, metadata: {},
  }).catch((e) => logger.error('Audit write failed (restore)', { error: (e as Error).message }));
  invalidatePlatformAccess(institutionId);
  return true;
}
