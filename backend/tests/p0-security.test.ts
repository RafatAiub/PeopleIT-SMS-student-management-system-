import request from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { env } from '../src/config/env';
import { clearAccessCache, getAccess } from '../src/modules/permissions/permissions.access';
import { hasRight, isLegacyDefault, LEGACY_DEFAULTS, SYSTEM_DEFAULTS } from '../src/modules/permissions/permissions.catalog';
import { issuePasswordSetupToken } from '../src/modules/auth/auth.registration.service';
import { isUnvouchedSelfSignup } from '../src/modules/auth/auth.service';
import { findDuplicateRoll } from '../src/modules/students/student.service';
import { loginRoleForTitle, resolveStaffLoginRole } from '../src/modules/staff/staff.loginRole';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Track A (P0) — each server-side fix proven through the HTTP API.
// Bug IDs refer to docs/qa/BUG_TRACKER.csv.
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];
const PASSWORD = 'Str0ngPass2026';
const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
const randomBdMobile = () => `017${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

describe('Track A P0 security and blocker fixes', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const extraUserIds: string[] = [];

  beforeAll(async () => {
    a = await createTestInstitution('p0a');
    b = await createTestInstitution('p0b');
    clearAccessCache();
  }, 60_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      await prisma.message.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await prisma.verificationToken.deleteMany({ where: { user: { institutionId: f.institutionId } } }).catch(() => {});
      await prisma.refreshToken.deleteMany({ where: { user: { institutionId: f.institutionId } } }).catch(() => {});
      await prisma.payrollRecord.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await prisma.staffProfile.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await prisma.staffRole.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await prisma.teacher.deleteMany({ where: { user: { institutionId: f.institutionId } } }).catch(() => {});
      await prisma.roleRights.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await prisma.exam.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await prisma.academicYear.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => {});
      await cleanupInstitution(f);
    }
    await prisma.user.deleteMany({ where: { id: { in: extraUserIds } } }).catch(() => {});
    await disconnectFixtures();
  }, 60_000);

  const login = (email: string, password = PASSWORD) =>
    request(app).post('/api/v1/auth/login').send({ identifier: email, password });

  /** Run fn with the platform pretending email delivery is switched on. */
  async function withEmailOn<T>(fn: () => Promise<T>): Promise<T> {
    const prev = env.BREVO_API_KEY;
    (env as { BREVO_API_KEY?: string }).BREVO_API_KEY = 'test-key-not-used';
    try {
      return await fn();
    } finally {
      (env as { BREVO_API_KEY?: string }).BREVO_API_KEY = prev;
    }
  }

  // ── B059 / B041 / B060 ────────────────────────────────────────────────────
  describe('sign-in without email confirmation (B059, B041, B060)', () => {
    it('B059: an account created by an admin can sign in at once, even with email on', async () => {
      const email = `shirin.${uniq()}@test.local`;
      const res = await request(app).post('/api/v1/users').set(auth(a, 'ADMIN'))
        .send({ email, password: PASSWORD, role: 'TEACHER', firstName: 'Shirin', lastName: 'Akter' });
      expect(res.status).toBe(201);
      const user = await prisma.user.findUnique({ where: { email }, select: { emailVerifiedAt: true } });
      expect(user?.emailVerifiedAt).not.toBeNull();
      const out = await withEmailOn(() => login(email));
      expect(out.status).toBe(200);
      expect(out.body.data.tokens.accessToken).toBeTruthy();
    });

    it('B059: legacy admin-made accounts with no verification timestamp still sign in', async () => {
      // The fixture users have emailVerifiedAt = null and no sign-up token.
      await prisma.user.update({
        where: { id: a.usersByRole.ACCOUNTANT.userId },
        data: { passwordHash: await require('bcryptjs').hash(PASSWORD, 4) },
      });
      const acc = await prisma.user.findUnique({ where: { id: a.usersByRole.ACCOUNTANT.userId }, select: { email: true } });
      const out = await withEmailOn(() => login(acc!.email));
      expect(out.status).toBe(200);
    });

    it('B041: setting a password through a one-time link marks the email verified and allows sign-in', async () => {
      const u = await prisma.user.create({
        data: { institutionId: a.institutionId, email: `newadmin.${uniq()}@test.local`, passwordHash: 'x', role: 'ADMIN', firstName: 'New', lastName: 'Admin' },
      });
      // Simulate the old stuck state: an EMAIL_VERIFICATION token from "Send a new link".
      const token = await issuePasswordSetupToken(u.id, u.email, 60);
      const reset = await request(app).post('/api/v1/auth/reset-password').send({ token, password: PASSWORD });
      expect(reset.status).toBe(200);
      const after = await prisma.user.findUnique({ where: { id: u.id }, select: { emailVerifiedAt: true } });
      expect(after?.emailVerifiedAt).not.toBeNull();
      const out = await withEmailOn(() => login(u.email));
      expect(out.status).toBe(200);
    });

    it('B060: a self sign-up can be approved without email confirmation; approver recorded; then signs in', async () => {
      const email = `selfreg.${uniq()}@test.local`;
      const slug = (await prisma.institution.findUnique({ where: { id: a.institutionId }, select: { slug: true } }))!.slug;
      const reg = await request(app).post('/api/v1/auth/register').send({
        institutionCode: slug, firstName: 'Self', lastName: 'Reg', email, phone: randomBdMobile(), password: PASSWORD, role: 'TEACHER',
      });
      expect(reg.status).toBe(201);
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerifiedAt: true } });
      expect(user?.emailVerifiedAt).toBeNull();
      expect(await isUnvouchedSelfSignup(user!.id)).toBe(true);

      // With email ON and the sign-up unapproved, the email gate still applies
      // (status gate first: pending approval).
      const pending = await withEmailOn(() => login(email));
      expect(pending.status).toBe(403);
      expect(pending.body.errors.code).toBe('ACCOUNT_PENDING_APPROVAL');

      const approve = await request(app).post(`/api/v1/users/pending-registrations/${user!.id}/approve`).set(auth(a, 'ADMIN')).send({});
      expect(approve.status).toBe(200);
      expect(approve.body.data.emailVerified).toBe(false);
      const audit = await prisma.auditLog.findFirst({ where: { action: 'REGISTRATION_APPROVED', resourceId: user!.id } });
      expect(audit?.userId).toBe(a.usersByRole.ADMIN.userId);
      expect(await isUnvouchedSelfSignup(user!.id)).toBe(false);

      const out = await withEmailOn(() => login(email));
      expect(out.status).toBe(200);
    });

    it('B060: an unapproved, unverified self sign-up that is ACTIVE is still asked to confirm when email is on', async () => {
      const email = `selfreg2.${uniq()}@test.local`;
      const slug = (await prisma.institution.findUnique({ where: { id: a.institutionId }, select: { slug: true } }))!.slug;
      await request(app).post('/api/v1/auth/register').send({
        institutionCode: slug, firstName: 'Self', lastName: 'Two', email, phone: randomBdMobile(), password: PASSWORD, role: 'STUDENT',
      });
      await prisma.user.update({ where: { email }, data: { status: 'ACTIVE' } }); // activated some other way
      const on = await withEmailOn(() => login(email));
      expect(on.status).toBe(403);
      expect(on.body.errors.code).toBe('EMAIL_NOT_VERIFIED');
      const off = await login(email); // email off: nobody could confirm, so no gate
      expect(off.status).toBe(200);
    });
  });

  // ── B042 / B043 ───────────────────────────────────────────────────────────
  describe('school applications (B042, B043)', () => {
    it('B042: /apply with a non-allowlisted email answers 403 EMAIL_NOT_AUTHORIZED, never 401', async () => {
      const res = await request(app).post('/api/v1/institution-applications/apply').send({
        institutionName: 'Unlisted School', slug: `9${uniq()}`.slice(0, 9),
        applicantFirstName: 'Un', applicantLastName: 'Listed', applicantEmail: `nobody.${uniq()}@test.local`,
      });
      expect(res.status).toBe(403);
      expect(res.body.errors.code).toBe('EMAIL_NOT_AUTHORIZED');
    });

    it('B043: approval returns a set-password link (no password); resend mints a new one; SUPER_ADMIN only', async () => {
      const email = `applicant.${uniq()}@test.local`;
      const app1 = await prisma.institutionApplication.create({
        data: { institutionName: 'P0 Approved School', slug: `8${uniq()}`.slice(0, 9), applicantFirstName: 'App', applicantLastName: 'Licant', applicantEmail: email },
      });
      const denied = await request(app).post(`/api/v1/institution-applications/${app1.id}/approve`).set(auth(a, 'ADMIN'));
      expect(denied.status).toBe(403);

      const res = await request(app).post(`/api/v1/institution-applications/${app1.id}/approve`).set(auth(a, 'SUPER_ADMIN'));
      expect(res.status).toBe(201);
      expect(res.body.data.adminPassword).toBeUndefined();
      expect(res.body.data.setPasswordUrl).toMatch(/\/reset-password\?token=/);
      expect(res.body.data.setupLinkExpiresInHours).toBe(72);
      const admin = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerifiedAt: true, institutionId: true } });
      expect(admin?.emailVerifiedAt).not.toBeNull();
      if (admin) extraUserIds.push(admin.id);

      const resend = await request(app).post(`/api/v1/institution-applications/${app1.id}/resend-setup-link`).set(auth(a, 'SUPER_ADMIN'));
      expect(resend.status).toBe(200);
      expect(resend.body.data.setPasswordUrl).toMatch(/\/reset-password\?token=/);
      expect(resend.body.data.setPasswordUrl).not.toBe(res.body.data.setPasswordUrl);

      // The first link is retired; the new one sets the password and the admin signs in.
      const token = decodeURIComponent(resend.body.data.setPasswordUrl.split('token=')[1]);
      expect((await request(app).post('/api/v1/auth/reset-password').send({ token, password: PASSWORD })).status).toBe(200);
      expect((await withEmailOn(() => login(email))).status).toBe(200);

      // Best-effort cleanup of the provisioned school.
      if (admin?.institutionId) {
        await cleanupInstitution({ institutionId: admin.institutionId, slug: 'none', studentId: 'none' } as unknown as InstitutionFixture).catch(() => {});
      }
    }, 30_000);
  });

  // ── B001 / B015 / B003 ────────────────────────────────────────────────────
  describe('notices (B001, B015, B003)', () => {
    let teachersOnly: string;
    let inactive: string;
    let forStudents: string;
    let forAll: string;

    beforeAll(async () => {
      const mk = async (body: Record<string, unknown>) =>
        (await request(app).post('/api/v1/notices').set(auth(a, 'ADMIN')).send({ content: 'c', ...body })).body.data.id as string;
      teachersOnly = await mk({ title: 'Teachers only', audience: 'TEACHERS' });
      inactive = await mk({ title: 'Inactive', audience: 'ALL', isActive: false });
      forStudents = await mk({ title: 'Students', audience: 'STUDENTS' });
      forAll = await mk({ title: 'Everyone', audience: 'ALL' });
    });

    const listIds = async (role: Role, q = '') =>
      ((await request(app).get(`/api/v1/notices?pageSize=100${q}`).set(auth(a, role))).body.data as { id: string }[]).map((n) => n.id);

    it('B001: students see ALL + STUDENTS, active only', async () => {
      const ids = await listIds('STUDENT');
      expect(ids).toEqual(expect.arrayContaining([forAll, forStudents]));
      expect(ids).not.toContain(teachersOnly);
      expect(ids).not.toContain(inactive);
    });

    it('B001: guardians see neither teacher, student-only nor inactive notices', async () => {
      const ids = await listIds('GUARDIAN');
      expect(ids).toContain(forAll);
      for (const id of [teachersOnly, forStudents, inactive]) expect(ids).not.toContain(id);
    });

    it('B001: teachers see ALL + TEACHERS, not inactive or student notices', async () => {
      const ids = await listIds('TEACHER');
      expect(ids).toEqual(expect.arrayContaining([forAll, teachersOnly]));
      expect(ids).not.toContain(inactive);
      expect(ids).not.toContain(forStudents);
    });

    it('B001: GET /:id of a hidden notice is 404 for a student', async () => {
      expect((await request(app).get(`/api/v1/notices/${teachersOnly}`).set(auth(a, 'STUDENT'))).status).toBe(404);
      expect((await request(app).get(`/api/v1/notices/${inactive}`).set(auth(a, 'STUDENT'))).status).toBe(404);
    });

    it('B015: isActive=false returns only inactive notices (admin)', async () => {
      const res = await request(app).get('/api/v1/notices?isActive=false&pageSize=100').set(auth(a, 'ADMIN'));
      const rows = res.body.data as { id: string; isActive: boolean }[];
      expect(rows.map((r) => r.id)).toContain(inactive);
      expect(rows.every((r) => r.isActive === false)).toBe(true);
    });

    it("B003: a teacher cannot edit or delete the admin's notice", async () => {
      expect((await request(app).put(`/api/v1/notices/${forAll}`).set(auth(a, 'TEACHER')).send({ title: 'hijack' })).status).toBe(403);
      expect((await request(app).delete(`/api/v1/notices/${forAll}`).set(auth(a, 'TEACHER'))).status).toBe(403);
    });

    it('B003: a teacher edits and deletes their own notice; the author is recorded', async () => {
      const created = await request(app).post('/api/v1/notices').set(auth(a, 'TEACHER')).send({ title: 'Mine', content: 'x', audience: 'STUDENTS' });
      expect(created.status).toBe(201);
      expect(created.body.data.createdById).toBe(a.usersByRole.TEACHER.userId);
      const id = created.body.data.id;
      expect((await request(app).put(`/api/v1/notices/${id}`).set(auth(a, 'TEACHER')).send({ title: 'Mine 2' })).status).toBe(200);
      expect((await request(app).delete(`/api/v1/notices/${id}`).set(auth(a, 'TEACHER'))).status).toBe(200);
    });

    it('B003: cross-tenant — another school cannot edit or read the notice', async () => {
      expect((await request(app).put(`/api/v1/notices/${forAll}`).set(auth(b, 'ADMIN')).send({ title: 'x' })).status).toBe(404);
      expect((await request(app).get(`/api/v1/notices/${forAll}`).set(auth(b, 'ADMIN'))).status).toBe(404);
    });
  });

  // ── B002 ──────────────────────────────────────────────────────────────────
  describe('AI insights (B002)', () => {
    it('teachers get no finance figures; admins do', async () => {
      const t = await request(app).get('/api/v1/ai/dashboard-insights').set(auth(a, 'TEACHER'));
      expect(t.status).toBe(200);
      expect(t.body.data.totalOutstandingDue).toBeNull();
      expect(t.body.data.statistics.collectedThisMonth).toBeNull();
      expect(t.body.data.statistics.unpaidInvoiceCount).toBeNull();
      expect(String(t.body.data.summary)).not.toMatch(/Outstanding|Collected|BDT|৳/i);

      const ad = await request(app).get('/api/v1/ai/dashboard-insights').set(auth(a, 'ADMIN'));
      expect(ad.status).toBe(200);
      expect(typeof ad.body.data.totalOutstandingDue).toBe('number');
    });
  });

  // ── B004 ──────────────────────────────────────────────────────────────────
  describe('messaging rules (B004)', () => {
    let otherGuardianUserId: string;
    let sectionId: string;
    let teacherProfileId: string;

    beforeAll(async () => {
      const g = await prisma.user.create({
        data: { institutionId: a.institutionId, email: `otherparent.${uniq()}@test.local`, passwordHash: 'x', role: 'GUARDIAN', firstName: 'Other', lastName: 'Parent' },
      });
      otherGuardianUserId = g.id;
      const branch = await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'Msg Branch' } });
      const cls = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 8', level: 8 } });
      const teacher = await prisma.teacher.create({ data: { userId: a.usersByRole.TEACHER.userId } });
      teacherProfileId = teacher.id;
      const sec = await prisma.section.create({ data: { classId: cls.id, name: 'A' } });
      sectionId = sec.id;
    });

    const send = (f: InstitutionFixture, role: Role, receiverId: string) =>
      request(app).post('/api/v1/messages').set(auth(f, role)).send({ receiverId, content: 'hello' });

    it('a student cannot message an unrelated parent or a teacher who does not teach them', async () => {
      expect((await send(a, 'STUDENT', otherGuardianUserId)).status).toBe(403);
      expect((await send(a, 'STUDENT', a.usersByRole.TEACHER.userId)).status).toBe(403);
      expect((await send(a, 'GUARDIAN', otherGuardianUserId)).status).toBe(403);
    });

    it("once the teacher is the class teacher, student ↔ teacher and guardian ↔ teacher work", async () => {
      await prisma.section.update({ where: { id: sectionId }, data: { classTeacherId: teacherProfileId } });
      await prisma.student.update({ where: { id: a.studentId }, data: { sectionId } });
      expect((await send(a, 'STUDENT', a.usersByRole.TEACHER.userId)).status).toBe(201);
      expect((await send(a, 'TEACHER', a.usersByRole.GUARDIAN.userId)).status).toBe(201);
      expect((await send(a, 'GUARDIAN', a.usersByRole.TEACHER.userId)).status).toBe(201);
    });

    it('staff ↔ staff and guardian → office always work', async () => {
      expect((await send(a, 'LIBRARIAN', a.usersByRole.ACCOUNTANT.userId)).status).toBe(201);
      expect((await send(a, 'GUARDIAN', a.usersByRole.ADMIN.userId)).status).toBe(201);
      expect((await send(a, 'LIBRARIAN', a.usersByRole.GUARDIAN.userId)).status).toBe(403);
    });

    it('cross-tenant receivers are not found', async () => {
      expect((await send(a, 'ADMIN', b.usersByRole.ADMIN.userId)).status).toBe(404);
    });
  });

  // ── B028 ──────────────────────────────────────────────────────────────────
  describe('guardian privacy (B028)', () => {
    beforeAll(async () => {
      await prisma.guardian.update({ where: { id: a.guardianId }, data: { nidNumber: '1990123456789' } });
    });

    it('admin sees the NID; teacher sees only own-class guardians and never the NID', async () => {
      const adm = await request(app).get(`/api/v1/guardians/${a.guardianId}`).set(auth(a, 'ADMIN'));
      expect(adm.body.data.nidNumber).toBe('1990123456789');

      // The B004 block made TEACHER class teacher of the fixture student's section.
      const list = await request(app).get('/api/v1/guardians?pageSize=100').set(auth(a, 'TEACHER'));
      expect(list.status).toBe(200);
      const rows = list.body.data as { id: string; nidNumber: string | null }[];
      expect(rows.map((r) => r.id)).toContain(a.guardianId);
      expect(rows.every((r) => r.nidNumber === null)).toBe(true);

      const accountant = await request(app).get(`/api/v1/guardians/${a.guardianId}`).set(auth(a, 'ACCOUNTANT'));
      expect(accountant.status).toBe(200);
      expect(accountant.body.data.nidNumber).toBeNull();
    });

    it("a teacher cannot read a guardian outside their classes", async () => {
      const stranger = await prisma.guardian.create({
        data: { institutionId: a.institutionId, firstName: 'Far', lastName: 'Away', phone: randomBdMobile(), relationship: 'FATHER' },
      });
      expect((await request(app).get(`/api/v1/guardians/${stranger.id}`).set(auth(a, 'TEACHER'))).status).toBe(404);
      const ids = ((await request(app).get('/api/v1/guardians?pageSize=100').set(auth(a, 'TEACHER'))).body.data as { id: string }[]).map((g) => g.id);
      expect(ids).not.toContain(stranger.id);
      expect((await request(app).get(`/api/v1/guardians/${a.guardianId}`).set(auth(b, 'ADMIN'))).status).toBe(404);
    });
  });

  // ── B061 ──────────────────────────────────────────────────────────────────
  describe('teacher student rights (B061)', () => {
    it('the Teacher default no longer has students delete/approve or notices edit/delete', () => {
      expect(hasRight(SYSTEM_DEFAULTS.TEACHER, 'students', 'delete')).toBe(false);
      expect(hasRight(SYSTEM_DEFAULTS.TEACHER, 'students', 'approve')).toBe(false);
      expect(hasRight(SYSTEM_DEFAULTS.TEACHER, 'students', 'edit')).toBe(true);
      expect(hasRight(SYSTEM_DEFAULTS.TEACHER, 'notices', 'edit')).toBe(false);
    });

    it('a teacher gets 403 deleting or approving a student', async () => {
      expect((await request(app).delete(`/api/v1/students/${a.studentId}`).set(auth(a, 'TEACHER'))).status).toBe(403);
      expect((await request(app).post(`/api/v1/students/${a.studentId}/approve`).set(auth(a, 'TEACHER')).send({})).status).toBe(403);
      expect(await prisma.student.count({ where: { id: a.studentId } })).toBe(1);
    });

    it('a school grid saved as the OLD default resolves to the new default', async () => {
      const legacy = LEGACY_DEFAULTS.TEACHER![0];
      expect(isLegacyDefault('TEACHER', legacy)).toBe(true);
      await prisma.roleRights.create({ data: { institutionId: a.institutionId, role: 'TEACHER', rights: legacy as object } });
      clearAccessCache();
      const access = await getAccess(a.usersByRole.TEACHER.userId, a.institutionId, 'TEACHER');
      expect(access.source).toBe('default');
      expect(hasRight(access.rights, 'students', 'delete')).toBe(false);
      expect((await request(app).delete(`/api/v1/students/${a.studentId}`).set(auth(a, 'TEACHER'))).status).toBe(403);
      await prisma.roleRights.deleteMany({ where: { institutionId: a.institutionId } });
      clearAccessCache();
    });
  });

  // ── B052 / B093 ───────────────────────────────────────────────────────────
  describe('librarian student lookup (B052, B093)', () => {
    it('list and detail carry only name, ID, roll and class/section; no documents', async () => {
      await prisma.student.update({ where: { id: a.studentId }, data: { phone: '01711111111', address: 'Secret Road' } });
      const list = await request(app).get('/api/v1/students?pageSize=50').set(auth(a, 'LIBRARIAN'));
      expect(list.status).toBe(200);
      const row = (list.body.data as Record<string, unknown>[]).find((s) => s.id === a.studentId)!;
      expect(row).toBeTruthy();
      for (const k of ['phone', 'address', 'dateOfBirth', 'bloodGroup', 'email', 'guardians']) expect(row).not.toHaveProperty(k);
      expect(row).toHaveProperty('studentId');
      const one = await request(app).get(`/api/v1/students/${a.studentId}`).set(auth(a, 'LIBRARIAN'));
      expect(one.body.data).not.toHaveProperty('address');
      expect((await request(app).get(`/api/v1/students/${a.studentId}/documents`).set(auth(a, 'LIBRARIAN'))).status).toBe(403);
      // Admin still gets the full record.
      const adm = await request(app).get(`/api/v1/students/${a.studentId}`).set(auth(a, 'ADMIN'));
      expect(adm.body.data.address).toBe('Secret Road');
    });
  });

  // ── B062 / B063 ───────────────────────────────────────────────────────────
  describe('staff logins (B062, B063)', () => {
    it('title → login role rules never grant ADMIN or MANAGEMENT', () => {
      expect(loginRoleForTitle('Teacher')).toBe('TEACHER');
      expect(loginRoleForTitle('Senior Teacher')).toBe('TEACHER');
      expect(loginRoleForTitle('Librarian')).toBe('LIBRARIAN');
      expect(loginRoleForTitle('Accountant')).toBe('ACCOUNTANT');
      expect(loginRoleForTitle('Support Staff')).toBeNull();
      expect(loginRoleForTitle('Security Guard')).toBeNull();
      expect(loginRoleForTitle('IT Administrator')).toBeNull();
      expect(loginRoleForTitle('ADMIN')).toBeNull();
      expect(loginRoleForTitle('Management')).toBeNull();
      expect(resolveStaffLoginRole('NONE', 'Teacher')).toBeNull();
      expect(resolveStaffLoginRole('LIBRARIAN', 'Support Staff')).toBe('LIBRARIAN');
    });

    it('B062: HR Add Staff — Support Staff gets no usable login, Librarian gets LIBRARIAN', async () => {
      const support = await request(app).post('/api/v1/hr/staff').set(auth(a, 'ADMIN'))
        .send({ name: 'Rina Begum', email: `rina.${uniq()}@test.local`, phone: randomBdMobile(), role: 'Support Staff', department: 'Administration', basicSalary: 9000 });
      expect(support.status).toBe(201);
      expect(support.body.data.noLogin).toBe(true);
      expect(support.body.data.login).toBeNull();
      const su = await prisma.user.findFirst({ where: { email: support.body.data.email }, select: { role: true, isActive: true } });
      expect(su?.role).not.toBe('TEACHER');
      expect(su?.role).not.toBe('MANAGEMENT');
      expect(su?.isActive).toBe(false);

      const lib = await request(app).post('/api/v1/hr/staff').set(auth(a, 'ADMIN'))
        .send({ name: 'Lima Lib', email: `lima.${uniq()}@test.local`, phone: randomBdMobile(), role: 'Librarian', department: 'Library', basicSalary: 15000 });
      expect(lib.status).toBe(201);
      expect(lib.body.data.login.role).toBe('LIBRARIAN');
      expect(typeof lib.body.data.login.temporaryPassword).toBe('string');
      expect(typeof lib.body.data.baseSalary).toBe('number'); // B064 too
      expect((await login(lib.body.data.login.email, lib.body.data.login.temporaryPassword)).status).toBe(200);
    });

    it('B063: Staff Management — Security Guard gets no login (never MANAGEMENT); "Class Teacher" gets TEACHER', async () => {
      const guard = await prisma.staffRole.create({ data: { institutionId: a.institutionId, name: 'Security Guard' } });
      const res = await request(app).post('/api/v1/staff-management/staff').set(auth(a, 'ADMIN')).send({
        staffRoleId: guard.id, firstName: 'Abdul', lastName: 'Karim', email: `karim.${uniq()}@test.local`, phone: randomBdMobile(), gender: 'MALE',
      });
      expect(res.status).toBe(201);
      expect(res.body.data.password).toBeNull();
      const u = await prisma.user.findUnique({ where: { email: res.body.data.email }, select: { role: true, isActive: true } });
      expect(u?.role).not.toBe('MANAGEMENT');
      expect(u?.isActive).toBe(false);

      const ct = await prisma.staffRole.create({ data: { institutionId: a.institutionId, name: 'Class Teacher' } });
      const res2 = await request(app).post('/api/v1/staff-management/staff').set(auth(a, 'ADMIN')).send({
        staffRoleId: ct.id, firstName: 'Nasrin', lastName: 'T', email: `nasrin.${uniq()}@test.local`, phone: randomBdMobile(), gender: 'FEMALE',
      });
      expect(res2.status).toBe(201);
      expect(res2.body.data.loginRole).toBe('TEACHER');
      expect(typeof res2.body.data.password).toBe('string');
    });
  });

  // ── B064 / B066 ───────────────────────────────────────────────────────────
  describe('payroll (B064, B066)', () => {
    it('B064: staff list returns baseSalary as a number', async () => {
      const res = await request(app).get('/api/v1/hr/staff?pageSize=50').set(auth(a, 'ADMIN'));
      expect(res.status).toBe(200);
      for (const s of res.body.data.staff ?? res.body.data) expect(typeof s.baseSalary).toBe('number');
    });

    it('B066: the batch skips staff with no base salary and reports them', async () => {
      // Staff Management creates profiles with base salary 0 (Abdul Karim above).
      const res = await request(app).post('/api/v1/hr/payroll/batch').set(auth(a, 'ADMIN')).send({ payPeriod: 'December 2026' });
      expect(res.status).toBe(200);
      const names = (res.body.data.noSalary as { staffName: string }[]).map((x) => x.staffName);
      expect(names).toEqual(expect.arrayContaining(['Abdul Karim']));
      const zero = await prisma.payrollRecord.count({ where: { institutionId: a.institutionId, netAmount: 0 } });
      expect(zero).toBe(0);
    });
  });

  // ── B044 ──────────────────────────────────────────────────────────────────
  describe('no writes on GET; opt-in starter data (B044)', () => {
    it('GET meta classes / sections / session years on an empty school creates nothing', async () => {
      const classes = await request(app).get('/api/v1/students/meta/classes').set(auth(b, 'ADMIN'));
      expect(classes.status).toBe(200);
      expect(classes.body.data).toEqual([]);
      const years = await request(app).get('/api/v1/exams/meta/session-years').set(auth(b, 'ADMIN'));
      expect(years.status).toBe(200);
      expect(years.body.data).toEqual([]);
      expect(await prisma.branch.count({ where: { institutionId: b.institutionId } })).toBe(0);
      expect(await prisma.academicYear.count({ where: { institutionId: b.institutionId } })).toBe(0);
      expect(await prisma.exam.count({ where: { institutionId: b.institutionId } })).toBe(0);
    });

    it('POST /saas/onboarding/starter-data creates exactly what the admin asked for; admins only', async () => {
      expect((await request(app).post('/api/v1/saas/onboarding/starter-data').set(auth(b, 'TEACHER')).send({})).status).toBe(403);
      const res = await request(app).post('/api/v1/saas/onboarding/starter-data').set(auth(b, 'ADMIN')).send({
        classes: ['Play', 'Class 1'], sections: ['A'], sessionYear: { label: '2027', startDate: '2027-01-01', endDate: '2027-12-31' }, standardExams: true,
      });
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ classes: 2, sections: 2, exams: 3 });
      const classes = await request(app).get('/api/v1/students/meta/classes').set(auth(b, 'ADMIN'));
      expect((classes.body.data as { name: string }[]).map((c) => c.name).sort()).toEqual(['Class 1', 'Play']);
      const secs = await request(app).get(`/api/v1/students/meta/sections?classId=${classes.body.data[0].id}`).set(auth(b, 'ADMIN'));
      expect((secs.body.data as unknown[]).length).toBe(1); // no A–G auto-fill
      expect((await request(app).post('/api/v1/saas/onboarding/starter-data').set(auth(b, 'ADMIN')).send({})).status).toBe(409);
    });
  });

  // ── B045 / B029 ───────────────────────────────────────────────────────────
  describe('admission and roll numbers (B045, B029)', () => {
    it('B045: POST /students without a class section is refused', async () => {
      const res = await request(app).post('/api/v1/students').set(auth(a, 'ADMIN')).send({
        studentId: `NS-${uniq()}`, firstName: 'No', lastName: 'Section', email: `nosec.${uniq()}@test.local`, password: PASSWORD,
      });
      expect(res.status).toBe(422);
    });

    it('B029: duplicate roll numbers in one section are refused (in the batch and against others)', async () => {
      expect(findDuplicateRoll([
        { id: '1', name: 'A', session: 's', roll: '12' },
        { id: '2', name: 'B', session: 's', roll: '012' },
      ])?.roll).toBe('12');
      expect(findDuplicateRoll([
        { id: '1', name: 'A', session: 's1', roll: '12' },
        { id: '2', name: 'B', session: 's2', roll: '12' },
      ])).toBeNull();

      const st = await prisma.student.findUniqueOrThrow({ where: { id: a.studentId }, select: { sectionId: true, classId: true } });
      const sectionId = st.sectionId!;
      const second = await prisma.student.create({
        data: { institutionId: a.institutionId, studentId: `R2-${uniq()}`, firstName: 'Second', lastName: 'Kid', sectionId, classId: st.classId, rollNumber: '12' },
      });
      const clash = await request(app).patch('/api/v1/students/roll-numbers').set(auth(a, 'ADMIN'))
        .send({ sectionId, assignments: [{ studentId: a.studentId, rollNumber: '12' }] });
      expect(clash.status).toBe(409);
      expect(clash.body.message).toMatch(/Roll 12 is used twice/);
      const inBatch = await request(app).patch('/api/v1/students/roll-numbers').set(auth(a, 'ADMIN'))
        .send({ sectionId, assignments: [{ studentId: a.studentId, rollNumber: '7' }, { studentId: second.id, rollNumber: '7' }] });
      expect(inBatch.status).toBe(409);
      const ok = await request(app).patch('/api/v1/students/roll-numbers').set(auth(a, 'ADMIN'))
        .send({ sectionId, assignments: [{ studentId: a.studentId, rollNumber: '1' }, { studentId: second.id, rollNumber: '2' }] });
      expect(ok.status).toBe(200);
    });
  });
});
