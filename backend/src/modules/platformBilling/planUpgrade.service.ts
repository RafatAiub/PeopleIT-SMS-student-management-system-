// =============================================================================
// Plans 2026-12-19: free-plan schools ask to upgrade; the owner upgrades them
// in one step (Standard plan + SLAB billing profile); the super-admin money
// summary. Paid setup data is shared with provisionInstitutionAndAdmin.
// =============================================================================
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { ConflictError, NotFoundError } from '../../utils/AppError';
import {
  addMonths, asDbDate, dhakaDayKey, dhakaParts, duePaisa, monthsBetween, periodBounds, periodOf, toPaisa, paisaToNumber, trialEndDate, UNPAID_STATUSES,
} from './platformBilling.logic';
import { invalidatePlatformAccess } from './platformBilling.access';
import { isUniqueViolation, writeAudit } from './platformBilling.shared';
import { FREE_PLAN_SLUG, STANDARD_PLAN_SLUG, getSlabs } from './priceList.service';
import { priceForStudents } from './priceList.logic';
import { countActiveStudents } from './platformBilling.service';

export type PlanChoice = 'FREE' | 'PAID_TRIAL' | 'PAID';

/** Billing profile for a paid school priced from the PeopleNIT price list. */
export function slabProfileData(firstMonthFree: boolean, now: Date = new Date()) {
  const { year, month, day } = dhakaParts(now);
  return {
    isActive: true,
    pricingModel: 'SLAB' as const,
    minimumCharge: 0,
    billingStartMonth: periodOf(now),
    serviceStartDate: firstMonthFree ? null : new Date(Date.UTC(year, month - 1, day)),
    firstMonthMode: firstMonthFree ? ('FREE' as const) : ('PRORATE' as const),
    freeMonths: firstMonthFree ? 1 : 0,
    dueDay: 10,
  };
}

type Tx = Prisma.TransactionClient;

/** Puts a school on the Free or Standard plan inside an open transaction. */
export async function applyPlanChoice(tx: Tx, institutionId: string, choice: PlanChoice, now: Date = new Date()): Promise<void> {
  const slug = choice === 'FREE' ? FREE_PLAN_SLUG : STANDARD_PLAN_SLUG;
  const plan = await tx.plan.findUnique({ where: { slug } });
  if (!plan) throw new NotFoundError(`The "${slug}" plan is missing. Run the database migrations.`);
  await tx.subscription.upsert({
    where: { institutionId },
    create: { institutionId, planId: plan.id, billingCycle: 'MONTHLY', status: 'ACTIVE' },
    update: { planId: plan.id, status: 'ACTIVE', trialEndsAt: null, currentPeriodEnd: null, graceEndsAt: null, cancelAtPeriodEnd: false },
  });
  await tx.institution.update({ where: { id: institutionId }, data: { trialEndsAt: null } });
  if (choice === 'FREE') return;
  const existing = await tx.institutionBillingProfile.findUnique({ where: { institutionId }, select: { id: true } });
  if (!existing) {
    await tx.institutionBillingProfile.create({ data: { institutionId, ...slabProfileData(choice === 'PAID_TRIAL', now) } });
  }
}

// ── Upgrade requests ────────────────────────────────────────────────────────

export async function requestUpgrade(institutionId: string, requestedById: string, note?: string | null) {
  const open = await prisma.planUpgradeRequest.findFirst({ where: { institutionId, status: 'OPEN' } });
  if (open) return open;
  return prisma.planUpgradeRequest.create({
    data: { institutionId, requestedById, note: note?.trim() || null },
  });
}

export async function listUpgradeRequests(status: 'OPEN' | 'DONE' | 'DISMISSED' = 'OPEN') {
  const rows = await prisma.planUpgradeRequest.findMany({
    where: { status },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { institution: { select: { name: true, phone: true } } },
  });
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.requestedById))] } },
    select: { id: true, firstName: true, lastName: true, phone: true, email: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));
  return rows.map((r) => {
    const u = byId.get(r.requestedById);
    return {
      id: r.id,
      institutionId: r.institutionId,
      institutionName: r.institution.name,
      institutionPhone: r.institution.phone,
      requestedBy: u ? `${u.firstName} ${u.lastName}`.trim() : null,
      requesterPhone: u?.phone ?? null,
      requesterEmail: u?.email ?? null,
      note: r.note,
      status: r.status,
      createdAt: r.createdAt,
    };
  });
}

