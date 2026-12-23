import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';

// Capture outgoing mail (S3) without touching any provider.
jest.mock('../src/modules/email/sender', () => ({
  sendEmail: jest.fn(async () => ({ status: 'SENT' })),
}));

import app from '../src/app';
import { env } from '../src/config/env';
import { sendEmail } from '../src/modules/email/sender';
import { parseTrustProxy } from '../src/config/trustProxy';
import { isDemoPaymentsAllowed, isPlatformDemoPaymentsAllowed } from '../src/modules/fees/gateways/config';
import { confirmDemoPayment } from '../src/modules/platformBilling/platformBilling.payments';
import { confirmDemoPurchase } from '../src/modules/sms-credits/smsCredits.payments';
import { registerCustomer, forgotPassword } from '../src/modules/sites/sites.commerce.service';
import { unclaimedPasswordHash, isUnclaimedPasswordHash } from '../src/modules/sites/sites.customer.auth';
import { creditFamilyPayment } from '../src/modules/families/families.payments';
import { guardianChat } from '../src/modules/ai/ai.knowledge.service';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// sec-fixes: one describe per finding S1–S8 of docs/plans/AUDIT_2026-12-23.md.
// Run: DATABASE_URL=…/sms_test_sec_fixes node ../node_modules/jest/bin/jest.js --runInBand tests/sec-fixes.test.ts
// =============================================================================

const sendEmailMock = sendEmail as unknown as jest.Mock;
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const tick = () => new Promise((r) => setTimeout(r, 50));

async function waitFor(check: () => boolean, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await tick();
  }
}

function signWithSession(user: { userId: string }, fx: InstitutionFixture | null, role: UserRole, sessionId?: string) {
  return jwt.sign(
    { sub: user.userId, institutionId: fx ? fx.institutionId : null, role, email: `x-${user.userId}@test.local`, ...(sessionId ? { sessionId } : {}) },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '15m' },
  );
}

async function makeRefreshToken(userId: string) {
  return prisma.refreshToken.create({
    data: { userId, token: `rt-${userId}-${Math.random().toString(36).slice(2)}`, expiresAt: new Date(Date.now() + 86_400_000) },
  });
}

let a: InstitutionFixture;
let b: InstitutionFixture;
let teacherRowId: string;
let mySectionId: string;
let otherSectionId: string;
let inScopeStudentId: string;
let inScopeStudentUserId: string;
let siteId: string;

beforeAll(async () => {
  a = await createTestInstitution('sec-a');
  b = await createTestInstitution('sec-b');

  // Teacher of section A only (class teacher); a second section with no link.
  const branch = await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'Main' } });
  const cls = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 5', level: 5 } });
  teacherRowId = (await prisma.teacher.create({ data: { userId: a.usersByRole.TEACHER.userId } })).id;
  mySectionId = (await prisma.section.create({ data: { classId: cls.id, name: 'A', classTeacherId: teacherRowId } })).id;
  otherSectionId = (await prisma.section.create({ data: { classId: cls.id, name: 'B' } })).id;
  // The fixture student sits in section B (not the teacher's).
  await prisma.student.update({ where: { id: a.studentId }, data: { classId: cls.id, sectionId: otherSectionId } });
  const pw = await bcrypt.hash('Test1234!', 4);
  const u = await prisma.user.create({
    data: { institutionId: a.institutionId, email: `student2.${a.slug}@test.local`, passwordHash: pw, role: UserRole.STUDENT, firstName: 'In', lastName: 'Scope' },
  });
  inScopeStudentUserId = u.id;
  inScopeStudentId = (
    await prisma.student.create({
      data: { institutionId: a.institutionId, userId: u.id, studentId: `IN-${a.slug}`, firstName: 'In', lastName: 'Scope', classId: cls.id, sectionId: mySectionId },
    })
  ).id;
}, 120_000);

afterAll(async () => {
  for (const f of [a, b]) {
    await prisma.refreshToken.deleteMany({ where: { user: { institutionId: f.institutionId } } }).catch(() => undefined);
    await prisma.refreshToken.deleteMany({ where: { userId: f.usersByRole.SUPER_ADMIN.userId } }).catch(() => undefined);
    await prisma.examResult.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
    await prisma.exam.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
    await prisma.familyPayment.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
    await prisma.aiInteraction.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
    await prisma.usageRecord.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
    await prisma.notificationBroadcast.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
  }
  if (siteId) {
    await prisma.siteCustomer.deleteMany({ where: { siteId } }).catch(() => undefined);
    await prisma.site.deleteMany({ where: { id: siteId } }).catch(() => undefined);
  }
  await prisma.section.updateMany({ where: { classTeacherId: teacherRowId }, data: { classTeacherId: null } }).catch(() => undefined);
  await prisma.teacher.deleteMany({ where: { id: teacherRowId } }).catch(() => undefined);
  await cleanupInstitution(a);
  await cleanupInstitution(b);
  await disconnectFixtures();
}, 120_000);

