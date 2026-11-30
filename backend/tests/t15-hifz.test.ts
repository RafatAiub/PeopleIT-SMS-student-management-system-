import request from 'supertest';
import app from '../src/app';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// T15 Hifz tracker — API + DB behaviour on a real Postgres copy.
//   DATABASE_URL=...sms_track_t15 SKIP_DOTENV=true BACKGROUND_JOBS=false \
//   npx jest --runInBand tests/t15-hifz.test.ts
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('T15 hifz tracker', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let s1: string; // fixture student (guardian-linked)
  let s2: string; // not linked to the guardian
  let sB: string; // other tenant
  let halaqaA: string; // teacher = TEACHER
  let halaqaB: string; // teacher = nobody (admin-only)
  let enrollS1: string;

  const auth = (f: InstitutionFixture, role: Role = 'ADMIN') => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const api = {
    get: (f: InstitutionFixture, path: string, role: Role = 'ADMIN') => request(app).get(`/api/v1/hifz${path}`).set(auth(f, role)),
    post: (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).post(`/api/v1/hifz${path}`).set(auth(f, role)).send(body),
    put: (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).put(`/api/v1/hifz${path}`).set(auth(f, role)).send(body),
    patch: (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).patch(`/api/v1/hifz${path}`).set(auth(f, role)).send(body),
    del: (f: InstitutionFixture, path: string, role: Role = 'ADMIN') => request(app).delete(`/api/v1/hifz${path}`).set(auth(f, role)),
  };
  const enable = async (f: InstitutionFixture, on: boolean) => {
    const res = await request(app).put('/api/v1/institution/modules').set(auth(f)).send({ modules: { 'islamic.hifz': on } });
    expect(res.status).toBe(200);
  };
  const D = '2026-11-10';
  const sabaq = (studentId: string, extra: object = {}) => ({
    studentId,
    type: 'SABAQ',
    status: 'DONE',
    fromSurah: 114,
    fromAyah: 1,
    toSurah: 114,
    toAyah: 6,
    mistakes: 1,
    ...extra,
  });

  beforeAll(async () => {
    a = await createTestInstitution('hifz-a');
    b = await createTestInstitution('hifz-b');
    s1 = a.studentId;
    await prisma.student.update({ where: { id: s1 }, data: { firstName: 'Abdullah', lastName: 'Karim', rollNumber: '1' } });
    s2 = (await prisma.student.create({ data: { institutionId: a.institutionId, studentId: `H2-${a.slug}`, firstName: 'Bilal', lastName: 'Hossain', rollNumber: '2' } })).id;
    sB = b.studentId;
  }, 60_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      const where = { institutionId: f.institutionId };
      await prisma.notification.deleteMany({ where: { institutionId: f.institutionId, type: 'HIFZ_PARA_COMPLETED' } }).catch(() => undefined);
      await prisma.hifzEntry.deleteMany({ where }).catch(() => undefined);
      await prisma.hifzParaProgress.deleteMany({ where }).catch(() => undefined);
      await prisma.hifzEnrollment.deleteMany({ where }).catch(() => undefined);
      await prisma.hifzHalaqa.deleteMany({ where }).catch(() => undefined);
      await prisma.hifzSettings.deleteMany({ where }).catch(() => undefined);
    }
    await cleanupInstitution(a);
    await cleanupInstitution(b);
    await disconnectFixtures();
  });

  it('module off (default) -> 403 MODULE_DISABLED for staff, guardians and students', async () => {
    const res = await api.get(a, '/halaqas');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('MODULE_DISABLED');
    expect((await api.get(a, '/me', 'GUARDIAN')).body.code).toBe('MODULE_DISABLED');
    expect((await api.get(a, '/quran', 'TEACHER')).body.code).toBe('MODULE_DISABLED');
  });

  it('serves the exact Qur\'an reference once the module is on', async () => {
    await enable(a, true);
    await enable(b, true);
    const res = await api.get(a, '/quran', 'TEACHER');
    expect(res.status).toBe(200);
    expect(res.body.data.surahs).toHaveLength(114);
    expect(res.body.data.juz).toHaveLength(30);
    expect(res.body.data.surahs.reduce((n: number, s: { ayahCount: number }) => n + s.ayahCount, 0)).toBe(6236);
  });

  it('rights: accountant and librarian are denied; management can read, not write; settings are admin-only', async () => {
    expect((await api.get(a, '/halaqas', 'ACCOUNTANT')).body.code).toBe('PERMISSION_DENIED');
    expect((await api.get(a, '/halaqas', 'LIBRARIAN')).body.code).toBe('PERMISSION_DENIED');
    expect((await api.get(a, '/halaqas', 'MANAGEMENT')).status).toBe(200);
    expect((await api.get(a, '/settings', 'GUARDIAN')).status).toBe(403);
    expect((await api.put(a, '/settings', { usesSabqi: false }, 'TEACHER')).status).toBe(403);
    expect((await api.put(a, '/settings', { usesSabqi: false }, 'MANAGEMENT')).status).toBe(403);
    const def = await api.get(a, '/settings', 'TEACHER');
    expect(def.body.data).toMatchObject({ usesSabqi: true, dailySmsToGuardian: false, defaultDirection: 'BACKWARD' });
    expect(def.body.data.grades).toHaveLength(5);
  });

  it('settings: admin updates a partial config; grades validated', async () => {
    const bad = await api.put(a, '/settings', { grades: [{ key: 'x y', label: 'X', labelBn: 'X' }] });
    expect(bad.status).toBe(422);
    const ok = await api.put(a, '/settings', { dailySmsToGuardian: true });
    expect(ok.status).toBe(200);
    expect(ok.body.data.dailySmsToGuardian).toBe(true);
    expect(ok.body.data.usesSabqi).toBe(true);
    await api.put(a, '/settings', { dailySmsToGuardian: false });
    // other tenant untouched
    expect((await api.get(b, '/settings')).body.data.dailySmsToGuardian).toBe(false);
  });

  it('halaqas: create with teacher, teacher scoping, tenant isolation, delete rules', async () => {
    const h1 = await api.post(a, '/halaqas', { name: 'Hifz Morning', teacherId: a.usersByRole.TEACHER.userId });
    expect(h1.status).toBe(201);
    halaqaA = h1.body.data.id;
    expect(h1.body.data.teacher.id).toBe(a.usersByRole.TEACHER.userId);
    const h2 = await api.post(a, '/halaqas', { name: 'Hifz Evening' });
    halaqaB = h2.body.data.id;

    // a teacher sees only their halaqa
    const mine = await api.get(a, '/halaqas', 'TEACHER');
    expect(mine.body.data.map((h: { id: string }) => h.id)).toEqual([halaqaA]);
    const all = await api.get(a, '/halaqas');
    expect(all.body.data).toHaveLength(2);
    expect((await api.get(a, `/halaqas/${halaqaB}/students`, 'TEACHER')).status).toBe(404);
    expect((await api.patch(a, `/halaqas/${halaqaB}`, { name: 'X' }, 'TEACHER')).status).toBe(404);

    // a teacher creating a halaqa is always its teacher
    const own = await api.post(a, '/halaqas', { name: 'Teacher made' }, 'TEACHER');
    expect(own.body.data.teacherId).toBe(a.usersByRole.TEACHER.userId);
    expect((await api.post(a, '/halaqas', { name: 'Steal', teacherId: a.usersByRole.ADMIN.userId }, 'TEACHER')).status).toBe(403);
    await api.del(a, `/halaqas/${own.body.data.id}`);

    // tenant isolation
    expect((await api.get(b, `/halaqas/${halaqaA}/students`)).status).toBe(404);
    expect((await api.patch(b, `/halaqas/${halaqaA}`, { name: 'Hijack' })).status).toBe(404);
    expect((await api.del(b, `/halaqas/${halaqaA}`)).status).toBe(404);
    expect((await api.get(b, '/halaqas')).body.data).toEqual([]);
    // a foreign teacher id is refused
    expect((await api.post(a, '/halaqas', { name: 'X', teacherId: b.usersByRole.TEACHER.userId })).status).toBe(404);
    // a teacher cannot delete (admin only)
    expect((await api.del(a, `/halaqas/${halaqaA}`, 'TEACHER')).status).toBe(403);
  });

  it('enrollment: one active enrollment per student, 409 lists them; foreign students refused', async () => {
    const add = await api.post(a, `/halaqas/${halaqaA}/students`, { studentIds: [s1, s2], startDate: '2026-11-01' }, 'TEACHER');
    expect(add.status).toBe(201);
    expect(add.body.data).toHaveLength(2);
    expect(add.body.data[0].direction).toBe('BACKWARD');
    enrollS1 = add.body.data.find((e: { studentId: string }) => e.studentId === s1).id;

    // idempotent in the same halaqa
    expect((await api.post(a, `/halaqas/${halaqaA}/students`, { studentIds: [s1], startDate: '2026-11-01' })).status).toBe(201);
    expect(await prisma.hifzEnrollment.count({ where: { institutionId: a.institutionId, studentId: s1 } })).toBe(1);

    // already ACTIVE elsewhere -> 409 naming them
    const dupe = await api.post(a, `/halaqas/${halaqaB}/students`, { studentIds: [s1], startDate: '2026-11-01' });
    expect(dupe.status).toBe(409);
    expect(dupe.body.message).toContain('Abdullah Karim');
    // other tenant's student
    expect((await api.post(a, `/halaqas/${halaqaB}/students`, { studentIds: [sB], startDate: '2026-11-01' })).status).toBe(404);
    // another tenant cannot add to our halaqa
    expect((await api.post(b, `/halaqas/${halaqaA}/students`, { studentIds: [sB], startDate: '2026-11-01' })).status).toBe(404);

    // pause -> can join another halaqa; resuming then conflicts
    expect((await api.patch(a, `/enrollments/${enrollS1}`, { status: 'PAUSED' })).body.data.status).toBe('PAUSED');
    expect((await api.post(a, `/halaqas/${halaqaB}/students`, { studentIds: [s1], startDate: '2026-11-02' })).status).toBe(201);
    expect((await api.patch(a, `/enrollments/${enrollS1}`, { status: 'ACTIVE' })).status).toBe(409);
    // move back: delete the other enrollment, resume
    const other = await prisma.hifzEnrollment.findFirstOrThrow({ where: { halaqaId: halaqaB, studentId: s1 } });
    expect((await api.del(a, `/enrollments/${other.id}`)).status).toBe(200);
    const resumed = await api.patch(a, `/enrollments/${enrollS1}`, { status: 'ACTIVE' });
    expect(resumed.status).toBe(200);
    expect(resumed.body.data.status).toBe('ACTIVE');

    const roster = await api.get(a, `/halaqas/${halaqaA}/students`, 'TEACHER');
    expect(roster.body.data).toHaveLength(2);
    expect(roster.body.data[0]).toMatchObject({ memorizedParas: 0, percent: 0 });
    expect(roster.body.data[0].student.name).toBe('Abdullah Karim');
  });

  it('daily: upsert is idempotent, validates ranges and enrolment, returns lastSabaq', async () => {
    const put = (entries: object[], role: Role = 'TEACHER', halaqaId = halaqaA, date = D) => api.put(a, '/daily', { halaqaId, date, entries }, role);

    const first = await put([sabaq(s1), { studentId: s1, type: 'SABQI', status: 'DONE', para: 30 }, { studentId: s2, type: 'SABAQ', status: 'ABSENT' }]);
    expect(first.status).toBe(200);
    expect(first.body.data.saved).toBe(3);
    expect(first.body.data.entries[0].recordedBy.id).toBe(a.usersByRole.TEACHER.userId);

    // same payload again: no duplicates, update in place
    const again = await put([sabaq(s1, { mistakes: 3, grade: 'MUMTAZ' })]);
    expect(again.status).toBe(200);
    expect(await prisma.hifzEntry.count({ where: { institutionId: a.institutionId, studentId: s1, type: 'SABAQ' } })).toBe(1);
    const row = await prisma.hifzEntry.findFirstOrThrow({ where: { studentId: s1, type: 'SABAQ' } });
    expect(row.mistakes).toBe(3);
    expect(row.grade).toBe('MUMTAZ');

    // validation
    expect((await put([sabaq(s1, { toAyah: 7 })])).status).toBe(422); // 114:7 does not exist
    expect((await put([sabaq(s1, { fromSurah: 114, toSurah: 113, toAyah: 1 })])).status).toBe(422); // reversed
    expect((await put([sabaq(s1, { fromAyah: undefined })])).status).toBe(422); // half a range
    expect((await put([sabaq(s1, { grade: 'WOW' })])).status).toBe(422);
    expect((await put([sabaq(sB)])).status).toBe(422); // not enrolled (foreign student)
    expect((await put([sabaq(s1)], 'TEACHER', halaqaB)).status).toBe(404); // not the teacher's halaqa
    expect((await api.put(b, '/daily', { halaqaId: halaqaA, date: D, entries: [sabaq(sB)] }, 'ADMIN')).status).toBe(404);
    expect((await put([sabaq(s1)], 'MANAGEMENT')).status).toBe(200);
    expect((await put([sabaq(s1)], 'ACCOUNTANT')).status).toBe(403);
    expect((await put([sabaq(s1)], 'GUARDIAN')).status).toBe(403);

    // next day: GET prefills lastSabaq
    const day2 = await api.get(a, `/daily?halaqaId=${halaqaA}&date=2026-11-11`, 'TEACHER');
    expect(day2.status).toBe(200);
    expect(day2.body.data.halaqa.name).toBe('Hifz Morning');
    const r1 = day2.body.data.rows.find((r: { student: { id: string } }) => r.student.id === s1);
    expect(r1.entries).toEqual({});
    expect(r1.lastSabaq).toMatchObject({ date: D, toSurah: 114, toAyah: 6 });
    // s2 was absent, no range -> no lastSabaq
    expect(day2.body.data.rows.find((r: { student: { id: string } }) => r.student.id === s2).lastSabaq).toBeUndefined();
    const sameDay = await api.get(a, `/daily?halaqaId=${halaqaA}&date=${D}`, 'TEACHER');
    expect(Object.keys(sameDay.body.data.rows[0].entries).sort()).toEqual(['SABAQ', 'SABQI']);
    expect((await api.get(a, `/daily?halaqaId=${halaqaB}&date=${D}`, 'TEACHER')).status).toBe(404);

    // settings can switch Sabqi off
    await api.put(a, '/settings', { usesSabqi: false });
    expect((await put([{ studentId: s1, type: 'SABQI', status: 'DONE', para: 30 }])).status).toBe(422);
    await api.put(a, '/settings', { usesSabqi: true });
  });

  it('entries: delete is tenant-safe and teacher-scoped', async () => {
    const e = await prisma.hifzEntry.findFirstOrThrow({ where: { studentId: s2, type: 'SABAQ' } });
    expect((await api.del(b, `/entries/${e.id}`)).status).toBe(404);
    expect((await api.del(a, `/entries/${e.id}`, 'MANAGEMENT')).status).toBe(403);
    // an entry in another teacher's halaqa is invisible to the teacher
    const foreign = await prisma.hifzEntry.create({
      data: { institutionId: a.institutionId, studentId: s2, halaqaId: halaqaB, date: new Date('2026-10-01T00:00:00Z'), type: 'SABAQ', status: 'ABSENT', recordedById: a.usersByRole.ADMIN.userId },
    });
    expect((await api.del(a, `/entries/${foreign.id}`, 'TEACHER')).status).toBe(404);
    expect((await api.del(a, `/entries/${foreign.id}`)).status).toBe(204);
    expect((await api.del(a, `/entries/${e.id}`, 'TEACHER')).status).toBe(204);
    expect(await prisma.hifzEntry.count({ where: { id: e.id } })).toBe(0);
  });

  it('para progress: memorized + test, guardian notified once, undo with NOT_STARTED, progress shape', async () => {
    const mem = await api.put(a, `/students/${s1}/paras/30`, { status: 'MEMORIZED' }, 'TEACHER');
    expect(mem.status).toBe(200);
    expect(mem.body.data).toMatchObject({ para: 30, status: 'MEMORIZED' });
    expect(mem.body.data.completedAt).toBeTruthy();

    // in-app notification row for the linked guardian and the student
    const guardianUserId = a.usersByRole.GUARDIAN.userId;
    let rows: Array<{ recipientUserId: string }> = [];
    for (let i = 0; i < 40 && rows.length < 2; i++) {
      rows = await prisma.notification.findMany({ where: { institutionId: a.institutionId, type: 'HIFZ_PARA_COMPLETED' } });
      if (rows.length < 2) await new Promise((r) => setTimeout(r, 150));
    }
    expect(rows.map((r) => r.recipientUserId)).toEqual(expect.arrayContaining([guardianUserId, a.usersByRole.STUDENT.userId]));

    // test the para: no second notification
    const tested = await api.put(a, `/students/${s1}/paras/30`, { status: 'TESTED', testScore: 92 }, 'TEACHER');
    expect(tested.body.data).toMatchObject({ status: 'TESTED', testScore: 92 });
    await new Promise((r) => setTimeout(r, 400));
    expect(await prisma.notification.count({ where: { institutionId: a.institutionId, type: 'HIFZ_PARA_COMPLETED' } })).toBe(rows.length);

    expect((await api.put(a, `/students/${s1}/paras/31`, { status: 'MEMORIZED' })).status).toBe(422);
    expect((await api.put(a, `/students/${sB}/paras/1`, { status: 'MEMORIZED' })).status).toBe(404); // other tenant
    expect((await api.put(b, `/students/${s1}/paras/1`, { status: 'MEMORIZED' }, 'ADMIN')).status).toBe(404);

    // NOT_STARTED undoes a mistaken tap, silently
    const before = await prisma.notification.count({ where: { institutionId: a.institutionId, type: 'HIFZ_PARA_COMPLETED' } });
    expect((await api.put(a, `/students/${s1}/paras/29`, { status: 'IN_PROGRESS' })).body.data.status).toBe('IN_PROGRESS');
    expect((await api.put(a, `/students/${s1}/paras/28`, { status: 'MEMORIZED' })).status).toBe(200);
    const undo = await api.put(a, `/students/${s1}/paras/28`, { status: 'NOT_STARTED' });
    expect(undo.status).toBe(200);
    expect(undo.body.data).toMatchObject({ para: 28, status: 'NOT_STARTED' });
    expect(await prisma.hifzParaProgress.count({ where: { studentId: s1, para: 28 } })).toBe(0);
    expect((await api.put(a, `/students/${s1}/paras/27`, { status: 'NOT_STARTED' })).status).toBe(200); // nothing to undo is fine
    await new Promise((r) => setTimeout(r, 400));
    // 28 was announced when memorised (one more row per recipient), undo adds none
    const after = await prisma.notification.count({ where: { institutionId: a.institutionId, type: 'HIFZ_PARA_COMPLETED' } });
    expect(after).toBe(before * 2);

    const prog = await api.get(a, `/students/${s1}/progress`, 'TEACHER');
    expect(prog.status).toBe(200);
    const p = prog.body.data;
    expect(p.paras).toHaveLength(30);
    expect(p.paras[29]).toMatchObject({ para: 30, status: 'TESTED', testScore: 92 });
    expect(p.paras[28].status).toBe('IN_PROGRESS');
    expect(p.paras[27].status).toBe('NOT_STARTED');
    expect(p.memorizedParas).toBe(1);
    expect(p.percent).toBe(9);
    expect(p.currentPosition).toEqual({ surah: 114, ayah: 6, para: 30 });
    expect(p.enrollment.halaqa).toMatchObject({ id: halaqaA, name: 'Hifz Morning' });
    expect(p.enrollment.halaqa.teacher.id).toBe(a.usersByRole.TEACHER.userId);
    expect(p.recent.length).toBeGreaterThan(0);
    expect(Array.isArray(p.heatmap)).toBe(true);
    expect(p).toHaveProperty('ayahsLast30Days');
    expect(p).toHaveProperty('estimatedCompletion');

    // teacher scoping on progress: a student outside their halaqas is a 404
    const outsider = await prisma.student.create({ data: { institutionId: a.institutionId, studentId: `H3-${a.slug}`, firstName: 'Out', lastName: 'Sider' } });
    expect((await api.get(a, `/students/${outsider.id}/progress`, 'TEACHER')).status).toBe(404);
    expect((await api.get(a, `/students/${outsider.id}/progress`)).status).toBe(200);
    expect((await api.get(b, `/students/${s1}/progress`)).status).toBe(404);
  });

  it('/me: student sees self, guardian only linked children, staff refused', async () => {
    const stu = await api.get(a, '/me', 'STUDENT');
    expect(stu.status).toBe(200);
    expect(stu.body.data.student.id).toBe(s1);
    expect(stu.body.data.memorizedParas).toBe(1);
    expect((await api.get(a, `/me?studentId=${s2}`, 'STUDENT')).status).toBe(404);

    const g = await api.get(a, '/me', 'GUARDIAN');
    expect(g.status).toBe(200);
    expect(g.body.data.student.id).toBe(s1);
    expect((await api.get(a, `/me?studentId=${s1}`, 'GUARDIAN')).status).toBe(200);
    expect((await api.get(a, `/me?studentId=${s2}`, 'GUARDIAN')).status).toBe(404); // not their child
    expect((await api.get(b, `/me?studentId=${s1}`, 'GUARDIAN')).status).toBe(404); // other tenant's guardian
    expect((await api.get(a, '/me', 'TEACHER')).status).toBe(403);
    // family roles cannot use staff routes
    expect((await api.get(a, `/students/${s1}/progress`, 'GUARDIAN')).status).toBe(403);
  });

  it('monthly report numbers and CSV', async () => {
    // build a known month for s1 and s2 (existing: s1 SABAQ 2026-11-10, SABQI 2026-11-10; s2 none left)
    await api.put(a, '/daily', {
      halaqaId: halaqaA,
      date: '2026-11-12',
      entries: [sabaq(s1, { fromSurah: 113, fromAyah: 1, toSurah: 113, toAyah: 5, mistakes: 5, grade: 'JAYYID' }), { studentId: s2, type: 'SABAQ', status: 'ABSENT' }],
    }, 'TEACHER');
    await prisma.hifzParaProgress.updateMany({ where: { studentId: s1, para: 30 }, data: { completedAt: new Date('2026-11-15T06:00:00Z') } });
    const rep = await api.get(a, `/reports/monthly?halaqaId=${halaqaA}&month=2026-11`, 'TEACHER');
    expect(rep.status).toBe(200);
    expect(rep.body.data.month).toBe('2026-11');
    const r1 = rep.body.data.rows.find((r: { student: { id: string } }) => r.student.id === s1);
    const r2 = rep.body.data.rows.find((r: { student: { id: string } }) => r.student.id === s2);
    // s1: Nov 10 (SABAQ 6 ayahs mistakes 1, SABQI 0), Nov 12 (SABAQ 5 ayahs mistakes 5)
    expect(r1).toMatchObject({ daysPresent: 2, daysAbsent: 0, sabaqDays: 2, newAyahs: 11, parasCompleted: 1 });
    expect(r1.avgMistakes).toBe(2);
    expect(r1.grades).toMatchObject({ MUMTAZ: 0, JAYYID: 1 });
    expect(r2).toMatchObject({ daysPresent: 0, daysAbsent: 1, sabaqDays: 0, newAyahs: 0 });
    // another month is empty
    const oct = await api.get(a, `/reports/monthly?halaqaId=${halaqaA}&month=2026-09`, 'TEACHER');
    expect(oct.body.data.rows.every((r: { daysPresent: number }) => r.daysPresent === 0)).toBe(true);
    expect((await api.get(a, `/reports/monthly?halaqaId=${halaqaB}&month=2026-11`, 'TEACHER')).status).toBe(404);
    expect((await api.get(b, `/reports/monthly?halaqaId=${halaqaA}&month=2026-11`)).status).toBe(404);
    expect((await api.get(a, `/reports/monthly?halaqaId=${halaqaA}&month=2026-13`)).status).toBe(422);

    const csv = await request(app).get(`/api/v1/hifz/reports/monthly.csv?halaqaId=${halaqaA}&month=2026-11`).set(auth(a, 'TEACHER'));
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toContain('hifz-2026-11.csv');
    const lines = csv.text.replace(/^﻿/, '').trim().split(/\r\n/);
    expect(lines[0]).toBe('Roll,Student,Days present,Days absent,Sabaq days,New ayahs,Paras completed,Avg mistakes,Excellent,Very good,Good,Pass,Repeat');
    expect(lines[1]).toBe('1,Abdullah Karim,2,0,2,11,1,2,0,0,1,0,0');
    // export right: an accountant (no hifz) is denied
    expect((await request(app).get(`/api/v1/hifz/reports/monthly.csv?halaqaId=${halaqaA}&month=2026-11`).set(auth(a, 'ACCOUNTANT'))).status).toBe(403);
  });

  it('deletes: halaqa and enrollment with lesson records give 409; archive works', async () => {
    expect((await api.del(a, `/halaqas/${halaqaA}`)).status).toBe(409);
    expect((await api.del(a, `/enrollments/${enrollS1}`)).status).toBe(409);
    const left = await api.patch(a, `/enrollments/${enrollS1}`, { status: 'LEFT' });
    expect(left.body.data.status).toBe('LEFT');
    const completed = await api.patch(a, `/enrollments/${enrollS1}`, { status: 'COMPLETED' });
    expect(completed.body.data.completedAt).toBeTruthy();
    const archived = await api.patch(a, `/halaqas/${halaqaA}`, { active: false }, 'TEACHER');
    expect(archived.body.data.active).toBe(false);
    expect((await api.get(a, '/halaqas?active=true', 'ADMIN')).body.data.map((h: { id: string }) => h.id)).toEqual([halaqaB]);
    // an empty halaqa can be deleted
    expect((await api.del(a, `/halaqas/${halaqaB}`)).status).toBe(200);
  });
});
