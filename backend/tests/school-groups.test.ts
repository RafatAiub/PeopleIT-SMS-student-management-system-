import request from 'supertest';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { env } from '../src/config/env';
import { institutionClock } from '../src/modules/reports/analytics.scope';
import { addDays, fromDateKey } from '../src/modules/reports/analytics.logic';
import { canBeMember, canInvite, nextStatus, sumTotals } from '../src/modules/school-groups/schoolGroups.logic';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// school-groups: a super admin groups schools; each school must accept before
// any of its numbers are shared, and can decline or leave at any time. Group
// members see counts and money totals per ACCEPTED school only — never
// records. Every cross-tenant route below must be 404/403 and leak nothing.
// Real Postgres (own test DB), run with:
//   SKIP_DOTENV=true DATABASE_URL=…/sms_test_school_groups \
//   node ../node_modules/jest/bin/jest.js --runInBand tests/school-groups.test.ts
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('school groups — pure rules', () => {
  it('moves INVITED → ACCEPTED → LEFT, INVITED → DECLINED, nothing else', () => {
    expect(nextStatus('INVITED', 'accept')).toBe('ACCEPTED');
    expect(nextStatus('INVITED', 'decline')).toBe('DECLINED');
    expect(nextStatus('ACCEPTED', 'leave')).toBe('LEFT');
    expect(nextStatus('ACCEPTED', 'accept')).toBeNull();
    expect(nextStatus('DECLINED', 'accept')).toBeNull();
    expect(nextStatus('LEFT', 'accept')).toBeNull();
    expect(nextStatus('INVITED', 'leave')).toBeNull();
    expect(canInvite(null)).toBe(true);
    expect(canInvite('LEFT')).toBe(true);
    expect(canInvite('DECLINED')).toBe(true);
    expect(canInvite('INVITED')).toBe(false);
    expect(canInvite('ACCEPTED')).toBe(false);
  });

  it('only staff can be members', () => {
    expect(canBeMember('MANAGEMENT')).toBe(true);
    expect(canBeMember('ADMIN')).toBe(true);
    expect(canBeMember('STUDENT')).toBe(false);
    expect(canBeMember('GUARDIAN')).toBe(false);
    expect(canBeMember('SUPER_ADMIN')).toBe(false);
  });

  it('totals add up and weight attendance by marks', () => {
    const row = (students: number, present: number, marked: number, collected: number) => ({
      students, staff: 1, collected, outstanding: 0.1, overdue: 0.2, admissions: 1,
      attendanceTodayPct: null, attendancePresent: present, attendanceMarked: marked,
    });
    const t = sumTotals([row(10, 9, 10, 100.1), row(5, 0, 0, 0.2)]);
    expect(t).toEqual({ students: 15, staff: 2, collected: 100.3, outstanding: 0.2, overdue: 0.4, admissions: 2, attendanceTodayPct: 90 });
    expect(sumTotals([]).attendanceTodayPct).toBeNull();
  });
});

