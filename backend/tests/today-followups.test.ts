import request from 'supertest';
import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Today follow-ups — GET /api/v1/today/summary: pending parent TrxIDs, students
// and families with overdue fees, collected today; trash, tenancy and roles.
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];
const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
const PAST = new Date('2026-01-10T00:00:00Z');
const FUTURE = new Date(Date.now() + 30 * 86_400_000);

describe('Today summary', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let s1Invoice: string;
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const summary = (f: InstitutionFixture, role: Role = 'ADMIN') => request(app).get('/api/v1/today/summary').set(auth(f, role));

  const student = async (f: InstitutionFixture, name: string) =>
    (await prisma.student.create({ data: { institutionId: f.institutionId, studentId: `T-${name}-${uniq()}`, firstName: name, lastName: 'Test' } })).id;

  const invoice = async (f: InstitutionFixture, studentId: string, due: number, dueDate: Date, extra: Record<string, unknown> = {}) =>
    (await prisma.invoice.create({
      data: { institutionId: f.institutionId, studentId, invoiceNo: `TD-${uniq()}`, totalAmount: due, dueAmount: due, dueDate, ...extra },
    })).id;

  const family = async (f: InstitutionFixture, name: string, studentIds: string[], deletedAt: Date | null = null) => {
    const fam = await prisma.family.create({ data: { institutionId: f.institutionId, name, deletedAt } });
    await prisma.familyStudent.createMany({ data: studentIds.map((studentId) => ({ institutionId: f.institutionId, familyId: fam.id, studentId })) });
    return fam.id;
  };

  const submission = (f: InstitutionFixture, invoiceId: string, studentId: string, trx: string, status: 'PENDING' | 'REJECTED', createdAt: Date, amount = 100) =>
    prisma.studentFeeSubmission.create({
      data: {
        institutionId: f.institutionId, invoiceId, studentId, provider: 'BKASH', senderNumber: '01711000001',
        trxId: trx, trxKey: status === 'PENDING' ? trx : null, amount, paidAt: createdAt, status, createdAt,
        submittedById: f.usersByRole.GUARDIAN.userId,
      },
    });

  beforeAll(async () => {
    a = await createTestInstitution('today-a');
    b = await createTestInstitution('today-b');
    clearAccessCache();

    // School A — students and families.
    const s1 = a.studentId;
    const s2 = await student(a, 'Bilal');
    const s3 = await student(a, 'Chand');
    const s5 = await student(a, 'InTrashedFamily');
    const s6 = await student(a, 'NoFamily');
    await family(a, 'Karim family', [s1, s2]);
    await family(a, 'Mia family', [s3]);
    await family(a, 'Trashed family', [s5], new Date());

    // Overdue: s1 1000, s2 300, s3 200, s5 50, s6 70 → 5 students, 1620; families X (1300) + Mia (200) → 2, 1500.
    s1Invoice = await invoice(a, s1, 1000, PAST);
    await invoice(a, s1, 500, FUTURE); // not due yet
    await invoice(a, s2, 300, PAST);
    await invoice(a, s2, 9999, PAST, { deletedAt: new Date() }); // trashed
    await invoice(a, s2, 777, PAST, { status: 'CANCELLED' }); // cancelled
    await invoice(a, s3, 200, PAST);
    await invoice(a, s5, 50, PAST);
    await invoice(a, s6, 70, PAST);

    // Collected today: one completed payment (250) and one refunded (ignored).
    await prisma.payment.create({ data: { invoiceId: s1Invoice, amount: 250, method: 'CASH', recordedBy: a.usersByRole.ADMIN.userId } });
    await prisma.payment.create({ data: { invoiceId: s1Invoice, amount: 999, method: 'CASH', status: 'REFUNDED', recordedBy: a.usersByRole.ADMIN.userId } });

    // TrxIDs: 4 pending (newest = TRX4), 1 rejected.
    const t0 = Date.now() - 3_600_000;
    for (let i = 1; i <= 4; i += 1) await submission(a, s1Invoice, s1, `TA${i}${uniq()}`, 'PENDING', new Date(t0 + i * 60_000), 100 * i);
    await submission(a, s1Invoice, s1, `RJ${uniq()}`, 'REJECTED', new Date(t0 + 10 * 60_000));

    await prisma.feeDiscountRequest.create({
      data: { institutionId: a.institutionId, invoiceId: s1Invoice, studentId: s1, amount: 50, reason: 'Sibling discount', requestedByUserId: a.usersByRole.ACCOUNTANT.userId },
    });

    // School B — its own overdue invoice, family and pending TrxID; must never leak into A.
    const bInvoice = await invoice(b, b.studentId, 5000, PAST);
    await family(b, 'B family', [b.studentId]);
    await submission(b, bInvoice, b.studentId, `TB${uniq()}`, 'PENDING', new Date());
  }, 90_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      if (!f) continue;
      await prisma.studentFeeSubmission.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
      await prisma.feeDiscountRequest.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
      await prisma.family.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
      await prisma.studentFeeStatus.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
      await prisma.guardianStudent.deleteMany({ where: { student: { institutionId: f.institutionId } } }).catch(() => undefined);
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  }, 90_000);

  it('returns every counter in one call, with nothing failed', async () => {
    const res = await summary(a);
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.failed).toEqual([]);
    expect(d.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const key of ['monthFees', 'attendance', 'staffAttendance', 'enquiries', 'tasks']) expect(d[key]).not.toBeNull();
    expect(d.leavePending).toBe(0);
    expect(d.onlineRegistrationsPending).toBe(0);
    expect(d.accountSignupsPending).toBe(0);
    expect(d.discountRequestsPending).toBe(1);
  });

  it('counts pending TrxIDs and lists the newest with student, family, amount and method', async () => {
    const d = (await summary(a)).body.data;
    expect(d.trxPending.count).toBe(4);
    expect(d.trxPending.latest).toHaveLength(3);
    expect(d.trxPending.latest.map((r: { amount: number }) => r.amount)).toEqual([400, 300, 200]);
    const top = d.trxPending.latest[0];
    expect(top).toMatchObject({ provider: 'BKASH', familyName: 'Karim family', studentName: 'Test Student' });
    expect(typeof top.submittedAt).toBe('string');
  });

  it('counts students and families with overdue fees; trashed and cancelled invoices and trashed families excluded', async () => {
    const d = (await summary(a)).body.data;
    expect(d.studentsOverdue).toEqual({ students: 5, amount: 1620 });
    expect(d.familiesOverdue).toEqual({ families: 2, amount: 1500 });
    expect(d.collectedToday).toEqual({ amount: 250, payments: 1 });
  });

  it('uses the same "overdue" as the defaulters list', async () => {
    const def = await request(app).get('/api/v1/fee-dues/defaulters?pageSize=1').set(auth(a, 'ADMIN'));
    expect(def.status).toBe(200);
    const d = (await summary(a)).body.data;
    expect(d.studentsOverdue.students).toBe(def.body.data.total);
    expect(d.studentsOverdue.amount).toBe(def.body.data.totalAmount);
  });

  it('trashing a family invoice drops the family from the count', async () => {
    const mia = await prisma.familyStudent.findFirst({ where: { institutionId: a.institutionId, family: { name: 'Mia family' } } });
    const inv = await prisma.invoice.findFirst({ where: { institutionId: a.institutionId, studentId: mia!.studentId } });
    await prisma.invoice.update({ where: { id: inv!.id }, data: { deletedAt: new Date() } });
    try {
      const d = (await summary(a)).body.data;
      expect(d.familiesOverdue).toEqual({ families: 1, amount: 1300 });
      expect(d.studentsOverdue).toEqual({ students: 4, amount: 1420 });
    } finally {
      await prisma.invoice.update({ where: { id: inv!.id }, data: { deletedAt: null } });
    }
  });

  it('another school sees only its own numbers', async () => {
    const d = (await summary(b)).body.data;
    expect(d.trxPending.count).toBe(1);
    expect(d.trxPending.latest[0].familyName).toBe('B family');
    expect(d.studentsOverdue).toEqual({ students: 1, amount: 5000 });
    expect(d.familiesOverdue).toEqual({ families: 1, amount: 5000 });
    expect(d.collectedToday).toEqual({ amount: 0, payments: 0 });
    expect(d.discountRequestsPending).toBe(0);
  });

  it.each(['TEACHER', 'ACCOUNTANT', 'MANAGEMENT', 'GUARDIAN', 'STUDENT'] as Role[])('%s cannot open the Today summary (403)', async (role) => {
    expect((await summary(a, role)).status).toBe(403);
  });

  it('needs a login', async () => {
    expect((await request(app).get('/api/v1/today/summary')).status).toBe(401);
  });
});
