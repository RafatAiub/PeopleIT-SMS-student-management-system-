// =============================================================================
// Self-serve (2026-12-20): a paid-plan school priced from the price list (SLAB)
// whose bill is past due, with no payment waiting to be checked, drops to the
// Free plan. Data is kept. A TrxID for the unpaid bill puts it straight back.
// =============================================================================
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { UNPAID_STATUSES } from './platformBilling.logic';
import { invalidatePlatformAccess } from './platformBilling.access';
import { writeAudit } from './platformBilling.shared';
import { FREE_PLAN_SLUG, STANDARD_PLAN_SLUG } from './priceList.service';

const TRIAL_BILL_REASON = 'Trial ended without payment';

async function planId(slug: string): Promise<string> {
  return (await prisma.plan.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id;
}

/** Overdue bills of this school that have no payment waiting to be checked. */
async function unprotectedOverdue(institutionId: string, now: Date) {
  const overdue = await prisma.platformInvoice.findMany({
    where: { institutionId, status: 'OVERDUE', dueDate: { lt: now } },
    select: { id: true },
  });
  if (overdue.length === 0) return [];
  const pending = await prisma.manualPaymentSubmission.findMany({
    where: { institutionId, status: 'PENDING', invoiceId: { in: overdue.map((i) => i.id) } },
    select: { invoiceId: true },
  });
  const protectedIds = new Set(pending.map((p) => p.invoiceId));
  return overdue.filter((i) => !protectedIds.has(i.id));
}

/** Puts one school on the Free plan and pauses its billing. */
export async function downgradeSchool(institutionId: string, reason: string, actorUserId: string | null, now: Date = new Date()): Promise<void> {
  const freeId = await planId(FREE_PLAN_SLUG);
  const everPaid = await prisma.platformInvoice.count({ where: { institutionId, status: { in: ['PAID', 'PARTIAL'] } } });
  let cancelled = 0;
  await prisma.$transaction(async (tx) => {
    await tx.subscription.update({ where: { institutionId }, data: { planId: freeId, status: 'ACTIVE' } });
    await tx.institutionBillingProfile.update({ where: { institutionId }, data: { isActive: false } });
    if (everPaid === 0) {
      // The only bill was the trial bill: the school never agreed to pay, so it owes nothing.
      const r = await tx.platformInvoice.updateMany({
        where: { institutionId, status: { in: UNPAID_STATUSES } },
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

/** A free school that sent a TrxID for its unpaid bill is back on the paid plan at once. */
export async function restoreAfterPayment(institutionId: string): Promise<boolean> {
  const [profile, sub] = await Promise.all([
    prisma.institutionBillingProfile.findUnique({ where: { institutionId }, select: { isActive: true, pricingModel: true } }),
    prisma.subscription.findUnique({ where: { institutionId }, select: { plan: { select: { slug: true } } } }),
  ]);
  if (!profile || profile.isActive || profile.pricingModel !== 'SLAB' || sub?.plan.slug !== FREE_PLAN_SLUG) return false;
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
