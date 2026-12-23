// P1b manual bKash/Nagad payments with TrxID verification — pure rules plus
// integration tests on the real test database. Every provider is off: SMS
// disabled (SKIPPED), email in demo mode, the notification queue mocked and
// global fetch blocked.
import request from 'supertest';
import { UserRole } from '@prisma/client';

jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import app from '../src/app';
import * as service from '../src/modules/platformBilling/platformBilling.service';
import { invalidatePlatformAccess } from '../src/modules/platformBilling/platformBilling.access';
import { periodOf } from '../src/modules/platformBilling/platformBilling.logic';
import {
  amountProblem,
  availableProviders,
  isValidTrxId,
  manualValId,
  normalizeTrxId,
  paidAtProblem,
  parseDhakaDateTime,
  platformMethodFor,
} from '../src/modules/platformBilling/platformBilling.manual.logic';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, InstitutionFixture } from './helpers/fixtures';

jest.setTimeout(180000);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const P0 = periodOf(new Date());
const realFetch = global.fetch;

/** A datetime-local value (Asia/Dhaka) `minutesAgo` minutes in the past. */
const dhakaLocal = (minutesAgo = 60) => new Date(Date.now() - minutesAgo * 60_000 + 6 * 3600_000).toISOString().slice(0, 16);

let seq = 0;
/** A fresh valid bKash TrxID per call (10 chars, has digits). */
// Always has digits (a base-36 timestamp can have none, which the server rightly refuses).
const bkashTrx = () => `T${String(Date.now() % 1e8).padStart(8, "0")}${++seq % 10}`;

describe('P1b pure rules', () => {
  it('validates TrxID formats per provider', () => {
    expect(isValidTrxId('BKASH', '9gh4k2l1mz')).toBe(true);
    expect(isValidTrxId('BKASH', '9GH4 K2L1-MZ')).toBe(true);
    expect(isValidTrxId('BKASH', '9GH4K2L1M')).toBe(false); // 9 chars
    expect(isValidTrxId('BKASH', 'ABCDEFGHIJ')).toBe(false); // no digit
    expect(isValidTrxId('NAGAD', '71FTXH2K')).toBe(true);
    expect(isValidTrxId('NAGAD', '71FTX')).toBe(false);
    expect(isValidTrxId('ROCKET', '1234567890')).toBe(true);
    expect(isValidTrxId('ROCKET', '12345ABCDE')).toBe(false);
    expect(normalizeTrxId(' ab-12 cd ')).toBe('AB12CD');
    expect(manualValId('NAGAD', '71ftxh2k')).toBe('P1B:NAGAD:71FTXH2K');
    expect(platformMethodFor('BKASH')).toBe('BKASH_PERSONAL');
    expect(platformMethodFor('ROCKET')).toBe('OTHER');
  });

  it('parses Dhaka times and rejects future / very old payments', () => {
    expect(parseDhakaDateTime('2026-11-28T10:30')!.toISOString()).toBe('2026-11-28T04:30:00.000Z');
    expect(parseDhakaDateTime('2026-11-28')!.toISOString()).toBe('2026-11-28T06:00:00.000Z');
    expect(parseDhakaDateTime('2026-13-01')).toBeNull();
    expect(parseDhakaDateTime('yesterday')).toBeNull();
    const now = new Date('2026-11-28T06:00:00Z');
    expect(paidAtProblem(new Date('2026-11-28T07:00:00Z'), now)).toMatch(/future/);
    expect(paidAtProblem(new Date('2026-08-01T07:00:00Z'), now)).toMatch(/older/);
    expect(paidAtProblem(new Date('2026-11-27T07:00:00Z'), now)).toBeNull();
  });

  it('amount rules: partial allowed for invoices, exact for SMS packs, never above', () => {
    expect(amountProblem('INVOICE', 100000, 300000)).toBeNull();
    expect(amountProblem('INVOICE', 300000, 300000)).toBeNull();
    expect(amountProblem('INVOICE', 300100, 300000)).toMatch(/more than the due/);
    expect(amountProblem('SMS_PACK', 49900, 50000)).toMatch(/exactly/);
    expect(amountProblem('SMS_PACK', 50000, 50000)).toBeNull();
    expect(availableProviders({ enabled: true, bkashNumber: '01711111111', nagadNumber: null, rocketNumber: null })).toEqual(['BKASH']);
    expect(availableProviders({ enabled: false, bkashNumber: '01711111111', nagadNumber: null, rocketNumber: null })).toEqual([]);
  });
});