/** One click: Standard plan + SLAB billing profile, open requests closed. Safe to repeat. */
export async function upgradeInstitution(institutionId: string, actorUserId: string, firstMonthFree: boolean) {
  const inst = await prisma.institution.findUnique({ where: { id: institutionId }, select: { id: true } });
  if (!inst) throw new NotFoundError('School not found');
  await prisma.$transaction(async (tx) => {
    await applyPlanChoice(tx, institutionId, firstMonthFree ? 'PAID_TRIAL' : 'PAID');
    await tx.planUpgradeRequest.updateMany({
      where: { institutionId, status: 'OPEN' },
      data: { status: 'DONE', handledById: actorUserId, handledAt: new Date() },
    });
  });
  await writeAudit(prisma, {
    institutionId,
    userId: actorUserId,
    action: 'PLAN_UPGRADE',
    resource: 'Subscription',
    resourceId: institutionId,
    metadata: { plan: STANDARD_PLAN_SLUG, firstMonthFree },
  }).catch((e) => logger.error('Audit write failed (plan upgrade)', { error: (e as Error).message }));
  invalidatePlatformAccess(institutionId);
  return { institutionId, plan: STANDARD_PLAN_SLUG };
}

// ── Self-serve trial and "Upgrade now" (2026-12-20) ─────────────────────────

/** Billing profile data for a self-serve school whose service (billing) starts on `start`. */
function selfServeProfileData(start: Date) {
  return {
    isActive: true,
    pricingModel: 'SLAB' as const,
    minimumCharge: 0,
    billingStartMonth: periodOf(start),
    serviceStartDate: asDbDate(start),
    firstMonthMode: 'PRORATE' as const,
    freeMonths: 0,
    dueDay: 10,
    autoRestrictAfterDays: null,
  };
}

async function setPlan(tx: Tx, institutionId: string, slug: string) {
  const plan = await tx.plan.findUnique({ where: { slug } });
  if (!plan) throw new NotFoundError(`The "${slug}" plan is missing. Run the database migrations.`);
  await tx.subscription.upsert({
    where: { institutionId },
    create: { institutionId, planId: plan.id, billingCycle: 'MONTHLY', status: 'ACTIVE' },
    update: { planId: plan.id, status: 'ACTIVE', trialEndsAt: null, currentPeriodEnd: null, graceEndsAt: null, cancelAtPeriodEnd: false },
  });
  await tx.institution.update({ where: { id: institutionId }, data: { trialEndsAt: null } });
}

const MANAGED_PLAN_MESSAGE = 'Your plan is managed by PeopleNIT. Please call or WhatsApp us.';

/** Self-serve trial and upgrade are only for schools on the Free plan (review I-1). */
async function assertSelfServeAllowed(db: Tx | typeof prisma, institutionId: string) {
  const sub = await db.subscription.findUnique({ where: { institutionId }, select: { plan: { select: { slug: true } } } });
  if (sub && sub.plan.slug !== FREE_PLAN_SLUG) throw new ConflictError(MANAGED_PLAN_MESSAGE);
}

