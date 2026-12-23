import request from 'supertest';
import app from '../src/app';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Tutor sessions and payouts — API + DB on a real Postgres copy (own database).
//   set SKIP_DOTENV=true& set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test_tutor_payouts
//   node ../node_modules/jest/bin/jest.js --runInBand tests/tutor-payouts.test.ts
// Money paths: session approval, generate (idempotent, never touches an
// approved payout), adjustments, approve → pay, double-pay protection, one
// ledger entry only when the school has a ledger, tutors see only their own,
// another school sees nothing.
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];
const BASE = '/api/v1/coaching/tutor-payouts';

describe('tutor sessions and payouts', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let subId: string; // substitute tutor (TEACHER) in school a
  let subToken: string;
  let bS: string; // PER_SESSION 500
  let bH: string; // PER_HOUR 300
  let bF: string; // FIXED 5000
  let bOther: string; // batch of school b
  let s1: string; // teacher's first session
  let sRejected: string;
  let teacherPayout: string;
  let subPayout: string;

  const auth = (f: InstitutionFixture, role: Role = 'ADMIN') => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const api = {
    get: (f: InstitutionFixture, path: string, role: Role = 'ADMIN') => request(app).get(`${BASE}${path}`).set(auth(f, role)),
    post: (f: InstitutionFixture, path: string, body: object = {}, role: Role = 'ADMIN') => request(app).post(`${BASE}${path}`).set(auth(f, role)).send(body),
    patch: (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).patch(`${BASE}${path}`).set(auth(f, role)).send(body),
    del: (f: InstitutionFixture, path: string, role: Role = 'ADMIN') => request(app).delete(`${BASE}${path}`).set(auth(f, role)),
  };
  const asSub = {
    get: (path: string) => request(app).get(`${BASE}${path}`).set({ Authorization: `Bearer ${subToken}` }),
  };
  const setModules = async (f: InstitutionFixture, modules: Record<string, boolean>) => {
    const res = await request(app).put('/api/v1/institution/modules').set(auth(f)).send({ modules });
    expect(res.status).toBe(200);
  };

  beforeAll(async () => {
    a = await createTestInstitution('tpay-a');
    b = await createTestInstitution('tpay-b');
    const sub = await prisma.user.create({
      data: { institutionId: a.institutionId, email: `sub.${a.slug}@test.local`, passwordHash: 'x', role: 'TEACHER', firstName: 'Sub', lastName: 'Tutor' },
    });
    subId = sub.id;
    const jwt = await import('jsonwebtoken');
    const { env } = await import('../src/config/env');
    subToken = jwt.sign({ sub: sub.id, institutionId: a.institutionId, role: 'TEACHER', email: sub.email }, env.JWT_ACCESS_SECRET, { expiresIn: '1h' });

    const mk = (f: InstitutionFixture, name: string, tutorPayType: string, tutorPayRate: number) =>
      prisma.coachingBatch.create({ data: { institutionId: f.institutionId, name, course: 'Physics', teacherId: f.usersByRole.TEACHER.userId, tutorPayType, tutorPayRate } });
    bS = (await mk(a, 'S', 'PER_SESSION', 500)).id;
    bH = (await mk(a, 'H', 'PER_HOUR', 300)).id;
    bF = (await mk(a, 'F', 'FIXED', 5000)).id;
    bOther = (await mk(b, 'Other', 'PER_SESSION', 999)).id;
  }, 120_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      const where = { institutionId: f.institutionId };
      await prisma.tutorPayout.deleteMany({ where }).catch(() => undefined);
      await prisma.tutorSession.deleteMany({ where }).catch(() => undefined);
      await prisma.ledgerEntry.deleteMany({ where }).catch(() => undefined);
      await prisma.ledgerCategory.deleteMany({ where }).catch(() => undefined);
      await prisma.ledgerSettings.deleteMany({ where }).catch(() => undefined);
      await prisma.ledgerAccount.deleteMany({ where }).catch(() => undefined);
      await prisma.coachingBatch.deleteMany({ where }).catch(() => undefined);
    }
    await cleanupInstitution(a);
    await cleanupInstitution(b);
    await disconnectFixtures();
  });

  it('is off by default (403 MODULE_DISABLED), even with coaching on', async () => {
    await setModules(a, { coaching: true });
    const res = await api.get(a, '/sessions');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('MODULE_DISABLED');
    await setModules(a, { tutor_payouts: true });
    await setModules(b, { coaching: true, tutor_payouts: true });
    expect((await api.get(a, '/sessions')).status).toBe(200);
  });

  it('a tutor records their own session; times are checked', async () => {
    const r = await api.post(a, '/sessions', { batchId: bS, date: '2027-01-10', startTime: '16:00', endTime: '17:30', topic: 'Vectors' }, 'TEACHER');
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ status: 'SUBMITTED', minutes: 90, tutorUserId: a.usersByRole.TEACHER.userId, date: '2027-01-10' });
    s1 = r.body.data.id;

    const backwards = await api.post(a, '/sessions', { batchId: bS, date: '2027-01-11', startTime: '17:00', endTime: '16:00' }, 'TEACHER');
    expect(backwards.status).toBe(422);
    const overlap = await api.post(a, '/sessions', { batchId: bH, date: '2027-01-10', startTime: '17:00', endTime: '18:00' }, 'TEACHER');
    expect(overlap.status).toBe(409);
    const forOther = await api.post(a, '/sessions', { batchId: bS, date: '2027-01-12', startTime: '16:00', endTime: '17:00', tutorUserId: subId }, 'TEACHER');
    expect(forOther.status).toBe(403);
    const foreignBatch = await api.post(a, '/sessions', { batchId: bOther, date: '2027-01-12', startTime: '16:00', endTime: '17:00' }, 'TEACHER');
    expect(foreignBatch.status).toBe(404);
    const noRights = await api.post(a, '/sessions', { batchId: bS, date: '2027-01-12', startTime: '16:00', endTime: '17:00' }, 'LIBRARIAN');
    expect(noRights.status).toBe(403);
  });

  it('only staff approve or reject; a tutor cannot approve their own session', async () => {
    expect((await api.post(a, `/sessions/${s1}/approve`, {}, 'TEACHER')).status).toBe(403);
    const ok = await api.post(a, `/sessions/${s1}/approve`, {}, 'ACCOUNTANT');
    expect(ok.status).toBe(200);
    expect(ok.body.data.status).toBe('APPROVED');

    const hour = await api.post(a, '/sessions', { batchId: bH, date: '2027-01-15', startTime: '10:00', endTime: '11:00' }, 'TEACHER');
    expect(hour.status).toBe(201);
    expect((await api.post(a, `/sessions/${hour.body.data.id}/approve`, {}, 'MANAGEMENT')).status).toBe(200);

    const rej = await api.post(a, '/sessions', { batchId: bS, date: '2027-01-16', startTime: '10:00', endTime: '11:00' }, 'TEACHER');
    sRejected = rej.body.data.id;
    const r = await api.post(a, `/sessions/${sRejected}/reject`, { reason: 'Class was cancelled' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'REJECTED', rejectReason: 'Class was cancelled' });
    // Pending sessions don't count either.
    const pending = await api.post(a, '/sessions', { batchId: bS, date: '2027-01-17', startTime: '10:00', endTime: '11:00' }, 'TEACHER');
    expect(pending.status).toBe(201);
    // A tutor may edit/delete their own SUBMITTED session, never an approved one.
    expect((await api.patch(a, `/sessions/${s1}`, { topic: 'x' }, 'TEACHER')).status).toBe(422);
    expect((await api.patch(a, `/sessions/${pending.body.data.id}`, { topic: 'Forces' }, 'TEACHER')).status).toBe(200);
  });

  it('staff record sessions for any tutor of the school (approved at once); a substitute is paid for their session', async () => {
    const sub = await api.post(a, '/sessions', { batchId: bS, date: '2027-01-20', startTime: '16:00', endTime: '17:00', tutorUserId: subId });
    expect(sub.status).toBe(201);
    expect(sub.body.data).toMatchObject({ status: 'APPROVED', tutorUserId: subId });
    // Last day of the month counts; the first of the next month does not.
    expect((await api.post(a, '/sessions', { batchId: bS, date: '2027-01-31', startTime: '16:00', endTime: '17:00' })).status).toBe(201);
    expect((await api.post(a, '/sessions', { batchId: bS, date: '2027-02-01', startTime: '16:00', endTime: '17:00' })).status).toBe(201);
    const foreignTutor = await api.post(a, '/sessions', { batchId: bS, date: '2027-01-21', startTime: '16:00', endTime: '17:00', tutorUserId: b.usersByRole.TEACHER.userId });
    expect(foreignTutor.status).toBe(404);
  });

  it('a tutor lists only their own sessions', async () => {
    const mine = await api.get(a, '/sessions?month=2027-01', 'TEACHER');
    expect(mine.status).toBe(200);
    const tutors = new Set((mine.body.data as Array<{ tutorUserId: string }>).map((s) => s.tutorUserId));
    expect([...tutors]).toEqual([a.usersByRole.TEACHER.userId]);
    const subList = await asSub.get('/sessions?month=2027-01');
    expect((subList.body.data as Array<{ tutorUserId: string }>).every((s) => s.tutorUserId === subId)).toBe(true);
    expect(subList.body.data).toHaveLength(1);
  });

  it('generate builds one DRAFT per tutor with the right amounts; twice (or at once) keeps one', async () => {
    const g = await api.post(a, '/generate?month=2027-01', {}, 'ACCOUNTANT');
    expect(g.status).toBe(200);
    await Promise.all([api.post(a, '/generate?month=2027-01'), api.post(a, '/generate?month=2027-01')]);
    const rows = await prisma.tutorPayout.findMany({ where: { institutionId: a.institutionId, month: '2027-01' } });
    expect(rows).toHaveLength(2);
    const t = rows.find((r) => r.tutorUserId === a.usersByRole.TEACHER.userId)!;
    const s = rows.find((r) => r.tutorUserId === subId)!;
    teacherPayout = t.id;
    subPayout = s.id;
    // Teacher: S 2 approved sessions × 500 (10th + 31st) + H 60 min × 300 + F 5000 = 6300.
    expect(Number(t.total)).toBe(6300);
    expect(t.status).toBe('DRAFT');
    const lines = t.lines as Array<{ batchId: string; qty: number; amount: number }>;
    expect(lines.map((l) => [l.batchId, l.qty, l.amount]).sort()).toEqual(
      [
        [bF, 1, 5000],
        [bH, 1, 300],
        [bS, 2, 1000],
      ].sort(),
    );
    // Substitute: one session × 500.
    expect(Number(s.total)).toBe(500);

    const list = await api.get(a, '/?month=2027-01');
    expect(list.status).toBe(200);
    expect(list.body.data.payouts).toHaveLength(2);
  });

  it('adjustments need a reason and keep the total ≥ 0; they survive a regenerate', async () => {
    expect((await api.patch(a, `/${teacherPayout}`, { adjustments: [{ label: 'Bonus', amount: 200, reason: '' }] })).status).toBe(422);
    expect((await api.patch(a, `/${teacherPayout}`, { adjustments: [{ label: 'Advance', amount: -7000, reason: 'Paid early' }] })).status).toBe(422);
    const ok = await api.patch(a, `/${teacherPayout}`, { adjustments: [{ label: 'Advance', amount: -300.5, reason: 'Paid early on 5 Jan' }] }, 'ACCOUNTANT');
    expect(ok.status).toBe(200);
    expect(ok.body.data.total).toBe(5999.5);
    expect((await api.post(a, `/${teacherPayout}/regenerate`)).status).toBe(200);
    const after = await prisma.tutorPayout.findUniqueOrThrow({ where: { id: teacherPayout } });
    expect(Number(after.total)).toBe(5999.5);
  });

  it('an approved payout is frozen: no regenerate, no adjust, no session changes in that month', async () => {
    expect((await api.post(a, `/${teacherPayout}/approve`, {}, 'TEACHER')).status).toBe(403);
    const ap = await api.post(a, `/${teacherPayout}/approve`, {}, 'ACCOUNTANT');
    expect(ap.status).toBe(200);
    expect(ap.body.data.status).toBe('APPROVED');
    expect((await api.post(a, `/${teacherPayout}/approve`)).status).toBe(422);

    expect((await api.post(a, `/${teacherPayout}/regenerate`)).status).toBe(422);
    expect((await api.patch(a, `/${teacherPayout}`, { adjustments: [] })).status).toBe(422);
    // A new session for that tutor in that month can't be added or approved.
    expect((await api.post(a, '/sessions', { batchId: bS, date: '2027-01-25', startTime: '16:00', endTime: '17:00' })).status).toBe(422);
    const pending = await prisma.tutorSession.findFirstOrThrow({ where: { institutionId: a.institutionId, status: 'SUBMITTED' } });
    expect((await api.post(a, `/sessions/${pending.id}/approve`)).status).toBe(422);
    // The whole-month generate leaves it untouched.
    const g = await api.post(a, '/generate?month=2027-01');
    expect(g.status).toBe(200);
    expect(g.body.data.locked).toBe(1);
    const after = await prisma.tutorPayout.findUniqueOrThrow({ where: { id: teacherPayout } });
    expect(Number(after.total)).toBe(5999.5);
    expect(after.status).toBe('APPROVED');
  });

  it('a DRAFT cannot be paid', async () => {
    const r = await api.post(a, `/${subPayout}/pay`, { method: 'CASH', paidAt: '2027-02-03' });
    expect(r.status).toBe(422);
  });

  // money-fixes 11: before, a school that never opened the ledger got no
  // expense at all. Now the default accounts are seeded and the expense lands.
  it('pay before the ledger was opened: PAID and the expense is still booked (Cash); paying again → 409', async () => {
    expect(await prisma.ledgerAccount.count({ where: { institutionId: a.institutionId } })).toBe(0);
    const r = await api.post(a, `/${teacherPayout}/pay`, { method: 'CASH', paidAt: '2027-02-03', reference: 'Voucher 12' }, 'ACCOUNTANT');
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'PAID', method: 'CASH', paidAt: '2027-02-03' });
    expect(r.body.data.ledgerEntryId).toBeTruthy();
    const entries = await prisma.ledgerEntry.findMany({ where: { institutionId: a.institutionId }, include: { account: true } });
    expect(entries).toHaveLength(1);
    expect(Number(entries[0].amount)).toBe(5999.5);
    expect(entries[0].account.name).toBe('Cash');
    expect((await api.post(a, `/${teacherPayout}/pay`, { method: 'CASH', paidAt: '2027-02-03' })).status).toBe(409);
    expect((await api.post(a, `/${teacherPayout}/unapprove`)).status).toBe(422);
  });

  it('with a ledger: two "Mark paid" at once → one succeeds, exactly one expense entry', async () => {
    // The ledger (Cash, bKash, … accounts) exists since the payment above.
    expect((await api.post(a, `/${subPayout}/approve`)).status).toBe(200);
    const [r1, r2] = await Promise.all([
      api.post(a, `/${subPayout}/pay`, { method: 'BKASH', paidAt: '2027-02-04', reference: 'TRX1' }),
      api.post(a, `/${subPayout}/pay`, { method: 'BKASH', paidAt: '2027-02-04', reference: 'TRX1' }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    const entries = await prisma.ledgerEntry.findMany({ where: { institutionId: a.institutionId, note: { contains: subPayout } }, include: { category: true, account: true } });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: 'EXPENSE', status: 'APPROVED' });
    expect(Number(entries[0].amount)).toBe(500);
    expect(entries[0].category?.name).toBe('Tutor pay');
    expect(entries[0].account.name).toBe('bKash');
    const paid = await prisma.tutorPayout.findUniqueOrThrow({ where: { id: subPayout } });
    expect(paid.ledgerEntryId).toBe(entries[0].id);
  });

  it('tutors see only their own approved/paid statements', async () => {
    const t = await api.get(a, '/mine', 'TEACHER');
    expect(t.status).toBe(200);
    expect((t.body.data.payouts as Array<{ id: string }>).map((p) => p.id)).toEqual([teacherPayout]);
    const s = await asSub.get('/mine');
    expect((s.body.data.payouts as Array<{ id: string }>).map((p) => p.id)).toEqual([subPayout]);
    expect((await api.get(a, `/${subPayout}`, 'TEACHER')).status).toBe(404);
    expect((await api.get(a, `/${teacherPayout}`, 'TEACHER')).status).toBe(200);
    expect((await api.get(a, '/?month=2027-01', 'TEACHER')).status).toBe(403);
    expect((await api.post(a, '/generate?month=2027-01', {}, 'TEACHER')).status).toBe(403);
  });

  it('another school sees nothing (404) and its generate ignores school a', async () => {
    expect((await api.get(b, `/${teacherPayout}`)).status).toBe(404);
    expect((await api.post(b, `/${teacherPayout}/pay`, { method: 'CASH', paidAt: '2027-02-05' })).status).toBe(404);
    expect((await api.post(b, `/sessions/${sRejected}/approve`)).status).toBe(404);
    expect((await api.patch(b, `/sessions/${sRejected}`, { topic: 'x' })).status).toBe(404);
    expect((await api.del(b, `/sessions/${sRejected}`)).status).toBe(404);
    await api.post(b, '/generate?month=2027-01');
    expect(await prisma.tutorPayout.count({ where: { institutionId: b.institutionId } })).toBe(0);
    const list = await api.get(b, '/sessions?month=2027-01');
    expect(list.body.data).toHaveLength(0);
  });
});