describe('P1b integration', () => {
  let fx: InstitutionFixture;
  let fx2: InstitutionFixture;
  let invA: string;
  let invB: string;
  let packId: string;

  const sa = () => auth(fx.usersByRole[UserRole.SUPER_ADMIN].token);
  const admin = (f: InstitutionFixture = fx) => auth(f.usersByRole[UserRole.ADMIN].token);
  const submit = (body: Record<string, unknown>, f: InstitutionFixture = fx) =>
    request(app).post('/api/v1/billing/platform/manual-payments').set(admin(f)).send(body);
  const invoiceBody = (invoiceId: string, amount: number, extra: Record<string, unknown> = {}) => ({
    kind: 'INVOICE',
    invoiceId,
    provider: 'BKASH',
    senderNumber: '01812345678',
    trxId: bkashTrx(),
    amount,
    paidAt: dhakaLocal(),
    ...extra,
  });
  const approve = (id: string, body: Record<string, unknown> = {}) =>
    request(app).post(`/api/v1/billing/platform-admin/manual-payments/${id}/approve`).set(sa()).send(body);
  const invoice = (id: string) => prisma.platformInvoice.findUniqueOrThrow({ where: { id } });

  beforeAll(async () => {
    global.fetch = (async () => {
      throw new Error('network is blocked in tests');
    }) as unknown as typeof fetch;
    fx = await createTestInstitution(`p1bm-a-${Date.now()}`);
    fx2 = await createTestInstitution(`p1bm-b-${Date.now()}`);
    for (const f of [fx, fx2]) {
      const r = await request(app)
        .put(`/api/v1/billing/platform-admin/profiles/${f.institutionId}`)
        .set(sa())
        .send({ pricingModel: 'FLAT', flatAmount: 3000, billingStartMonth: P0, firstMonthMode: 'FULL', dueDay: 28 });
      expect(r.status).toBe(200);
      await service.generateInvoice(f.institutionId, P0, { manual: true });
    }
    invA = (await prisma.platformInvoice.findFirstOrThrow({ where: { institutionId: fx.institutionId } })).id;
    invB = (await prisma.platformInvoice.findFirstOrThrow({ where: { institutionId: fx2.institutionId } })).id;
    packId = (await prisma.smsCreditPack.create({ data: { name: `P1b pack ${fx.slug}`, units: 1000, priceBdt: 500, isActive: true } })).id;
  }, 120000);

  afterAll(async () => {
    global.fetch = realFetch;
    // Let fire-and-forget notices of the last test land before cleaning up.
    await new Promise((r) => setTimeout(r, 1500));
    const ids = [fx, fx2].filter(Boolean).map((f) => f.institutionId);
    const userIds = [fx, fx2].filter(Boolean).flatMap((f) => Object.values(f.usersByRole).map((u) => u.userId));
    await prisma.notification.deleteMany({ where: { recipientUserId: { in: userIds } } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { OR: [{ institutionId: { in: ids } }, { userId: { in: userIds } }] } }).catch(() => undefined);
    await prisma.platformManualPaySettings.deleteMany({}).catch(() => undefined);
    for (const f of [fx, fx2]) if (f) await cleanupInstitution(f);
    await prisma.smsCreditPack.deleteMany({ where: { id: packId } }).catch(() => undefined);
    await disconnectFixtures();
  }, 120000);

  it('settings: only SUPER_ADMIN may edit; schools see nothing until it is on', async () => {
    const off = await request(app).get('/api/v1/billing/platform/manual-pay/options').set(admin());
    expect(off.status).toBe(200);
    expect(off.body.data.enabled).toBe(false);
    expect((await submit(invoiceBody(invA, 3000))).status).toBe(400);

    const body = { enabled: true, bkashNumber: '01711-000000', bkashType: 'MERCHANT', nagadNumber: '01911000000', nagadType: 'PERSONAL', instructionsEn: 'Use Payment', instructionsBn: 'পেমেন্ট দিন' };
    expect((await request(app).put('/api/v1/billing/platform-admin/manual-pay/settings').set(admin()).send(body)).status).toBe(403);
    const bad = await request(app).put('/api/v1/billing/platform-admin/manual-pay/settings').set(sa()).send({ enabled: true });
    expect(bad.status).toBe(422);
    const ok = await request(app).put('/api/v1/billing/platform-admin/manual-pay/settings').set(sa()).send(body);
    expect(ok.status).toBe(200);
    expect(ok.body.data.bkashNumber).toBe('01711000000');

    const on = await request(app).get('/api/v1/billing/platform/manual-pay/options').set(admin());
    expect(on.body.data.enabled).toBe(true);
    expect(on.body.data.providers.map((p: { provider: string }) => p.provider)).toEqual(['BKASH', 'NAGAD']);
    expect(on.body.data.providers[0]).toMatchObject({ number: '01711000000', type: 'MERCHANT' });
    expect(on.body.data.instructionsBn).toBe('পেমেন্ট দিন');
  });

  it('submit validation: TrxID format, provider, amount, time, sender', async () => {
    expect((await submit(invoiceBody(invA, 3000, { trxId: 'ABC' }))).status).toBe(422);
    // trx-receipt: an odd shape (e.g. no digit) is now a warning (tests/trx-receipt.test.ts); junk is still refused.
    expect((await submit(invoiceBody(invA, 3000, { trxId: 'ABC#DEF$12' }))).status).toBe(400);
    expect((await submit(invoiceBody(invA, 3000, { provider: 'NAGAD', trxId: '123' }))).status).toBe(422);
    expect((await submit(invoiceBody(invA, 3000, { provider: 'ROCKET', trxId: '1234567890' }))).status).toBe(400); // no Rocket number set
    expect((await submit(invoiceBody(invA, 3000.5))).status).toBe(400); // above the due
    expect((await submit(invoiceBody(invA, 3000, { paidAt: dhakaLocal(-120) }))).status).toBe(400); // future
    expect((await submit(invoiceBody(invA, 3000, { senderNumber: '12345' }))).status).toBe(422);
    expect((await submit(invoiceBody(invA, 3000, { screenshotUrl: 'javascript:alert(1)' }))).status).toBe(422);
    expect((await submit({ ...invoiceBody(invA, 3000), invoiceId: undefined })).status).toBe(422);
    expect(await prisma.manualPaymentSubmission.count({ where: { institutionId: fx.institutionId } })).toBe(0);
  });

  it('tenant isolation: a school cannot pay or see another school’s bill', async () => {
    expect((await submit(invoiceBody(invB, 3000))).status).toBe(404);
    const okB = await submit(invoiceBody(invB, 1000), fx2);
    expect(okB.status).toBe(201);
    const listA = await request(app).get('/api/v1/billing/platform/manual-payments').set(admin());
    expect(listA.body.data.map((s: { id: string }) => s.id)).not.toContain(okB.body.data.id);
    // Only SUPER_ADMIN reviews.
    expect((await request(app).post(`/api/v1/billing/platform-admin/manual-payments/${okB.body.data.id}/approve`).set(admin(fx2)).send({})).status).toBe(403);
    expect((await request(app).get('/api/v1/billing/platform-admin/manual-payments').set(admin(fx2))).status).toBe(403);
  });

  it('duplicate TrxID is rejected platform-wide (same provider)', async () => {
    const trx = bkashTrx();
    const first = await submit(invoiceBody(invA, 500, { trxId: trx.toLowerCase() }));
    expect(first.status).toBe(201);
    expect(first.body.data.trxId).toBe(trx);
    expect(first.body.data.status).toBe('PENDING');
    const again = await submit(invoiceBody(invB, 500, { trxId: trx }), fx2);
    expect(again.status).toBe(409);
    // Super-admins were told (in-app), and the submission is audit-logged.
    await new Promise((r) => setTimeout(r, 300));
    const notice = await prisma.notification.findFirst({ where: { recipientUserId: fx.usersByRole[UserRole.SUPER_ADMIN].userId, type: 'PLATFORM_MANUAL_PAY_SUBMITTED' } });
    expect(notice).not.toBeNull();
    expect(await prisma.auditLog.count({ where: { action: 'PLATFORM_MANUAL_PAY_SUBMIT', resourceId: first.body.data.id } })).toBe(1);
  });

  it('approve credits the invoice once even when approved twice concurrently (partial)', async () => {
    const pending = await request(app).get('/api/v1/billing/platform-admin/manual-payments?status=PENDING').set(sa());
    expect(pending.status).toBe(200);
    const row = pending.body.data.rows.find((r: { invoiceId: string }) => r.invoiceId === invA);
    expect(row).toMatchObject({ amount: 500, partial: true, currentDue: 3000, institutionName: expect.any(String) });
    expect((await request(app).get('/api/v1/billing/platform-admin/manual-payments/pending-count').set(sa())).body.data.count).toBeGreaterThanOrEqual(2);

    // Crediting more than was sent is refused.
    expect((await approve(row.id, { creditAmount: 600 })).status).toBe(400);

    const [a, b] = await Promise.all([approve(row.id), approve(row.id)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect([a.body.data.alreadyProcessed, b.body.data.alreadyProcessed].sort()).toEqual([false, true]);
    const inv = await invoice(invA);
    expect(Number(inv.paidAmount)).toBe(500);
    expect(inv.status).toBe('PARTIAL');
    const sub = await prisma.manualPaymentSubmission.findUniqueOrThrow({ where: { id: row.id } });
    expect(sub.status).toBe('APPROVED');
    const payment = await prisma.platformPayment.findUniqueOrThrow({ where: { id: sub.platformPaymentId! } });
    expect(payment).toMatchObject({ method: 'BKASH_PERSONAL', status: 'SUCCESS', reference: sub.trxId, gatewayValId: `P1B:BKASH:${sub.trxId}` });
    expect(payment.receiptNumber).toMatch(/^PNR-/);
    expect(await prisma.platformPayment.count({ where: { institutionId: fx.institutionId } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: 'PLATFORM_MANUAL_PAY_APPROVE', resourceId: row.id } })).toBe(1);
    // A third approve is still a no-op.
    expect((await approve(row.id)).body.data.alreadyProcessed).toBe(true);
    // The approved TrxID can never be submitted again.
    expect((await submit(invoiceBody(invA, 100, { trxId: sub.trxId }))).status).toBe(409);
  });

  it('a credit never exceeds the due: approval capped by creditAmount', async () => {
    const s1 = await submit(invoiceBody(invA, 2500));
    expect(s1.status).toBe(201);
    // Nothing more is open while 2500 waits (500 paid + 2500 pending = 3000).
    expect((await submit(invoiceBody(invA, 1))).status).toBe(400);
    // Meanwhile the owner records 1000 by hand, so the due is now 1500.
    expect(
      (await request(app).post(`/api/v1/billing/platform-admin/invoices/${invA}/payments`).set(sa()).send({ method: 'CASH', amount: 1000, notify: false })).status,
    ).toBe(201);
    const over = await approve(s1.body.data.id);
    expect(over.status).toBe(400);
    expect(over.body.message).toMatch(/exceeds the due/);
    expect((await prisma.manualPaymentSubmission.findUniqueOrThrow({ where: { id: s1.body.data.id } })).status).toBe('PENDING'); // rolled back
    const capped = await approve(s1.body.data.id, { creditAmount: 1500, note: 'School sent 1000 too much; refund by hand' });
    expect(capped.status).toBe(200);
    const inv = await invoice(invA);
    expect(Number(inv.paidAmount)).toBe(3000);
    expect(inv.status).toBe('PAID');
  });

  it('reject: reason, school notified, TrxID free again; approve after reject is refused', async () => {
    const s = await submit(invoiceBody(invB, 1000, { provider: 'NAGAD', trxId: '71FTXH2K' }), fx2);
    expect(s.status).toBe(201);
    expect((await request(app).post(`/api/v1/billing/platform-admin/manual-payments/${s.body.data.id}/reject`).set(sa()).send({ reason: 'x' })).status).toBe(422);
    const r = await request(app).post(`/api/v1/billing/platform-admin/manual-payments/${s.body.data.id}/reject`).set(sa()).send({ reason: 'TrxID not found in our Nagad statement' });
    expect(r.status).toBe(200);
    expect((await approve(s.body.data.id)).status).toBe(409);
    const mine = await request(app).get('/api/v1/billing/platform/manual-payments').set(admin(fx2));
    expect(mine.body.data.find((x: { id: string }) => x.id === s.body.data.id)).toMatchObject({ status: 'REJECTED', rejectReason: 'TrxID not found in our Nagad statement' });
    await new Promise((res) => setTimeout(res, 300));
    expect(await prisma.notification.count({ where: { institutionId: fx2.institutionId, recipientUserId: fx2.usersByRole[UserRole.ADMIN].userId, type: 'PLATFORM_MANUAL_PAY_REJECTED' } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: 'PLATFORM_MANUAL_PAY_REJECT', resourceId: s.body.data.id } })).toBe(1);
    // Corrected resubmission with the same TrxID is accepted.
    expect((await submit(invoiceBody(invB, 1000, { provider: 'NAGAD', trxId: '71ftxh2k' }), fx2)).status).toBe(201);
    expect(Number((await invoice(invB)).paidAmount)).toBe(0);
  });

  it('SMS pack: exact price; approve credits the wallet once (concurrently)', async () => {
    const wrong = await submit({ kind: 'SMS_PACK', packId, provider: 'BKASH', senderNumber: '01812345678', trxId: bkashTrx(), amount: 499, paidAt: dhakaLocal() });
    expect(wrong.status).toBe(400);
    const s = await submit({ kind: 'SMS_PACK', packId, provider: 'BKASH', senderNumber: '01812345678', trxId: bkashTrx(), amount: 500, paidAt: dhakaLocal() });
    expect(s.status).toBe(201);
    expect(s.body.data).toMatchObject({ kind: 'SMS_PACK', packUnits: 1000 });
    const before = (await prisma.smsWallet.findUnique({ where: { institutionId: fx.institutionId } }))?.balance ?? 0;
    expect((await approve(s.body.data.id, { creditAmount: 100 })).status).toBe(400);
    const [a, b] = await Promise.all([approve(s.body.data.id), approve(s.body.data.id)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const wallet = await prisma.smsWallet.findUniqueOrThrow({ where: { institutionId: fx.institutionId } });
    expect(wallet.balance).toBe(before + 1000);
    const purchases = await prisma.smsCreditPurchase.findMany({ where: { institutionId: fx.institutionId } });
    expect(purchases).toHaveLength(1);
    expect(purchases[0]).toMatchObject({ method: 'MANUAL', status: 'SUCCESS', units: 1000 });
    expect(purchases[0].receiptNumber).toBeTruthy();
  });

  it('a DISABLED (or RESTRICTED) school can still submit', async () => {
    const r = await request(app)
      .put(`/api/v1/billing/platform-admin/profiles/${fx2.institutionId}/override`)
      .set(sa())
      .send({ level: 'DISABLED', reason: 'Unpaid for months' });
    expect(r.status).toBe(200);
    invalidatePlatformAccess(fx2.institutionId);
    // Ordinary features are blocked…
    expect((await request(app).post('/api/v1/notifications/read-all').set(admin(fx2))).status).toBe(402);
    // …but billing, including manual submissions, still works.
    expect((await request(app).get('/api/v1/billing/platform/manual-pay/options').set(admin(fx2))).status).toBe(200);
    const s = await submit(invoiceBody(invB, 500), fx2);
    expect(s.status).toBe(201);
    await request(app).put(`/api/v1/billing/platform-admin/profiles/${fx2.institutionId}/override`).set(sa()).send({ level: 'RESTRICTED', reason: 'Still unpaid' });
    invalidatePlatformAccess(fx2.institutionId);
    expect((await submit(invoiceBody(invB, 200), fx2)).status).toBe(201);
  });
});