// ── S1 ──────────────────────────────────────────────────────────────────────
describe('S1 student password reset', () => {
  const reset = (token: string, studentId: string) =>
    request(app).post(`/api/v1/students/${studentId}/reset-password`).set(bearer(token)).send({});

  it('a teacher cannot reset a student outside their sections', async () => {
    const res = await reset(a.usersByRole.TEACHER.token, a.studentId);
    expect(res.status).toBe(403);
    expect(res.body.data?.password).toBeUndefined();
  });

  it('a teacher can reset a student in a section they teach, and the student is signed out everywhere', async () => {
    const rt = await makeRefreshToken(inScopeStudentUserId);
    const res = await reset(a.usersByRole.TEACHER.token, inScopeStudentId);
    expect(res.status).toBe(200);
    expect(typeof res.body.data.password).toBe('string');
    const after = await prisma.refreshToken.findUnique({ where: { id: rt.id } });
    expect(after?.isRevoked).toBe(true);
  });

  it('an admin can reset any student of the school and old sessions are revoked', async () => {
    const rt = await makeRefreshToken(a.studentUserId);
    const res = await reset(a.usersByRole.ADMIN.token, a.studentId);
    expect(res.status).toBe(200);
    expect(typeof res.body.data.password).toBe('string');
    expect((await prisma.refreshToken.findUnique({ where: { id: rt.id } }))?.isRevoked).toBe(true);
  });

  it('other staff roles cannot reset', async () => {
    const res = await reset(a.usersByRole.ACCOUNTANT.token, a.studentId);
    expect(res.status).toBe(403);
  });
});

// ── S2 ──────────────────────────────────────────────────────────────────────
describe('S2 trust proxy', () => {
  it('parses hop counts, booleans and named values', () => {
    expect(parseTrustProxy(undefined)).toBeUndefined();
    expect(parseTrustProxy('')).toBeUndefined();
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy(' 2 ')).toBe(2);
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('loopback')).toBe('loopback');
  });

  it('GET /platform/debug/client-ip is SUPER_ADMIN only and reports the hop count', async () => {
    const denied = await request(app).get('/api/v1/platform/debug/client-ip').set(bearer(a.usersByRole.ADMIN.token));
    expect(denied.status).toBe(403);
    const res = await request(app)
      .get('/api/v1/platform/debug/client-ip')
      .set(bearer(a.usersByRole.SUPER_ADMIN.token))
      .set('X-Forwarded-For', '203.0.113.9, 10.0.0.1');
    expect(res.status).toBe(200);
    expect(res.body.data.xffHops).toBe(2);
    expect(typeof res.body.data.ip).toBe('string');
    expect(Array.isArray(res.body.data.ips)).toBe(true);
    expect(res.body.data).toHaveProperty('trustProxy');
  });
});

