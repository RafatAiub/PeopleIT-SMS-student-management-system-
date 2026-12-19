// Free plan locks (2026-12-19): paid parts are blocked on the server, the
// 50-student cap holds, and student/parent sign-in is off. A school with no
// plan keeps everything.
import request from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { evaluateResourceLimit } from '../src/modules/saas/entitlements.service';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, InstitutionFixture } from './helpers/fixtures';

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let free: InstitutionFixture;
let legacy: InstitutionFixture;
const admin = (f: InstitutionFixture) => auth(f.usersByRole[UserRole.ADMIN].token);

async function putOnFreePlan(institutionId: string) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { slug: 'free' } });
  await prisma.subscription.upsert({
    where: { institutionId },
    create: { institutionId, planId: plan.id, billingCycle: 'MONTHLY', status: 'ACTIVE' },
    update: { planId: plan.id, status: 'ACTIVE', trialEndsAt: null },
  });
}

async function setActiveStudents(f: InstitutionFixture, n: number) {
  const current = await prisma.student.count({ where: { institutionId: f.institutionId, status: 'ACTIVE', deletedAt: null } });
  if (n > current) {
    await prisma.student.createMany({
      data: Array.from({ length: n - current }, (_, i) => ({
        institutionId: f.institutionId,
        studentId: `LK-${f.slug}-${current + i}`,
        firstName: 'L',
        lastName: String(current + i),
      })),
    });
  }
}

beforeAll(async () => {
  free = await createTestInstitution(`lockf-${Date.now()}`);
  legacy = await createTestInstitution(`lockl-${Date.now()}`);
  await putOnFreePlan(free.institutionId);
  await prisma.subscription.deleteMany({ where: { institutionId: legacy.institutionId } });
}, 120000);

afterAll(async () => {
  for (const f of [free, legacy]) {
    if (!f) continue;
    await prisma.subscription.deleteMany({ where: { institutionId: f.institutionId } }).catch(() => undefined);
    await cleanupInstitution(f);
  }
  await disconnectFixtures();
}, 120000);

describe('free plan: paid parts are locked on the server', () => {
  it.each([
    ['/api/v1/fees/payments/gateways'],
    ['/api/v1/fee-dues/settings'],
    ['/api/v1/exams'],
    ['/api/v1/results'],
    ['/api/v1/campaigns'],
    ['/api/v1/sites'],
    ['/api/v1/ai/status'],
    ['/api/v1/sms-credits/overview'],
    // review fix: the rest of the free plan's locked keys
    ['/api/v1/library'],
    ['/api/v1/transport'],
    ['/api/v1/hr'],
    ['/api/v1/inventory'],
    ['/api/v1/enquiries'],
    ['/api/v1/crm'],
    ['/api/v1/qr'],
    ['/api/v1/api-keys'],
    ['/api/v1/webhooks'],
    ['/api/v1/reports/analytics/finance'],
  ])('GET %s → 402', async (url) => {
    const r = await request(app).get(url).set(admin(free));
    expect(r.status).toBe(402);
  });

  it('records stay open: students list works', async () => {
    const r = await request(app).get('/api/v1/students').set(admin(free));
    expect(r.status).toBe(200);
  });
});

describe('free plan: 50-student cap', () => {
  // POST /students runs checkLimit('students') → evaluateResourceLimit; tested
  // here directly because a valid admission needs a full class/section setup.
  it('the 50th student is allowed, the 51st is refused', async () => {
    await setActiveStudents(free, 49);
    expect((await evaluateResourceLimit(free.institutionId, 'students', 1)).allowed).toBe(true);
    await setActiveStudents(free, 50);
    const r = await evaluateResourceLimit(free.institutionId, 'students', 1);
    expect(r.allowed).toBe(false);
    expect(r.limit).toBe(50);
  });
});

describe('free plan: the cap also holds for CSV import and re-activation (review fix)', () => {
  it('a CSV import that would pass 50 is refused and adds nobody', async () => {
    await setActiveStudents(free, 49);
    const csv = `studentId,firstName,lastName\nCAP-${free.slug}-1,A,One\nCAP-${free.slug}-2,B,Two\n`;
    const r = await request(app).post('/api/v1/students/bulk-import').set(admin(free))
      .attach('file', Buffer.from(csv, 'utf8'), { filename: 'students.csv', contentType: 'text/csv' });
    expect(r.status).toBe(402);
    expect(await prisma.student.count({ where: { institutionId: free.institutionId, studentId: { startsWith: 'CAP-' } } })).toBe(0);
  });

  it('turning an inactive student back to ACTIVE at the cap is refused', async () => {
    await setActiveStudents(free, 50);
    const s = await prisma.student.create({
      data: { institutionId: free.institutionId, studentId: `INACT-${free.slug}`, firstName: 'I', lastName: 'N', status: 'INACTIVE' },
    });
    const r = await request(app).put(`/api/v1/students/${s.id}`).set(admin(free)).send({ status: 'ACTIVE' });
    expect(r.status).toBe(402);
    expect((await prisma.student.findUniqueOrThrow({ where: { id: s.id } })).status).toBe('INACTIVE');
  });
});

describe('free plan: student and parent sign-in is off', () => {
  it('a student cannot sign in', async () => {
    const r = await request(app).post('/api/v1/auth/login').send({ identifier: `student.${free.slug}@test.local`, password: 'Test1234!' });
    expect(r.status).toBe(403);
    expect(r.body.errors?.code).toBe('PLAN_FEATURE_LOCKED');
  });

  it('an open student session ends at the next refresh once the school is on the free plan', async () => {
    // Sign in while the school has no plan, then move it to Free.
    await prisma.subscription.deleteMany({ where: { institutionId: free.institutionId } });
    const l = await request(app).post('/api/v1/auth/login').send({ identifier: `student.${free.slug}@test.local`, password: 'Test1234!' });
    expect(l.status).toBe(200);
    await putOnFreePlan(free.institutionId);
    const r = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: l.body.data.tokens.refreshToken });
    expect(r.status).toBe(403);
    expect(r.body.errors?.code).toBe('PLAN_FEATURE_LOCKED');
  });

  it('a teacher still can', async () => {
    const r = await request(app).post('/api/v1/auth/login').send({ identifier: `teacher.${free.slug}@test.local`, password: 'Test1234!' });
    expect(r.status).toBe(200);
  });
});

describe('a school with no plan keeps everything', () => {
  it('fees and exams open', async () => {
    expect((await request(app).get('/api/v1/fees/payments/gateways').set(admin(legacy))).status).toBe(200);
    expect((await request(app).get('/api/v1/exams').set(admin(legacy))).status).toBe(200);
  });
});
