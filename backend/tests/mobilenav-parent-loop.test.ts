/**
 * Parent loop (gap review D): after attendance, "N absent — send SMS?";
 * after results are published, "notify parents?".
 *
 *   POST /attendance/bulk { absenceSms: false }  → in-app only; SMS waits for the prompt
 *   GET  /attendance/absence-alerts              → who would get it + SMS credits / plan
 *   POST /attendance/absence-alerts              → SMS via the existing ABSENCE_ALERT notify path
 *   GET  /exams/:id/notify-results               → preview
 *   POST /exams/:id/notify-results { sms }       → RESULTS_PUBLISHED via notify()
 *
 * Real Postgres (tests/setup/env.ts); notify + queues mocked so nothing is sent.
 */
const mockNotifySafe = jest.fn();
jest.mock('../src/modules/notifications/notifications.service', () => {
  const actual = jest.requireActual('../src/modules/notifications/notifications.service');
  return {
    __esModule: true,
    ...actual,
    notifySafe: (...a: unknown[]) => mockNotifySafe(...a),
    notify: async (...a: unknown[]) => mockNotifySafe(...a),
  };
});
jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));
const mockFeatures: Record<string, boolean> = {};
jest.mock('../src/modules/saas/entitlements.service', () => {
  const actual = jest.requireActual('../src/modules/saas/entitlements.service');
  return {
    __esModule: true,
    ...actual,
    isFeatureEnabled: async (_inst: string, key: string) => ({ key, label: key, enabled: mockFeatures[key] ?? true }),
  };
});

import request from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, InstitutionFixture } from './helpers/fixtures';

// Two seeded schools (9 users each) can take a while on a busy dev machine.
jest.setTimeout(180_000);

const API = '/api/v1';
const DATE = '2026-12-01';

let inst: InstitutionFixture;
let other: InstitutionFixture;
let presentStudentId: string;
let examId: string;
const auth = (f: InstitutionFixture, role: UserRole) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });

const callsOfType = (type: string) =>
  mockNotifySafe.mock.calls.map((c) => c[0] as { type: string; channels?: string[]; contextId: string; recipientUserIds: string[] }).filter((c) => c.type === type);

beforeAll(async () => {
  inst = await createTestInstitution('mnav');
  other = await createTestInstitution('mnav2');
  const branch = await prisma.branch.create({ data: { institutionId: inst.institutionId, name: 'Main' } });
  const cls = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 7', level: 7 } });
  const sec = await prisma.section.create({ data: { classId: cls.id, name: 'A' } });
  await prisma.student.update({ where: { id: inst.studentId }, data: { classId: cls.id, sectionId: sec.id } });
  await prisma.user.update({ where: { id: inst.usersByRole.GUARDIAN.userId }, data: { phone: `017${String(Date.now()).slice(-8)}` } });
  const s2 = await prisma.student.create({
    data: { institutionId: inst.institutionId, studentId: `P-${inst.slug}`, firstName: 'Here', lastName: 'Today', classId: cls.id, sectionId: sec.id },
  });
  presentStudentId = s2.id;
  await prisma.smsWallet.create({ data: { institutionId: inst.institutionId, balance: 40 } });

  const exam = await prisma.exam.create({ data: { institutionId: inst.institutionId, name: 'Half yearly' } });
  examId = exam.id;
  await prisma.examResult.create({
    data: { institutionId: inst.institutionId, examId, studentId: inst.studentId, subject: 'Math', marksObtained: 70 },
  });
});

afterAll(async () => {
  for (const f of [inst, other]) {
    await prisma.attendance.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.examResult.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.exam.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.smsWallet.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.notificationDelivery.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.smsMessage.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
    await cleanupInstitution(f);
  }
  await disconnectFixtures();
});

beforeEach(() => {
  mockNotifySafe.mockClear();
  for (const k of Object.keys(mockFeatures)) delete mockFeatures[k];
});

const submit = (body: Record<string, unknown>) =>
  request(app).post(`${API}/attendance/bulk`).set(auth(inst, UserRole.ADMIN)).send({
    date: `${DATE}T00:00:00.000Z`,
    records: [
      { studentId: inst.studentId, status: 'ABSENT' },
      { studentId: presentStudentId, status: 'PRESENT' },
    ],
    ...body,
  });

describe('attendance save → absence SMS waits for the prompt', () => {
  it('absenceSms:false sends the free in-app alert only', async () => {
    await prisma.attendance.deleteMany({ where: { institutionId: inst.institutionId } });
    const res = await submit({ absenceSms: false });
    expect(res.status).toBe(201);
    await new Promise((r) => setTimeout(r, 300));
    const calls = callsOfType('ABSENCE_ALERT');
    expect(calls).toHaveLength(1);
    expect(calls[0].channels).toEqual(['IN_APP']);
  });

  it('without the flag keeps the old automatic in-app + SMS (offline replays, old clients)', async () => {
    await prisma.attendance.deleteMany({ where: { institutionId: inst.institutionId } });
    const res = await submit({});
    expect(res.status).toBe(201);
    await new Promise((r) => setTimeout(r, 300));
    expect(callsOfType('ABSENCE_ALERT')[0].channels).toEqual(['IN_APP', 'SMS']);
  });
});

