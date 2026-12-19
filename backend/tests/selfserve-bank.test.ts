// Self-serve: bank transfer as a fourth manual payment way (platform bills only).
import request from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { availableProviders, isValidTrxId, platformMethodFor } from '../src/modules/platformBilling/platformBilling.manual.logic';
import { SubmitFeePaymentSchema } from '../src/modules/fees/manual/manualFee.dto';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, InstitutionFixture } from './helpers/fixtures';

jest.setTimeout(180000);
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let fx: InstitutionFixture;
const admin = () => auth(fx.usersByRole[UserRole.ADMIN].token);
const sa = () => auth(fx.usersByRole[UserRole.SUPER_ADMIN].token);
const dhakaLocal = (minutesAgo = 60) => new Date(Date.now() - minutesAgo * 60_000 + 6 * 3600_000).toISOString().slice(0, 16);
const realFetch = global.fetch;
let invoiceId: string;

describe('bank rules', () => {
  it('reference 4–30 letters/digits, method BANK_TRANSFER, offered when an account is set', () => {
    expect(isValidTrxId('BANK', 'ab12cd')).toBe(true);
    expect(isValidTrxId('BANK', 'AB1')).toBe(false);
    expect(isValidTrxId('BANK', 'A'.repeat(29) + '1')).toBe(true);
    expect(isValidTrxId('BANK', 'A'.repeat(30) + '1')).toBe(false);
    expect(platformMethodFor('BANK')).toBe('BANK_TRANSFER');
    expect(availableProviders({ enabled: true, bkashNumber: null, nagadNumber: null, rocketNumber: null, bankAccountNumber: '1234567890' })).toEqual(['BANK']);
  });

  it('parent fee TrxID with provider BANK is refused', () => {
    const r = SubmitFeePaymentSchema.safeParse({
      invoiceId: 'x', provider: 'BANK', senderNumber: '01812345678', trxId: 'AB12CD', amount: 100, paidAt: new Date().toISOString(),
    });
    expect(r.success).toBe(false);
  });
});

describe('bank transfer end to end', () => {
  beforeAll(async () => {
    global.fetch = (async () => {
      throw new Error('network is blocked in tests');
    }) as unknown as typeof fetch;
    fx = await createTestInstitution(`ssbank-${Date.now()}`);
    const inv = await prisma.platformInvoice.create({
      data: {
        institutionId: fx.institutionId, invoiceNumber: `SSBANK-${fx.slug}`, period: '2026-03',
        periodStart: new Date('2026-03-01'), periodEnd: new Date('2026-03-31'), issueDate: new Date(),
        dueDate: new Date(Date.now() + 5 * 86400_000), pricingModel: 'SLAB', rate: 30, lines: [], subtotal: 900, discount: 0, total: 900, status: 'DUE',
      },
    });
    invoiceId = inv.id;
  }, 120000);

  afterAll(async () => {
    global.fetch = realFetch;
    await new Promise((r) => setTimeout(r, 1500));
    if (fx) {
      const userIds = Object.values(fx.usersByRole).map((u) => u.userId);
      await prisma.notification.deleteMany({ where: { recipientUserId: { in: userIds } } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { OR: [{ institutionId: fx.institutionId }, { userId: { in: userIds } }] } }).catch(() => undefined);
      await prisma.manualPaymentSubmission.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
      await prisma.platformInvoice.deleteMany({ where: { institutionId: fx.institutionId } }).catch(() => undefined);
      await cleanupInstitution(fx);
    }
    await prisma.platformManualPaySettings.deleteMany({}).catch(() => undefined);
    await disconnectFixtures();
  }, 120000);

  it('bank settings saved and offered', async () => {
    const put = await request(app).put('/api/v1/billing/platform-admin/manual-pay/settings').set(sa()).send({
      enabled: true, bankName: 'Dutch-Bangla Bank', bankAccountName: 'PeopleNIT Ltd', bankAccountNumber: '1234567890123', bankBranch: 'Gulshan',
    });
    expect(put.status).toBe(200);
    const opt = await request(app).get('/api/v1/billing/platform/manual-pay/options').set(admin());
    expect(opt.status).toBe(200);
    const bank = opt.body.data.providers.find((p: { provider: string }) => p.provider === 'BANK');
    expect(bank).toMatchObject({ label: 'Bank transfer', number: '1234567890123', bankName: 'Dutch-Bangla Bank', accountName: 'PeopleNIT Ltd', branch: 'Gulshan' });
  });

  it('bank submission accepted with reference AB12CD and sender "Rahim Traders"', async () => {
    const r = await request(app).post('/api/v1/billing/platform/manual-payments').set(admin()).send({
      kind: 'INVOICE', invoiceId, provider: 'BANK', senderNumber: 'Rahim Traders', trxId: `AB12CD${Date.now() % 1e6}`, amount: 900, paidAt: dhakaLocal(),
    });
    expect(r.status).toBe(201);
    expect(r.body.data.provider).toBe('BANK');
    expect(r.body.data.senderNumber).toBe('Rahim Traders');
  });

  it('bkash submission still needs a mobile number', async () => {
    await prisma.platformManualPaySettings.update({ where: { id: 'default' }, data: { bkashNumber: '01711111111' } });
    const r = await request(app).post('/api/v1/billing/platform/manual-payments').set(admin()).send({
      kind: 'INVOICE', invoiceId, provider: 'BKASH', senderNumber: 'Rahim Traders', trxId: '9GH4K2L1MZ', amount: 100, paidAt: dhakaLocal(),
    });
    expect([400, 422]).toContain(r.status);
  });
});