describe('school groups — API', () => {
  let a: InstitutionFixture; // accepts
  let b: InstitutionFixture; // accepts, later leaves
  let c: InstitutionFixture; // declines
  let d: InstitutionFixture; // never invited
  let groupId = '';
  let otherGroupId = '';
  const base = '/api/v1/school-groups';
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const superAdmin = () => auth(a, 'SUPER_ADMIN');
  const member = () => auth(d, 'MANAGEMENT'); // the group owner works at a school that is not in the group
  const ids: string[] = []; // every record id that must never appear in a dashboard response
  const NOW = new Date();

  // Seed school A: 2 active students (one admitted long ago), 1 inactive;
  // today 1 present + 1 absent; invoices 1000 (paid 400, past due) + 500
  // (unpaid, due later); one 400 payment today and one old 999 payment.
  async function seedNumbers(f: InstitutionFixture) {
    const clock = await institutionClock(f.institutionId, NOW);
    const today = fromDateKey(clock.todayKey);
    const old = await prisma.student.create({
      data: { institutionId: f.institutionId, studentId: `OLD-${f.slug}`, firstName: 'Old', lastName: 'Timer', admissionDate: new Date('2020-01-01T00:00:00Z') },
    });
    const gone = await prisma.student.create({
      data: { institutionId: f.institutionId, studentId: `GONE-${f.slug}`, firstName: 'Gone', lastName: 'Away', status: 'TRANSFERRED', admissionDate: new Date('2020-01-01T00:00:00Z') },
    });
    ids.push(old.id, gone.id, f.studentId, f.guardianId);
    for (const r of Object.values(f.usersByRole)) ids.push(r.userId);
    const att1 = await prisma.attendance.create({ data: { institutionId: f.institutionId, studentId: f.studentId, date: today, status: 'PRESENT' } });
    const att2 = await prisma.attendance.create({ data: { institutionId: f.institutionId, studentId: old.id, date: today, status: 'ABSENT' } });
    // Yesterday's marks must not count as today.
    await prisma.attendance.create({ data: { institutionId: f.institutionId, studentId: old.id, date: fromDateKey(addDays(clock.todayKey, -1)), status: 'PRESENT' } });
    ids.push(att1.id, att2.id);
    const inv1 = await prisma.invoice.create({
      data: {
        institutionId: f.institutionId, studentId: f.studentId, invoiceNo: `INV-1-${f.slug}`,
        totalAmount: 1000, paidAmount: 400, dueAmount: 600, status: 'PARTIAL', dueDate: new Date(NOW.getTime() - 10 * 86400_000),
      },
    });
    const inv2 = await prisma.invoice.create({
      data: {
        institutionId: f.institutionId, studentId: old.id, invoiceNo: `INV-2-${f.slug}`,
        totalAmount: 500, paidAmount: 0, dueAmount: 500, status: 'UNPAID', dueDate: new Date(NOW.getTime() + 10 * 86400_000),
      },
    });
    const pay = await prisma.payment.create({ data: { invoiceId: inv1.id, amount: 400, method: 'CASH', recordedBy: f.usersByRole.ACCOUNTANT.userId, paidAt: NOW } });
    await prisma.payment.create({ data: { invoiceId: inv1.id, amount: 999, method: 'CASH', recordedBy: f.usersByRole.ACCOUNTANT.userId, paidAt: new Date('2021-01-01T00:00:00Z') } });
    ids.push(inv1.id, inv2.id, pay.id, inv1.invoiceNo);
  }

  const staffCount = (f: InstitutionFixture) =>
    prisma.user.count({ where: { institutionId: f.institutionId, isActive: true, role: { in: ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'] } } });

  beforeAll(async () => {
    a = await createTestInstitution('sg-a');
    b = await createTestInstitution('sg-b');
    c = await createTestInstitution('sg-c');
    d = await createTestInstitution('sg-d');
    await seedNumbers(a);
  });

  afterAll(async () => {
    await prisma.schoolGroup.deleteMany({ where: { id: { in: [groupId, otherGroupId].filter(Boolean) } } });
    for (const f of [a, b, c, d]) {
      if (!f) continue;
      await prisma.attendance.deleteMany({ where: { institutionId: f.institutionId } });
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  });

  describe('super admin CRUD', () => {
    it('non-super-admins get 403 on every management route', async () => {
      for (const role of ['ADMIN', 'MANAGEMENT', 'TEACHER', 'STUDENT', 'GUARDIAN'] as Role[]) {
        expect((await request(app).get(base).set(auth(a, role))).status).toBe(403);
        expect((await request(app).post(base).set(auth(a, role)).send({ name: 'Nope' })).status).toBe(403);
      }
      expect((await request(app).get(base)).status).toBe(401);
    });

    it('creates, lists, renames a group; validates input with 422', async () => {
      expect((await request(app).post(base).set(superAdmin()).send({ name: '' })).status).toBe(422);
      const res = await request(app).post(base).set(superAdmin()).send({ name: 'Al-Huda Trust' });
      expect(res.status).toBe(201);
      groupId = res.body.data.id;
      const other = await request(app).post(base).set(superAdmin()).send({ name: 'Other Trust' });
      otherGroupId = other.body.data.id;

      const ren = await request(app).patch(`${base}/${groupId}`).set(superAdmin()).send({ name: 'Al-Huda Schools Trust' });
      expect(ren.status).toBe(200);
      const list = await request(app).get(base).set(superAdmin());
      expect(list.status).toBe(200);
      expect(list.body.data.find((g: { id: string }) => g.id === groupId).name).toBe('Al-Huda Schools Trust');
      expect((await request(app).patch(`${base}/nope`).set(superAdmin()).send({ name: 'X Y' })).status).toBe(404);
    });

    it('invites schools (INVITED) and adds staff members by email', async () => {
      for (const f of [a, b, c]) {
        const r = await request(app).post(`${base}/${groupId}/schools`).set(superAdmin()).send({ institutionId: f.institutionId });
        expect(r.status).toBe(201);
        expect(r.body.data.status).toBe('INVITED');
      }
      // Inviting twice while INVITED is a conflict; an unknown school is 404.
      expect((await request(app).post(`${base}/${groupId}/schools`).set(superAdmin()).send({ institutionId: a.institutionId })).status).toBe(409);
      expect((await request(app).post(`${base}/${groupId}/schools`).set(superAdmin()).send({ institutionId: 'no-such-school' })).status).toBe(404);

      const m = await request(app).post(`${base}/${groupId}/members`).set(superAdmin()).send({ email: `management.${d.slug}@test.local` });
      expect(m.status).toBe(201);
      // Students and parents can never be group members; unknown email 404.
      expect((await request(app).post(`${base}/${groupId}/members`).set(superAdmin()).send({ email: `guardian.${a.slug}@test.local` })).status).toBe(422);
      expect((await request(app).post(`${base}/${groupId}/members`).set(superAdmin()).send({ email: `student.${a.slug}@test.local` })).status).toBe(422);
      expect((await request(app).post(`${base}/${groupId}/members`).set(superAdmin()).send({ email: 'nobody@test.local' })).status).toBe(404);

      const one = await request(app).get(`${base}/${groupId}`).set(superAdmin());
      expect(one.status).toBe(200);
      expect(one.body.data.schools).toHaveLength(3);
      expect(one.body.data.members).toHaveLength(1);
    });
  });

  describe('school side: accept / decline / leave', () => {
    it('a school admin sees its own invitation (with who will see the numbers)', async () => {
      const r = await request(app).get(`${base}/invitations`).set(auth(a, 'ADMIN'));
      expect(r.status).toBe(200);
      expect(r.body.data).toHaveLength(1);
      expect(r.body.data[0]).toMatchObject({ groupId, name: 'Al-Huda Schools Trust', status: 'INVITED' });
      expect(r.body.data[0].members[0].name).toBe('Test MANAGEMENT');
      // A school with no invitation sees nothing.
      expect((await request(app).get(`${base}/invitations`).set(auth(d, 'ADMIN'))).body.data).toEqual([]);
    });

    it('nothing is shared before a school accepts', async () => {
      const r = await request(app).get(`${base}/${groupId}/dashboard`).set(member());
      expect(r.status).toBe(200);
      expect(r.body.data.schools).toEqual([]);
      expect(r.body.data.totals.students).toBe(0);
    });

    it('only an ADMIN of the invited school can accept, for that school only', async () => {
      // An admin of a school that was not invited: 404 (no such invitation for them).
      expect((await request(app).post(`${base}/${groupId}/accept`).set(auth(d, 'ADMIN'))).status).toBe(404);
      // Other staff of the invited school: 403.
      for (const role of ['TEACHER', 'ACCOUNTANT', 'MANAGEMENT', 'STUDENT', 'GUARDIAN'] as Role[]) {
        expect((await request(app).post(`${base}/${groupId}/accept`).set(auth(a, role))).status).toBe(403);
      }
      // A super admin cannot accept on a school's behalf, even with the school header.
      expect((await request(app).post(`${base}/${groupId}/accept`).set(superAdmin()).set('X-Institution-Id', a.institutionId)).status).toBe(403);
      // A support session (super admin signed in as the school admin) cannot consent either.
      const support = jwt.sign(
        { sub: a.usersByRole.ADMIN.userId, institutionId: a.institutionId, role: UserRole.ADMIN, email: 'x', originalSuperAdminId: a.usersByRole.SUPER_ADMIN.userId },
        env.JWT_ACCESS_SECRET,
        { expiresIn: '5m' },
      );
      expect((await request(app).post(`${base}/${groupId}/accept`).set({ Authorization: `Bearer ${support}` })).status).toBe(403);
      // The body cannot name another school: the token's school is always used.
      expect((await request(app).post(`${base}/${groupId}/accept`).set(auth(d, 'ADMIN')).send({ institutionId: a.institutionId })).status).toBe(404);
      // Still INVITED.
      const row = await prisma.schoolGroupInstitution.findFirst({ where: { groupId, institutionId: a.institutionId } });
      expect(row?.status).toBe('INVITED');
      // An invite of another group cannot be accepted through this group's id.
      expect((await request(app).post(`${base}/${otherGroupId}/accept`).set(auth(a, 'ADMIN'))).status).toBe(404);
    });

    it('A and B accept, C declines; a second accept is a conflict', async () => {
      expect((await request(app).post(`${base}/${groupId}/accept`).set(auth(a, 'ADMIN'))).status).toBe(200);
      expect((await request(app).post(`${base}/${groupId}/accept`).set(auth(b, 'ADMIN'))).status).toBe(200);
      expect((await request(app).post(`${base}/${groupId}/decline`).set(auth(c, 'ADMIN'))).status).toBe(200);
      expect((await request(app).post(`${base}/${groupId}/accept`).set(auth(a, 'ADMIN'))).status).toBe(409);
      expect((await request(app).post(`${base}/${groupId}/accept`).set(auth(c, 'ADMIN'))).status).toBe(409);
    });
  });

  describe('member dashboard', () => {
    it('shows ACCEPTED schools only, with the right numbers and totals', async () => {
      const r = await request(app).get(`${base}/${groupId}/dashboard`).set(member());
      expect(r.status).toBe(200);
      const schools = r.body.data.schools as Array<Record<string, unknown>>;
      expect(schools.map((s) => s.institutionId).sort()).toEqual([a.institutionId, b.institutionId].sort());
      const sa = schools.find((s) => s.institutionId === a.institutionId)!;
      expect(sa).toEqual({
        institutionId: a.institutionId,
        name: 'Test Institution sg-a',
        students: 2,
        staff: await staffCount(a),
        attendanceTodayPct: 50,
        collected: 400,
        outstanding: 1100,
        overdue: 600,
        admissions: 1,
      });
      const sb = schools.find((s) => s.institutionId === b.institutionId)!;
      expect(sb).toMatchObject({ students: 1, attendanceTodayPct: null, collected: 0, outstanding: 0, overdue: 0, admissions: 1 });
      const t = r.body.data.totals;
      for (const k of ['students', 'staff', 'collected', 'outstanding', 'overdue', 'admissions'] as const) {
        expect(t[k]).toBe((sa[k] as number) + (sb[k] as number));
      }
      expect(t.attendanceTodayPct).toBe(50);
      expect(r.body.data.group).toEqual({ id: groupId, name: 'Al-Huda Schools Trust' });
      expect(r.body.data.range).toEqual(expect.objectContaining({ from: expect.any(String), to: expect.any(String) }));
    });

    it('a date range limits money collected and admissions', async () => {
      const r = await request(app).get(`${base}/${groupId}/dashboard?from=2021-01-01&to=2021-01-31`).set(member());
      expect(r.status).toBe(200);
      const sa = r.body.data.schools.find((s: { institutionId: string }) => s.institutionId === a.institutionId);
      expect(sa.collected).toBe(999);
      expect(sa.admissions).toBe(0);
      expect((await request(app).get(`${base}/${groupId}/dashboard?from=2021-02-01&to=2021-01-01`).set(member())).status).toBe(422);
      expect((await request(app).get(`${base}/${groupId}/dashboard?from=junk`).set(member())).status).toBe(422);
    });

    it('returns numbers only: no student, guardian, staff, attendance, invoice or payment ids', async () => {
      const r = await request(app).get(`${base}/${groupId}/dashboard`).set(member());
      const text = JSON.stringify(r.body);
      for (const id of ids) expect(text).not.toContain(id);
      expect(text).not.toMatch(/firstName|lastName|email|phone/i);
    });

    it('lists my groups; non-members get 404 on the dashboard and see no groups', async () => {
      const mine = await request(app).get(`${base}/mine`).set(member());
      expect(mine.status).toBe(200);
      expect(mine.body.data).toEqual([{ id: groupId, name: 'Al-Huda Schools Trust', schools: 2 }]);

      // Admins of member schools are NOT group members: they do not see other schools.
      for (const h of [auth(a, 'ADMIN'), auth(b, 'ADMIN'), auth(c, 'ADMIN'), auth(d, 'ADMIN'), auth(a, 'STUDENT'), auth(a, 'GUARDIAN')]) {
        expect((await request(app).get(`${base}/${groupId}/dashboard`).set(h)).status).toBe(404);
        expect((await request(app).get(`${base}/mine`).set(h)).body.data).toEqual([]);
      }
      // A member of one group cannot read another group.
      expect((await request(app).get(`${base}/${otherGroupId}/dashboard`).set(member())).status).toBe(404);
      expect((await request(app).get(`${base}/no-such-group/dashboard`).set(member())).status).toBe(404);
    });

    it('a deactivated member loses access', async () => {
      const uid = d.usersByRole.MANAGEMENT.userId;
      await prisma.user.update({ where: { id: uid }, data: { isActive: false } });
      expect((await request(app).get(`${base}/${groupId}/dashboard`).set(member())).status).toBe(404);
      await prisma.user.update({ where: { id: uid }, data: { isActive: true, status: 'SUSPENDED' } });
      expect((await request(app).get(`${base}/${groupId}/dashboard`).set(member())).status).toBe(404);
      expect((await request(app).get(`${base}/mine`).set(member())).body.data).toEqual([]);
      await prisma.user.update({ where: { id: uid }, data: { status: 'ACTIVE' } });
      expect((await request(app).get(`${base}/${groupId}/dashboard`).set(member())).status).toBe(200);
    });

    it('the super admin can read any group dashboard', async () => {
      expect((await request(app).get(`${base}/${groupId}/dashboard`).set(superAdmin())).status).toBe(200);
    });
  });

  describe('leaving and removal stop sharing at once', () => {
    it('B leaves: B disappears; leaving again is a conflict; C cannot leave a group it declined', async () => {
      expect((await request(app).post(`${base}/${groupId}/leave`).set(auth(b, 'ADMIN'))).status).toBe(200);
      const r = await request(app).get(`${base}/${groupId}/dashboard`).set(member());
      expect(r.body.data.schools.map((s: { institutionId: string }) => s.institutionId)).toEqual([a.institutionId]);
      expect(r.body.data.totals.students).toBe(2);
      expect((await request(app).post(`${base}/${groupId}/leave`).set(auth(b, 'ADMIN'))).status).toBe(409);
      expect((await request(app).post(`${base}/${groupId}/leave`).set(auth(c, 'ADMIN'))).status).toBe(409);
      expect((await request(app).post(`${base}/${groupId}/leave`).set(auth(d, 'ADMIN'))).status).toBe(404);
    });

    it('a re-invite after leaving shares nothing until the school accepts again', async () => {
      const r = await request(app).post(`${base}/${groupId}/schools`).set(superAdmin()).send({ institutionId: b.institutionId });
      expect(r.status).toBe(201);
      expect(r.body.data.status).toBe('INVITED');
      const dash = await request(app).get(`${base}/${groupId}/dashboard`).set(member());
      expect(dash.body.data.schools.map((s: { institutionId: string }) => s.institutionId)).toEqual([a.institutionId]);
    });

    it('super admin removing a school removes it from the dashboard', async () => {
      expect((await request(app).delete(`${base}/${groupId}/schools/${a.institutionId}`).set(superAdmin())).status).toBe(200);
      const dash = await request(app).get(`${base}/${groupId}/dashboard`).set(member());
      expect(dash.body.data.schools).toEqual([]);
      expect((await request(app).delete(`${base}/${groupId}/schools/${a.institutionId}`).set(superAdmin())).status).toBe(404);
    });

    it('removing a member ends their access; deleting the group removes it', async () => {
      const uid = d.usersByRole.MANAGEMENT.userId;
      expect((await request(app).delete(`${base}/${groupId}/members/${uid}`).set(superAdmin())).status).toBe(200);
      expect((await request(app).get(`${base}/${groupId}/dashboard`).set(member())).status).toBe(404);
      expect((await request(app).delete(`${base}/${otherGroupId}`).set(superAdmin())).status).toBe(200);
      expect((await request(app).get(`${base}/${otherGroupId}`).set(superAdmin())).status).toBe(404);
      expect((await request(app).delete(`${base}/${groupId}`).set(auth(a, 'ADMIN'))).status).toBe(403);
    });
  });
});
