// Self-serve trial: no bill before the trial ends; first bill due 7 days later.
import * as service from '../src/modules/platformBilling/platformBilling.service';
import { dhakaMidnight } from '../src/modules/platformBilling/platformBilling.logic';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, InstitutionFixture } from './helpers/fixtures';

let fx: InstitutionFixture;
const stamp = Date.now();
const dhaka = (y: number, m: number, d: number, h = 0) => new Date(Date.UTC(y, m - 1, d, h - 6));

beforeAll(async () => {
  fx = await createTestInstitution(`ssb-${stamp}`);
  await prisma.institutionBillingProfile.create({
    data: {
      institutionId: fx.institutionId,
      isActive: true,
      pricingModel: 'SLAB',
      minimumCharge: 0,
      billingStartMonth: '2027-01',
      serviceStartDate: new Date(Date.UTC(2027, 0, 19)),
      firstMonthMode: 'PRORATE',
      freeMonths: 0,
      dueDay: 10,
    },
  });
}, 120000);

afterAll(async () => {
  if (fx) {
    await prisma.platformInvoice.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await prisma.institutionBillingProfile.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
    await cleanupInstitution(fx);
  }
  await disconnectFixtures();
}, 120000);

describe('trial-aware first bill', () => {
  it('skips the month-0 bill until the trial ends', async () => {
    const r = await service.generateInvoice(fx.institutionId, '2027-01', { now: dhaka(2027, 1, 1, 1) });
    expect(r.status).toBe('skipped');
    expect(r.reason).toMatch(/Trial/);
    const r2 = await service.generateInvoice(fx.institutionId, '2027-01', { now: dhaka(2027, 1, 18, 23) });
    expect(r2.status).toBe('skipped');
  });

  it('on the trial end day the bill is made, due 7 days later', async () => {
    const r = await service.generateInvoice(fx.institutionId, '2027-01', { now: dhaka(2027, 1, 19, 1) });
    expect(r.status).toBe('created');
    const inv = await prisma.platformInvoice.findUniqueOrThrow({ where: { id: r.invoiceId! } });
    expect(inv.dueDate.toISOString()).toBe(dhakaMidnight(2027, 1, 26).toISOString());
  });
});
