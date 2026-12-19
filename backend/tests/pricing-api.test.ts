// Price list API: public pricing endpoint, super-admin editing, SLAB invoices.
import request from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { DEFAULT_SLABS } from '../src/modules/platformBilling/priceList.logic';
import * as service from '../src/modules/platformBilling/platformBilling.service';
import { periodOf } from '../src/modules/platformBilling/platformBilling.logic';
import { updatePriceList } from '../src/modules/platformBilling/priceList.service';
import { logger } from '../src/utils/logger';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, InstitutionFixture } from './helpers/fixtures';

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let fx: InstitutionFixture;
const sa = () => auth(fx.usersByRole[UserRole.SUPER_ADMIN].token);

async function resetPriceList() {
  await prisma.platformPriceList.upsert({
    where: { id: 'default' },
    create: { id: 'default', slabs: DEFAULT_SLABS as unknown as object },
    update: { slabs: DEFAULT_SLABS as unknown as object, supportPhone: null, supportWhatsapp: null },
  });
}

beforeAll(async () => {
  fx = await createTestInstitution(`price-${Date.now()}`);
  await resetPriceList();
}, 120000);

afterAll(async () => {
  await resetPriceList();
  await prisma.auditLog.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
  await cleanupInstitution(fx);
  await disconnectFixtures();
}, 120000);

describe('public pricing', () => {
  it('returns the price list without signing in', async () => {
    const r = await request(app).get('/api/v1/public/pricing');
    expect(r.status).toBe(200);
    expect(r.body.data.slabs).toEqual(DEFAULT_SLABS);
    expect(r.body.data.freeStudentCap).toBe(50);
    expect(r.body.data).toHaveProperty('supportPhone');
    expect(r.body.data).toHaveProperty('supportWhatsapp');
  });
});

describe('super-admin price list', () => {
  afterEach(resetPriceList);

  it('saves a valid table and the public endpoint shows it', async () => {
    const slabs = [{ minStudents: 0, rate: 25, minimum: 0 }, ...DEFAULT_SLABS.slice(1)];
    const r = await request(app)
      .put('/api/v1/billing/platform-admin/price-list')
      .set(sa())
      .send({ slabs, supportPhone: '01711000000', supportWhatsapp: '8801711000000' });
    expect(r.status).toBe(200);
    const pub = await request(app).get('/api/v1/public/pricing');
    expect(pub.body.data.slabs[0].rate).toBe(25);
    expect(pub.body.data.supportPhone).toBe('01711000000');
    expect(pub.body.data.supportWhatsapp).toBe('8801711000000');
  });

  it.each([
    ['unsorted', [{ minStudents: 0, rate: 30, minimum: 0 }, { minStudents: 300, rate: 15, minimum: 0 }, { minStudents: 100, rate: 20, minimum: 0 }]],
    ['duplicate start', [{ minStudents: 0, rate: 30, minimum: 0 }, { minStudents: 0, rate: 20, minimum: 0 }]],
    ['first row not 0', [{ minStudents: 10, rate: 30, minimum: 0 }]],
    // review fix: a ৳0 rate, and a table where a bigger school pays less
    ['zero rate', [{ minStudents: 0, rate: 0, minimum: 0 }]],
    ['bill drops at a band edge', [{ minStudents: 0, rate: 30, minimum: 0 }, { minStudents: 100, rate: 20, minimum: 0 }]],
  ])('rejects a %s table and keeps the old one', async (_label, slabs) => {
    const r = await request(app).put('/api/v1/billing/platform-admin/price-list').set(sa()).send({ slabs });
    expect(r.status).toBe(400);
    const pub = await request(app).get('/api/v1/public/pricing');
    expect(pub.body.data.slabs).toEqual(DEFAULT_SLABS);
  });

  it('a super-admin with no school still leaves a record of the old and new prices', async () => {
    const spy = jest.spyOn(logger, 'info') as unknown as jest.SpyInstance<unknown, unknown[]>;
    const slabs = [{ minStudents: 0, rate: 29, minimum: 0 }, ...DEFAULT_SLABS.slice(1)];
    await updatePriceList({ slabs }, { userId: fx.usersByRole[UserRole.SUPER_ADMIN].userId, institutionId: null });
    const call = spy.mock.calls.find((c) => c[0] === 'Platform price list updated');
    spy.mockRestore();
    expect(call).toBeDefined();
    const meta = call![1] as unknown as { from: { slabs: unknown[] }; to: { slabs: Array<{ rate: number }> } };
    expect(meta.from.slabs).toEqual(DEFAULT_SLABS);
    expect(meta.to.slabs[0].rate).toBe(29);
  });

  it('a school admin cannot edit prices', async () => {
    const r = await request(app)
      .put('/api/v1/billing/platform-admin/price-list')
      .set(auth(fx.usersByRole[UserRole.ADMIN].token))
      .send({ slabs: DEFAULT_SLABS });
    expect(r.status).toBe(403);
  });
});

describe('SLAB billing profile', () => {
  it('120 active students are billed ৳3,000 this month', async () => {
    const existing = await prisma.student.count({ where: { institutionId: fx.institutionId, status: 'ACTIVE', deletedAt: null } });
    const need = 120 - existing;
    await prisma.student.createMany({
      data: Array.from({ length: need }, (_, i) => ({
        institutionId: fx.institutionId,
        studentId: `PR-${fx.slug}-${i}`,
        firstName: 'P',
        lastName: String(i),
      })),
    });
    const period = periodOf(new Date());
    const put = await request(app)
      .put(`/api/v1/billing/platform-admin/profiles/${fx.institutionId}`)
      .set(sa())
      .send({ pricingModel: 'SLAB', billingStartMonth: period, firstMonthMode: 'FULL', freeMonths: 0, dueDay: 10 });
    expect(put.status).toBe(200);
    await service.generateInvoice(fx.institutionId, period, { manual: true });
    const inv = await prisma.platformInvoice.findUniqueOrThrow({
      where: { institutionId_period: { institutionId: fx.institutionId, period } },
    });
    expect(Number(inv.total)).toBe(3000);
    expect(inv.studentCount).toBe(120); // review fix: shown on the invoice
  });
});
