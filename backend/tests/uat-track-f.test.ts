import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { BulkImportRowDto } from '../src/modules/students/student.dto';
import { readImportSheet } from '../src/modules/students/student.controller';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Track F — remaining UAT bugs, each server-side fix proven through the API.
// Bug IDs refer to docs/qa/BUG_TRACKER.csv.
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('Track F UAT bug fixes', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  let yearId: string;
  let classId: string;

  beforeAll(async () => {
    a = await createTestInstitution('tfa');
    b = await createTestInstitution('tfb');
    clearAccessCache();
    const year = await prisma.academicYear.create({
      data: { institutionId: a.institutionId, label: '2026', startDate: new Date('2026-01-01'), endDate: new Date('2026-12-31'), isCurrent: true },
    });
    yearId = year.id;
    const branch = await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'Main' } });
    const cls = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 8' } });
    classId = cls.id;
    await prisma.student.update({ where: { id: a.studentId }, data: { classId, firstName: 'Arian', lastName: 'Rahman' } });
  }, 60_000);

  afterAll(async () => {
    for (const f of [a, b].filter(Boolean)) {
      const where = { institutionId: f.institutionId };
      await prisma.event.deleteMany({ where }).catch(() => {});
      await prisma.examTimetable.deleteMany({ where }).catch(() => {});
      await prisma.exam.deleteMany({ where }).catch(() => {});
      await prisma.subject.deleteMany({ where }).catch(() => {});
      await prisma.studentDocument.deleteMany({ where: { student: { institutionId: f.institutionId } } }).catch(() => {});
      await prisma.backupCode.deleteMany({ where: { user: { institutionId: f.institutionId } } }).catch(() => {});
      await prisma.refreshToken.deleteMany({ where: { user: { institutionId: f.institutionId } } }).catch(() => {});
      await prisma.academicYear.deleteMany({ where }).catch(() => {});
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  }, 60_000);

  // ── B006 ────────────────────────────────────────────────────────────────
  it('B006: an all-day event (null times, venue, description) is created', async () => {
    const res = await request(app).post('/api/v1/events').set(auth(a, 'ADMIN')).send({
      title: 'Sports day',
      description: null,
      academicYearId: yearId,
      category: 'OTHER',
      type: 'SINGLE',
      startDate: '2026-12-20',
      startTime: null,
      endTime: null,
      venue: null,
      audience: ['STUDENTS', 'GUARDIANS'],
      notify: false,
    });
    expect({ status: res.status, body: res.body?.message }).toMatchObject({ status: 201 });
    expect(res.body.data.startTime).toBeNull();
  });

  // ── B007 ────────────────────────────────────────────────────────────────
  describe('B007: exam routine for students and guardians', () => {
    beforeAll(async () => {
      const exam = await prisma.exam.create({ data: { institutionId: a.institutionId, name: 'Final', academicYearId: yearId } });
      const subject = await prisma.subject.create({ data: { institutionId: a.institutionId, name: 'Bangla' } });
      await prisma.examTimetable.create({
        data: {
          institutionId: a.institutionId, examId: exam.id, classId, subjectId: subject.id,
          totalMarks: 100, passingMarks: 33, date: new Date('2026-12-15'), startTime: '10:00', endTime: '13:00',
        },
      });
      // Another class's routine must not leak.
      const other = await prisma.class.create({ data: { branchId: (await prisma.class.findUniqueOrThrow({ where: { id: classId } })).branchId, name: 'Class 9' } });
      await prisma.examTimetable.create({
        data: {
          institutionId: a.institutionId, examId: exam.id, classId: other.id, subjectId: subject.id,
          totalMarks: 100, passingMarks: 33, date: new Date('2026-12-16'), startTime: '10:00', endTime: '13:00',
        },
      });
    });

    it('a student reads only their own class routine', async () => {
      const res = await request(app).get('/api/v1/exams/timetable/mine').set(auth(a, 'STUDENT'));
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].entries).toHaveLength(1);
      expect(res.body.data[0].entries[0].classId).toBe(classId);
    });

    it("a guardian reads their child's routine", async () => {
      const res = await request(app).get('/api/v1/exams/timetable/mine').set(auth(a, 'GUARDIAN'));
      expect(res.status).toBe(200);
      expect(res.body.data[0].studentId).toBe(a.studentId);
      expect(res.body.data[0].entries).toHaveLength(1);
    });

    it("another school's guardian sees nothing of school A", async () => {
      const res = await request(app).get('/api/v1/exams/timetable/mine').set(auth(b, 'GUARDIAN'));
      expect(res.status).toBe(200);
      expect(res.body.data.every((s: { entries: unknown[] }) => s.entries.length === 0)).toBe(true);
    });

    it('staff keep using the full timetable; the "mine" route is family-only', async () => {
      const res = await request(app).get('/api/v1/exams/timetable/mine').set(auth(a, 'TEACHER'));
      expect(res.status).toBe(403);
    });
  });

  // ── B022 ────────────────────────────────────────────────────────────────
  it('B022: a student document accepts an uploaded file URL and refuses base64', async () => {
    const ok = await request(app).post(`/api/v1/students/${a.studentId}/documents`).set(auth(a, 'ADMIN'))
      .send({ name: 'birth.pdf', type: 'BIRTH_CERT', fileUrl: '/api/v1/files/abc123/open', mimeType: 'application/pdf' });
    expect(ok.status).toBe(201);
    const bad = await request(app).post(`/api/v1/students/${a.studentId}/documents`).set(auth(a, 'ADMIN'))
      .send({ name: 'birth.pdf', type: 'BIRTH_CERT', fileUrl: 'data:application/pdf;base64,AAAA' });
    expect(bad.status).toBe(422);
  });

  // ── B024 / B025 ─────────────────────────────────────────────────────────
  describe('B024/B025: bulk import reads CSV and Excel cells as typed', () => {
    it('the row DTO accepts numeric roll/phone cells and restores the leading zero', () => {
      const out = BulkImportRowDto.parse({ studentId: 7001, firstName: 'Rafi', lastName: 'Hasan', rollNumber: 52, phone: 1711111001, dateOfBirth: '2018-04-12' });
      expect(out.rollNumber).toBe('52');
      expect(out.phone).toBe('01711111001');
      expect(out.studentId).toBe('7001');
      expect((out.dateOfBirth as Date).toISOString().slice(0, 10)).toBe('2018-04-12');
    });

    it('a UTF-8 CSV keeps Bangla names, leading zeros and ISO dates', () => {
      const csv = '﻿studentId,firstName,lastName,rollNumber,dateOfBirth,phone\nS-1,রাফি,হাসান,51,2018-04-12,01711111001\n';
      const rows = readImportSheet(Buffer.from(csv, 'utf8'), 'students.csv') as Array<Record<string, unknown>>;
      expect(rows[0].firstName).toBe('রাফি');
      expect(String(rows[0].phone)).toBe('01711111001');
      expect(String(rows[0].dateOfBirth)).toBe('2018-04-12');
      const parsed = BulkImportRowDto.safeParse(rows[0]);
      expect(parsed.success).toBe(true);
    });

    it('POST /students/bulk-import imports a CSV row end to end', async () => {
      const csv = 'studentId,firstName,lastName,rollNumber,dateOfBirth,phone\nTF-CSV-1,সাদিয়া,ইসলাম,51,2018-04-12,01711111002\n';
      const res = await request(app).post('/api/v1/students/bulk-import').set(auth(a, 'ADMIN'))
        .attach('file', Buffer.from(csv, 'utf8'), { filename: 'students.csv', contentType: 'text/csv' });
      expect([200, 201]).toContain(res.status);
      expect(res.body.data.successCount).toBe(1);
      const s = await prisma.student.findFirst({ where: { institutionId: a.institutionId, studentId: 'TF-CSV-1' } });
      expect(s?.firstName).toBe('সাদিয়া');
      expect(s?.rollNumber).toBe('51');
    });
  });

  // ── B026 ────────────────────────────────────────────────────────────────
  it('B026: student search finds a full name (first + last)', async () => {
    const res = await request(app).get('/api/v1/students').query({ search: 'Arian Rahman' }).set(auth(a, 'ADMIN'));
    expect(res.status).toBe(200);
    const ids = (res.body.data as Array<{ id: string }>).map((s) => s.id);
    expect(ids).toContain(a.studentId);
    const none = await request(app).get('/api/v1/students').query({ search: 'Arian Nobody' }).set(auth(a, 'ADMIN'));
    expect((none.body.data as unknown[]).length).toBe(0);
  });

  // ── B047 / B049 ─────────────────────────────────────────────────────────
  it('B047: MANAGEMENT on the default grid can load the school overview', async () => {
    const res = await request(app).get('/api/v1/reports/admin-overview').set(auth(a, 'MANAGEMENT'));
    expect(res.status).toBe(200);
  });

  it('B049: reports dashboard counts active teachers and part-payments', async () => {
    await prisma.invoice.create({
      data: {
        institutionId: a.institutionId, studentId: a.studentId, invoiceNo: `TF-${Date.now()}`,
        totalAmount: 1000, paidAmount: 400, dueAmount: 600, status: 'PARTIAL', dueDate: new Date('2026-12-31'),
      },
    });
    const res = await request(app).get('/api/v1/reports/dashboard').set(auth(a, 'ADMIN'));
    expect(res.status).toBe(200);
    expect(res.body.data.totalTeachers).toBe(1);
    expect(Number(res.body.data.totalRevenue)).toBe(400);
    expect(res.body.data.attendanceTrend.every((v: number | null) => v === null)).toBe(true);
  });

  // ── B009 ────────────────────────────────────────────────────────────────
  it('B009: "My Hifz" can read the Quran reference as a student', async () => {
    await request(app).put('/api/v1/institution/modules').set(auth(a, 'ADMIN')).send({ modules: { 'islamic.hifz': true } });
    const res = await request(app).get('/api/v1/hifz/quran').set(auth(a, 'STUDENT'));
    expect(res.status).toBe(200);
  });

  // ── B078 ────────────────────────────────────────────────────────────────
  describe('B078: admin resets a user\'s two-step verification and password', () => {
    const teacherId = () => a.usersByRole.TEACHER.userId;

    it('turns off 2FA, clears backup codes and signs the user out', async () => {
      await prisma.user.update({ where: { id: teacherId() }, data: { twoFactorEnabled: true, twoFactorMethod: 'EMAIL' } });
      await prisma.backupCode.create({ data: { userId: teacherId(), codeHash: 'x' } });
      const res = await request(app).post(`/api/v1/users/${teacherId()}/reset-2fa`).set(auth(a, 'ADMIN')).send({});
      expect(res.status).toBe(200);
      const u = await prisma.user.findUniqueOrThrow({ where: { id: teacherId() }, select: { twoFactorEnabled: true } });
      expect(u.twoFactorEnabled).toBe(false);
      expect(await prisma.backupCode.count({ where: { userId: teacherId() } })).toBe(0);
    });

    it('sets a new password that works, shown once', async () => {
      const res = await request(app).post(`/api/v1/users/${teacherId()}/reset-password`).set(auth(a, 'ADMIN')).send({});
      expect(res.status).toBe(200);
      const pw = res.body.data.password as string;
      expect(pw.length).toBeGreaterThanOrEqual(12);
      const u = await prisma.user.findUniqueOrThrow({ where: { id: teacherId() }, select: { passwordHash: true } });
      expect(await bcrypt.compare(pw, u.passwordHash)).toBe(true);
    });

    it('refuses non-admins, other admins, and other schools', async () => {
      expect((await request(app).post(`/api/v1/users/${a.usersByRole.STUDENT.userId}/reset-2fa`).set(auth(a, 'TEACHER')).send({})).status).toBe(403);
      const otherAdmin = await prisma.user.create({
        data: { institutionId: a.institutionId, email: `admin2.${a.slug}@test.local`, passwordHash: 'x', role: 'ADMIN', firstName: 'A', lastName: 'B' },
      });
      expect((await request(app).post(`/api/v1/users/${otherAdmin.id}/reset-password`).set(auth(a, 'ADMIN')).send({})).status).toBe(403);
      expect((await request(app).post(`/api/v1/users/${b.usersByRole.TEACHER.userId}/reset-2fa`).set(auth(a, 'ADMIN')).send({})).status).toBe(404);
    });
  });
});
