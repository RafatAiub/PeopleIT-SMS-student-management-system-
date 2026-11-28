import request from 'supertest';
import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { SYSTEM_DEFAULTS } from '../src/modules/permissions/permissions.catalog';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// T6 role grids and custom roles — API + real Postgres. Run with:
//   SKIP_DOTENV=true DOTENV_CONFIG_PATH=./none DATABASE_URL=…/sms_track_t6 \
//   BACKGROUND_JOBS=false REDIS_URL=… JWT_ACCESS_SECRET=… JWT_REFRESH_SECRET=… \
//   npx jest tests/permissions.test.ts
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('T6 permission editor', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const get = (f: InstitutionFixture, p: string, role: Role = 'ADMIN') => request(app).get(`/api/v1${p}`).set(auth(f, role));
  const post = (f: InstitutionFixture, p: string, body: object, role: Role = 'ADMIN') => request(app).post(`/api/v1${p}`).set(auth(f, role)).send(body);
  const put = (f: InstitutionFixture, p: string, body: object, role: Role = 'ADMIN') => request(app).put(`/api/v1${p}`).set(auth(f, role)).send(body);
  const del = (f: InstitutionFixture, p: string, role: Role = 'ADMIN') => request(app).delete(`/api/v1${p}`).set(auth(f, role));

  beforeAll(async () => {
    clearAccessCache();
    a = await createTestInstitution('perm-a');
    b = await createTestInstitution('perm-b');
  });

  afterAll(async () => {
    for (const f of [a, b]) {
      if (!f) continue;
      await prisma.admissionEnquiry.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.user.updateMany({ where: { institutionId: f.institutionId }, data: { customRoleId: null } });
      await prisma.customRole.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.roleRights.deleteMany({ where: { institutionId: f.institutionId } });
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  });

  it('GET /me/permissions: staff get their system default; admin everything; students are not governed', async () => {
    const t = await get(a, '/me/permissions', 'TEACHER');
    expect(t.status).toBe(200);
    expect(t.body.data).toMatchObject({ role: 'TEACHER', governed: true, source: 'default', customRole: null, branchIds: null });
    expect(t.body.data.rights).toEqual(SYSTEM_DEFAULTS.TEACHER);
    const ad = await get(a, '/me/permissions');
    expect(ad.body.data).toMatchObject({ governed: false, source: 'all' });
    expect(ad.body.data.rights.fees).toContain('delete');
    const st = await get(a, '/me/permissions', 'STUDENT');
    expect(st.body.data).toMatchObject({ governed: false, source: 'none', rights: {} });
  });

  it('only ADMIN manages permissions (no grid can grant it)', async () => {
    for (const role of ['TEACHER', 'ACCOUNTANT', 'MANAGEMENT', 'STUDENT', 'GUARDIAN'] as Role[]) {
      expect((await get(a, '/permissions/roles', role)).status).toBe(403);
    }
    const r = await get(a, '/permissions/roles');
    expect(r.status).toBe(200);
    expect(r.body.data.builtIn.map((x: { role: string }) => x.role)).toEqual(['TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT']);
    expect(r.body.data.builtIn[0]).toMatchObject({ customized: false, rights: SYSTEM_DEFAULTS.TEACHER });
    expect((await get(a, '/permissions/catalog')).body.data.features.length).toBeGreaterThan(10);
  });

  it('ADMIN, SUPER_ADMIN, STUDENT and GUARDIAN grids are not editable', async () => {
    for (const role of ['ADMIN', 'SUPER_ADMIN', 'STUDENT', 'GUARDIAN']) {
      expect((await put(a, `/permissions/roles/built-in/${role}`, { rights: {} })).status).toBe(422);
    }
  });

  it('removing a right from a built-in role refuses with PERMISSION_DENIED at once; reset restores it', async () => {
    expect((await get(a, '/students', 'TEACHER')).status).toBe(200);
    const rights = { ...SYSTEM_DEFAULTS.TEACHER, students: ['create', 'edit'] };
    const r = await put(a, '/permissions/roles/built-in/TEACHER', { rights });
    expect(r.status).toBe(200);
    expect(r.body.data.customized).toBe(true);

    const denied = await get(a, '/students', 'TEACHER');
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('PERMISSION_DENIED');
    expect(denied.body).toMatchObject({ feature: 'students', action: 'view' });
    // Other schools are untouched.
    expect((await get(b, '/students', 'TEACHER')).status).toBe(200);
    // ADMIN is never affected.
    expect((await get(a, '/students')).status).toBe(200);

    const me = await get(a, '/me/permissions', 'TEACHER');
    expect(me.body.data.source).toBe('school');
    expect(me.body.data.rights.students).toEqual(['create', 'edit']);

    const audit = await prisma.auditLog.findFirst({ where: { institutionId: a.institutionId, action: 'ROLE_RIGHTS_UPDATE', resourceId: 'TEACHER' } });
    expect(audit?.metadata).toMatchObject({ changes: [{ feature: 'students', removed: expect.arrayContaining(['view']) }] });

    expect((await del(a, '/permissions/roles/built-in/TEACHER')).status).toBe(200);
    expect((await get(a, '/students', 'TEACHER')).status).toBe(200);
    expect(await prisma.auditLog.count({ where: { institutionId: a.institutionId, action: 'ROLE_RIGHTS_RESET' } })).toBe(1);
  });

  it('saving the system default keeps no override row', async () => {
    await put(a, '/permissions/roles/built-in/LIBRARIAN', { rights: SYSTEM_DEFAULTS.LIBRARIAN });
    expect(await prisma.roleRights.count({ where: { institutionId: a.institutionId, role: 'LIBRARIAN' } })).toBe(0);
  });

  it('staff/user management can never be granted beyond the default (no self-made admins)', async () => {
    const r = await put(a, '/permissions/roles/built-in/TEACHER', { rights: { ...SYSTEM_DEFAULTS.TEACHER, staff: ['view', 'create', 'edit'] } });
    expect(r.status).toBe(200);
    expect(r.body.data.rights.staff).toBeUndefined();
    expect((await post(a, '/users', { email: `x-${a.slug}@test.local`, password: 'Passw0rd!x', firstName: 'X', lastName: 'Y', role: 'ADMIN' }, 'TEACHER')).status).toBe(403);
    await del(a, '/permissions/roles/built-in/TEACHER');
  });

  describe('custom roles', () => {
    let roleId: string;

    it('creates a role from a base role, starting from its grid', async () => {
      const r = await post(a, '/permissions/roles/custom', { name: 'Admission officer', nameBn: 'ভর্তি কর্মকর্তা', baseRole: 'ACCOUNTANT' });
      expect(r.status).toBe(201);
      roleId = r.body.data.id;
      expect(r.body.data.rights).toEqual(SYSTEM_DEFAULTS.ACCOUNTANT);
      expect((await post(a, '/permissions/roles/custom', { name: 'admission OFFICER', baseRole: 'TEACHER' })).status).toBe(409);
      expect((await post(a, '/permissions/roles/custom', { name: 'Boss', baseRole: 'ADMIN' })).status).toBe(422);
    });

    it('elevation: ticking admissions lets the accountant use admin-only enquiry routes, nothing more', async () => {
      // Today: an accountant cannot open enquiries.
      expect((await get(a, '/enquiries', 'ACCOUNTANT')).status).toBe(403);
      const rights = { ...SYSTEM_DEFAULTS.ACCOUNTANT, admissions: ['view', 'create', 'edit'] };
      expect((await put(a, `/permissions/roles/custom/${roleId}`, { rights })).status).toBe(200);
      const assign = await put(a, `/permissions/users/${a.usersByRole.ACCOUNTANT.userId}/access`, { customRoleId: roleId });
      expect(assign.status).toBe(200);
      expect(assign.body.data.customRoleId).toBe(roleId);

      expect((await get(a, '/enquiries', 'ACCOUNTANT')).status).toBe(200);
      const created = await post(a, '/enquiries', { studentName: 'New Kid', phone: '01711000111' }, 'ACCOUNTANT');
      expect(created.status).toBe(201);
      const delRes = await del(a, `/enquiries/${created.body.data.id}`, 'ACCOUNTANT');
      expect(delRes.status).toBe(403);
      expect(delRes.body.code).toBe('PERMISSION_DENIED');
      // Unrelated admin-only areas stay closed.
      expect((await get(a, '/users', 'ACCOUNTANT')).status).toBe(403);
      expect((await get(a, '/permissions/roles', 'ACCOUNTANT')).status).toBe(403);
      // Other accountants (no custom role) are unchanged.
      expect((await get(b, '/enquiries', 'ACCOUNTANT')).status).toBe(403);

      const me = await get(a, '/me/permissions', 'ACCOUNTANT');
      expect(me.body.data).toMatchObject({ source: 'custom', customRole: { id: roleId, name: 'Admission officer' } });
    });

    it('a custom role only goes to users of its base role, and only staff', async () => {
      expect((await put(a, `/permissions/users/${a.usersByRole.TEACHER.userId}/access`, { customRoleId: roleId })).status).toBe(422);
      expect((await put(a, `/permissions/users/${a.usersByRole.ADMIN.userId}/access`, { customRoleId: roleId })).status).toBe(422);
      expect((await put(a, `/permissions/users/${a.usersByRole.STUDENT.userId}/access`, { customRoleId: roleId })).status).toBe(422);
      // base role cannot change while assigned
      expect((await put(a, `/permissions/roles/custom/${roleId}`, { baseRole: 'TEACHER' })).status).toBe(409);
    });

    it('is tenant-isolated', async () => {
      const r = await get(b, '/permissions/roles');
      expect(r.body.data.custom).toEqual([]);
      expect((await put(b, `/permissions/roles/custom/${roleId}`, { name: 'Hijack' })).status).toBe(404);
      expect((await put(b, `/permissions/users/${a.usersByRole.ACCOUNTANT.userId}/access`, { customRoleId: null })).status).toBe(404);
      // A's role cannot be given to B's accountant
      expect((await put(b, `/permissions/users/${b.usersByRole.ACCOUNTANT.userId}/access`, { customRoleId: roleId })).status).toBe(422);
      expect((await get(b, '/permissions/assignments')).body.data).toEqual([]);
      expect((await get(a, '/permissions/assignments')).body.data).toEqual([{ userId: a.usersByRole.ACCOUNTANT.userId, customRoleId: roleId, branchIds: [] }]);
    });

    it('deleting the role puts its users back on their base role; every change is audit-logged', async () => {
      const r = await del(a, `/permissions/roles/custom/${roleId}`);
      expect(r.status).toBe(200);
      expect(r.body.data.unassigned).toBe(1);
      expect((await get(a, '/enquiries', 'ACCOUNTANT')).status).toBe(403);
      const actions = (await prisma.auditLog.findMany({ where: { institutionId: a.institutionId, resource: { in: ['CustomRole', 'User'] } }, select: { action: true } })).map((x) => x.action);
      expect(actions).toEqual(expect.arrayContaining(['CUSTOM_ROLE_CREATE', 'CUSTOM_ROLE_UPDATE', 'USER_ACCESS_UPDATE', 'CUSTOM_ROLE_DELETE']));
    });
  });

  it('students and guardians keep their own routes untouched', async () => {
    const s = await get(a, '/students/me', 'STUDENT');
    expect(s.status).toBe(200);
    const g = await get(a, '/guardians/me/students', 'GUARDIAN');
    expect(g.status).toBe(200);
  });
});
