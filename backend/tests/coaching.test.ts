import request from 'supertest';
import app from '../src/app';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Coaching mode — API + DB behaviour on a real Postgres copy (own database).
//   set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test_coaching
//   set SKIP_DOTENV=true& set BACKGROUND_JOBS=false
//   npx jest --runInBand tests/coaching.test.ts
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('coaching mode', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let s1: string; // fixture student
  let s2: string;
  let s3: string;
  let sB: string; // other tenant
  let oneTime: string; // batch, 2 seats, one-time fee
  let instal: string; // batch, instalment plan
  let enrolS1: string;

  const auth = (f: InstitutionFixture, role: Role = 'ADMIN') => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const api = {
    get: (f: InstitutionFixture, path: string, role: Role = 'ADMIN') => request(app).get(`/api/v1/coaching${path}`).set(auth(f, role)),
    post: (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).post(`/api/v1/coaching${path}`).set(auth(f, role)).send(body),
    patch: (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).patch(`/api/v1/coaching${path}`).set(auth(f, role)).send(body),
    del: (f: InstitutionFixture, path: string, role: Role = 'ADMIN') => request(app).delete(`/api/v1/coaching${path}`).set(auth(f, role)),
  };
  const enable = async (f: InstitutionFixture, on: boolean) => {
    const res = await request(app).put('/api/v1/institution/modules').set(auth(f)).send({ modules: { coaching: on } });
    expect(res.status).toBe(200);
  };

  beforeAll(async () => {
    a = await createTestInstitution('coach-a');
    b = await createTestInstitution('coach-b');
    s1 = a.studentId;
    s2 = (await prisma.student.create({ data: { institutionId: a.institutionId, studentId: `C2-${a.slug}`, firstName: 'Rafi', lastName: 'Ahmed' } })).id;
    s3 = (await prisma.student.create({ data: { institutionId: a.institutionId, studentId: `C3-${a.slug}`, firstName: 'Nusrat', lastName: 'Jahan' } })).id;
    sB = b.studentId;
  }, 60_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      const where = { institutionId: f.institutionId };
      await prisma.coachingEnrolmentInvoice.deleteMany({ where }).catch(() => undefined);
      await prisma.coachingEnrolment.deleteMany({ where }).catch(() => undefined);
      await prisma.coachingBatch.deleteMany({ where }).catch(() => undefined);
      await prisma.crmActivity.deleteMany({ where }).catch(() => undefined);
      await prisma.admissionEnquiry.deleteMany({ where }).catch(() => undefined);
      await prisma.guardianStudent.deleteMany({ where: { student: where } }).catch(() => undefined);
    }
    await cleanupInstitution(a);
    await cleanupInstitution(b);
    await disconnectFixtures();
  });

  it('module off (default) -> 403 MODULE_DISABLED', async () => {
    const res = await api.get(a, '/batches');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('MODULE_DISABLED');
    expect((await api.get(a, '/tutor-pay?month=2027-01', 'ACCOUNTANT')).body.code).toBe('MODULE_DISABLED');
  });

  it('creates batches; fee plan validated; teacher must be staff of this school', async () => {
    await enable(a, true);
    await enable(b, true);
    const bad = await api.post(a, '/batches', {
      name: 'HSC Math B1',
      course: 'Higher Math',
      feeAmount: 3000,
      feeType: 'INSTALMENTS',
      instalments: [
        { label: '1st', amount: 1000, dueDate: '2027-01-05' },
        { label: '2nd', amount: 1000, dueDate: '2027-02-05' },
      ],
    });
    expect(bad.status).toBe(422);
    expect(bad.body.message).toMatch(/add up/);

    const foreignTeacher = await api.post(a, '/batches', { name: 'X', course: 'Y', feeAmount: 0, teacherId: b.usersByRole.TEACHER.userId });
    expect(foreignTeacher.status).toBe(404);

    const r1 = await api.post(a, '/batches', {
      name: 'SSC Physics A',
      course: 'Physics',
      teacherId: a.usersByRole.TEACHER.userId,
      days: ['SAT', 'MON', 'WED'],
      startTime: '16:00',
      endTime: '17:30',
      startDate: '2026-01-01',
      endDate: '2099-06-30',
      seatLimit: 2,
      feeAmount: 4500,
      feeType: 'ONE_TIME',
      tutorPayType: 'PER_STUDENT',
      tutorPayRate: 500,
    });
    expect(r1.status).toBe(201);
    oneTime = r1.body.data.id;
    expect(r1.body.data).toMatchObject({ seatLimit: 2, feeAmount: 4500, feeType: 'ONE_TIME', days: ['SAT', 'MON', 'WED'] });

    const r2 = await api.post(a, '/batches', {
      name: 'HSC Math B1',
      course: 'Higher Math',
      teacherId: a.usersByRole.TEACHER.userId,
      feeAmount: 3000.5,
      feeType: 'INSTALMENTS',
      instalments: [
        { label: '1st', amount: 1000, dueDate: '2000-01-05' },
        { label: '2nd', amount: 1000, dueDate: '2099-02-05' },
        { label: '3rd', amount: 1000.5, dueDate: '2099-03-05' },
      ],
      tutorPayType: 'FIXED',
      tutorPayRate: 8000,
    });
    expect(r2.status).toBe(201);
    instal = r2.body.data.id;
  });

  it('enrol: one-time fee creates one ordinary fee invoice', async () => {
    const res = await api.post(a, `/batches/${oneTime}/enrol`, { studentId: s1 });
    expect(res.status).toBe(201);
    enrolS1 = res.body.data.enrolment.id;
    expect(res.body.data.invoices).toHaveLength(1);
    const inv = await prisma.invoice.findUnique({ where: { id: res.body.data.invoices[0].invoiceId }, include: { items: true } });
    expect(inv).toMatchObject({ institutionId: a.institutionId, studentId: s1, status: 'UNPAID' });
    expect(Number(inv!.totalAmount)).toBe(4500);
    expect(inv!.items[0].description).toMatch(/Physics/);
    // the invoice shows up in the normal fees API
    const fees = await request(app).get(`/api/v1/fees/invoices/${inv!.id}`).set(auth(a));
    expect(fees.status).toBe(200);
  });

  it('duplicate enrol -> 409; seat limit -> 409 when full', async () => {
    const dup = await api.post(a, `/batches/${oneTime}/enrol`, { studentId: s1 });
    expect(dup.status).toBe(409);
    expect((await api.post(a, `/batches/${oneTime}/enrol`, { studentId: s2, generateInvoices: false })).status).toBe(201);
    const full = await api.post(a, `/batches/${oneTime}/enrol`, { studentId: s3 });
    expect(full.status).toBe(409);
    expect(full.body.message).toMatch(/full/i);
    const detail = await api.get(a, `/batches/${oneTime}`);
    expect(detail.body.data).toMatchObject({ activeCount: 2, seatsLeft: 0 });
    expect(detail.body.data.roster).toHaveLength(2);
  });

  it('drop frees a seat; re-enrol reuses the row and never bills twice', async () => {
    const drop = await api.post(a, `/enrolments/${enrolS1}/drop`, {});
    expect(drop.status).toBe(200);
    expect(drop.body.data.status).toBe('DROPPED');
    expect((await api.post(a, `/batches/${oneTime}/enrol`, { studentId: s3, generateInvoices: false })).status).toBe(201);
    // full again: s1 cannot come back
    expect((await api.post(a, `/batches/${oneTime}/enrol`, { studentId: s1 })).status).toBe(409);
    await api.post(a, `/enrolments/${(await prisma.coachingEnrolment.findFirst({ where: { batchId: oneTime, studentId: s3 } }))!.id}/drop`, {});
    const back = await api.post(a, `/batches/${oneTime}/enrol`, { studentId: s1 });
    expect(back.status).toBe(201);
    expect(back.body.data.enrolment.id).toBe(enrolS1);
    expect(await prisma.coachingEnrolmentInvoice.count({ where: { enrolmentId: enrolS1 } })).toBe(1);
  });

  it('instalments: one invoice each with the right amounts and due dates; regenerate is idempotent', async () => {
    const res = await api.post(a, `/batches/${instal}/enrol`, { studentId: s1 });
    expect(res.status).toBe(201);
    const links = await prisma.coachingEnrolmentInvoice.findMany({ where: { enrolmentId: res.body.data.enrolment.id }, orderBy: { seq: 'asc' } });
    expect(links.map((l) => Number(l.amount))).toEqual([1000, 1000, 1000.5]);
    const invoices = await prisma.invoice.findMany({ where: { id: { in: links.map((l) => l.invoiceId) } } });
    expect(invoices.reduce((n, i) => n + Number(i.totalAmount), 0)).toBeCloseTo(3000.5, 2);
    const today = new Date().toISOString().slice(0, 10);
    expect(links[0].dueDate.toISOString().slice(0, 10)).toBe(today); // past date moved to enrolment day
    expect(links[1].dueDate.toISOString().slice(0, 10)).toBe('2099-02-05');
    const again = await api.post(a, `/enrolments/${res.body.data.enrolment.id}/invoices`, {});
    expect(again.status).toBe(201);
    expect(again.body.data.created).toHaveLength(0);
    expect(await prisma.coachingEnrolmentInvoice.count({ where: { enrolmentId: res.body.data.enrolment.id } })).toBe(3);
  });

  it('a student can be in several batches; generate later for one skipped at enrol', async () => {
    const s2Enrol = await prisma.coachingEnrolment.findFirst({ where: { batchId: oneTime, studentId: s2 } });
    const gen = await api.post(a, `/enrolments/${s2Enrol!.id}/invoices`, {}, 'ACCOUNTANT');
    expect(gen.status).toBe(201);
    expect(gen.body.data.created).toHaveLength(1);
    expect(await prisma.coachingEnrolment.count({ where: { studentId: s1, status: 'ACTIVE' } })).toBe(2);
  });

  it('tenant isolation: other school cannot see, enrol or use foreign students', async () => {
    expect((await api.get(b, `/batches/${oneTime}`)).status).toBe(404);
    expect((await api.post(b, `/batches/${oneTime}/enrol`, { studentId: sB })).status).toBe(404);
    expect((await api.post(a, `/batches/${instal}/enrol`, { studentId: sB })).status).toBe(404);
    expect((await api.post(b, `/enrolments/${enrolS1}/drop`, {})).status).toBe(404);
    expect((await api.get(b, '/batches')).body.data).toHaveLength(0);
  });

  it('rights: teacher reads only; librarian denied; accountant enrols but cannot create batches', async () => {
    expect((await api.get(a, '/batches', 'TEACHER')).status).toBe(200);
    expect((await api.post(a, '/batches', { name: 'T', course: 'T', feeAmount: 0 }, 'TEACHER')).status).toBe(403);
    expect((await api.get(a, '/batches', 'LIBRARIAN')).body.code).toBe('PERMISSION_DENIED');
    expect((await api.post(a, '/batches', { name: 'T', course: 'T', feeAmount: 0 }, 'ACCOUNTANT')).status).toBe(403);
    expect((await api.get(a, '/batches', 'GUARDIAN')).status).toBe(403);
    expect((await api.del(a, `/batches/${oneTime}`, 'MANAGEMENT')).status).toBe(403);
    // batch with enrolments cannot be deleted
    expect((await api.del(a, `/batches/${oneTime}`)).status).toBe(409);
  });

  it('race on the last seat: parallel enrolments never overbook', async () => {
    const r = await api.post(a, '/batches', { name: 'Last seat', course: 'English', feeAmount: 500, seatLimit: 1 });
    expect(r.status).toBe(201);
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      ids.push((await prisma.student.create({ data: { institutionId: a.institutionId, studentId: `RACE${i}-${a.slug}`, firstName: `Race${i}`, lastName: 'X' } })).id);
    }
    const results = await Promise.all(ids.map((studentId) => api.post(a, `/batches/${r.body.data.id}/enrol`, { studentId })));
    expect(results.filter((x) => x.status === 201)).toHaveLength(1);
    expect(results.filter((x) => x.status === 409)).toHaveLength(5);
    expect(await prisma.coachingEnrolment.count({ where: { batchId: r.body.data.id, status: 'ACTIVE' } })).toBe(1);
    // and only the winner was billed
    expect(await prisma.coachingEnrolmentInvoice.count({ where: { enrolment: { batchId: r.body.data.id } } })).toBe(1);
  });

  it('parallel "bill now" on one enrolment bills each instalment once', async () => {
    const r = await api.post(a, '/batches', {
      name: 'Twice', course: 'ICT', feeAmount: 900, feeType: 'INSTALMENTS',
      instalments: [{ label: '1', amount: 400, dueDate: '2099-01-01' }, { label: '2', amount: 500, dueDate: '2099-02-01' }],
    });
    const e = await api.post(a, `/batches/${r.body.data.id}/enrol`, { studentId: s2, generateInvoices: false });
    expect(e.status).toBe(201);
    const runs = await Promise.all([1, 2, 3].map(() => api.post(a, `/enrolments/${e.body.data.enrolment.id}/invoices`, {})));
    expect(runs.every((x) => x.status === 201)).toBe(true);
    const links = await prisma.coachingEnrolmentInvoice.findMany({ where: { enrolmentId: e.body.data.enrolment.id } });
    expect(links).toHaveLength(2);
    // any duplicate invoice a losing run created was cancelled, so the student owes exactly 900
    const open = await prisma.invoice.findMany({ where: { institutionId: a.institutionId, studentId: s2, notes: 'Coaching: Twice', status: { not: 'CANCELLED' } } });
    expect(open.reduce((n, i) => n + Number(i.totalAmount), 0)).toBe(900);
  });

  it('CRM: enrol an enquiry into a batch creates the student, links the enquiry and bills', async () => {
    const enq = await prisma.admissionEnquiry.create({
      data: { institutionId: a.institutionId, studentName: 'Tanvir Hasan', guardianName: 'Kamal Hasan', phone: '01711000000' },
    });
    const res = await api.post(a, `/enquiries/${enq.id}/enrol`, { batchId: instal });
    expect(res.status).toBe(201);
    const student = await prisma.student.findUnique({ where: { id: res.body.data.studentId } });
    expect(student).toMatchObject({ institutionId: a.institutionId, firstName: 'Tanvir', lastName: 'Hasan', status: 'ACTIVE' });
    const after = await prisma.admissionEnquiry.findUnique({ where: { id: enq.id } });
    expect(after).toMatchObject({ convertedStudentId: student!.id, status: 'ENROLLED' });
    expect(res.body.data.invoices).toHaveLength(3);
    // same enquiry into a second batch reuses the student
    const second = await api.post(a, `/enquiries/${enq.id}/enrol`, { batchId: oneTime });
    expect(second.status).toBe(409); // oneTime is full
    // other tenant cannot touch it
    expect((await api.post(b, `/enquiries/${enq.id}/enrol`, { batchId: instal })).status).toBe(404);
  });

  it('tutor pay report: per-student and fixed rates by teacher', async () => {
    const month = new Date().toISOString().slice(0, 7);
    const res = await api.get(a, `/tutor-pay?month=${month}`, 'ACCOUNTANT');
    expect(res.status).toBe(200);
    const row = res.body.data.rows.find((r: { teacherId: string }) => r.teacherId === a.usersByRole.TEACHER.userId);
    expect(row).toBeTruthy();
    const phys = row.batches.find((x: { batchId: string }) => x.batchId === oneTime);
    const math = row.batches.find((x: { batchId: string }) => x.batchId === instal);
    expect(math).toMatchObject({ payType: 'FIXED', amount: 8000 });
    // Physics: s1, s2 and s3 (s3 dropped this month) were all active at some point this month
    expect(phys.activeStudents).toBe(3);
    expect(phys.amount).toBe(1500);
    expect(row.total).toBe(9500);
    const csv = await api.get(a, `/tutor-pay.csv?month=${month}`);
    expect(csv.status).toBe(200);
    expect(csv.text).toMatch(/Physics/);
    expect((await api.get(a, `/tutor-pay?month=${month}`, 'TEACHER')).status).toBe(403);
  });
});
