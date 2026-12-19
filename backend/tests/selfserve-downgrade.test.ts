// Self-serve: unpaid paid-plan schools drop to Free; a TrxID brings them back;
// "Not received" on an overdue bill drops them at once.
import request from 'supertest';
import { UserRole, type PlatformInvoiceStatus } from '@prisma/client';
import app from '../src/app';
import { downgradeUnpaidSchools, SELF_SERVE_DOWNGRADE_MARK } from '../src/modules/platformBilling/selfServe.service';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, InstitutionFixture } from './helpers/fixtures';

jest.setTimeout(180000);
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let fx: InstitutionFixture;
const admin = () => auth(fx.usersByRole[UserRole.ADMIN].token);
const sa = () => auth(fx.usersByRole[UserRole.SUPER_ADMIN].token);
const LOCKED = '/api/v1/fees/payments/gateways';
const DAY = 24 * 3600_000;
const dhakaLocal = (minutesAgo = 60) => new Date(Date.now() - minutesAgo * 60_000 + 6 * 3600_000).toISOString().slice(0, 16);
let seq = 0;
const bkashTrx = () => `S${String(Date.now() % 1e8).padStart(8, '0')}${++seq % 10}`; // always has digits
const realFetch = global.fetch;

async function planSlug() {
  const sub = await prisma.subscription.findUnique({ where: { institutionId: fx.institutionId }, include: { plan: true } });
  return sub?.plan.slug ?? null;
}

/** Resets the school: `plan`, a billing profile, and no invoices or submissions. */
async function reset(plan: 'free' | 'standard', profile: { pricingModel?: 'SLAB' | 'FLAT'; isActive?: boolean; updatedById?: string | null } = {}) {
  await prisma.manualPaymentSubmission.deleteMany({ where: { institutionId: fx.institutionId } });
  await prisma.platformPayment.deleteMany({ where: { institutionId: fx.institutionId } });
  await prisma.platformInvoice.deleteMany({ where: { institutionId: fx.institutionId } });
  const p = await prisma.plan.findUniqueOrThrow({ where: { slug: plan } });
  await prisma.subscription.upsert({
    where: { institutionId: fx.institutionId },
    create: { institutionId: fx.institutionId, planId: p.id, billingCycle: 'MONTHLY', status: 'ACTIVE' },
    update: { planId: p.id, status: 'ACTIVE', trialEndsAt: null },
  });
  const data = {
    isActive: profile.isActive ?? true,
    pricingModel: profile.pricingModel ?? ('SLAB' as const),
    flatAmount: profile.pricingModel === 'FLAT' ? 1000 : null,
    minimumCharge: 0,
    billingStartMonth: '2026-01',
    serviceStartDate: null,
    firstMonthMode: 'FULL' as const,
    freeMonths: 0,
    dueDay: 10,
    accessOverride: null,
    autoRestrictAfterDays: null,
    updatedById: profile.updatedById ?? null,
  };
  await prisma.institutionBillingProfile.upsert({ where: { institutionId: fx.institutionId }, create: { institutionId: fx.institutionId, ...data }, update: data });
}

async function invoice(period: string, status: PlatformInvoiceStatus, dueDate: Date, total = 600, extra: { statusReason?: string } = {}) {
  return prisma.platformInvoice.create({
    data: {
      ...extra,
      institutionId: fx.institutionId, invoiceNumber: `SSD-${fx.slug}-${period}`, period,
      periodStart: new Date(`${period}-01`), periodEnd: new Date(`${period}-28`), issueDate: new Date(dueDate.getTime() - 9 * DAY),
      dueDate, pricingModel: 'SLAB', rate: 30, lines: [], subtotal: total, discount: 0, total,
      paidAmount: status === 'PAID' ? total : 0, status,
    },
  });
}

const submitFor = (invoiceId: string, amount: number) =>
  request(app).post('/api/v1/billing/platform/manual-payments').set(admin()).send({
    kind: 'INVOICE', invoiceId, provider: 'BKASH', senderNumber: '01812345678', trxId: bkashTrx(), amount, paidAt: dhakaLocal(),
  });

beforeAll(async () => {
  global.fetch = (async () => {
    throw new Error('network is blocked in tests');
  }) as unknown as typeof fetch;
  fx = await createTestInstitution(`ssd-${Date.now()}`);
  await prisma.platformManualPaySettings.upsert({
    where: { id: 'default' },
    create: { id: 'default', enabled: true, bkashNumber: '01711111111', bkashType: 'PERSONAL' },
    update: { enabled: true, bkashNumber: '01711111111', bkashType: 'PERSONAL' },
  });
}, 120000);

