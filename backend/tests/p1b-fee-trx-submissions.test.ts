// P1b parent → school bKash/Nagad TrxID submissions for student fee invoices.
// Integration tests on the real test database; notifications are mocked and
// global fetch is blocked so nothing leaves the machine.
import request from 'supertest';
import { UserRole } from '@prisma/client';

jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import app from '../src/app';
import { normalizeBdMobile } from '../src/modules/fees/manual/manualFee.service';
import { prisma } from './helpers/fixtures';
import { p2Setup, p2Cleanup, makeInvoice, makeStudent, type P2Fixture } from './helpers/p2-fees-fixtures';

jest.setTimeout(180000);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const realFetch = global.fetch;
let seq = 0;
// Always has digits (a base-36 timestamp can have none, which the server rightly refuses).
const bkashTrx = () => `B${String(Date.now() % 1e8).padStart(8, "0")}${++seq % 10}`;
const hourAgo = () => new Date(Date.now() - 3600_000).toISOString();

describe('P1b fee TrxID — pure helpers', () => {
  it('normalises Bangladeshi mobile numbers', () => {
    expect(normalizeBdMobile('+8801812345678')).toBe('01812345678');
    expect(normalizeBdMobile('8801812345678')).toBe('01812345678');
    expect(normalizeBdMobile('01812-345678')).toBe('01812345678');
  });
});

