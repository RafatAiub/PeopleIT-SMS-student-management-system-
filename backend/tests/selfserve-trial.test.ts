// Self-serve 30-day trial and "Upgrade now".
import request from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, InstitutionFixture } from './helpers/fixtures';
import { asDbDate, trialEndDate, periodOf } from '../src/modules/platformBilling/platformBilling.logic';

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let fx: InstitutionFixture;
const admin = () => auth(fx.usersByRole[UserRole.ADMIN].token);
const stamp = Date.now();
const LOCKED = '/api/v1/fees/payments/gateways';

async function planSlug() {
  const sub = await prisma.subscription.findUnique({ where: { institutionId: fx.institutionId }, include: { plan: true } });
  return sub?.plan.slug ?? null;
}

beforeAll(async () => {
  fx = await createTestInstitution(`sst-${stamp}`);
  const free = await prisma.plan.findUniqueOrThrow({ where: { slug: 'free' } });
  await prisma.subscription.upsert({
    where: { institutionId: fx.institutionId },
    create: { institutionId: fx.institutionId, planId: free.id, billingCycle: 'MONTHLY', status: 'ACTIVE' },
    update: { planId: free.id, status: 'ACTIVE', trialEndsAt: null },
  });
}, 120000);

afterAll(async () => {
  if (fx) {
    await prisma.auditLog.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.platformInvoice.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.institutionBillingProfile.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.subscription.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await cleanupInstitution(fx);
  }
  await disconnectFixtures();
}, 120000);

describe('self-serve trial', () => {
  it('free school: status says trial not used', async () => {
    expect((await request(app).get(LOCKED).set(admin())).status).toBe(402);
    const s = await request(app).get('/api/v1/billing/platform/status').set(admin());
    expect(s.status).toBe(200);
    expect(s.body.data.plan).toMatchObject({ slug: 'free', trialUsed: false, trialEndsAt: null });
  });

  it('start trial → standard plan, billing starts in 30 days, fees open', async () => {
    const r = await request(app).post('/api/v1/billing/platform/trial').set(admin()).send({});
    expect(r.status).toBe(200);
    expect(await planSlug()).toBe('standard');
    const p = await prisma.institutionBillingProfile.findUniqueOrThrow({ where: { institutionId: fx.institutionId } });
    const end = trialEndDate(new Date());
    expect(p.pricingModel).toBe('SLAB');
    expect(p.serviceStartDate!.toISOString()).toBe(asDbDate(end).toISOString());
    expect(p.billingStartMonth).toBe(periodOf(end));
    expect(p.firstMonthMode).toBe('PRORATE');
    expect(p.freeMonths).toBe(0);
    expect((await request(app).get(LOCKED).set(admin())).status).toBe(200);
  });

  it('status shows the trial', async () => {
    const s = await request(app).get('/api/v1/billing/platform/status').set(admin());
    expect(s.body.data.plan.slug).toBe('standard');
    expect(s.body.data.plan.trialUsed).toBe(true);
    expect(s.body.data.plan.trialEndsAt).toBeTruthy();
    expect(typeof s.body.data.plan.firstBillEstimate).toBe('number');
  });

  it('second trial is refused', async () => {
    const r = await request(app).post('/api/v1/billing/platform/trial').set(admin()).send({});
    expect(r.status).toBe(409);
    expect(await prisma.institutionBillingProfile.count({ where: { institutionId: fx.institutionId } })).toBe(1);
  });

  it('upgrade-now refuses while a bill is unpaid', async () => {
    await prisma.institutionBillingProfile.update({ where: { institutionId: fx.institutionId }, data: { isActive: false } });
    const free = await prisma.plan.findUniqueOrThrow({ where: { slug: 'free' } });
    await prisma.subscription.update({ where: { institutionId: fx.institutionId }, data: { planId: free.id } });
    await prisma.platformInvoice.create({
      data: {
        institutionId: fx.institutionId, invoiceNumber: `SST-${stamp}`, period: '2026-01',
        periodStart: new Date('2026-01-01'), periodEnd: new Date('2026-01-31'), issueDate: new Date('2026-01-01'),
        dueDate: new Date('2026-01-10'), pricingModel: 'SLAB', rate: 30, lines: [], subtotal: 300, discount: 0, total: 300, status: 'OVERDUE',
      },
    });
    const r = await request(app).post('/api/v1/billing/platform/upgrade-now').set(admin()).send({});
    expect(r.status).toBe(409);
    expect(await planSlug()).toBe('free');
  });

  it('upgrade-now with nothing owed → paid from today', async () => {
    await prisma.platformInvoice.deleteMany({ where: { institutionId: fx.institutionId } });
    const r = await request(app).post('/api/v1/billing/platform/upgrade-now').set(admin()).send({});
    expect(r.status).toBe(200);
    expect(await planSlug()).toBe('standard');
    const p = await prisma.institutionBillingProfile.findUniqueOrThrow({ where: { institutionId: fx.institutionId } });
    expect(p.isActive).toBe(true);
    expect(p.billingStartMonth).toBe(periodOf(new Date()));
    expect(p.serviceStartDate!.toISOString()).toBe(asDbDate(new Date()).toISOString());
  });

  // Review I-1: only Free schools may switch themselves; negotiated profiles are never overwritten.
  it('upgrade-now refuses a school with a negotiated (FLAT) profile', async () => {
    await prisma.institutionBillingProfile.update({ where: { institutionId: fx.institutionId }, data: { pricingModel: 'FLAT', flatAmount: 5000, isActive: false } });
    const free = await prisma.plan.findUniqueOrThrow({ where: { slug: 'free' } });
    await prisma.subscription.update({ where: { institutionId: fx.institutionId }, data: { planId: free.id } });
    const r = await request(app).post('/api/v1/billing/platform/upgrade-now').set(admin()).send({});
    expect(r.status).toBe(409);
    const p = await prisma.institutionBillingProfile.findUniqueOrThrow({ where: { institutionId: fx.institutionId } });
    expect(p.pricingModel).toBe('FLAT');
    expect(await planSlug()).toBe('free');
  });

  it('a school on another plan (legacy) cannot start a trial or upgrade itself', async () => {
    await prisma.institutionBillingProfile.deleteMany({ where: { institutionId: fx.institutionId } });
    const legacy = await prisma.plan.findUniqueOrThrow({ where: { slug: 'legacy' } });
    await prisma.subscription.update({ where: { institutionId: fx.institutionId }, data: { planId: legacy.id, status: 'EXPIRED' } });
    expect((await request(app).post('/api/v1/billing/platform/trial').set(admin()).send({})).status).toBe(409);
    expect((await request(app).post('/api/v1/billing/platform/upgrade-now').set(admin()).send({})).status).toBe(409);
    expect(await planSlug()).toBe('legacy');
    expect(await prisma.institutionBillingProfile.count({ where: { institutionId: fx.institutionId } })).toBe(0);
  });

  // Review M-1: bill amounts are for admins only.
  it('status hides plan and bill facts from non-admins', async () => {
    const teacher = fx.usersByRole[UserRole.TEACHER];
    const s = await request(app).get('/api/v1/billing/platform/status').set(auth(teacher.token));
    if (s.status === 200) expect(s.body.data.plan).toBeUndefined();
    else expect(s.status).toBe(403);
  });
});
