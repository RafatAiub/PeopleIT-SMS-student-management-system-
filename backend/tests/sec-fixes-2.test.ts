import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';

// Capture outgoing mail without touching any provider.
jest.mock('../src/modules/email/sender', () => ({
  sendEmail: jest.fn(async () => ({ status: 'SENT' })),
}));

import app from '../src/app';
import { env } from '../src/config/env';
import { sendEmail } from '../src/modules/email/sender';
import {
  registerCustomer,
  resetPassword,
  currentCustomer,
  optionalCustomerId,
  signResetToken,
} from '../src/modules/sites/sites.commerce.service';
import { grantEnrollment } from '../src/modules/sites/sites.lms.service';
import { isUnclaimedPasswordHash, signCustomerToken, verifyCustomerTokenClaims } from '../src/modules/sites/sites.customer.auth';
import { requestIp } from '../src/utils/clientIp';
import { getClientIp } from '../src/middleware/audit.middleware';
import { sessionContextFrom } from '../src/modules/auth/sessions.service';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// sec-fixes-2: reviewer follow-ups to sec-fixes (see docs/features/sec-fixes.md).
// Run: DATABASE_URL=…/sms_test_sec_fixes_2 node ../node_modules/jest/bin/jest.js --runInBand tests/sec-fixes-2.test.ts
// =============================================================================

const sendEmailMock = sendEmail as unknown as jest.Mock;
const bearer = (token: string) => `Bearer ${token}`;
const tick = () => new Promise((r) => setTimeout(r, 50));

async function waitFor(check: () => boolean, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await tick();
  }
}

const mailsTo = (email: string, template?: string) =>
  sendEmailMock.mock.calls.map((c) => c[0]).filter((m) => m.to === email && (!template || m.template === template));

let fx: InstitutionFixture;
let siteId: string;
let courseId: string;
let ctx: { institutionId: string; userId: string; role: string };

beforeAll(async () => {
  fx = await createTestInstitution('sf2');
  const site = await prisma.site.create({
    data: { institutionId: fx.institutionId, subdomain: `sf2-${fx.slug}`.slice(0, 60), theme: {}, navigation: {}, settings: {}, status: 'PUBLISHED' },
  });
  siteId = site.id;
  courseId = (
    await prisma.siteCourse.create({
      data: { siteId, institutionId: fx.institutionId, slug: 'c1', title: 'Course One', description: '', price: 0, status: 'PUBLISHED' },
    })
  ).id;
  ctx = { institutionId: fx.institutionId, userId: fx.usersByRole.ADMIN.userId, role: 'ADMIN' };
}, 120_000);

afterAll(async () => {
  await prisma.refreshToken.deleteMany({ where: { user: { institutionId: fx.institutionId } } }).catch(() => undefined);
  await prisma.siteEnrollment.deleteMany({ where: { siteId } }).catch(() => undefined);
  await prisma.siteCourse.deleteMany({ where: { siteId } }).catch(() => undefined);
  await prisma.siteCustomer.deleteMany({ where: { siteId } }).catch(() => undefined);
  await prisma.site.deleteMany({ where: { id: siteId } }).catch(() => undefined);
  await cleanupInstitution(fx);
  await disconnectFixtures();
}, 120_000);

async function register(email: string, password = 'Attacker123!') {
  return registerCustomer(siteId, { email, name: 'Someone', password } as never);
}

// ── 1. Customer token version + email verification ──────────────────────────
describe('1 customer tokens carry a version; unverified records are reclaimed on grant', () => {
  it('a token carries the version and is refused once the version moves on', async () => {
    const { token, customer } = await register('tv.one@test.local');
    expect(verifyCustomerTokenClaims(token, siteId)?.tokenVersion).toBe(0);
    expect((await currentCustomer(siteId, bearer(token))).id).toBe(customer.id);
    await prisma.siteCustomer.update({ where: { id: customer.id }, data: { tokenVersion: { increment: 1 } } });
    await expect(currentCustomer(siteId, bearer(token))).rejects.toMatchObject({ statusCode: 401 });
    expect(await optionalCustomerId(siteId, bearer(token))).toBeNull();
  });

  it('a legacy token without a version still works while the record is at version 0', async () => {
    const { customer } = await register('tv.legacy@test.local');
    const legacy = signCustomerToken(customer.id, siteId); // no version argument → ver 0
    expect((await currentCustomer(siteId, bearer(legacy))).id).toBe(customer.id);
  });

  it('a new self-registration is not verified', async () => {
    const { customer } = await register('tv.unverified@test.local');
    const row = await prisma.siteCustomer.findUnique({ where: { id: customer.id } });
    expect(row!.emailVerifiedAt).toBeNull();
  });

  it('completing a reset link verifies the email and kills old tokens', async () => {
    const { token, customer } = await register('tv.reset@test.local');
    const link = signResetToken(customer.id, siteId, Date.now() + 60_000);
    await resetPassword(siteId, link, 'BrandNew123!');
    const row = await prisma.siteCustomer.findUnique({ where: { id: customer.id } });
    expect(row!.emailVerifiedAt).not.toBeNull();
    expect(row!.tokenVersion).toBe(1);
    await expect(currentCustomer(siteId, bearer(token))).rejects.toMatchObject({ statusCode: 401 });
  });

  it('attack: grant on an unverified record clears the password, kills the attacker session and mails the owner a set-password link', async () => {
    const victim = 'victim.sf2@test.local';
    const { token: attackerToken, customer } = await register(victim, 'Attacker123!');
    sendEmailMock.mockClear();
    const r = await grantEnrollment(ctx, courseId, { email: victim, name: 'Victim' } as never);
    expect(r.customer.id).toBe(customer.id);
    const row = await prisma.siteCustomer.findUnique({ where: { id: customer.id } });
    expect(isUnclaimedPasswordHash(row!.passwordHash)).toBe(true);
    expect(row!.tokenVersion).toBeGreaterThan(0);
    await expect(currentCustomer(siteId, bearer(attackerToken))).rejects.toMatchObject({ statusCode: 401 });
    // The attacker's password no longer logs in.
    const login = await request(app).post(`/api/v1/public/sites/${siteId}/account/login`).send({ email: victim, password: 'Attacker123!' });
    expect(login.status).toBe(401);
    await waitFor(() => mailsTo(victim, 'site-customer.password-reset').length > 0);
    expect(mailsTo(victim, 'site-customer.password-reset')).toHaveLength(1);
  });

  it('grant on a verified customer keeps their password and session', async () => {
    const email = 'verified.sf2@test.local';
    const { token, customer } = await register(email, 'Mine12345!');
    await prisma.siteCustomer.update({ where: { id: customer.id }, data: { emailVerifiedAt: new Date() } });
    const fresh = await currentCustomer(siteId, bearer(token));
    sendEmailMock.mockClear();
    await grantEnrollment(ctx, courseId, { email } as never);
    const row = await prisma.siteCustomer.findUnique({ where: { id: customer.id } });
    expect(row!.passwordHash).toBe(fresh.passwordHash);
    expect(row!.tokenVersion).toBe(0);
    expect((await currentCustomer(siteId, bearer(token))).id).toBe(customer.id);
    await tick();
    expect(mailsTo(email, 'site-customer.password-reset')).toHaveLength(0);
  });

  it('grant to a brand-new email creates an unclaimed record and mails a set-password link', async () => {
    const email = 'brandnew.sf2@test.local';
    sendEmailMock.mockClear();
    await grantEnrollment(ctx, courseId, { email } as never);
    const row = await prisma.siteCustomer.findFirst({ where: { siteId, email } });
    expect(isUnclaimedPasswordHash(row!.passwordHash)).toBe(true);
    await waitFor(() => mailsTo(email, 'site-customer.password-reset').length > 0);
    expect(mailsTo(email, 'site-customer.password-reset')).toHaveLength(1);
  });
});