describe('P1b fee TrxID — integration', () => {
  let p: P2Fixture;
  let other: P2Fixture;
  const tok = (role: UserRole, f: P2Fixture = p) => auth(f.fx.usersByRole[role].token);
  const base = '/api/v1/fees/manual';
  const submit = (body: Record<string, unknown>, role: UserRole = UserRole.GUARDIAN) =>
    request(app).post(`${base}/submissions`).set(tok(role)).send(body);
  const body = (invoiceId: string, amount: number, extra: Record<string, unknown> = {}) => ({
    invoiceId,
    provider: 'BKASH',
    senderNumber: '01812345678',
    trxId: bkashTrx(),
    amount,
    paidAt: hourAgo(),
    ...extra,
  });
  const approve = (id: string, role: UserRole = UserRole.ACCOUNTANT, f: P2Fixture = p) =>
    request(app).post(`${base}/submissions/${id}/approve`).set(tok(role, f)).send({});

  beforeAll(async () => {
    global.fetch = (async () => {
      throw new Error('network is blocked in tests');
    }) as unknown as typeof fetch;
    p = await p2Setup(`p1bfee-${Date.now()}`);
    other = await p2Setup(`p1bfee-o-${Date.now()}`);
  });

  afterAll(async () => {
    global.fetch = realFetch;
    for (const f of [p, other]) {
      if (!f) continue;
      await prisma.studentFeeSubmission.deleteMany({ where: { institutionId: f.fx.institutionId } });
      await prisma.payment.deleteMany({ where: { invoice: { institutionId: f.fx.institutionId } } });
      await p2Cleanup(f);
    }
    await prisma.$disconnect();
  });

  it('refuses submissions until the school switches it on with a number', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 1000);
    expect((await submit(body(inv.id, 1000))).status).toBe(400);

    const noNumber = await request(app).put(`${base}/settings`).set(tok(UserRole.ADMIN)).send({ enabled: true });
    expect(noNumber.status).toBe(400);

    const guardianTries = await request(app).put(`${base}/settings`).set(tok(UserRole.GUARDIAN)).send({ enabled: true, bkashNumber: '01711111111' });
    expect(guardianTries.status).toBe(403);

    const ok = await request(app).put(`${base}/settings`).set(tok(UserRole.ADMIN)).send({ enabled: true, bkashNumber: '+8801711111111' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.bkashNumber).toBe('01711111111');

    const read = await request(app).get(`${base}/settings`).set(tok(UserRole.GUARDIAN));
    expect(read.body.data).toMatchObject({ enabled: true, bkashNumber: '01711111111', nagadNumber: null });

    // Nagad has no number yet.
    expect((await submit(body(inv.id, 1000, { provider: 'NAGAD', trxId: '71FTXH2K' }))).status).toBe(400);
  });

  it('a guardian submits for their own child and sees it in their list', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 1500);
    const res = await submit(body(inv.id, 1500, { senderNumber: '+8801812345678' }));
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('PENDING');
    const row = await prisma.studentFeeSubmission.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row.senderNumber).toBe('01812345678');
    expect(row.studentId).toBe(p.fx.studentId);

    const mine = await request(app).get(`${base}/submissions/mine`).set(tok(UserRole.GUARDIAN));
    expect(mine.status).toBe(200);
    expect(mine.body.data.map((s: { id: string }) => s.id)).toContain(res.body.data.id);
  });

  it("blocks another family's invoice, bad TrxIDs, overpaying and duplicates", async () => {
    const stranger = await makeStudent(p);
    const strangerInv = await makeInvoice(p, stranger.id, 800);
    expect((await submit(body(strangerInv.id, 800))).status).toBe(404);

    const inv = await makeInvoice(p, p.fx.studentId, 1000);
    // trx-receipt: an odd shape (no digit) is accepted with a warning for staff; junk is still 422.
    const odd = await submit(body(inv.id, 1000, { trxId: 'ABCDEFGHIJ' }));
    expect(odd.status).toBe(201);
    expect(odd.body.data.formatWarning).toBe(true);
    expect((await submit(body(inv.id, 1000, { trxId: '123' }))).status).toBe(422);
    expect((await submit(body(inv.id, 1000, { paidAt: new Date(Date.now() + 86_400_000).toISOString() }))).status).toBe(422);
    expect((await submit(body(inv.id, 1000.5))).status).toBe(400);

    const trx = bkashTrx();
    expect((await submit(body(inv.id, 400, { trxId: trx }))).status).toBe(201);
    expect((await submit(body(inv.id, 400, { trxId: trx.toLowerCase() }))).status).toBe(409);
  });

  it('only staff can list or review', async () => {
    expect((await request(app).get(`${base}/submissions`).set(tok(UserRole.GUARDIAN))).status).toBe(403);
    const inv = await makeInvoice(p, p.fx.studentId, 600);
    const s = await submit(body(inv.id, 600));
    expect((await approve(s.body.data.id, UserRole.GUARDIAN)).status).toBe(403);
    const list = await request(app).get(`${base}/submissions`).set(tok(UserRole.ACCOUNTANT));
    expect(list.status).toBe(200);
    expect(list.body.data.pending).toBeGreaterThan(0);
  });

  it('approving creates one payment, credits the invoice and cannot be repeated', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 2000);
    const s = await submit(body(inv.id, 1200));
    const r = await approve(s.body.data.id);
    expect(r.status).toBe(200);
    expect(r.body.data.receiptNo).toBeTruthy();

    const fresh = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(Number(fresh.paidAmount)).toBe(1200);
    expect(Number(fresh.dueAmount)).toBe(800);
    expect(fresh.status).toBe('PARTIAL');

    const payments = await prisma.payment.findMany({ where: { invoiceId: inv.id } });
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ method: 'BKASH', status: 'COMPLETED' });
    const row = await prisma.studentFeeSubmission.findUniqueOrThrow({ where: { id: s.body.data.id } });
    expect(row).toMatchObject({ status: 'APPROVED', paymentId: payments[0].id });
    expect(payments[0].transactionRef).toBe(row.trxId);

    expect((await approve(s.body.data.id)).status).toBe(400);
  });

  it('two reviewers approving at the same moment create only one payment', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 900);
    const s = await submit(body(inv.id, 900));
    const [a, b] = await Promise.all([approve(s.body.data.id, UserRole.ACCOUNTANT), approve(s.body.data.id, UserRole.ADMIN)]);
    // The loser either sees it already approved (400) or loses the claim (409).
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(200);
    expect([400, 409]).toContain(statuses[1]);
    expect(await prisma.payment.count({ where: { invoiceId: inv.id } })).toBe(1);
    const fresh = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(fresh.status).toBe('PAID');
  });

  it('credits at most the due when a cash payment landed first', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 1000);
    const s = await submit(body(inv.id, 1000));
    const cash = await request(app)
      .post(`/api/v1/fees/invoices/${inv.id}/payments/offline`)
      .set(tok(UserRole.ACCOUNTANT))
      .send({ amount: 700, method: 'CASH' });
    expect(cash.status).toBeLessThan(300);
    const r = await approve(s.body.data.id);
    expect(r.status).toBe(200);
    expect(r.body.data.excess).toBe(700);
    const fresh = await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } });
    expect(Number(fresh.paidAmount)).toBe(1000);
    expect(fresh.status).toBe('PAID');
  });

  it('rejecting shows the reason and frees the TrxID for a corrected submission', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 500);
    const trx = bkashTrx();
    const s = await submit(body(inv.id, 500, { trxId: trx }));
    expect((await request(app).post(`${base}/submissions/${s.body.data.id}/reject`).set(tok(UserRole.ACCOUNTANT)).send({ reason: 'x' })).status).toBe(422);
    const rej = await request(app).post(`${base}/submissions/${s.body.data.id}/reject`).set(tok(UserRole.ACCOUNTANT)).send({ reason: 'TrxID not in our statement' });
    expect(rej.status).toBe(200);
    expect((await approve(s.body.data.id)).status).toBe(400);

    const mine = await request(app).get(`${base}/submissions/mine`).set(tok(UserRole.GUARDIAN));
    const row = mine.body.data.find((x: { id: string }) => x.id === s.body.data.id);
    expect(row).toMatchObject({ status: 'REJECTED', rejectReason: 'TrxID not in our statement' });

    expect((await submit(body(inv.id, 500, { trxId: trx }))).status).toBe(201);
  });

  it('another school cannot see or review these submissions', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 300);
    const s = await submit(body(inv.id, 300));
    expect((await approve(s.body.data.id, UserRole.ADMIN, other)).status).toBe(404);
    const list = await request(app).get(`${base}/submissions?status=ALL`).set(tok(UserRole.ADMIN, other));
    expect(list.body.data.rows.find((x: { id: string }) => x.id === s.body.data.id)).toBeUndefined();
    // A guardian of another school cannot pay into this school's invoice.
    expect((await submit(body(inv.id, 300), UserRole.GUARDIAN).set(tok(UserRole.GUARDIAN, other))).status).toBeGreaterThanOrEqual(400);
  });
});