describe('GET /attendance/absence-alerts (preview)', () => {
  const q = `className=${encodeURIComponent('Class 7')}&sectionName=A&date=${DATE}`;

  it('counts saved absentees, reachable parents and SMS credits', async () => {
    const res = await request(app).get(`${API}/attendance/absence-alerts?${q}`).set(auth(inst, UserRole.ADMIN));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ absent: 1, recipients: 1, withPhone: 1 });
    expect(res.body.data.sms).toMatchObject({ planIncludesSms: true, balance: 40 });
    expect(res.body.data.plan).toMatchObject({ queued: 1, alreadySent: 0, noPhone: 0, blockedNoCredits: 0 });
  });

  it('is tenant-scoped: another school sees nobody', async () => {
    const res = await request(app).get(`${API}/attendance/absence-alerts?${q}`).set(auth(other, UserRole.ADMIN));
    expect(res.status).toBe(200);
    expect(res.body.data.absent).toBe(0);
  });

  it('reports the plan lock', async () => {
    mockFeatures.sms = false;
    const res = await request(app).get(`${API}/attendance/absence-alerts?${q}`).set(auth(inst, UserRole.ADMIN));
    expect(res.body.data.sms.planIncludesSms).toBe(false);
  });

  it('students cannot use it', async () => {
    const res = await request(app).get(`${API}/attendance/absence-alerts?${q}`).set(auth(inst, UserRole.STUDENT));
    expect(res.status).toBe(403);
  });
});

describe('POST /attendance/absence-alerts', () => {
  const body = { className: 'Class 7', sectionName: 'A', date: DATE };

  it('sends SMS only, only to the absent student’s parents', async () => {
    const res = await request(app).post(`${API}/attendance/absence-alerts`).set(auth(inst, UserRole.ADMIN)).send(body);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ absent: 1, queued: 1, alreadySent: 0, noPhone: 0, optedOut: 0, blockedNoCredits: 0 });
    const calls = callsOfType('ABSENCE_ALERT');
    expect(calls).toHaveLength(1);
    expect(calls[0].channels).toEqual(['SMS']);
    expect(calls[0].recipientUserIds).toEqual([inst.usersByRole.GUARDIAN.userId]);
  });

  const guardianKey = () =>
    `${inst.institutionId}:ABSENCE_ALERT:${inst.usersByRole.GUARDIAN.userId}:SMS:${inst.studentId}:${DATE}T00:00:00.000Z`;

  it('a second press never texts the same parent twice', async () => {
    await prisma.notificationDelivery.create({
      data: { institutionId: inst.institutionId, channel: 'SMS', recipient: 'x', templateKey: 'ABSENCE_ALERT', status: 'SENT', dedupeKey: guardianKey() },
    });
    const pre = await request(app).get(`${API}/attendance/absence-alerts?className=${encodeURIComponent('Class 7')}&sectionName=A&date=${DATE}`).set(auth(inst, UserRole.ADMIN));
    expect(pre.body.data.plan).toMatchObject({ queued: 0, alreadySent: 1 });
    const res = await request(app).post(`${API}/attendance/absence-alerts`).set(auth(inst, UserRole.ADMIN)).send(body);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ absent: 1, queued: 0, alreadySent: 1 });
    expect(callsOfType('ABSENCE_ALERT')).toHaveLength(0);
  });

  it('an earlier no-credits skip is sent again when staff confirm again', async () => {
    await prisma.notificationDelivery.update({
      where: { dedupeKey: guardianKey() },
      data: { status: 'SKIPPED', error: 'INSUFFICIENT_CREDITS: not enough credits' },
    });
    const res = await request(app).post(`${API}/attendance/absence-alerts`).set(auth(inst, UserRole.ADMIN)).send(body);
    expect(res.body.data).toMatchObject({ queued: 1, alreadySent: 0 });
    expect(callsOfType('ABSENCE_ALERT')).toHaveLength(1);
    const row = await prisma.notificationDelivery.findUnique({ where: { dedupeKey: guardianKey() } });
    expect(row?.status).toBe('QUEUED');
    await prisma.notificationDelivery.delete({ where: { dedupeKey: guardianKey() } });
  });

  it('a parent without a phone is reported, not texted', async () => {
    const g = await prisma.user.findUnique({ where: { id: inst.usersByRole.GUARDIAN.userId }, select: { phone: true } });
    await prisma.user.update({ where: { id: inst.usersByRole.GUARDIAN.userId }, data: { phone: null } });
    const res = await request(app).post(`${API}/attendance/absence-alerts`).set(auth(inst, UserRole.ADMIN)).send(body);
    await prisma.user.update({ where: { id: inst.usersByRole.GUARDIAN.userId }, data: { phone: g?.phone ?? null } });
    expect(res.body.data).toMatchObject({ queued: 0, noPhone: 1 });
    expect(callsOfType('ABSENCE_ALERT')).toHaveLength(0);
  });

  it('402 when the plan has no SMS', async () => {
    mockFeatures.sms = false;
    const res = await request(app).post(`${API}/attendance/absence-alerts`).set(auth(inst, UserRole.ADMIN)).send(body);
    expect(res.status).toBe(402);
    expect(callsOfType('ABSENCE_ALERT')).toHaveLength(0);
  });

  it('a teacher not assigned to the section is refused', async () => {
    const res = await request(app).post(`${API}/attendance/absence-alerts`).set(auth(inst, UserRole.TEACHER)).send(body);
    expect(res.status).toBe(403);
  });

  it('another school sends nothing', async () => {
    const res = await request(app).post(`${API}/attendance/absence-alerts`).set(auth(other, UserRole.ADMIN)).send(body);
    expect(res.status).toBe(200);
    expect(res.body.data.absent).toBe(0);
    expect(callsOfType('ABSENCE_ALERT')).toHaveLength(0);
  });

  it('400 when the school has no SMS credits left', async () => {
    await prisma.smsWallet.update({ where: { institutionId: inst.institutionId }, data: { balance: 0 } });
    const res = await request(app).post(`${API}/attendance/absence-alerts`).set(auth(inst, UserRole.ADMIN)).send(body);
    await prisma.smsWallet.update({ where: { institutionId: inst.institutionId }, data: { balance: 40 } });
    expect(res.status).toBe(400);
  });
});

