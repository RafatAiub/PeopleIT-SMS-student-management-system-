// Track G data tools — API tests on the real test database: list filters
// (standard + custom properties), saved views (tenant isolation, sharing),
// bulk edit / delete permissions with activity rows, and the import dry run.
import request from 'supertest';
import { UserRole } from '@prisma/client';

jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { validateFilters, parseFilterParam, guessMapping, type FilterField } from '../src/modules/data-tools/dataTools.logic';
import { cleanupInstitution, createTestInstitution, prisma, type InstitutionFixture } from './helpers/fixtures';

jest.setTimeout(180000);

const D = '/api/v1/data-tools';
const auth = (f: InstitutionFixture, role: UserRole = UserRole.ADMIN) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });

let a: InstitutionFixture;
let b: InstitutionFixture;
let classA: string;
const ids: Record<string, string> = {};
const tag = `G${Date.now()}`;

async function define(body: Record<string, unknown>, fx = a) {
  const res = await request(app).post('/api/v1/properties/definitions').set(auth(fx)).send({ entity: 'STUDENT', ...body });
  if (res.status !== 201) throw new Error(`define → ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data as { key: string };
}

const list = (filters: unknown, role: UserRole = UserRole.ADMIN, extra: Record<string, string> = {}) =>
  request(app)
    .get('/api/v1/students')
    .query({ pageSize: '100', filters: JSON.stringify(filters), ...extra })
    .set(auth(a, role));

const names = (res: request.Response) => (res.body.data as { firstName: string }[]).map((s) => s.firstName).sort();

beforeAll(async () => {
  clearAccessCache();
  a = await createTestInstitution('tga');
  b = await createTestInstitution('tgb');
  const branch = await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'Main' } });
  classA = (await prisma.class.create({ data: { branchId: branch.id, name: `Six-${tag}` } })).id;

  await define({ label: 'House', key: 'house', type: 'select', config: { options: [{ value: 'red', label: 'Red' }, { value: 'blue', label: 'Blue' }] } });
  await define({ label: 'Bus fee', key: 'bus_fee', type: 'number' });
  await define({ label: 'Joined club', key: 'club_date', type: 'date' });
  await define({ label: 'Secret note', key: 'secret', type: 'text', visibility: 'ADMIN_ONLY' });
  await define({ label: 'Counsellor note', key: 'counsel', type: 'text', editRoles: ['ACCOUNTANT'] });
  await define({ label: 'Board roll', key: 'board_roll', type: 'text', isUnique: true, visibility: 'ALL_STAFF' });

  const mk = (firstName: string, data: Record<string, unknown>) =>
    prisma.student.create({ data: { institutionId: a.institutionId, studentId: `${tag}-${firstName}`, firstName, lastName: 'Test', ...data } });
  ids.alice = (await mk('Alice', { gender: 'FEMALE', classId: classA, dateOfBirth: new Date('2012-03-10'), customFields: { house: 'red', bus_fee: 500, club_date: '2026-01-15', secret: 'x' } })).id;
  ids.bob = (await mk('Bob', { gender: 'MALE', status: 'INACTIVE', dateOfBirth: new Date('2013-07-01'), customFields: { house: 'blue', bus_fee: 1200 } })).id;
  ids.cara = (await mk('Cara', { gender: 'FEMALE', religion: 'Islam', customFields: { bus_fee: 0 } })).id;
  ids.dan = (await mk('Dan', { phone: '01700000000' })).id;
  ids.bStudent = (
    await prisma.student.create({ data: { institutionId: b.institutionId, studentId: `${tag}-B`, firstName: 'Alice', lastName: 'Other', customFields: { house: 'red' } } })
  ).id;
});

afterAll(async () => {
  for (const f of [a, b]) {
    if (!f) continue;
    await prisma.savedView.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.recordActivity.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.trashEntry.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
    await prisma.customFieldDefinition.deleteMany({ where: { institutionId: f.institutionId } });
    await cleanupInstitution(f);
  }
  await prisma.$disconnect();
});

describe('pure filter logic', () => {
  const fields = new Map<string, FilterField>([
    ['firstName', { id: 'firstName', source: 'standard', kind: 'text', std: { key: 'firstName', label: 'First', labelBn: '', type: 'text', column: 'firstName', nullable: false } }],
    ['cf.fee', { id: 'cf.fee', source: 'custom', kind: 'number', key: 'fee', label: 'Fee' }],
  ]);
  it('normalises values and rejects unknown fields, wrong operators and bad values', () => {
    const ok = validateFilters({ match: 'all', conditions: [{ field: 'cf.fee', op: 'gt', value: '10' }, { field: 'firstName', op: 'empty', value: 'x' }] }, fields);
    expect(ok.issues).toEqual([]);
    expect(ok.spec.conditions).toEqual([{ field: 'cf.fee', op: 'gt', value: 10 }, { field: 'firstName', op: 'empty' }]);
    const bad = validateFilters(
      parseFilterParam(JSON.stringify([{ field: 'nope', op: 'is', value: 1 }, { field: 'firstName', op: 'gt', value: 'a' }, { field: 'cf.fee', op: 'is', value: 'abc' }])),
      fields,
    );
    expect(bad.issues.map((i) => i.index)).toEqual([0, 1, 2]);
  });
  it('guesses import mappings from keys and labels', () => {
    expect(guessMapping(['First Name', 'House', 'random'], [{ id: 'firstName', label: 'First name' }, { id: 'cf.house', label: 'House' }])).toEqual({
      'First Name': 'firstName',
      House: 'cf.house',
    });
  });
});

describe('list filters', () => {
  it('filters by standard fields (select, text contains, date after, empty)', async () => {
    expect(names(await list({ conditions: [{ field: 'gender', op: 'is', value: ['FEMALE'] }, { field: 'studentId', op: 'contains', value: tag }] }))).toEqual(['Alice', 'Cara']);
    expect(names(await list([{ field: 'dateOfBirth', op: 'gt', value: '2012-12-31' }, { field: 'studentId', op: 'contains', value: tag }]))).toEqual(['Bob']);
    expect(names(await list([{ field: 'religion', op: 'empty' }, { field: 'studentId', op: 'contains', value: tag }, { field: 'status', op: 'is', value: ['ACTIVE'] }]))).toEqual([
      'Alice',
      'Dan',
    ]);
    expect(names(await list([{ field: 'classId', op: 'is', value: [classA] }]))).toEqual(['Alice']);
  });

  it('filters by custom properties with JSONB (select, number >, <, date, empty) and match any', async () => {
    expect(names(await list([{ field: 'cf.house', op: 'is', value: ['red'] }]))).toEqual(['Alice']);
    expect(names(await list([{ field: 'cf.bus_fee', op: 'gt', value: 100 }]))).toEqual(['Alice', 'Bob']);
    expect(names(await list([{ field: 'cf.bus_fee', op: 'lt', value: 600 }]))).toEqual(['Alice', 'Cara']);
    expect(names(await list([{ field: 'cf.club_date', op: 'lt', value: '2026-02-01' }]))).toEqual(['Alice']);
    const empty = names(await list([{ field: 'cf.house', op: 'empty' }, { field: 'studentId', op: 'contains', value: tag }]));
    expect(empty).toEqual(['Cara', 'Dan']);
    expect(names(await list({ match: 'any', conditions: [{ field: 'cf.house', op: 'is', value: ['blue'] }, { field: 'firstName', op: 'is', value: 'dan' }] }))).toEqual(['Bob', 'Dan']);
    // is not includes records without a value
    expect(names(await list([{ field: 'cf.house', op: 'is_not', value: ['red'] }, { field: 'studentId', op: 'contains', value: tag }]))).toEqual(['Bob', 'Cara', 'Dan']);
  });

  it('never returns another school\'s records and sorts by a standard field', async () => {
    const res = await list([{ field: 'cf.house', op: 'is', value: ['red'] }]);
    expect((res.body.data as { id: string }[]).map((s) => s.id)).not.toContain(ids.bStudent);
    const sorted = await list([{ field: 'studentId', op: 'contains', value: tag }], UserRole.ADMIN, { sortBy: 'firstName', sortDir: 'desc' });
    expect((sorted.body.data as { firstName: string }[]).map((s) => s.firstName)).toEqual(['Dan', 'Cara', 'Bob', 'Alice']);
  });

  it('rejects invalid filters and properties the viewer may not see', async () => {
    expect((await list([{ field: 'cf.bus_fee', op: 'contains', value: 'x' }])).status).toBe(422);
    expect((await list([{ field: 'cf.secret', op: 'not_empty' }])).status).toBe(200);
    expect((await list([{ field: 'cf.secret', op: 'not_empty' }], UserRole.TEACHER)).status).toBe(422);
  });

  it('describes fields per viewer (hidden properties left out)', async () => {
    const res = await request(app).get(`${D}/STUDENT/fields`).set(auth(a, UserRole.TEACHER));
    expect(res.status).toBe(200);
    const custom = (res.body.data.custom as { id: string; bulkEditable: boolean }[]).map((c) => c.id);
    expect(custom).not.toContain('cf.secret');
    expect(res.body.data.canDelete).toBe(false);
    expect((res.body.data.custom as { id: string; bulkEditable: boolean }[]).find((c) => c.id === 'cf.counsel')?.bulkEditable).toBe(false);
    expect((await request(app).get(`${D}/STUDENT/fields`).set(auth(a, UserRole.STUDENT))).status).toBe(403);
  });
});

describe('saved views', () => {
  let personal: string;
  let shared: string;

  it('creates personal and shared views; filters are validated', async () => {
    const p = await request(app)
      .post(`${D}/views`)
      .set(auth(a))
      .send({ entity: 'STUDENT', name: 'Red house', filters: { match: 'all', conditions: [{ field: 'cf.house', op: 'is', value: ['red'] }] }, columns: ['name', 'status'], sort: { field: 'firstName', dir: 'asc' } });
    expect(p.status).toBe(201);
    personal = p.body.data.id;
    const s = await request(app).post(`${D}/views`).set(auth(a)).send({ entity: 'STUDENT', name: 'Shared', isShared: true });
    expect(s.status).toBe(201);
    shared = s.body.data.id;
    const bad = await request(app).post(`${D}/views`).set(auth(a)).send({ entity: 'STUDENT', name: 'Bad', filters: [{ field: 'nope', op: 'is', value: 'x' }] });
    expect(bad.status).toBe(422);
  });

  it('other staff see shared views only; only admins may share; owner or admin manage', async () => {
    const t = await request(app).get(`${D}/views`).query({ entity: 'STUDENT' }).set(auth(a, UserRole.TEACHER));
    expect(t.status).toBe(200);
    const seen = (t.body.data as { id: string }[]).map((v) => v.id);
    expect(seen).toContain(shared);
    expect(seen).not.toContain(personal);
    expect((await request(app).post(`${D}/views`).set(auth(a, UserRole.TEACHER)).send({ entity: 'STUDENT', name: 'Mine', isShared: true })).status).toBe(403);
    expect((await request(app).post(`${D}/views`).set(auth(a, UserRole.TEACHER)).send({ entity: 'STUDENT', name: 'Mine' })).status).toBe(201);
    expect((await request(app).put(`${D}/views/${shared}`).set(auth(a, UserRole.TEACHER)).send({ name: 'Hijack' })).status).toBe(403);
    expect((await request(app).put(`${D}/views/${personal}`).set(auth(a, UserRole.TEACHER)).send({ name: 'Hijack' })).status).toBe(404);
  });

  it('is isolated per school', async () => {
    const other = await request(app).get(`${D}/views`).query({ entity: 'STUDENT' }).set(auth(b));
    expect(other.status).toBe(200);
    expect(other.body.data).toEqual([]);
    expect((await request(app).put(`${D}/views/${shared}`).set(auth(b)).send({ name: 'x' })).status).toBe(404);
    expect((await request(app).delete(`${D}/views/${shared}`).set(auth(b))).status).toBe(404);
    expect((await request(app).put(`${D}/views/${personal}`).set(auth(a)).send({ name: 'Red (renamed)' })).body.data.name).toBe('Red (renamed)');
    expect((await request(app).delete(`${D}/views/${personal}`).set(auth(a))).status).toBe(200);
  });
});

describe('bulk edit and delete', () => {
  it('admin edits a custom property on several records and each change is logged', async () => {
    const res = await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a)).send({ ids: [ids.cara, ids.dan, ids.bStudent], field: 'cf.house', value: 'Blue' });
    expect(res.status).toBe(200);
    expect(res.body.data.updated).toBe(2);
    expect(res.body.data.notFound).toEqual([ids.bStudent]);
    const cara = await prisma.student.findUniqueOrThrow({ where: { id: ids.cara } });
    expect((cara.customFields as Record<string, unknown>).house).toBe('blue');
    const other = await prisma.student.findUniqueOrThrow({ where: { id: ids.bStudent } });
    expect((other.customFields as Record<string, unknown>).house).toBe('red');
    const acts = await prisma.recordActivity.findMany({ where: { institutionId: a.institutionId, entityId: { in: [ids.cara, ids.dan] }, field: 'house' } });
    expect(acts).toHaveLength(2);
  });

  it('admin edits a standard field; unchanged records are counted, not logged', async () => {
    const res = await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a)).send({ ids: [ids.alice, ids.bob], field: 'status', value: 'INACTIVE' });
    expect(res.body.data).toMatchObject({ updated: 1, unchanged: 1 });
    const acts = await prisma.recordActivity.findMany({ where: { institutionId: a.institutionId, field: 'status' } });
    expect(acts.map((x) => x.entityId)).toEqual([ids.alice]);
    expect((await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a)).send({ ids: [ids.alice], field: 'status', value: 'NOPE' })).status).toBe(422);
    expect((await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a)).send({ ids: [ids.alice], field: 'studentId', value: 'X' })).status).toBe(422);
  });

  it('honours each property\'s edit rights and the list\'s edit right', async () => {
    // Teacher may edit students, but not a property limited to accountants.
    expect((await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a, UserRole.TEACHER)).send({ ids: [ids.alice], field: 'cf.counsel', value: 'x' })).status).toBe(403);
    // …nor an admin-only property (hidden ⇒ unknown).
    expect((await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a, UserRole.TEACHER)).send({ ids: [ids.alice], field: 'cf.secret', value: 'x' })).status).toBe(422);
    // A unique property can't get one value on several records.
    expect((await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a)).send({ ids: [ids.alice, ids.bob], field: 'cf.board_roll', value: '7' })).status).toBe(422);
    expect((await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a, UserRole.TEACHER)).send({ ids: [ids.alice], field: 'cf.house', value: 'red' })).status).toBe(200);
    // Accountants only view students.
    expect((await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a, UserRole.ACCOUNTANT)).send({ ids: [ids.alice], field: 'cf.house', value: 'red' })).status).toBe(403);
    // Students and guardians never.
    expect((await request(app).post(`${D}/STUDENT/bulk-update`).set(auth(a, UserRole.STUDENT)).send({ ids: [ids.alice], field: 'status', value: 'ACTIVE' })).status).toBe(403);
  });

  it('bulk delete only where single delete is allowed; moves to the trash', async () => {
    expect((await request(app).post(`${D}/STUDENT/bulk-delete`).set(auth(a, UserRole.TEACHER)).send({ ids: [ids.dan] })).status).toBe(403);
    const res = await request(app).post(`${D}/STUDENT/bulk-delete`).set(auth(a)).send({ ids: [ids.dan, ids.bStudent] });
    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toBe(1);
    expect(res.body.data.failed.map((f: { id: string }) => f.id)).toEqual([ids.bStudent]);
    const dan = await prisma.student.findFirst({ where: { id: ids.dan } });
    expect(dan?.deletedAt).toBeTruthy(); // in the trash (soft delete), restorable
  });
});

describe('import (Students)', () => {
  const mapping = { 'Adm No': 'studentId', 'First Name': 'firstName', Surname: 'lastName', Class: 'className', House: 'cf.house', Fee: 'cf.bus_fee', Roll: 'cf.board_roll' };
  const rows = [
    { 'Adm No': `${tag}-I1`, 'First Name': 'Imran', Surname: 'Ok', Class: `Six-${tag}`, House: 'Red', Fee: '300', Roll: 'R1' },
    { 'Adm No': `${tag}-I2`, 'First Name': '', Surname: 'NoName', Class: '', House: '', Fee: '', Roll: '' },
    { 'Adm No': `${tag}-I3`, 'First Name': 'Ghost', Surname: 'Class', Class: 'Nowhere', House: '', Fee: '', Roll: '' },
    { 'Adm No': `${tag}-I4`, 'First Name': 'Bad', Surname: 'Fee', Class: '', House: 'Green', Fee: 'lots', Roll: '' },
    { 'Adm No': `${tag}-I5`, 'First Name': 'Dup', Surname: 'Roll', Class: '', House: '', Fee: '', Roll: 'R1' },
    { 'Adm No': `${tag}-Alice`, 'First Name': 'Again', Surname: 'Alice', Class: '', House: '', Fee: '', Roll: '' },
  ];

  it('dry run reports row errors and writes nothing', async () => {
    const res = await request(app).post(`${D}/STUDENT/import`).set(auth(a)).send({ rows, mapping, dryRun: true });
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d).toMatchObject({ dryRun: true, total: 6, valid: 1, created: 0, errorCount: 5 });
    const byRow = Object.fromEntries((d.errors as { row: number; issues: string[] }[]).map((e) => [e.row, e.issues.join(' | ')]));
    expect(byRow[2]).toMatch(/firstName/);
    expect(byRow[3]).toMatch(/class 'Nowhere' not found/);
    expect(byRow[4]).toMatch(/house/);
    expect(byRow[4]).toMatch(/bus_fee/);
    expect(byRow[5]).toMatch(/repeated in this file/);
    expect(byRow[6]).toMatch(/already exists/);
    expect(await prisma.student.count({ where: { institutionId: a.institutionId, studentId: { startsWith: `${tag}-I` } } })).toBe(0);
  });

  it('requires the mandatory columns and refuses unknown targets', async () => {
    expect((await request(app).post(`${D}/STUDENT/import`).set(auth(a)).send({ rows, mapping: { 'First Name': 'firstName' }, dryRun: true })).status).toBe(422);
    expect((await request(app).post(`${D}/STUDENT/import`).set(auth(a)).send({ rows, mapping: { ...mapping, X: 'cf.nope' }, dryRun: true })).status).toBe(422);
    expect((await request(app).post(`${D}/STUDENT/import`).set(auth(a, UserRole.TEACHER)).send({ rows, mapping, dryRun: true })).status).toBe(403);
  });

  it('commit creates only the valid rows, with custom properties and an activity entry', async () => {
    const res = await request(app).post(`${D}/STUDENT/import`).set(auth(a)).send({ rows, mapping, dryRun: false });
    expect(res.status).toBe(200);
    expect(res.body.data.created).toBe(1);
    const imported = await prisma.student.findFirstOrThrow({ where: { institutionId: a.institutionId, studentId: `${tag}-I1` } });
    expect(imported.classId).toBe(classA);
    expect(imported.customFields).toMatchObject({ house: 'red', bus_fee: 300, board_roll: 'R1' });
    expect(await prisma.recordActivity.count({ where: { institutionId: a.institutionId, entityId: imported.id, action: 'created' } })).toBe(1);
  });
});
