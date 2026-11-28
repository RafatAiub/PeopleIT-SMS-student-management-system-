import request from 'supertest';
import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { SYSTEM_DEFAULTS } from '../src/modules/permissions/permissions.catalog';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// T6 branch scoping — a staff user limited to branch X sees and acts only on
// X's students, classes/sections, attendance, invoices and enquiries.
// Unscoped users and ADMIN see everything. Real Postgres (sms_track_t6).
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('T6 branch scoping', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let X: string;
  let Y: string;
  let classX: string;
  let classY: string;
  let sectionY: string;
  let sx: string;
  let sy: string;
  let invX: string;
  let invY: string;
  let enqX: string;
  let enqY: string;
  let enq0: string;
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const get = (f: InstitutionFixture, p: string, role: Role = 'ADMIN') => request(app).get(`/api/v1${p}`).set(auth(f, role));
  const post = (f: InstitutionFixture, p: string, body: object, role: Role = 'ADMIN') => request(app).post(`/api/v1${p}`).set(auth(f, role)).send(body);
  const put = (f: InstitutionFixture, p: string, body: object, role: Role = 'ADMIN') => request(app).put(`/api/v1${p}`).set(auth(f, role)).send(body);
  const patch = (f: InstitutionFixture, p: string, body: object, role: Role = 'ADMIN') => request(app).patch(`/api/v1${p}`).set(auth(f, role)).send(body);
  const del = (f: InstitutionFixture, p: string, role: Role = 'ADMIN') => request(app).delete(`/api/v1${p}`).set(auth(f, role));
  const ids = (res: request.Response): string[] => (res.body.data as { id: string }[]).map((r) => r.id);
  const limit = (role: Role, branchIds: string[]) => put(a, `/permissions/users/${a.usersByRole[role].userId}/access`, { branchIds });
  let seq = 0;

  beforeAll(async () => {
    clearAccessCache();
    a = await createTestInstitution('branch-a');
    b = await createTestInstitution('branch-b');
    const i = a.institutionId;
    X = (await prisma.branch.create({ data: { institutionId: i, name: 'Mirpur campus' } })).id;
    Y = (await prisma.branch.create({ data: { institutionId: i, name: 'Uttara campus' } })).id;
    classX = (await prisma.class.create({ data: { branchId: X, name: 'Class 6', level: 6 } })).id;
    classY = (await prisma.class.create({ data: { branchId: Y, name: 'Class 6', level: 6 } })).id;
    const sectionX = (await prisma.section.create({ data: { classId: classX, name: 'A' } })).id;
    sectionY = (await prisma.section.create({ data: { classId: classY, name: 'A' } })).id;
    const mk = async (classId: string, sectionId: string) =>
      (await prisma.student.create({ data: { institutionId: i, studentId: `T6-${++seq}-${a.slug}`.slice(0, 60), firstName: 'Kid', lastName: `B${seq}`, classId, sectionId } })).id;
    sx = await mk(classX, sectionX);
    sy = await mk(classY, sectionY);
    const inv = async (studentId: string) =>
      (
        await prisma.invoice.create({
          data: { institutionId: i, studentId, invoiceNo: `INV-T6-${++seq}-${a.slug}`.slice(0, 60), totalAmount: 500, paidAmount: 0, dueAmount: 500, dueDate: new Date('2026-12-01'), status: 'UNPAID' },
        })
      ).id;
    invX = await inv(sx);
    invY = await inv(sy);
    await prisma.attendance.createMany({
      data: [sx, sy].map((studentId) => ({ institutionId: i, studentId, date: new Date('2026-10-01'), status: 'PRESENT' })),
    });
    const enq = async (branchId: string | null) =>
      (await prisma.admissionEnquiry.create({ data: { institutionId: i, studentName: `E${++seq}`, phone: '01711000222', branchId } })).id;
    enqX = await enq(X);
    enqY = await enq(Y);
    enq0 = await enq(null);
  });

  afterAll(async () => {
    for (const f of [a, b]) {
      if (!f) continue;
      await prisma.attendance.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.admissionEnquiry.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.userBranch.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.user.updateMany({ where: { institutionId: f.institutionId }, data: { customRoleId: null } });
      await prisma.customRole.deleteMany({ where: { institutionId: f.institutionId } });
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  });

  it('unscoped staff see every branch (today)', async () => {
    const r = await get(a, '/students?pageSize=100', 'ACCOUNTANT');
    expect(r.status).toBe(200);
    expect(ids(r)).toEqual(expect.arrayContaining([sx, sy]));
  });

  it('ADMIN limits a staff user to a branch; audit-logged; shown in /me/permissions', async () => {
    const r = await limit('ACCOUNTANT', [X]);
    expect(r.status).toBe(200);
    expect(r.body.data.branchIds).toEqual([X]);
    const me = await get(a, '/me/permissions', 'ACCOUNTANT');
    expect(me.body.data.branchIds).toEqual([X]);
    expect(me.body.data.branches).toEqual([expect.objectContaining({ id: X, name: 'Mirpur campus' })]);
    const audit = await prisma.auditLog.findFirst({ where: { institutionId: a.institutionId, action: 'USER_ACCESS_UPDATE', resourceId: a.usersByRole.ACCOUNTANT.userId } });
    expect(audit?.metadata).toMatchObject({ branches: { from: [], to: [X] } });
  });

  it('a scoped user only sees their branch: students, look-ups, invoices', async () => {
    const list = await get(a, '/students?pageSize=100', 'ACCOUNTANT');
    expect(ids(list)).toContain(sx);
    expect(ids(list)).not.toContain(sy);
    expect((await get(a, `/students/${sx}`, 'ACCOUNTANT')).status).toBe(200);
    expect((await get(a, `/students/${sy}`, 'ACCOUNTANT')).status).toBe(404);

    const inv = await get(a, '/fees/invoices?pageSize=100', 'ACCOUNTANT');
    expect(inv.status).toBe(200);
    expect(ids(inv)).toContain(invX);
    expect(ids(inv)).not.toContain(invY);
    expect((await get(a, `/fees/invoices/${invY}`, 'ACCOUNTANT')).status).toBe(404);

    // ADMIN and other staff are unaffected.
    expect(ids(await get(a, '/students?pageSize=100'))).toEqual(expect.arrayContaining([sx, sy]));
    expect(ids(await get(a, '/students?pageSize=100', 'LIBRARIAN'))).toEqual(expect.arrayContaining([sx, sy]));
  });

  it('classes, sections and attendance follow the branch', async () => {
    await limit('TEACHER', [X]);
    const classes = await get(a, '/students/meta/classes', 'TEACHER');
    expect(classes.status).toBe(200);
    const json = JSON.stringify(classes.body.data);
    expect(json).toContain(classX);
    expect(json).not.toContain(classY);
    const sections = await get(a, `/students/meta/sections?classId=${classY}`, 'TEACHER');
    expect(JSON.stringify(sections.body.data ?? [])).not.toContain(sectionY);
    const att = await prisma.attendance.count({ where: { institutionId: a.institutionId } });
    expect(att).toBe(2); // the raw rows are still there
  });

  it('a scoped user cannot put a student into another branch', async () => {
    const r = await post(
      a,
      '/students',
      { studentId: `T6-NEW-${a.slug}`.slice(0, 60), firstName: 'New', lastName: 'Kid', email: `t6new.${a.slug}@test.local`, password: 'Passw0rd!x', classId: classY, sectionId: sectionY },
      'TEACHER',
    );
    expect([403, 404]).toContain(r.status);
    expect(await prisma.student.count({ where: { institutionId: a.institutionId, firstName: 'New' } })).toBe(0);
    const move = await put(a, `/students/${sx}`, { classId: classY, sectionId: sectionY }, 'TEACHER');
    expect([403, 404]).toContain(move.status);
    expect((await prisma.student.findUnique({ where: { id: sx } }))?.classId).toBe(classX);
  });

  it('enquiries: own branch plus the unfiled pool; new ones are filed under the single branch', async () => {
    const role = await post(a, '/permissions/roles/custom', {
      name: 'Admission desk',
      baseRole: 'ACCOUNTANT',
      rights: { ...SYSTEM_DEFAULTS.ACCOUNTANT, admissions: ['view', 'create', 'edit'] },
    });
    expect(role.status).toBe(201);
    await put(a, `/permissions/users/${a.usersByRole.ACCOUNTANT.userId}/access`, { customRoleId: role.body.data.id });
    const list = await get(a, '/enquiries?pageSize=100', 'ACCOUNTANT');
    expect(list.status).toBe(200);
    expect(ids(list)).toEqual(expect.arrayContaining([enqX, enq0]));
    expect(ids(list)).not.toContain(enqY);
    expect((await get(a, `/enquiries/${enqY}`, 'ACCOUNTANT')).status).toBe(404);

    const created = await post(a, '/enquiries', { studentName: 'Walk-in', phone: '01711000333' }, 'ACCOUNTANT');
    expect(created.status).toBe(201);
    expect(created.body.data.branchId).toBe(X);
    const wrong = await post(a, '/enquiries', { studentName: 'Other', phone: '01711000444', branchId: Y }, 'ACCOUNTANT');
    expect(wrong.status).toBe(403);
    const moveAway = await put(a, `/enquiries/${enqX}`, { branchId: Y }, 'ACCOUNTANT');
    expect(moveAway.status).toBe(403);
    // ADMIN can file under any branch and filter by branch.
    expect((await put(a, `/enquiries/${enq0}`, { branchId: Y })).status).toBe(200);
    const filtered = await get(a, `/enquiries?branchId=${Y}&pageSize=100`);
    expect(ids(filtered).sort()).toEqual([enq0, enqY].sort());
    await put(a, `/enquiries/${enq0}`, { branchId: null });
  });

  it('admin student list filters by branch (class-based)', async () => {
    const r = await get(a, `/students?branchId=${Y}&pageSize=100`);
    expect(ids(r)).toContain(sy);
    expect(ids(r)).not.toContain(sx);
  });

  it('only staff can be limited, only to this school’s branches', async () => {
    expect((await limit('ADMIN', [X])).status).toBe(422);
    expect((await limit('STUDENT', [X])).status).toBe(422);
    const other = await prisma.branch.create({ data: { institutionId: b.institutionId, name: 'B main' } });
    expect((await limit('LIBRARIAN', [other.id])).status).toBe(422);
    expect((await put(b, `/permissions/users/${a.usersByRole.LIBRARIAN.userId}/access`, { branchIds: [] })).status).toBe(404);
  });

  it('a branch with staff limited to it cannot be deleted (would widen their access)', async () => {
    const empty = await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'Empty campus' } });
    await limit('LIBRARIAN', [empty.id]);
    expect((await del(a, `/branches/${empty.id}`)).status).toBe(409);
    await limit('LIBRARIAN', []);
    expect((await del(a, `/branches/${empty.id}`)).status).toBe(200);
  });

  it('branches keep a Bangla name', async () => {
    const r = await patch(a, `/branches/${X}`, { nameBn: 'মিরপুর ক্যাম্পাস' });
    expect(r.status).toBe(200);
    expect(r.body.data.nameBn).toBe('মিরপুর ক্যাম্পাস');
  });

  it('clearing the limit restores every branch', async () => {
    await limit('ACCOUNTANT', []);
    await limit('TEACHER', []);
    const r = await get(a, '/students?pageSize=100', 'ACCOUNTANT');
    expect(ids(r)).toEqual(expect.arrayContaining([sx, sy]));
  });
});
