import request from 'supertest';
import app from '../src/app';
import { clearModuleCache } from '../src/modules/institution/modules.service';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { systemDefault } from '../src/modules/permissions/permissions.catalog';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// report-builder over HTTP on a real Postgres: whitelist (422), permission per
// source (403), tenancy, branch limit, row cap, CSV injection guard, saved
// reports, and scheduled emails only to staff holding the source's right.
//   SKIP_DOTENV=true DATABASE_URL=…/sms_test_report_builder \
//   node ../node_modules/jest/bin/jest.js --runInBand tests/report-builder.test.ts
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('report builder', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let branchMain: string;
  let branchNorth: string;
  const base = '/api/v1/reports/builder';
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const mail = (f: InstitutionFixture, role: Role) => `${String(role).toLowerCase()}.${f.slug}@test.local`;
  const preview = (f: InstitutionFixture, role: Role, body: object) => request(app).post(`${base}/preview`).set(auth(f, role)).send(body);

  beforeAll(async () => {
    clearModuleCache();
    clearAccessCache();
    a = await createTestInstitution('rb-a');
    b = await createTestInstitution('rb-b');

    branchMain = (await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'Main' } })).id;
    branchNorth = (await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'North' } })).id;
    const six = await prisma.class.create({ data: { branchId: branchMain, name: 'Six', level: 6 } });
    const seven = await prisma.class.create({ data: { branchId: branchNorth, name: 'Seven', level: 7 } });

    // School A: 3 named students (one with a formula-looking name) + 101 bulk ones in Six.
    const mk = (studentId: string, firstName: string, classId: string) =>
      prisma.student.create({ data: { institutionId: a.institutionId, studentId, firstName, lastName: 'A', classId } });
    const s1 = await mk('RB-1', 'Rahim', six.id);
    const s2 = await mk('RB-2', '=HYPERLINK("http://evil")', six.id);
    const s3 = await mk('RB-3', 'Nadia', seven.id);
    await prisma.student.createMany({
      data: Array.from({ length: 101 }, (_, i) => ({ institutionId: a.institutionId, studentId: `RB-BULK-${i}`, firstName: `Bulk${i}`, lastName: 'A', classId: six.id })),
    });
    const inv = (studentId: string, no: string, total: number, due: number) =>
      prisma.invoice.create({
        data: { institutionId: a.institutionId, studentId, invoiceNo: `${no}-${a.slug}`, totalAmount: total, paidAmount: total - due, dueAmount: due, dueDate: new Date('2026-12-01'), status: due > 0 ? 'UNPAID' : 'PAID' },
      });
    await inv(s1.id, 'INV-1', 1000, 1000);
    await inv(s2.id, 'INV-2', 500, 250.5);
    await inv(s3.id, 'INV-3', 800, 300);

    // School B: one student + invoice that must never show up for A.
    await prisma.student.create({ data: { institutionId: b.institutionId, studentId: 'RB-B-SECRET', firstName: 'Other', lastName: 'School' } });
    await prisma.invoice.create({
      data: { institutionId: b.institutionId, studentId: b.studentId, invoiceNo: `INV-B-${b.slug}`, totalAmount: 9999, dueAmount: 9999, dueDate: new Date('2026-12-01') },
    });
  });

  afterAll(async () => {
    for (const f of [a, b]) {
      if (!f) continue;
      await prisma.reportSchedule.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.savedReportView.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.userBranch.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.roleRights.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.payment.deleteMany({ where: { invoice: { institutionId: f.institutionId } } });
      await prisma.invoice.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.student.deleteMany({ where: { institutionId: f.institutionId, NOT: { id: f.studentId } } });
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  });

  describe('whitelist and permissions', () => {
    it('lists only sources the caller may open', async () => {
      const r = await request(app).get(`${base}/sources`).set(auth(a, 'ADMIN'));
      expect(r.status).toBe(200);
      expect(r.body.data.map((s: { key: string }) => s.key)).toEqual(['students', 'staff', 'invoices', 'payments', 'attendance', 'exam_results', 'enquiries']);
      const acc = await request(app).get(`${base}/sources`).set(auth(a, 'ACCOUNTANT'));
      // Accountant default grid: no exams, no admissions.
      expect(acc.body.data.map((s: { key: string }) => s.key)).toEqual(['students', 'staff', 'invoices', 'payments', 'attendance']);
      const staff = acc.body.data.find((s: { key: string }) => s.key === 'staff');
      expect(staff.columns.map((c: { key: string }) => c.key)).not.toContain('base_salary');
    });

    it('422 for a column outside the whitelist or a raw field name — no query run', async () => {
      expect((await preview(a, 'ADMIN', { source: 'students', columns: ['student_id', 'passwordHash'] })).status).toBe(422);
      expect((await preview(a, 'ADMIN', { source: 'staff', columns: ['first_name', 'user.passwordHash'] })).status).toBe(422);
      expect((await preview(a, 'ADMIN', { source: 'User', columns: ['email'] })).status).toBe(422);
      expect((await preview(a, 'ADMIN', { source: 'invoices', columns: ['invoice_no'], filters: [{ column: 'total', op: 'contains', value: '1' }] })).status).toBe(422);
      expect((await preview(a, 'ACCOUNTANT', { source: 'staff', columns: ['first_name', 'base_salary'] })).status).toBe(422);
    });

    it('403 for a source the caller lacks the view right for (accountant without students.view)', async () => {
      const rights = { ...systemDefault('ACCOUNTANT') } as Record<string, string[]>;
      delete rights.students;
      await prisma.roleRights.create({ data: { institutionId: a.institutionId, role: 'ACCOUNTANT', rights } });
      clearAccessCache();
      try {
        const r = await preview(a, 'ACCOUNTANT', { source: 'students', columns: ['student_id'] });
        expect(r.status).toBe(403);
        expect(r.body.message).toMatch(/report source/i);
        expect((await preview(a, 'ACCOUNTANT', { source: 'invoices', columns: ['invoice_no'] })).status).toBe(200);
      } finally {
        await prisma.roleRights.deleteMany({ where: { institutionId: a.institutionId, role: 'ACCOUNTANT' } });
        clearAccessCache();
      }
    });

    it('403 for roles without report builder rights, students and guardians', async () => {
      for (const role of ['TEACHER', 'LIBRARIAN', 'STUDENT', 'GUARDIAN'] as Role[]) {
        expect((await preview(a, role, { source: 'students', columns: ['student_id'] })).status).toBe(403);
      }
    });

    it('403 when the school switched the module off', async () => {
      await prisma.institution.update({ where: { id: a.institutionId }, data: { modules: { report_builder: false } } });
      clearModuleCache();
      try {
        expect((await preview(a, 'ADMIN', { source: 'students', columns: ['student_id'] })).status).toBe(403);
      } finally {
        await prisma.institution.update({ where: { id: a.institutionId }, data: { modules: {} } });
        clearModuleCache();
      }
    });
  });

  describe('running reports', () => {
    it('returns rows only from the caller’s school', async () => {
      const r = await preview(a, 'ADMIN', { source: 'invoices', columns: ['invoice_no', 'student_id', 'due'], sort: { column: 'invoice_no', dir: 'asc' } });
      expect(r.status).toBe(200);
      expect(r.body.data.total).toBe(3);
      expect(r.body.data.rows.map((x: { invoice_no: string }) => x.invoice_no)).toEqual([`INV-1-${a.slug}`, `INV-2-${a.slug}`, `INV-3-${a.slug}`]);
      const s = await preview(a, 'ADMIN', { source: 'students', columns: ['student_id'], filters: [{ column: 'student_id', op: 'contains', value: 'SECRET' }] });
      expect(s.body.data.total).toBe(0);
      const other = await preview(b, 'ADMIN', { source: 'invoices', columns: ['invoice_no'] });
      expect(other.body.data.rows.map((x: { invoice_no: string }) => x.invoice_no)).toEqual([`INV-B-${b.slug}`]);
    });

    it('filters, groups and sums', async () => {
      const r = await preview(a, 'ACCOUNTANT', {
        source: 'invoices',
        columns: ['class', 'due'],
        filters: [{ column: 'status', op: 'in', value: ['UNPAID'] }],
        groupBy: { column: 'class', agg: 'sum', aggColumn: 'due' },
      });
      expect(r.status).toBe(200);
      expect(r.body.data.columns.map((c: { key: string }) => c.key)).toEqual(['class', 'value']);
      expect(r.body.data.rows).toEqual([
        { class: 'Six', value: 1250.5 },
        { class: 'Seven', value: 300 },
      ]);
    });

    it('caps the preview at 100 rows and says so', async () => {
      const r = await preview(a, 'ADMIN', { source: 'students', columns: ['student_id'], filters: [{ column: 'class', op: 'eq', value: 'six' }] });
      expect(r.body.data.total).toBe(103);
      expect(r.body.data.rows).toHaveLength(100);
      expect(r.body.data.truncated).toBe(true);
    });

    it('respects the caller’s branch limit', async () => {
      await prisma.userBranch.create({ data: { institutionId: a.institutionId, userId: a.usersByRole.ACCOUNTANT.userId, branchId: branchNorth } });
      clearAccessCache();
      try {
        const r = await preview(a, 'ACCOUNTANT', { source: 'invoices', columns: ['invoice_no'] });
        expect(r.body.data.rows.map((x: { invoice_no: string }) => x.invoice_no)).toEqual([`INV-3-${a.slug}`]);
      } finally {
        await prisma.userBranch.deleteMany({ where: { institutionId: a.institutionId } });
        clearAccessCache();
      }
    });

    it('exports CSV with formula cells neutralised, and Excel', async () => {
      const cfg = { source: 'students', columns: ['student_id', 'first_name'], filters: [{ column: 'student_id', op: 'in', value: ['RB-1', 'RB-2'] }], sort: { column: 'student_id', dir: 'asc' } };
      const csv = await request(app).post(`${base}/export?format=csv`).set(auth(a, 'ADMIN')).send(cfg);
      expect(csv.status).toBe(200);
      expect(csv.headers['content-type']).toMatch(/text\/csv/);
      const text = csv.text.replace(/^\uFEFF/, '');
      expect(text.split('\r\n')).toEqual(['Student ID,First name', 'RB-1,Rahim', `RB-2,"'=HYPERLINK(""http://evil"")"`]);
      const xlsx = await request(app).post(`${base}/export?format=xlsx`).set(auth(a, 'ADMIN')).send(cfg).buffer(true).parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
      expect(xlsx.status).toBe(200);
      expect(xlsx.headers['content-type']).toMatch(/spreadsheetml/);
      expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK');
      // Roles without report builder rights can't export either.
      expect((await request(app).post(`${base}/export?format=csv`).set(auth(a, 'TEACHER')).send(cfg)).status).toBe(403);
    });
  });

  describe('saved reports and schedules', () => {
    let savedId: string;

    it('saves, lists and updates a custom report (kept out of analytics views)', async () => {
      const config = { source: 'invoices', columns: ['invoice_no', 'due'], filters: [{ column: 'due', op: 'between', value: [1, null] }] };
      const r = await request(app).post(`${base}/saved`).set(auth(a, 'ACCOUNTANT')).send({ name: 'Unpaid invoices', config });
      expect(r.status).toBe(201);
      savedId = r.body.data.id;
      expect(r.body.data.reportKey).toBe('custom:invoices');

      const list = await request(app).get(`${base}/saved`).set(auth(a, 'ACCOUNTANT'));
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].config).toEqual(config);
      expect(list.body.data[0].source).toBe('invoices');

      const analytics = await request(app).get('/api/v1/reports/saved-views').set(auth(a, 'ACCOUNTANT'));
      expect(analytics.body.data.items.map((v: { id: string }) => v.id)).not.toContain(savedId);

      const upd = await request(app).put(`${base}/saved/${savedId}`).set(auth(a, 'ACCOUNTANT')).send({ name: 'Unpaid (renamed)' });
      expect(upd.status).toBe(200);
      expect(upd.body.data.name).toBe('Unpaid (renamed)');
      // Changing the source would break the schedule's recipient check.
      expect((await request(app).put(`${base}/saved/${savedId}`).set(auth(a, 'ACCOUNTANT')).send({ config: { source: 'students', columns: ['student_id'] } })).status).toBe(422);
      // A bad column in a saved config is refused like a preview.
      expect((await request(app).post(`${base}/saved`).set(auth(a, 'ACCOUNTANT')).send({ name: 'x', config: { source: 'invoices', columns: ['nope'] } })).status).toBe(422);
      // School B can't see it.
      const other = await request(app).put(`${base}/saved/${savedId}`).set(auth(b, 'ADMIN')).send({ name: 'hijack' });
      expect(other.status).toBe(404);
    });

    it('offers as recipients only staff holding the source’s view right', async () => {
      const r = await request(app).get(`${base}/recipients?source=invoices`).set(auth(a, 'ACCOUNTANT'));
      expect(r.status).toBe(200);
      const emails = r.body.data.map((u: { email: string }) => u.email);
      expect(emails).toContain(mail(a, 'ACCOUNTANT'));
      expect(emails).toContain(mail(a, 'ADMIN'));
      expect(emails).not.toContain(mail(a, 'LIBRARIAN'));
      expect(emails).not.toContain(mail(a, 'STUDENT'));
      expect(emails).not.toContain(mail(b, 'ADMIN'));
    });

    it('422 for a recipient lacking the view right, a non-staff or another school’s user', async () => {
      const send = (recipients: string[]) =>
        request(app).post(`${base}/schedules`).set(auth(a, 'ACCOUNTANT')).send({ savedViewId: savedId, cron: '0 8 * * 1', recipients });
      expect((await send([mail(a, 'LIBRARIAN')])).status).toBe(422);
      expect((await send([mail(a, 'GUARDIAN')])).status).toBe(422);
      expect((await send([mail(b, 'ADMIN')])).status).toBe(422);
      expect((await send(['someone@gmail.com'])).status).toBe(422);
      expect(await prisma.reportSchedule.count({ where: { institutionId: a.institutionId } })).toBe(0);

      const ok = await send([mail(a, 'ACCOUNTANT'), mail(a, 'ADMIN')]);
      expect(ok.status).toBe(201);
      // The general schedules endpoint re-checks a custom report's recipients too.
      const upd = await request(app).put(`/api/v1/reports/schedules/${ok.body.data.id}`).set(auth(a, 'ACCOUNTANT')).send({ recipients: [mail(a, 'LIBRARIAN')] });
      expect(upd.status).toBe(422);

      // Running it renders the custom report (email is in demo mode in tests).
      const run = await request(app).post(`/api/v1/reports/schedules/${ok.body.data.id}/run`).set(auth(a, 'ACCOUNTANT'));
      expect(run.status).toBe(200);
      expect(run.body.data.rows).toBe(3);
    });
  });
});
