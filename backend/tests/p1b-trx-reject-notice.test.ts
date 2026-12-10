// Track H: when staff reject a parent's bKash/Nagad TrxID submission, the
// family gets an in-app notice with the reason (email/SMS are queued through
// the existing notification queue, mocked here so nothing is sent).
import request from 'supertest';
import { UserRole } from '@prisma/client';

const enqueueNotification = jest.fn().mockResolvedValue(undefined);
jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: (...args: unknown[]) => enqueueNotification(...args),
}));

import app from '../src/app';
import { prisma } from './helpers/fixtures';
import { p2Setup, p2Cleanup, makeInvoice, makeStudent, type P2Fixture } from './helpers/p2-fees-fixtures';

jest.setTimeout(180000);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const realFetch = global.fetch;
let seq = 0;
const bkashTrx = () => `R${Date.now().toString(36).toUpperCase()}${(++seq).toString(36).toUpperCase()}`.padEnd(10, '3').slice(0, 10);
const hourAgo = () => new Date(Date.now() - 3600_000).toISOString();
const base = '/api/v1/fees/manual';

describe('Track H — TrxID rejection notice', () => {
  let p: P2Fixture;
  let other: P2Fixture;
  let secondGuardianUserId: string;
  let strangerStudentId: string;
  const tok = (role: UserRole, f: P2Fixture = p) => auth(f.fx.usersByRole[role].token);

  const submit = async (invoiceId: string, amount: number, f: P2Fixture = p) => {
    const res = await request(app)
      .post(`${base}/submissions`)
      .set(tok(UserRole.GUARDIAN, f))
      .send({ invoiceId, provider: 'BKASH', senderNumber: '01812345678', trxId: bkashTrx(), amount, paidAt: hourAgo() });
    expect(res.status).toBe(201);
    return res.body.data.id as string;
  };
  const reject = (id: string, body: Record<string, unknown>, f: P2Fixture = p) =>
    request(app).post(`${base}/submissions/${id}/reject`).set(tok(UserRole.ACCOUNTANT, f)).send(body);
  const noticesFor = (userId: string, institutionId = p.fx.institutionId) =>
    prisma.notification.findMany({ where: { recipientUserId: userId, institutionId, type: 'FEE_TRX_REJECTED' } });

  beforeAll(async () => {
    global.fetch = (async () => {
      throw new Error('network is blocked in tests');
    }) as unknown as typeof fetch;
    p = await p2Setup(`trxrej-${Date.now()}`);
    other = await p2Setup(`trxrej-o-${Date.now()}`);
    for (const f of [p, other]) {
      await request(app).put(`${base}/settings`).set(tok(UserRole.ADMIN, f)).send({ enabled: true, bkashNumber: '01711111111' }).expect(200);
    }
    // A second family in the same school: another student with their own guardian login.
    const stranger = await makeStudent(p);
    strangerStudentId = stranger.id;
    const user = await prisma.user.create({
      data: { institutionId: p.fx.institutionId, email: `g2.${p.fx.slug}@test.local`, passwordHash: 'x', role: UserRole.GUARDIAN, firstName: 'Other', lastName: 'Parent' },
    });
    secondGuardianUserId = user.id;
    const g = await prisma.guardian.create({
      data: { institutionId: p.fx.institutionId, userId: user.id, relationship: 'MOTHER', firstName: 'Other', lastName: 'Parent', phone: '01900000000' },
    });
    await prisma.guardianStudent.create({ data: { guardianId: g.id, studentId: stranger.id, isPrimary: true } });
  });

  afterAll(async () => {
    global.fetch = realFetch;
    for (const f of [p, other]) {
      if (!f) continue;
      await prisma.studentFeeSubmission.deleteMany({ where: { institutionId: f.fx.institutionId } });
      await prisma.payment.deleteMany({ where: { invoice: { institutionId: f.fx.institutionId } } });
      await prisma.feeManualPaySettings.deleteMany({ where: { institutionId: f.fx.institutionId } });
      await prisma.guardianStudent.deleteMany({ where: { studentId: strangerStudentId } });
      await p2Cleanup(f);
    }
    await prisma.$disconnect();
  });

  it('a reason is required to reject (missing, blank or too short)', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 400);
    const id = await submit(inv.id, 400);
    expect((await reject(id, {})).status).toBe(422);
    expect((await reject(id, { reason: '     ' })).status).toBe(422);
    expect((await reject(id, { reason: 'no' })).status).toBe(422);
    const row = await prisma.studentFeeSubmission.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe('PENDING');
    expect(await noticesFor(p.fx.usersByRole[UserRole.GUARDIAN].userId)).toHaveLength(0);
  });

  it("notifies the child's guardian with the reason, and nobody else", async () => {
    enqueueNotification.mockClear();
    const inv = await makeInvoice(p, p.fx.studentId, 700);
    const id = await submit(inv.id, 700);
    const res = await reject(id, { reason: 'TrxID not found in our bKash statement' });
    expect(res.status).toBe(200);

    const guardianUserId = p.fx.usersByRole[UserRole.GUARDIAN].userId;
    const mine = (await noticesFor(guardianUserId)).filter((n) => (n.data as { submissionId?: string } | null)?.submissionId === id);
    expect(mine).toHaveLength(1);
    expect(mine[0].body).toContain('TrxID not found in our bKash statement');
    expect(mine[0].body).toContain(inv.invoiceNo);
    expect(mine[0].title).toMatch(/bKash payment not accepted/);
    expect(mine[0].data).toMatchObject({ link: '/fees', submissionId: id });

    // Not the other family in the same school, not the student (who has a
    // guardian), not staff.
    expect(await noticesFor(secondGuardianUserId)).toHaveLength(0);
    expect(await noticesFor(p.fx.studentUserId)).toHaveLength(0);
    expect(await noticesFor(p.fx.usersByRole[UserRole.ACCOUNTANT].userId)).toHaveLength(0);

    // Email and SMS are queued through the existing outbox for the same guardian only.
    const queued = enqueueNotification.mock.calls.map((c) => c[0] as { type: string; channel: string; recipientUserId: string; institutionId: string });
    const forThis = queued.filter((q) => q.type === 'FEE_TRX_REJECTED');
    expect(forThis.map((q) => q.channel).sort()).toEqual(['EMAIL', 'SMS']);
    expect(new Set(forThis.map((q) => q.recipientUserId))).toEqual(new Set([guardianUserId]));
    expect(forThis.every((q) => q.institutionId === p.fx.institutionId)).toBe(true);

    // The reason is also on their own submissions list in the parent portal.
    const list = await request(app).get(`${base}/submissions/mine`).set(tok(UserRole.GUARDIAN));
    expect(list.body.data.find((s: { id: string }) => s.id === id)).toMatchObject({ status: 'REJECTED', rejectReason: 'TrxID not found in our bKash statement' });
    // And in their notification bell.
    const bell = await request(app).get('/api/v1/notifications').set(tok(UserRole.GUARDIAN));
    expect(bell.status).toBe(200);
    expect(JSON.stringify(bell.body)).toContain('TrxID not found in our bKash statement');
  });

  it("the other family's guardian gets only their own notice", async () => {
    // Staff record a submission for the other family's invoice directly (as if the parent had sent it).
    const inv = await makeInvoice(p, strangerStudentId, 300);
    const sub = await prisma.studentFeeSubmission.create({
      data: {
        institutionId: p.fx.institutionId,
        invoiceId: inv.id,
        studentId: strangerStudentId,
        provider: 'NAGAD',
        senderNumber: '01900000000',
        trxId: 'N7K2P9Q4',
        trxKey: 'N7K2P9Q4',
        amount: 300,
        paidAt: new Date(Date.now() - 3600_000),
        submittedById: secondGuardianUserId,
      },
    });
    const before = (await noticesFor(p.fx.usersByRole[UserRole.GUARDIAN].userId)).length;
    expect((await reject(sub.id, { reason: 'Amount does not match the statement' })).status).toBe(200);
    const theirs = await noticesFor(secondGuardianUserId);
    expect(theirs).toHaveLength(1);
    expect(theirs[0].body).toContain('Amount does not match the statement');
    expect(theirs[0].title).toMatch(/Nagad/);
    expect((await noticesFor(p.fx.usersByRole[UserRole.GUARDIAN].userId)).length).toBe(before);
  });

  it('no cross-tenant leak: another school cannot reject, and no notice is created', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 250);
    const id = await submit(inv.id, 250);
    const before = (await noticesFor(p.fx.usersByRole[UserRole.GUARDIAN].userId)).length;
    const res = await reject(id, { reason: 'Trying from another school' }, other);
    expect(res.status).toBe(404);
    expect((await prisma.studentFeeSubmission.findUniqueOrThrow({ where: { id } })).status).toBe('PENDING');
    expect((await noticesFor(p.fx.usersByRole[UserRole.GUARDIAN].userId)).length).toBe(before);
    // The other school's guardian never receives this school's notices.
    expect(await prisma.notification.count({ where: { recipientUserId: other.fx.usersByRole[UserRole.GUARDIAN].userId, type: 'FEE_TRX_REJECTED' } })).toBe(0);
    // Notices for school p are stored under school p only.
    expect(await prisma.notification.count({ where: { institutionId: other.fx.institutionId, type: 'FEE_TRX_REJECTED' } })).toBe(0);
  });

  it('rejecting twice does not send a second notice', async () => {
    const inv = await makeInvoice(p, p.fx.studentId, 150);
    const id = await submit(inv.id, 150);
    expect((await reject(id, { reason: 'Wrong TrxID entered' })).status).toBe(200);
    expect((await reject(id, { reason: 'Wrong TrxID entered again' })).status).toBe(400);
    const mine = (await noticesFor(p.fx.usersByRole[UserRole.GUARDIAN].userId)).filter((n) => (n.data as { submissionId?: string } | null)?.submissionId === id);
    expect(mine).toHaveLength(1);
  });
});