// ── S3 ──────────────────────────────────────────────────────────────────────
describe('S3 LMS registration never claims an unclaimed customer', () => {
  const unclaimedEmail = 'learner.unclaimed@test.local';
  const claimedEmail = 'learner.claimed@test.local';

  beforeAll(async () => {
    const site = await prisma.site.create({
      data: { institutionId: a.institutionId, subdomain: `sec-${a.slug}`.slice(0, 60), theme: {}, navigation: {}, settings: {}, status: 'PUBLISHED' },
    });
    siteId = site.id;
    await prisma.siteCustomer.create({
      data: { siteId, institutionId: a.institutionId, email: unclaimedEmail, name: 'Granted Learner', passwordHash: unclaimedPasswordHash() },
    });
    await prisma.siteCustomer.create({
      data: { siteId, institutionId: a.institutionId, email: claimedEmail, name: 'Real Learner', passwordHash: await bcrypt.hash('RealPass123', 4) },
    });
  });

  it('registering with an unclaimed email does not set the password and emails a set-password link', async () => {
    sendEmailMock.mockClear();
    let err: { statusCode?: number; message?: string } | null = null;
    await registerCustomer(siteId, { email: unclaimedEmail, name: 'Attacker', password: 'Attacker123!' } as never).catch((e) => (err = e));
    expect(err).not.toBeNull();
    expect(err!.statusCode).toBe(409);
    const row = await prisma.siteCustomer.findFirst({ where: { siteId, email: unclaimedEmail } });
    expect(isUnclaimedPasswordHash(row!.passwordHash)).toBe(true);
    expect(row!.name).toBe('Granted Learner');
    await waitFor(() => sendEmailMock.mock.calls.length > 0);
    const mail = sendEmailMock.mock.calls[0][0];
    expect(mail.to).toBe(unclaimedEmail);
    expect(mail.template).toBe('site-customer.password-reset');
  });

  it('the answer is identical for a claimed and an unclaimed address', async () => {
    const errs: Array<{ statusCode?: number; message?: string }> = [];
    for (const email of [unclaimedEmail, claimedEmail]) {
      await registerCustomer(siteId, { email, name: 'X', password: 'Whatever123!' } as never).catch((e) => errs.push(e));
    }
    expect(errs).toHaveLength(2);
    expect(errs[0].statusCode).toBe(errs[1].statusCode);
    expect(errs[0].message).toBe(errs[1].message);
  });

  it('forgot password now also sends a link to an unclaimed (admin-granted) learner', async () => {
    const fresh = 'learner.fresh@test.local';
    await prisma.siteCustomer.create({
      data: { siteId, institutionId: a.institutionId, email: fresh, name: 'Fresh Learner', passwordHash: unclaimedPasswordHash() },
    });
    sendEmailMock.mockClear();
    await forgotPassword(siteId, fresh);
    await waitFor(() => sendEmailMock.mock.calls.length > 0);
    expect(sendEmailMock.mock.calls[0]?.[0]?.to).toBe(fresh);
  });
});

// ── S4 ──────────────────────────────────────────────────────────────────────
describe('S4 platform demo payments have their own flag', () => {
  const saved = { node: process.env.NODE_ENV, fee: process.env.FEE_DEMO_PAYMENTS_ENABLED, plat: process.env.PLATFORM_DEMO_PAYMENTS_ENABLED };
  afterEach(() => {
    process.env.NODE_ENV = saved.node;
    if (saved.fee === undefined) delete process.env.FEE_DEMO_PAYMENTS_ENABLED;
    else process.env.FEE_DEMO_PAYMENTS_ENABLED = saved.fee;
    if (saved.plat === undefined) delete process.env.PLATFORM_DEMO_PAYMENTS_ENABLED;
    else process.env.PLATFORM_DEMO_PAYMENTS_ENABLED = saved.plat;
  });

  it('defaults to off, follows its own flag, never in production', () => {
    process.env.FEE_DEMO_PAYMENTS_ENABLED = 'true';
    delete process.env.PLATFORM_DEMO_PAYMENTS_ENABLED;
    expect(isDemoPaymentsAllowed()).toBe(true);
    expect(isPlatformDemoPaymentsAllowed()).toBe(false);
    process.env.PLATFORM_DEMO_PAYMENTS_ENABLED = 'true';
    expect(isPlatformDemoPaymentsAllowed()).toBe(true);
    process.env.NODE_ENV = 'production';
    expect(isPlatformDemoPaymentsAllowed()).toBe(false);
  });

  it('FEE_DEMO_PAYMENTS_ENABLED alone no longer confirms a platform bill or an SMS pack', async () => {
    process.env.FEE_DEMO_PAYMENTS_ENABLED = 'true';
    delete process.env.PLATFORM_DEMO_PAYMENTS_ENABLED;
    const pay = await prisma.platformPayment.create({
      data: { institutionId: a.institutionId, method: 'BKASH', status: 'INITIATED', amount: 100, isDemo: true, gatewayTransactionId: `SEC-PP-${a.slug}` },
    });
    await expect(confirmDemoPayment(a.institutionId, pay.id, 'success', a.usersByRole.ADMIN.userId)).rejects.toMatchObject({ statusCode: 403 });
    const pur = await prisma.smsCreditPurchase.create({
      data: { institutionId: a.institutionId, units: 100, amount: 50, method: 'BKASH', status: 'INITIATED', isDemo: true, gatewayTransactionId: `SEC-SP-${a.slug}` },
    });
    await expect(confirmDemoPurchase(a.institutionId, pur.id, 'success', a.usersByRole.ADMIN.userId)).rejects.toMatchObject({ statusCode: 403 });

    // Production with the platform flag on: still refused.
    process.env.PLATFORM_DEMO_PAYMENTS_ENABLED = 'true';
    process.env.NODE_ENV = 'production';
    await expect(confirmDemoPayment(a.institutionId, pay.id, 'success', a.usersByRole.ADMIN.userId)).rejects.toMatchObject({ statusCode: 403 });
    await expect(confirmDemoPurchase(a.institutionId, pur.id, 'success', a.usersByRole.ADMIN.userId)).rejects.toMatchObject({ statusCode: 403 });
    expect((await prisma.platformPayment.findUnique({ where: { id: pay.id } }))?.status).toBe('INITIATED');
    expect((await prisma.smsCreditPurchase.findUnique({ where: { id: pur.id } }))?.status).toBe('INITIATED');
  });
});