afterAll(async () => {
  global.fetch = realFetch;
  await new Promise((r) => setTimeout(r, 1500));
  if (fx) {
    const userIds = Object.values(fx.usersByRole).map((u) => u.userId);
    await prisma.notification.deleteMany({ where: { recipientUserId: { in: userIds } } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { OR: [{ institutionId: fx.institutionId }, { userId: { in: userIds } }] } }).catch(() => undefined);
    await prisma.platformCollectionActivity.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.manualPaymentSubmission.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.platformPayment.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.platformInvoice.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.institutionBillingProfile.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.subscription.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await cleanupInstitution(fx);
  }
  await prisma.platformManualPaySettings.deleteMany({}).catch(() => undefined);
  await disconnectFixtures();
}, 120000);

describe('drop to Free when unpaid', () => {
  it('overdue trial bill → free, bill cancelled, billing paused', async () => {
    await reset('standard');
    const inv = await invoice('2026-01', 'OVERDUE', new Date(Date.now() - 3 * DAY));
    await downgradeUnpaidSchools(new Date());
    expect(await planSlug()).toBe('free');
    expect((await prisma.institutionBillingProfile.findUniqueOrThrow({ where: { institutionId: fx.institutionId } })).isActive).toBe(false);
    const after = await prisma.platformInvoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(after.status).toBe('CANCELLED');
    expect(after.statusReason).toBe('Trial ended without payment');
    expect((await request(app).get(LOCKED).set(admin())).status).toBe(402);
  });

  it('overdue second bill → free, bill stays owed', async () => {
    await reset('standard');
    await invoice('2026-01', 'PAID', new Date(Date.now() - 40 * DAY));
    const inv = await invoice('2026-02', 'OVERDUE', new Date(Date.now() - 3 * DAY));
    await downgradeUnpaidSchools(new Date());
    expect(await planSlug()).toBe('free');
    expect((await prisma.platformInvoice.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe('OVERDUE');
  });

  it('pending TrxID protects from downgrade', async () => {
    await reset('standard');
    const inv = await invoice('2026-01', 'DUE', new Date(Date.now() + 2 * DAY));
    expect((await submitFor(inv.id, 600)).status).toBe(201);
    await prisma.platformInvoice.update({ where: { id: inv.id }, data: { status: 'OVERDUE', dueDate: new Date(Date.now() - 3 * DAY) } });
    await downgradeUnpaidSchools(new Date());
    expect(await planSlug()).toBe('standard');
  });

  it('non-SLAB profile is never downgraded', async () => {
    await reset('standard', { pricingModel: 'FLAT' });
    await invoice('2026-01', 'OVERDUE', new Date(Date.now() - 3 * DAY));
    await downgradeUnpaidSchools(new Date());
    expect(await planSlug()).toBe('standard');
  });
});

describe('back to paid on a TrxID', () => {
  it("TrxID on a free school's unpaid bill → standard at once", async () => {
    await reset('free', { isActive: false, updatedById: SELF_SERVE_DOWNGRADE_MARK });
    const inv = await invoice('2026-02', 'OVERDUE', new Date(Date.now() - 3 * DAY));
    expect((await request(app).get(LOCKED).set(admin())).status).toBe(402);
    expect((await submitFor(inv.id, 600)).status).toBe(201);
    expect(await planSlug()).toBe('standard');
    expect((await prisma.institutionBillingProfile.findUniqueOrThrow({ where: { institutionId: fx.institutionId } })).isActive).toBe(true);
    expect((await request(app).get(LOCKED).set(admin())).status).toBe(200);
  });
});

// Review fixes (C-1, I-2, I-3).
describe('pay-on-trust limits', () => {
  it('C-1: the trial bill is cancelled only once per school', async () => {
    await reset('standard');
    await invoice('2025-12', 'CANCELLED', new Date(Date.now() - 60 * DAY), 600, { statusReason: 'Trial ended without payment' });
    const inv = await invoice('2026-01', 'OVERDUE', new Date(Date.now() - 3 * DAY));
    await downgradeUnpaidSchools(new Date());
    expect(await planSlug()).toBe('free');
    expect((await prisma.platformInvoice.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe('OVERDUE');
    expect((await request(app).post('/api/v1/billing/platform/upgrade-now').set(admin()).send({})).status).toBe(409);
  });

  it('I-3: a bill with a TrxID waiting is never cancelled', async () => {
    await reset('standard');
    const waiting = await invoice('2026-01', 'DUE', new Date(Date.now() + 2 * DAY));
    expect((await submitFor(waiting.id, 600)).status).toBe(201);
    await prisma.platformInvoice.update({ where: { id: waiting.id }, data: { status: 'OVERDUE', dueDate: new Date(Date.now() - 5 * DAY) } });
    const other = await invoice('2026-02', 'OVERDUE', new Date(Date.now() - 3 * DAY));
    await downgradeUnpaidSchools(new Date());
    expect(await planSlug()).toBe('free');
    expect((await prisma.platformInvoice.findUniqueOrThrow({ where: { id: waiting.id } })).status).toBe('OVERDUE');
    expect((await prisma.platformInvoice.findUniqueOrThrow({ where: { id: other.id } })).status).toBe('CANCELLED');
  });

  it('I-2: a TrxID for far less than the bill does not protect it', async () => {
    await reset('standard');
    const inv = await invoice('2026-01', 'DUE', new Date(Date.now() + 2 * DAY));
    expect((await submitFor(inv.id, 1)).status).toBe(201);
    await prisma.platformInvoice.update({ where: { id: inv.id }, data: { status: 'OVERDUE', dueDate: new Date(Date.now() - 3 * DAY) } });
    await downgradeUnpaidSchools(new Date());
    expect(await planSlug()).toBe('free');
  });

  it('I-2: a TrxID for far less than the bill does not switch the school back on', async () => {
    await reset('free', { isActive: false, updatedById: SELF_SERVE_DOWNGRADE_MARK });
    const inv = await invoice('2026-02', 'OVERDUE', new Date(Date.now() - 3 * DAY));
    expect((await submitFor(inv.id, 1)).status).toBe(201);
    expect(await planSlug()).toBe('free');
  });

  it('I-2: after 3 "Not received" on one bill, a new TrxID no longer switches it back on', async () => {
    await reset('standard');
    await invoice('2025-12', 'PAID', new Date(Date.now() - 40 * DAY)); // paid before, so the bill stays owed
    const inv = await invoice('2026-01', 'OVERDUE', new Date(Date.now() - 3 * DAY));
    const reject = async () => {
      const sub = await prisma.manualPaymentSubmission.findFirstOrThrow({ where: { institutionId: fx.institutionId, status: 'PENDING' } });
      expect((await request(app).post(`/api/v1/billing/platform-admin/manual-payments/${sub.id}/reject`).set(sa()).send({ reason: 'Money not received' })).status).toBe(200);
    };
    for (let i = 0; i < 3; i++) {
      expect((await submitFor(inv.id, 600)).status).toBe(201);
      expect(await planSlug()).toBe('standard');
      await reject();
      expect(await planSlug()).toBe('free');
    }
    expect((await submitFor(inv.id, 600)).status).toBe(201);
    expect(await planSlug()).toBe('free');
  });

  it('I-3: a school PeopleNIT paused by hand is not switched back on by a TrxID', async () => {
    await reset('free', { isActive: false, updatedById: fx.usersByRole[UserRole.SUPER_ADMIN].userId });
    const inv = await invoice('2026-02', 'OVERDUE', new Date(Date.now() - 3 * DAY));
    expect((await submitFor(inv.id, 600)).status).toBe(201);
    expect(await planSlug()).toBe('free');
  });
});

describe('"Not received"', () => {
  const rejectLatest = async () => {
    const sub = await prisma.manualPaymentSubmission.findFirstOrThrow({ where: { institutionId: fx.institutionId, status: 'PENDING' } });
    return request(app).post(`/api/v1/billing/platform-admin/manual-payments/${sub.id}/reject`).set(sa()).send({ reason: 'Money not received' });
  };

  it('reject after due → free', async () => {
    await reset('standard');
    const inv = await invoice('2026-01', 'DUE', new Date(Date.now() + 2 * DAY));
    expect((await submitFor(inv.id, 600)).status).toBe(201);
    await prisma.platformInvoice.update({ where: { id: inv.id }, data: { status: 'OVERDUE', dueDate: new Date(Date.now() - 3 * DAY) } });
    expect((await rejectLatest()).status).toBe(200);
    expect(await planSlug()).toBe('free');
  });

  it('reject before due keeps paid plan', async () => {
    await reset('standard');
    const inv = await invoice('2026-01', 'DUE', new Date(Date.now() + 2 * DAY));
    expect((await submitFor(inv.id, 600)).status).toBe(201);
    expect((await rejectLatest()).status).toBe(200);
    expect(await planSlug()).toBe('standard');
  });
});