// ── 3. Client IP comes from req.ip (trust proxy), never raw X-Forwarded-For ─
describe('3 audit, sessions and data export use req.ip', () => {
  const fakeReq = (ip: string | undefined) =>
    ({ ip, headers: { 'x-forwarded-for': '1.2.3.4', 'user-agent': 'UA' }, socket: { remoteAddress: '::ffff:10.0.0.9' } }) as never;

  it('requestIp prefers req.ip and strips the IPv4-mapped prefix', () => {
    expect(requestIp(fakeReq('::ffff:203.0.113.5'))).toBe('203.0.113.5');
    expect(requestIp(fakeReq(undefined))).toBe('10.0.0.9');
  });

  it('audit log and session records ignore a forged X-Forwarded-For', () => {
    expect(getClientIp(fakeReq('203.0.113.5'))).toBe('203.0.113.5');
    expect(sessionContextFrom(fakeReq('203.0.113.5')).ipAddress).toBe('203.0.113.5');
  });
});

// ── 4. Password change keeps the whole current session family ───────────────
describe('4 password change keeps every token of the current session family', () => {
  it('a stale access token (older family member) does not sign out the current device', async () => {
    const userId = fx.usersByRole.ACCOUNTANT.userId;
    const mk = (familyId: string | null, id?: string) =>
      prisma.refreshToken.create({
        data: { ...(id ? { id } : {}), userId, token: `rt-${Math.random().toString(36).slice(2)}`, expiresAt: new Date(Date.now() + 86_400_000), familyId },
      });
    const rootId = `fam-${Date.now()}`;
    await mk(rootId, rootId); // first login token (sessionId in the stale access token)
    const rotated = await mk(rootId); // the refresh token the device holds now
    const other = await mk(null);
    const access = jwt.sign(
      { sub: userId, institutionId: fx.institutionId, role: UserRole.ACCOUNTANT, email: 'x@test.local', sessionId: rootId },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '15m' },
    );
    const res = await request(app)
      .post('/api/v1/users/change-password')
      .set('Authorization', bearer(access))
      .send({ oldPassword: 'Test1234!', newPassword: 'NewPass12345!' });
    expect(res.status).toBe(200);
    expect((await prisma.refreshToken.findUnique({ where: { id: rotated.id } }))?.isRevoked).toBe(false);
    expect((await prisma.refreshToken.findUnique({ where: { id: other.id } }))?.isRevoked).toBe(true);
  });
});

// ── 5. Register-on-existing set-password mails are rate limited ─────────────
describe('5 set-password mails from register are limited to one per 5 minutes', () => {
  it('sends once, then not again until 5 minutes pass', async () => {
    const email = 'ratelimit.sf2@test.local';
    const pw = await bcrypt.hash('Whatever123!', 4);
    const c = await prisma.siteCustomer.create({ data: { siteId, institutionId: fx.institutionId, email, name: 'RL', passwordHash: pw } });
    sendEmailMock.mockClear();
    for (let i = 0; i < 3; i++) await expect(register(email)).rejects.toMatchObject({ statusCode: 409 });
    await waitFor(() => mailsTo(email).length > 0);
    await tick();
    expect(mailsTo(email, 'site-customer.password-reset')).toHaveLength(1);

    await prisma.siteCustomer.update({ where: { id: c.id }, data: { setPasswordSentAt: new Date(Date.now() - 6 * 60_000) } });
    await expect(register(email)).rejects.toMatchObject({ statusCode: 409 });
    await waitFor(() => mailsTo(email).length > 1);
    expect(mailsTo(email, 'site-customer.password-reset')).toHaveLength(2);
  });
});