describe('results published → notify parents', () => {
  it('marks entry on an unpublished exam no longer tells parents "published"', async () => {
    const res = await request(app)
      .post(`${API}/results/submit`)
      .set(auth(inst, UserRole.ADMIN))
      .send({ examId, results: [{ studentId: inst.studentId, subject: 'Math', marksObtained: 71, maxMarks: 100 }] });
    expect(res.status).toBeLessThan(300);
    await new Promise((r) => setTimeout(r, 300));
    expect(callsOfType('RESULTS_PUBLISHED')).toHaveLength(0);
  });

  it('refuses before the exam is published', async () => {
    const res = await request(app).post(`${API}/exams/${examId}/notify-results`).set(auth(inst, UserRole.ADMIN)).send({});
    expect(res.status).toBe(400);
  });

  it('preview counts students and parents', async () => {
    await prisma.exam.update({ where: { id: examId }, data: { isPublished: true } });
    const res = await request(app).get(`${API}/exams/${examId}/notify-results`).set(auth(inst, UserRole.ADMIN));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ students: 1, recipients: 2, withPhone: 1 });
    expect(res.body.data.smsPlan).toMatchObject({ queued: 1, alreadySent: 0 });
  });

  it('notifies student + guardian in-app and by email; SMS only when asked', async () => {
    const res = await request(app).post(`${API}/exams/${examId}/notify-results`).set(auth(inst, UserRole.ADMIN)).send({});
    expect(res.status).toBe(200);
    await new Promise((r) => setTimeout(r, 300));
    const calls = callsOfType('RESULTS_PUBLISHED');
    expect(calls).toHaveLength(1);
    expect(calls[0].channels).toEqual(['IN_APP', 'EMAIL']);
    expect(calls[0].contextId).toBe(`${examId}:${inst.studentId}:published`);
    expect(new Set(calls[0].recipientUserIds)).toEqual(new Set([inst.studentUserId, inst.usersByRole.GUARDIAN.userId]));

    mockNotifySafe.mockClear();
    const r2 = await request(app).post(`${API}/exams/${examId}/notify-results`).set(auth(inst, UserRole.ADMIN)).send({ sms: true });
    expect(r2.status).toBe(200);
    expect(r2.body.data.sms).toMatchObject({ queued: 1, alreadySent: 0, noPhone: 0 });
    await new Promise((r) => setTimeout(r, 300));
    const smsCalls = callsOfType('RESULTS_PUBLISHED').filter((c) => c.channels?.includes('SMS'));
    expect(smsCalls).toHaveLength(1);
    expect(smsCalls[0].channels).toEqual(['SMS']);
    // SMS goes to the parent, not the student's own account.
    expect(smsCalls[0].recipientUserIds).toEqual([inst.usersByRole.GUARDIAN.userId]);
    expect(smsCalls[0].contextId).toBe(`${examId}:${inst.studentId}:published`);
  });

  it('sms:true is refused (402) without the SMS plan', async () => {
    mockFeatures.sms = false;
    const res = await request(app).post(`${API}/exams/${examId}/notify-results`).set(auth(inst, UserRole.ADMIN)).send({ sms: true });
    expect(res.status).toBe(402);
  });

  it('teachers and other schools cannot trigger it', async () => {
    const t = await request(app).post(`${API}/exams/${examId}/notify-results`).set(auth(inst, UserRole.TEACHER)).send({});
    expect(t.status).toBe(403);
    const o = await request(app).post(`${API}/exams/${examId}/notify-results`).set(auth(other, UserRole.ADMIN)).send({});
    expect(o.status).toBe(404);
  });
});
