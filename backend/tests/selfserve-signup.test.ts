// Self-serve sign-up: a school creates its own account and is signed in at once.
import request from 'supertest';
import app from '../src/app';
import { prisma, disconnectFixtures } from './helpers/fixtures';

jest.setTimeout(180000);
const stamp = Date.now();
const slugs = [`7${String(stamp).slice(-6)}1`, `7${String(stamp).slice(-6)}2`];
const created: string[] = [];

const body = (n: number, extra: Record<string, unknown> = {}) => ({
  institutionName: `Self Serve School ${n}`,
  slug: slugs[n],
  firstName: 'Rahim',
  lastName: 'Uddin',
  email: `selfserve.${n}.${stamp}@test.local`,
  phone: '01812345678',
  password: 'Secret123!',
  ...extra,
});

async function planSlug(slug: string) {
  const inst = await prisma.institution.findUniqueOrThrow({ where: { slug }, include: { subscription: { include: { plan: true } } } });
  created.push(inst.id);
  return inst.subscription?.plan.slug ?? null;
}

afterAll(async () => {
  const ids = [...new Set(created)];
  await prisma.auditLog.deleteMany({ where: { institutionId: { in: ids } } }).catch(() => undefined);
  for (const id of ids) {
    await prisma.refreshToken.deleteMany({ where: { user: { institutionId: id } } }).catch(() => undefined);
    await prisma.institutionBillingProfile.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.subscription.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.branch.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.institution.delete({ where: { id } }).catch(() => undefined);
  }
  await disconnectFixtures();
}, 120000);

describe('self-serve sign-up', () => {
  it('signup creates a free school and the admin can log in', async () => {
    const r = await request(app).post('/api/v1/institution-applications/signup').send(body(0));
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ slug: slugs[0], email: body(0).email, trialEndsAt: null });
    expect(await planSlug(slugs[0])).toBe('free');
    const login = await request(app).post('/api/v1/auth/login').send({ identifier: body(0).email, password: 'Secret123!', institutionCode: slugs[0] });
    expect(login.status).toBe(200);
    expect(login.body.data.tokens.accessToken).toBeTruthy();
    expect(login.body.data.user.role).toBe('ADMIN');
  });

  it('signup with wantTrial → standard plan and a trial end date', async () => {
    const r = await request(app).post('/api/v1/institution-applications/signup').send(body(1, { wantTrial: true }));
    expect(r.status).toBe(201);
    expect(r.body.data.trialEndsAt).toMatch(/^\d{4}-\d{2}-\d{2}/);
    expect(await planSlug(slugs[1])).toBe('standard');
  });

  it('duplicate slug / email → 409, no rows', async () => {
    const before = await prisma.institution.count();
    const dupSlug = await request(app).post('/api/v1/institution-applications/signup').send(body(0, { email: `other.${stamp}@test.local` }));
    expect(dupSlug.status).toBe(409);
    expect(dupSlug.body.message).toMatch(/already registered/);
    const dupEmail = await request(app).post('/api/v1/institution-applications/signup').send(body(0, { slug: `8${String(stamp).slice(-6)}3` }));
    expect(dupEmail.status).toBe(409);
    expect(dupEmail.body.message).toMatch(/already has an account/);
    expect(await prisma.institution.count()).toBe(before);
  });

  it('bad password → 422', async () => {
    const r = await request(app).post('/api/v1/institution-applications/signup').send(body(0, { password: 'short', slug: `8${String(stamp).slice(-6)}4` }));
    expect([400, 422]).toContain(r.status);
  });
});