/** A school admin starts the 30-day free trial of the paid plan. Once per school. */
export async function startTrial(institutionId: string, userId: string, now: Date = new Date()) {
  const end = trialEndDate(now);
  try {
    await prisma.$transaction(async (tx) => {
      await assertSelfServeAllowed(tx, institutionId);
      if (await tx.institutionBillingProfile.findUnique({ where: { institutionId }, select: { id: true } })) {
        throw new ConflictError('Your free trial was already used');
      }
      await tx.institutionBillingProfile.create({ data: { institutionId, ...selfServeProfileData(end) } });
      await setPlan(tx, institutionId, STANDARD_PLAN_SLUG);
      await tx.planUpgradeRequest.updateMany({ where: { institutionId, status: 'OPEN' }, data: { status: 'DONE', handledAt: now } });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError('Your free trial was already used');
    throw error;
  }
  await writeAudit(prisma, {
    institutionId, userId, action: 'PLAN_TRIAL_START', resource: 'Subscription', resourceId: institutionId,
    metadata: { plan: STANDARD_PLAN_SLUG, trialEndsAt: asDbDate(end).toISOString().slice(0, 10) },
  }).catch((e) => logger.error('Audit write failed (trial start)', { error: (e as Error).message }));
  invalidatePlatformAccess(institutionId);
  return { plan: STANDARD_PLAN_SLUG, trialEndsAt: asDbDate(end) };
}

/** Back on the paid plan, billed from today. A school that never had a trial gets the trial. */
export async function upgradeNow(institutionId: string, userId: string, now: Date = new Date()) {
  const profile = await prisma.institutionBillingProfile.findUnique({ where: { institutionId }, select: { id: true, pricingModel: true } });
  if (!profile) return startTrial(institutionId, userId, now);
  await assertSelfServeAllowed(prisma, institutionId);
  // A negotiated price (flat or per-student) is never overwritten by self-serve (review I-1).
  if (profile.pricingModel !== 'SLAB') throw new ConflictError(MANAGED_PLAN_MESSAGE);
  const unpaid = await prisma.platformInvoice.count({ where: { institutionId, status: { in: UNPAID_STATUSES } } });
  if (unpaid > 0) throw new ConflictError('Please pay your unpaid bill first');
  await prisma.$transaction(async (tx) => {
    await tx.institutionBillingProfile.update({ where: { institutionId }, data: selfServeProfileData(now) });
    await setPlan(tx, institutionId, STANDARD_PLAN_SLUG);
    await tx.planUpgradeRequest.updateMany({ where: { institutionId, status: 'OPEN' }, data: { status: 'DONE', handledAt: now } });
  });
  await writeAudit(prisma, {
    institutionId, userId, action: 'PLAN_UPGRADE_SELF', resource: 'Subscription', resourceId: institutionId, metadata: { plan: STANDARD_PLAN_SLUG },
  }).catch((e) => logger.error('Audit write failed (upgrade now)', { error: (e as Error).message }));
  invalidatePlatformAccess(institutionId);
  return { plan: STANDARD_PLAN_SLUG, trialEndsAt: null };
}

/** Plan facts for the school's own billing status (banner, upgrade page). */
export async function planStatus(institutionId: string, now: Date = new Date()) {
  const [sub, profile, unpaid, students] = await Promise.all([
    prisma.subscription.findUnique({ where: { institutionId }, select: { plan: { select: { slug: true } } } }),
    prisma.institutionBillingProfile.findUnique({ where: { institutionId }, select: { isActive: true, serviceStartDate: true, pricingModel: true } }),
    prisma.platformInvoice.findFirst({
      where: { institutionId, status: { in: UNPAID_STATUSES } },
      orderBy: { dueDate: 'asc' },
      select: { id: true, total: true, paidAmount: true, waivedAmount: true, status: true },
    }),
    countActiveStudents(institutionId),
  ]);
  const inTrial = !!profile?.isActive && !!profile.serviceStartDate && dhakaDayKey(profile.serviceStartDate) > dhakaDayKey(now);
  const slabs = await getSlabs();
  return {
    slug: sub?.plan.slug ?? null,
    trialUsed: !!profile,
    trialEndsAt: inTrial ? profile!.serviceStartDate!.toISOString().slice(0, 10) : null,
    unpaidInvoiceId: unpaid?.id ?? null,
    unpaidAmount: unpaid ? paisaToNumber(duePaisa(unpaid)) : null,
    firstBillEstimate: priceForStudents(slabs, students).total,
  };
}

// ── Money summary (super-admin dashboard) ───────────────────────────────────

/** First day after a profile's free months, or null when it has none. */
function freeUntil(p: { billingStartMonth: string; freeMonths: number; firstMonthMode: string }): Date | null {
  const months = Math.max(p.freeMonths, p.firstMonthMode === 'FREE' ? 1 : 0);
  if (months <= 0) return null;
  return periodBounds(addMonths(p.billingStartMonth, months)).start;
}

export async function getMoneySummary(now: Date = new Date()) {
  const period = periodOf(now);
  const [profiles, freeSchools, invoices, overdue, openUpgradeRequests] = await Promise.all([
    prisma.institutionBillingProfile.findMany({
      where: { isActive: true, institution: { isActive: true } },
      select: { billingStartMonth: true, freeMonths: true, firstMonthMode: true },
    }),
    prisma.subscription.count({ where: { plan: { slug: FREE_PLAN_SLUG }, institution: { isActive: true } } }),
    prisma.platformInvoice.findMany({ where: { period, status: { not: 'CANCELLED' } }, select: { total: true } }),
    prisma.platformInvoice.findMany({ where: { status: 'OVERDUE' }, select: { total: true, paidAmount: true, waivedAmount: true } }),
    prisma.planUpgradeRequest.count({ where: { status: 'OPEN' } }),
  ]);

  let payingSchools = 0;
  let trialsEndingSoon = 0;
  const soon = now.getTime() + 7 * 24 * 60 * 60 * 1000;
  for (const p of profiles) {
    const until = freeUntil(p);
    const started = monthsBetween(p.billingStartMonth, period) >= 0;
    if (until && until.getTime() > now.getTime()) {
      if (until.getTime() <= soon) trialsEndingSoon++;
    } else if (started) {
      payingSchools++;
    }
  }
  const expected = invoices.reduce((s, i) => s + toPaisa(i.total), 0);
  const overdueDue = overdue.reduce((s, i) => s + Math.max(0, toPaisa(i.total) - toPaisa(i.paidAmount) - toPaisa(i.waivedAmount)), 0);

  return {
    period,
    payingSchools,
    freeSchools,
    trialsEndingSoon,
    expectedThisMonth: paisaToNumber(expected),
    overdueAmount: paisaToNumber(overdueDue),
    openUpgradeRequests,
  };
}
