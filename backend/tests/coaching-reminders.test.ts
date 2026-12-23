import request from 'supertest';

// The gateway is mocked: tests choose what sendSms() reports so the honest
// counts (sent / skipped) and the claim-and-release stamps can be checked.
const smsStatus: { value: 'SENT' | 'SKIPPED' | 'FAILED' } = { value: 'SENT' };
const smsCalls: { to: string; text: string; opts: Record<string, unknown> }[] = [];
jest.mock('../src/utils/sms.service', () => {
  const actual = jest.requireActual('../src/utils/sms.service');
  return {
    ...actual,
    sendSms: jest.fn(async (to: string, text: string, opts: Record<string, unknown>) => {
      smsCalls.push({ to, text, opts });
      return { success: smsStatus.value === 'SENT', status: smsStatus.value, message: 'mock', to, segments: 1 };
    }),
  };
});

import app from '../src/app';
import { runCoachingReminders } from '../src/modules/coaching/coaching.reminders';
import { addDays } from '../src/modules/coaching/coaching.logic';
import { dhakaDateKey } from '../src/modules/crm/crm.logic';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Coaching mode — automatic instalment SMS follow-up (DB + mocked gateway).
//   set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test_coaching
//   set SKIP_DOTENV=true& set BACKGROUND_JOBS=false
//   npx jest --runInBand tests/coaching-reminders.test.ts
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('coaching instalment SMS follow-up', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let batchId: string;
  let withPhone: string;
  let noPhone: string;
  const today = dhakaDateKey(new Date());
  const day = (d: string) => new Date(`${d}T00:00:00Z`);
  const auth = (f: InstitutionFixture, role: Role = 'ADMIN') => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const post = (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') =>
    request(app).post(`/api/v1/coaching${path}`).set(auth(f, role)).send(body);

  beforeAll(async () => {
    a = await createTestInstitution('coachrem-a');
    b = await createTestInstitution('coachrem-b');
    for (const f of [a, b]) {
      expect((await request(app).put('/api/v1/institution/modules').set(auth(f)).send({ modules: { coaching: true } })).status).toBe(200);
    }
    const g = await prisma.guardian.create({
      data: { institutionId: a.institutionId, firstName: 'Kamal', lastName: 'Hasan', phone: '01711000001', relationship: 'FATHER' },
    });
    withPhone = (
      await prisma.student.create({
        data: {
          institutionId: a.institutionId,
          studentId: `R1-${a.slug}`,
          firstName: 'Tanvir',
          lastName: 'Hasan',
          guardians: { create: { guardianId: g.id, isPrimary: true } },
        },
      })
    ).id;
    noPhone = (await prisma.student.create({ data: { institutionId: a.institutionId, studentId: `R2-${a.slug}`, firstName: 'No', lastName: 'Phone' } })).id;

    const res = await post(a, '/batches', {
      name: 'HSC Chem R',
      course: 'Chemistry',
      feeAmount: 3000,
      feeType: 'INSTALMENTS',
      instalments: [
        { label: '1st', amount: 1000, dueDate: addDays(today, 40) },
        { label: '2nd', amount: 1000, dueDate: addDays(today, 50) },
        { label: '3rd', amount: 1000, dueDate: addDays(today, 60) },
      ],
      smsReminders: true,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.smsReminders).toBe(true);
    batchId = res.body.data.id;
    for (const s of [withPhone, noPhone]) {
      const e = await post(a, `/batches/${batchId}/enrol`, { studentId: s });
      expect(e.status).toBe(201);
      // Move the instalments: 1st overdue by 3 days, 2nd due in 2 days, 3rd far away.
      const links = await prisma.coachingEnrolmentInvoice.findMany({ where: { enrolmentId: e.body.data.enrolment.id }, orderBy: { seq: 'asc' } });
      await prisma.coachingEnrolmentInvoice.update({ where: { id: links[0].id }, data: { dueDate: day(addDays(today, -3)) } });
      await prisma.coachingEnrolmentInvoice.update({ where: { id: links[1].id }, data: { dueDate: day(addDays(today, 2)) } });
    }
  }, 90_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      const where = { institutionId: f.institutionId };
      await prisma.coachingEnrolmentInvoice.deleteMany({ where }).catch(() => undefined);
      await prisma.coachingEnrolment.deleteMany({ where }).catch(() => undefined);
      await prisma.coachingBatch.deleteMany({ where }).catch(() => undefined);
      await prisma.guardianStudent.deleteMany({ where: { student: where } }).catch(() => undefined);
      await prisma.studentFeeStatus.deleteMany({ where }).catch(() => undefined);
    }
    await cleanupInstitution(a);
    await cleanupInstitution(b);
    await disconnectFixtures();
  });

  it('dry run counts what is due without sending or stamping', async () => {
    const res = await post(a, '/reminders/run', { dryRun: true }, 'ACCOUNTANT');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ dryRun: true, due: 4, noPhone: 2, sent: 0 });
    expect(smsCalls).toHaveLength(0);
    expect(await prisma.coachingEnrolmentInvoice.count({ where: { institutionId: a.institutionId, NOT: { dueReminderAt: null } } })).toBe(0);
  });

  it('not delivered (no credits / gateway off) is counted as skipped and retried later', async () => {
    smsStatus.value = 'SKIPPED';
    const r = await runCoachingReminders(a.institutionId);
    expect(r).toMatchObject({ due: 4, sent: 0, skipped: 2, noPhone: 2 });
    expect(await prisma.coachingEnrolmentInvoice.count({ where: { institutionId: a.institutionId, OR: [{ NOT: { dueReminderAt: null } }, { NOT: { overdueReminderAt: null } }] } })).toBe(0);
  });

  it('sends one fee SMS to the guardian per reminder gap, charged to the school, then never again', async () => {
    smsStatus.value = 'SENT';
    smsCalls.length = 0;
    const r = await runCoachingReminders(a.institutionId);
    // ai-fee-recovery shared gap: the DUE and OVERDUE instalments of one
    // student are not both texted inside the school's 7-day gap.
    expect(r).toMatchObject({ sent: 1, skipped: 0, failed: 0, noPhone: 2, recentlyReminded: 1 });
    expect(smsCalls.map((c) => c.to)).toEqual(['01711000001']);
    expect(smsCalls.every((c) => c.opts.institutionId === a.institutionId && c.opts.purpose === 'FEE_REMINDER')).toBe(true);
    expect((await prisma.studentFeeStatus.findUnique({ where: { studentId: withPhone } }))?.lastRemindedAt).toBeTruthy();

    const again = await runCoachingReminders(a.institutionId);
    expect(again.sent).toBe(0);
    expect(smsCalls).toHaveLength(1);
  });

  it('paid invoices and other schools are left alone; teachers cannot trigger it', async () => {
    const r = await runCoachingReminders(b.institutionId);
    expect(r.due).toBe(0);
    expect((await post(a, '/reminders/run', { dryRun: true }, 'TEACHER')).status).toBe(403);
    // the student without a phone pays: no longer due
    const links = await prisma.coachingEnrolmentInvoice.findMany({ where: { institutionId: a.institutionId, enrolment: { studentId: noPhone } } });
    await prisma.invoice.updateMany({ where: { id: { in: links.map((l) => l.invoiceId) } }, data: { status: 'PAID' } });
    // Only the phone student's second instalment is left: still due, but held
    // back by the shared reminder gap (ai-fee-recovery), not texted.
    expect(await runCoachingReminders(a.institutionId, { dryRun: true })).toMatchObject({ due: 1, noPhone: 0, recentlyReminded: 1 });
  });

  it('batches with reminders off are never texted', async () => {
    await request(app).patch(`/api/v1/coaching/batches/${batchId}`).set(auth(a)).send({ smsReminders: false });
    await prisma.coachingEnrolmentInvoice.updateMany({ where: { institutionId: a.institutionId }, data: { dueReminderAt: null, overdueReminderAt: null } });
    expect((await runCoachingReminders(a.institutionId, { dryRun: true })).due).toBe(0);
  });
});
