// T17 property engine — API tests on the real test database.
import request from 'supertest';
import { UserRole } from '@prisma/client';

jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { cleanupInstitution, createTestInstitution, prisma, type InstitutionFixture } from './helpers/fixtures';

jest.setTimeout(180000);

const P = '/api/v1/properties';
const auth = (f: InstitutionFixture, role: UserRole = UserRole.ADMIN) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });

let a: InstitutionFixture;
let b: InstitutionFixture;
let student2: string;
let branchA: string;
let branchB: string;

async function define(body: Record<string, unknown>, fx = a) {
  const res = await request(app).post(`${P}/definitions`).set(auth(fx)).send({ entity: 'STUDENT', ...body });
  if (res.status !== 201) throw new Error(`define ${JSON.stringify(body)} → ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data as { id: string; key: string; options: { value: string }[] };
}

const patch = (id: string, values: Record<string, unknown>, role: UserRole = UserRole.ADMIN, entity = 'STUDENT', fx = a) =>
  request(app).patch(`${P}/${entity}/${id}/values`).set(auth(fx, role)).send({ values });

beforeAll(async () => {
  clearAccessCache();
  a = await createTestInstitution('t17a');
  b = await createTestInstitution('t17b');
  const s2 = await prisma.student.create({
    data: { institutionId: a.institutionId, studentId: `STU-T17-${Date.now()}`, firstName: 'Second', lastName: 'Child' },
  });
  student2 = s2.id;
  branchA = (await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'North' } })).id;
  branchB = (await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'South' } })).id;
});

afterAll(async () => {
  for (const f of [a, b]) {
    if (!f) continue;
    await prisma.recordActivity.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.customFieldDefinition.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.propertyGroup.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.admissionEnquiry.deleteMany({ where: { institutionId: f.institutionId } });
    await cleanupInstitution(f);
  }
  await prisma.$disconnect();
});

describe('definitions and groups', () => {
  it('creates default groups only on request, then custom groups and reorder', async () => {
    const empty = await request(app).get(`${P}/groups`).query({ entity: 'STUDENT' }).set(auth(a));
    expect(empty.body.data).toEqual([]);
    const d = await request(app).post(`${P}/groups/defaults`).set(auth(a)).send({ entity: 'STUDENT' });
    expect(d.status).toBe(200);
    expect(d.body.data.map((g: { name: string }) => g.name)).toEqual(['Personal', 'Identity', 'Contact & address', 'Academic', 'Guardian', 'Medical', 'Other']);
    // Second call does not duplicate.
    expect((await request(app).post(`${P}/groups/defaults`).set(auth(a)).send({ entity: 'STUDENT' })).body.data).toHaveLength(7);

    const g = await request(app).post(`${P}/groups`).set(auth(a)).send({ entity: 'STUDENT', name: 'Transport', nameBn: 'পরিবহন' });
    expect(g.status).toBe(201);
    expect((await request(app).post(`${P}/groups`).set(auth(a)).send({ entity: 'STUDENT', name: 'Transport' })).status).toBe(409);
    const ids = d.body.data.map((x: { id: string }) => x.id);
    const re = await request(app).put(`${P}/groups/reorder`).set(auth(a)).send({ entity: 'STUDENT', ids: [g.body.data.id, ...ids] });
    expect(re.body.data[0].name).toBe('Transport');
    expect((await request(app).delete(`${P}/groups/${g.body.data.id}`).set(auth(a))).status).toBe(200);
  });

  it('only admins (or the properties right) manage; staff may read definitions', async () => {
    expect((await request(app).post(`${P}/definitions`).set(auth(a, UserRole.TEACHER)).send({ entity: 'STUDENT', label: 'X', type: 'text' })).status).toBe(403);
    expect((await request(app).get(`${P}/definitions`).query({ entity: 'STUDENT' }).set(auth(a, UserRole.TEACHER))).status).toBe(200);
    expect((await request(app).get(`${P}/definitions`).query({ entity: 'STUDENT' }).set(auth(a, UserRole.STUDENT))).status).toBe(403);
  });

  it('validates definitions: options, formula, autoId format, unique types, record target', async () => {
    const r1 = await request(app).post(`${P}/definitions`).set(auth(a)).send({ entity: 'STUDENT', label: 'Colour', type: 'select' });
    expect(r1.status).toBe(422);
    const r2 = await request(app).post(`${P}/definitions`).set(auth(a)).send({ entity: 'STUDENT', label: 'Bad', type: 'formula', config: { expression: 'alert(1)' } });
    expect(r2.status).toBe(422);
    const r3 = await request(app).post(`${P}/definitions`).set(auth(a)).send({ entity: 'STUDENT', label: 'Code', type: 'autoId', config: { format: 'NOPE' } });
    expect(r3.status).toBe(422);
    const r4 = await request(app).post(`${P}/definitions`).set(auth(a)).send({ entity: 'STUDENT', label: 'Tags', type: 'multiselect', isUnique: true, config: { options: [{ label: 'A' }] } });
    expect(r4.status).toBe(422);
    const r5 = await request(app).post(`${P}/definitions`).set(auth(a)).send({ entity: 'STUDENT', label: 'Link', type: 'record' });
    expect(r5.status).toBe(422);
    const r6 = await request(app).post(`${P}/definitions`).set(auth(a)).send({ entity: 'NOPE', label: 'X', type: 'text' });
    expect(r6.status).toBe(422);
  });

  it('defaults sensitive properties to admin-only', async () => {
    const nid = await define({ label: 'Father NID', type: 'text' });
    const row = await prisma.customFieldDefinition.findUniqueOrThrow({ where: { id: nid.id } });
    expect(row.visibility).toBe('ADMIN_ONLY');
  });
});

describe('values', () => {
  let passport: string;
  let house: { id: string; options: { value: string }[] };
  let feeKey: string;

  beforeAll(async () => {
    passport = (await define({ label: 'Passport no', type: 'text', isUnique: true, visibility: 'ALL_STAFF' })).key;
    house = await define({ label: 'House', type: 'radio', config: { options: [{ label: 'Red', labelBn: 'লাল' }, { label: 'Blue' }] } });
    feeKey = (await define({ label: 'Bus fee', type: 'currency', key: 'bus_fee' })).key;
    await define({ label: 'Discount', type: 'percent', key: 'disc' });
    await define({ label: 'Net bus fee', type: 'formula', key: 'net_bus', config: { expression: 'bus_fee - bus_fee * disc / 100' } });
    await define({ label: 'Admission code', type: 'autoId', key: 'adm_code', config: { format: 'ADM-{0000}' } });
    await define({ label: 'Mentor', type: 'user', key: 'mentor' });
    await define({ label: 'Sibling guardian', type: 'record', key: 'sib', config: { target: 'GUARDIAN' } });
    await define({ label: 'Counsellor note', type: 'textarea', key: 'counsel', editRoles: ['ACCOUNTANT'] });
    await define({ label: 'Salary slip', type: 'text', key: 'admin_secret', visibility: 'ADMIN_ONLY' });
    await define({ label: 'North only', type: 'text', key: 'north_only', branchIds: [branchA] });
  });

  it('patches values, computes formulas, assigns an auto ID and writes activity', async () => {
    const res = await patch(a.studentId, { [passport]: 'AB123', house: 'Blue', [feeKey]: '1000', disc: 10, mentor: a.usersByRole.TEACHER.userId });
    expect(res.status).toBe(200);
    expect(res.body.data.values).toMatchObject({ [passport]: 'AB123', house: house.options[1].value, bus_fee: 1000, disc: 10, net_bus: 900, adm_code: 'ADM-0001' });
    expect(res.body.data.values.mentor).toEqual({ id: a.usersByRole.TEACHER.userId, label: expect.stringMatching(/\S/) });

    const stored = await prisma.student.findUniqueOrThrow({ where: { id: a.studentId }, select: { customFields: true } });
    expect((stored.customFields as Record<string, unknown>).net_bus).toBeUndefined(); // formulas are never stored

    const act = await request(app).get(`${P}/STUDENT/${a.studentId}/activity`).set(auth(a));
    expect(act.status).toBe(200);
    const fields = act.body.data.map((x: { field: string }) => x.field);
    expect(fields).toEqual(expect.arrayContaining([passport, 'house', 'bus_fee', 'disc', 'mentor', 'adm_code']));
    expect(act.body.data.every((x: { action: string }) => x.action === 'property_changed')).toBe(true);

    // Only changed keys are logged.
    const before = await prisma.recordActivity.count({ where: { institutionId: a.institutionId, entityId: a.studentId } });
    await patch(a.studentId, { [passport]: 'AB123', disc: 20 });
    expect(await prisma.recordActivity.count({ where: { institutionId: a.institutionId, entityId: a.studentId } })).toBe(before + 1);
  });

  it('rejects bad values with field errors', async () => {
    const res = await patch(a.studentId, { house: 'Green', disc: 150 });
    expect(res.status).toBe(422);
    const fields = res.body.errors.map((e: { field: string }) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['customFields.house', 'customFields.disc']));
  });

  it('enforces unique values and gives the second record the next auto ID', async () => {
    const dup = await patch(student2, { [passport]: 'AB123' });
    expect(dup.status).toBe(409);
    const okRes = await patch(student2, { [passport]: 'ZZ999' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.values.adm_code).toBe('ADM-0002');
  });

  it('enforces required on sent keys', async () => {
    const req = await define({ label: 'Shoe size', type: 'number', key: 'shoe', required: true });
    expect((await patch(a.studentId, { shoe: '' })).status).toBe(422);
    expect((await patch(a.studentId, { disc: 5 })).status).toBe(200);
    await request(app).delete(`${P}/definitions/${req.id}`).set(auth(a));
  });

  it('enforces edit roles and strips properties the viewer may not see', async () => {
    await patch(a.studentId, { admin_secret: 'top' });
    const t = await request(app).get(`${P}/STUDENT/${a.studentId}/values`).set(auth(a, UserRole.TEACHER));
    expect(t.status).toBe(200);
    expect(t.body.data.values.admin_secret).toBeUndefined();
    expect(t.body.data.values[passport]).toBe('AB123');
    expect(t.body.data.editable).not.toContain('counsel');

    const denied = await patch(a.studentId, { counsel: 'note' }, UserRole.TEACHER);
    expect(denied.status).toBe(422);
    expect(denied.body.errors[0].message).toMatch(/can't change/);
    // Hidden property in a teacher's submission: refused.
    expect((await patch(a.studentId, { admin_secret: 'hack' }, UserRole.TEACHER)).status).toBe(422);
    // Admin still sees it; the student-detail endpoint strips it for the teacher too.
    expect((await request(app).get(`${P}/STUDENT/${a.studentId}/values`).set(auth(a))).body.data.values.admin_secret).toBe('top');
    const detail = await request(app).get(`/api/v1/students/${a.studentId}`).set(auth(a, UserRole.TEACHER));
    if (detail.status === 200) expect(detail.body.data.customFields.admin_secret).toBeUndefined();
    // Roles outside the object's readers are refused.
    expect((await request(app).get(`${P}/STUDENT/${a.studentId}/values`).set(auth(a, UserRole.TRANSPORT_OFFICER))).status).toBe(403);
  });

  it('applies branch-limited properties only to records in those branches', async () => {
    await prisma.student.update({ where: { id: student2 }, data: { branchId: branchB } });
    const r = await patch(student2, { north_only: 'x' });
    expect(r.status).toBe(200);
    expect(r.body.data.values.north_only).toBeUndefined();
    await prisma.student.update({ where: { id: student2 }, data: { branchId: branchA } });
    expect((await patch(student2, { north_only: 'x' })).body.data.values.north_only).toBe('x');
  });

  it('associations must belong to the same school', async () => {
    const foreign = await patch(a.studentId, { sib: b.guardianId });
    expect(foreign.status).toBe(422);
    const own = await patch(a.studentId, { sib: a.guardianId });
    expect(own.status).toBe(200);
    expect(own.body.data.values.sib.id).toBe(a.guardianId);
    expect(own.body.data.values.sib.label).toMatch(/\S/);
    expect((await patch(a.studentId, { mentor: b.usersByRole.TEACHER.userId })).status).toBe(422);
    expect((await patch(a.studentId, { mentor: a.usersByRole.STUDENT.userId })).status).toBe(422);
  });

  it('is tenant-isolated (other school → 404)', async () => {
    expect((await request(app).get(`${P}/STUDENT/${a.studentId}/values`).set(auth(b))).status).toBe(404);
    expect((await patch(a.studentId, { disc: 1 }, UserRole.ADMIN, 'STUDENT', b)).status).toBe(404);
    expect((await request(app).get(`${P}/STUDENT/${a.studentId}/activity`).set(auth(b))).status).toBe(404);
    const defs = await request(app).get(`${P}/definitions`).query({ entity: 'STUDENT' }).set(auth(b));
    expect(defs.body.data.definitions).toEqual([]);
    const someDef = await prisma.customFieldDefinition.findFirstOrThrow({ where: { institutionId: a.institutionId } });
    expect((await request(app).put(`${P}/definitions/${someDef.id}`).set(auth(b)).send({ label: 'x' })).status).toBe(404);
    expect((await request(app).delete(`${P}/definitions/${someDef.id}`).set(auth(b))).status).toBe(404);
  });

  it('works for other objects through the generic endpoint (GUARDIAN)', async () => {
    const g = await define({ entity: 'GUARDIAN', label: 'Workplace', type: 'text' });
    const r = await patch(a.guardianId, { [g.key]: 'Bank' }, UserRole.ADMIN, 'GUARDIAN');
    expect(r.status).toBe(200);
    expect(r.body.data.values[g.key]).toBe('Bank');
  });

  it('archive instead of delete when used; safe type changes only', async () => {
    const defs = await request(app).get(`${P}/definitions`).query({ entity: 'STUDENT' }).set(auth(a));
    const pp = defs.body.data.definitions.find((d: { key: string }) => d.key === passport);
    expect(pp.usage).toBe(2);

    const del = await request(app).delete(`${P}/definitions/${pp.id}`).set(auth(a));
    expect(del.status).toBe(409);
    expect(del.body.message).toMatch(/2 record\(s\)/);

    const unsafe = await request(app).put(`${P}/definitions/${pp.id}`).set(auth(a)).send({ type: 'number' });
    expect(unsafe.status).toBe(422);
    const safe = await request(app).put(`${P}/definitions/${pp.id}`).set(auth(a)).send({ type: 'textarea' });
    expect(safe.status).toBe(200);

    expect((await request(app).post(`${P}/definitions/${pp.id}/archive`).set(auth(a))).status).toBe(200);
    const listed = await request(app).get(`${P}/definitions`).query({ entity: 'STUDENT' }).set(auth(a));
    expect(listed.body.data.definitions.find((d: { key: string }) => d.key === passport)).toBeUndefined();
    const withArchived = await request(app).get(`${P}/definitions`).query({ entity: 'STUDENT', includeArchived: 'true' }).set(auth(a));
    expect(withArchived.body.data.definitions.find((d: { key: string }) => d.key === passport).archivedAt).toBeTruthy();
    // Values survive archiving.
    const stored = await prisma.student.findUniqueOrThrow({ where: { id: a.studentId }, select: { customFields: true } });
    expect((stored.customFields as Record<string, unknown>)[passport]).toBe('AB123');
    expect((await request(app).post(`${P}/definitions/${pp.id}/restore`).set(auth(a))).status).toBe(200);

    const unused = await define({ label: 'Unused thing', type: 'text' });
    expect((await request(app).delete(`${P}/definitions/${unused.id}`).set(auth(a))).status).toBe(200);
  });

  it('reorders properties and moves them into a group', async () => {
    const groups = (await request(app).get(`${P}/groups`).query({ entity: 'STUDENT' }).set(auth(a))).body.data;
    const defs = (await request(app).get(`${P}/definitions`).query({ entity: 'STUDENT' }).set(auth(a))).body.data.definitions;
    const ids = defs.slice(0, 2).map((d: { id: string }) => d.id).reverse();
    const r = await request(app).put(`${P}/definitions/reorder`).set(auth(a)).send({ entity: 'STUDENT', ids, groupId: groups[0].id });
    expect(r.status).toBe(200);
    const moved = await prisma.customFieldDefinition.findMany({ where: { id: { in: ids } }, orderBy: { sortOrder: 'asc' } });
    expect(moved.map((m) => m.id)).toEqual(ids);
    expect(moved.every((m) => m.groupId === groups[0].id)).toBe(true);
  });
});

describe('object APIs carry customFields', () => {
  it('old /custom-fields API still works (legacy shapes)', async () => {
    const c = await request(app).post('/api/v1/custom-fields').set(auth(a)).send({ label: 'Blood donor', type: 'select', options: ['Yes', 'No'] });
    expect(c.status).toBe(201);
    expect(c.body.data.options).toEqual(['Yes', 'No']);
    const list = await request(app).get('/api/v1/custom-fields').query({ entity: 'STUDENT' }).set(auth(a));
    expect(list.body.data.find((d: { key: string }) => d.key === 'blood_donor').options).toEqual(['Yes', 'No']);
    const u = await request(app).put(`/api/v1/custom-fields/${c.body.data.id}`).set(auth(a)).send({ options: ['Yes', 'No', 'Maybe'] });
    expect(u.status).toBe(200);
    expect(u.body.data.options).toEqual(['Yes', 'No', 'Maybe']);

    const put = await request(app).put(`/api/v1/students/${a.studentId}`).set(auth(a)).send({ customFields: { blood_donor: 'Maybe' } });
    expect(put.status).toBe(200);
    expect(put.body.data.customFields.blood_donor).toBe('Maybe');
    // A value outside the options is still refused through the student API.
    expect((await request(app).put(`/api/v1/students/${a.studentId}`).set(auth(a)).send({ customFields: { blood_donor: 'Often' } })).status).toBe(422);
    // Partial update keeps other stored values.
    const after = await prisma.student.findUniqueOrThrow({ where: { id: a.studentId }, select: { customFields: true } });
    expect((after.customFields as Record<string, unknown>).disc).toBeDefined();

    // In use → the old DELETE archives instead of losing the values.
    expect((await request(app).delete(`/api/v1/custom-fields/${c.body.data.id}`).set(auth(a))).status).toBe(200);
    const row = await prisma.customFieldDefinition.findUniqueOrThrow({ where: { id: c.body.data.id } });
    expect(row.archivedAt).toBeTruthy();
  });

  it('student create runs the engine (auto ID, validation)', async () => {
    const stamp = Date.now();
    const cls = await prisma.class.create({ data: { branchId: branchA, name: `T17 class ${stamp}` } });
    const sec = await prisma.section.create({ data: { classId: cls.id, name: 'A' } });
    const base = { studentId: `STU-NEW-${stamp}`, firstName: 'New', lastName: 'Kid', email: `new.${stamp}@t17.local`, password: 'Password123!', classId: cls.id, sectionId: sec.id };
    const bad = await request(app).post('/api/v1/students').set(auth(a)).send({ ...base, customFields: { disc: 500 } });
    expect(bad.status).toBe(422);
    const res = await request(app).post('/api/v1/students').set(auth(a)).send({ ...base, customFields: { disc: 50, bus_fee: 200 } });
    expect({ status: res.status, body: res.status === 201 ? null : res.body }).toEqual({ status: 201, body: null });
    expect(res.body.data.customFields).toMatchObject({ disc: 50, bus_fee: 200, net_bus: 100 });
    expect(res.body.data.customFields.adm_code).toMatch(/^ADM-\d{4}$/);
    const list = await request(app).get('/api/v1/students').query({ search: 'New' }).set(auth(a));
    expect(list.status).toBe(200);
    const row = list.body.data.find((s: { id: string }) => s.id === res.body.data.id);
    if (row) expect(row.customFields.disc).toBe(50);
  });

  it('guardian and enquiry create/update accept customFields', async () => {
    const g = await define({ entity: 'GUARDIAN', label: 'Income band', type: 'select', key: 'income', config: { options: [{ label: 'Low' }, { label: 'High' }] } });
    const created = await request(app)
      .post('/api/v1/guardians')
      .set(auth(a))
      .send({ firstName: 'Rahim', lastName: 'Uddin', relationship: 'FATHER', phone: '01712345678', customFields: { [g.key]: 'High' } });
    expect(created.status).toBe(201);
    expect(created.body.data.customFields[g.key]).toBe('High');
    const upd = await request(app).put(`/api/v1/guardians/${created.body.data.id}`).set(auth(a)).send({ customFields: { [g.key]: 'Low' } });
    expect(upd.status).toBe(200);
    expect(upd.body.data.customFields[g.key]).toBe('Low');
    expect(await prisma.recordActivity.count({ where: { institutionId: a.institutionId, entityType: 'GUARDIAN', entityId: created.body.data.id } })).toBe(1);

    const e = await define({ entity: 'ENQUIRY', label: 'Heard via', type: 'text', key: 'heard', required: true });
    const noVal = await request(app).post('/api/v1/enquiries').set(auth(a)).send({ studentName: 'Lead', phone: '01812345678' });
    expect(noVal.status).toBe(422);
    const enq = await request(app).post('/api/v1/enquiries').set(auth(a)).send({ studentName: 'Lead', phone: '01812345678', customFields: { heard: 'Facebook' } });
    expect(enq.status).toBe(201);
    expect(enq.body.data.customFields.heard).toBe('Facebook');
    const eu = await request(app).put(`/api/v1/enquiries/${enq.body.data.id}`).set(auth(a)).send({ customFields: { heard: 'Friend' } });
    expect(eu.status).toBe(200);
    expect(eu.body.data.customFields.heard).toBe('Friend');
    await request(app).post(`${P}/definitions/${e.id}/archive`).set(auth(a));
  });
});