// ── S5 ──────────────────────────────────────────────────────────────────────
describe('S5 unpublished marks stay hidden from students and guardians', () => {
  let examId: string;
  beforeAll(async () => {
    const exam = await prisma.exam.create({ data: { institutionId: a.institutionId, name: 'HiddenExamZQ', isPublished: false } });
    examId = exam.id;
    await prisma.examResult.create({
      data: { institutionId: a.institutionId, examId, studentId: a.studentId, subject: 'Math', marksObtained: 77, maxMarks: 100 },
    });
  });

  it.each([
    ['STUDENT transcript', 'STUDENT', '/api/v1/results/transcript/me'],
    ['STUDENT progress', 'STUDENT', '/api/v1/results/progress/me'],
    ['GUARDIAN transcript', 'GUARDIAN', '/api/v1/results/transcript/:sid'],
    ['GUARDIAN progress', 'GUARDIAN', '/api/v1/results/progress/:sid'],
  ])('%s excludes the unpublished exam', async (_label, role, path) => {
    const res = await request(app)
      .get(path.replace(':sid', a.studentId))
      .set(bearer(a.usersByRole[role as 'STUDENT' | 'GUARDIAN'].token));
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body.data)).not.toContain('HiddenExamZQ');
  });

  it('staff still see the unpublished exam in a transcript', async () => {
    const res = await request(app).get(`/api/v1/results/transcript/${a.studentId}`).set(bearer(a.usersByRole.ADMIN.token));
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body.data)).toContain('HiddenExamZQ');
  });

  it('the guardian AI assistant does not quote unpublished marks', async () => {
    const r = await guardianChat({ institutionId: a.institutionId, userId: a.usersByRole.GUARDIAN.userId }, 'What are the exam results?');
    expect(r.answer).not.toContain('HiddenExamZQ');
  });

  it('once published, the student sees it', async () => {
    await prisma.exam.update({ where: { id: examId }, data: { isPublished: true } });
    const res = await request(app).get('/api/v1/results/transcript/me').set(bearer(a.usersByRole.STUDENT.token));
    expect(JSON.stringify(res.body.data)).toContain('HiddenExamZQ');
  });
});

