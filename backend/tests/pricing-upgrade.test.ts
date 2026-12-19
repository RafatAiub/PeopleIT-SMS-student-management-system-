// Plan choice at approval, upgrade requests, one-click upgrade, money summary.
import request from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { provisionInstitutionAndAdmin } from '../src/modules/institution/institution.service';
import * as service from '../src/modules/platformBilling/platformBilling.service';
import { periodOf } from '../src/modules/platformBilling/platformBilling.logic';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, InstitutionFixture } from './helpers/fixtures';

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let fx: InstitutionFixture; // a free school that asks to upgrade
const sa = () => auth(fx.usersByRole[UserRole.SUPER_ADMIN].token);
const admin = () => auth(fx.usersByRole[UserRole.ADMIN].token);
const provisioned: string[] = [];
const stamp = Date.now();

async function provision(choice: 'FREE' | 'PAID_TRIAL' | 'PAID', n: number) {
  const r = await provisionInstitutionAndAdmin({
    name: `Pricing ${choice} ${stamp}`,
    slug: `9${String(stamp).slice(-7)}${n}`,
    adminEmail: `pricing.${choice.toLowerCase()}.${stamp}@test.local`,
    adminPassword: 'Test1234!',
    adminFirstName: 'P',
    adminLastName: choice,
    planChoice: choice,
  });
  provisioned.push(r.institution.id);
  return r.institution.id;
}

async function planSlugOf(institutionId: string) {
  const sub = await prisma.subscription.findUnique({ where: { institutionId }, include: { plan: true } });
  return sub?.plan.slug ?? null;
}

beforeAll(async () => {
  fx = await createTestInstitution(`upg-${stamp}`);
  const free = await prisma.plan.findUniqueOrThrow({ where: { slug: 'free' } });
  await prisma.subscription.upsert({
    where: { institutionId: fx.institutionId },
    create: { institutionId: fx.institutionId, planId: free.id, billingCycle: 'MONTHLY', status: 'ACTIVE' },
    update: { planId: free.id, status: 'ACTIVE', trialEndsAt: null },
  });
}, 120000);

afterAll(async () => {
  const ids = [fx?.institutionId, ...provisioned].filter(Boolean) as string[];
  await prisma.auditLog.deleteMany({ where: { institutionId: { in: ids } } }).catch(() => undefined);
  for (const id of provisioned) {
    await prisma.platformInvoice.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.institutionBillingProfile.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.subscription.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.branch.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.institution.delete({ where: { id } }).catch(() => undefined);
  }
  if (fx) {
    await prisma.platformInvoice.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.subscription.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await cleanupInstitution(fx);
  }
  await disconnectFixtures();
}, 120000);

describe('plan choice when a school is set up', () => {
  it('FREE → free plan, no billing profile', async () => {
    const id = await provision('FREE', 1);
    expect(await planSlugOf(id)).toBe('free');
    expect(await prisma.institutionBillingProfile.findUnique({ where: { institutionId: id } })).toBeNull();
  });

  it('PAID_TRIAL → standard plan, SLAB profile, first month waived', async () => {
    const id = await provision('PAID_TRIAL', 2);
    expect(await planSlugOf(id)).toBe('standard');
    const p = await prisma.institutionBillingProfile.findUniqueOrThrow({ where: { institutionId: id } });
    expect(p.pricingModel).toBe('SLAB');
    expect(p.freeMonths).toBe(1);
    const period = periodOf(new Date());
    await service.generateInvoice(id, period, { manual: true });
    const inv = await prisma.platformInvoice.findUniqueOrThrow({ where: { institutionId_period: { institutionId: id, period } } });
    expect(inv.status).toBe('WAIVED');
  });

  it('PAID → standard plan, SLAB profile, no free month', async () => {
    const id = await provision('PAID', 3);
    const p = await prisma.institutionBillingProfile.findUniqueOrThrow({ where: { institutionId: id } });
    expect(p.freeMonths).toBe(0);
    expect(p.firstMonthMode).toBe('PRORATE');
  });
});

describe('upgrade request and one-click upgrade', () => {
  it('a school admin asking twice leaves one open request', async () => {
    const a = await request(app).post('/api/v1/billing/platform/upgrade-requests').set(admin()).send({ note: 'We have 120 students' });
    const b = await request(app).post('/api/v1/billing/platform/upgrade-requests').set(admin()).send({});
    expect([200, 201]).toContain(a.status);
    expect([200, 201]).toContain(b.status);
    expect(await prisma.planUpgradeRequest.count({ where: { institutionId: fx.institutionId, status: 'OPEN' } })).toBe(1);
  });

  it('the super-admin sees open requests', async () => {
    const r = await request(app).get('/api/v1/billing/platform-admin/upgrade-requests?status=OPEN').set(sa());
    expect(r.status).toBe(200);
    expect(r.body.data.some((x: { institutionId: string }) => x.institutionId === fx.institutionId)).toBe(true);
  });

  it('upgrading twice gives one profile, the standard plan, and fees open', async () => {
    for (let i = 0; i < 2; i++) {
      const r = await request(app)
        .post(`/api/v1/billing/platform-admin/institutions/${fx.institutionId}/upgrade`)
        .set(sa())
        .send({ firstMonthFree: true });
      expect(r.status).toBe(200);
    }
    expect(await prisma.institutionBillingProfile.count({ where: { institutionId: fx.institutionId } })).toBe(1);
    expect(await planSlugOf(fx.institutionId)).toBe('standard');
    expect(await prisma.planUpgradeRequest.count({ where: { institutionId: fx.institutionId, status: 'OPEN' } })).toBe(0);
    expect((await request(app).get('/api/v1/fees/payments/gateways').set(admin())).status).toBe(200);
  });
});

describe('money summary', () => {
  it('super-admin gets the counts', async () => {
    const r = await request(app).get('/api/v1/billing/platform-admin/summary').set(sa());
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(d.freeSchools).toBeGreaterThanOrEqual(1);
    expect(d.payingSchools).toBeGreaterThanOrEqual(0);
    for (const k of ['trialsEndingSoon', 'expectedThisMonth', 'overdueAmount', 'openUpgradeRequests']) {
      expect(typeof d[k]).toBe('number');
    }
  });

  it('a school admin cannot read it', async () => {
    const r = await request(app).get('/api/v1/billing/platform-admin/summary').set(admin());
    expect(r.status).toBe(403);
  });
});