// ── S6 ──────────────────────────────────────────────────────────────────────
describe('S6 family pay-all credit re-reads invoices', () => {
  it('skips cancelled and paid invoices, caps at the due, flags the rest as overpayment', async () => {
    const mk = (key: string, total: number, extra: object = {}) =>
      prisma.invoice.create({
        data: { institutionId: a.institutionId, studentId: a.studentId, invoiceNo: `S6-${key}-${a.slug}`.slice(0, 60), totalAmount: total, dueAmount: total, dueDate: new Date(), ...extra },
      });
    const open = await mk('open', 500);
    const cancelled = await mk('cancel', 300);
    const paidLater = await mk('paid', 200);
    const partLater = await mk('part', 400);

    const fp = await prisma.familyPayment.create({
      data: {
        institutionId: a.institutionId,
        source: 'ONLINE',
        gateway: 'BKASH',
        method: 'BKASH',
        amount: 1400,
        status: 'INITIATED',
        gatewayTransactionId: `S6-TRAN-${a.slug}`,
        isDemo: true,
        allocations: {
          create: [
            { invoiceId: open.id, amount: 500 },
            { invoiceId: cancelled.id, amount: 300 },
            { invoiceId: paidLater.id, amount: 200 },
            { invoiceId: partLater.id, amount: 400 },
          ],
        },
      },
    });
    // After checkout: one invoice cancelled, one paid at the counter, one part-paid.
    await prisma.invoice.update({ where: { id: cancelled.id }, data: { status: 'CANCELLED' } });
    await prisma.invoice.update({ where: { id: paidLater.id }, data: { status: 'PAID', paidAmount: 200, dueAmount: 0 } });
    await prisma.invoice.update({ where: { id: partLater.id }, data: { status: 'PARTIAL', paidAmount: 150, dueAmount: 250 } });

    const r = await creditFamilyPayment(fp.id, { gatewayRef: `DEMO-S6-${a.slug}`, raw: { test: true } });
    expect(r.credited).toBe(true);

    const inv = async (id: string) => prisma.invoice.findUnique({ where: { id } });
    expect((await inv(open.id))?.status).toBe('PAID');
    expect((await inv(cancelled.id))?.status).toBe('CANCELLED');
    expect(Number((await inv(cancelled.id))?.paidAmount)).toBe(0);
    expect(Number((await inv(paidLater.id))?.paidAmount)).toBe(200);
    const part = await inv(partLater.id);
    expect(part?.status).toBe('PAID');
    expect(Number(part?.paidAmount)).toBe(400);

    // Money was taken: every allocation keeps a Payment row; the excess is tagged.
    const pays = await prisma.payment.findMany({ where: { invoiceId: { in: [cancelled.id, paidLater.id, partLater.id] } } });
    const note = (id: string) => pays.find((p) => p.invoiceId === id)?.notes ?? '';
    expect(note(cancelled.id)).toContain('[OVERPAYMENT 300.00]');
    expect(note(paidLater.id)).toContain('[OVERPAYMENT 200.00]');
    expect(note(partLater.id)).toContain('[OVERPAYMENT 150.00]');
  });
});

// ── S7 ──────────────────────────────────────────────────────────────────────
describe('S7 changing your own password signs out your other devices', () => {
  it('revokes every other refresh token but keeps the current one', async () => {
    const userId = a.usersByRole.ACCOUNTANT.userId;
    const current = await makeRefreshToken(userId);
    const other = await makeRefreshToken(userId);
    const token = signWithSession({ userId }, a, UserRole.ACCOUNTANT, current.id);
    const res = await request(app)
      .post('/api/v1/users/change-password')
      .set(bearer(token))
      .send({ oldPassword: 'Test1234!', newPassword: 'NewPass12345!' });
    expect(res.status).toBe(200);
    expect((await prisma.refreshToken.findUnique({ where: { id: other.id } }))?.isRevoked).toBe(true);
    expect((await prisma.refreshToken.findUnique({ where: { id: current.id } }))?.isRevoked).toBe(false);
  });
});

// ── S8 ──────────────────────────────────────────────────────────────────────
describe('S8 tenant-scoped routers need an institution', () => {
  const sa = () => bearer(a.usersByRole.SUPER_ADMIN.token);
  it.each([
    ['GET', '/api/v1/ai/status'],
    ['GET', '/api/v1/payroll-components'],
    ['GET', '/api/v1/staff-attendance/register'],
    ['GET', '/api/v1/qr/tokens'],
    ['GET', '/api/v1/reports/admin-overview'],
    ['GET', '/api/v1/subject-attendance/report'],
    ['GET', '/api/v1/notifications/custom'],
    ['POST', '/api/v1/notifications/custom'],
    ['GET', '/api/v1/institution/website'], // audit 2026-12-23: was a 500 (findUnique with id undefined)
  ])('super admin without X-Institution-Id: %s %s → 400', async (method, path) => {
    const req = method === 'GET' ? request(app).get(path) : request(app).post(path).send({ title: 't', body: 'b', target: 'ALL' });
    const res = await req.set(sa());
    expect(res.status).toBe(400);
  });

  it('super admin with X-Institution-Id still works', async () => {
    const res = await request(app).get('/api/v1/notifications/custom').set(sa()).set('X-Institution-Id', a.institutionId);
    expect(res.status).toBe(200);
    const pc = await request(app).get('/api/v1/payroll-components').set(sa()).set('X-Institution-Id', a.institutionId);
    expect(pc.status).toBe(200);
  });

  it('AI platform settings stay reachable without a school', async () => {
    const res = await request(app).get('/api/v1/ai/settings/platform').set(sa());
    expect(res.status).not.toBe(400);
  });
});
