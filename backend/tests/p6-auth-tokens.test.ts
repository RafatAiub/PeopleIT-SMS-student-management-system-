import request from 'supertest';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import app from '../src/app';
import { prisma, disconnectFixtures } from './helpers/fixtures';
import { encryptSecret, hashToken } from '../src/modules/auth/auth.crypto';
import { parseDurationMs, MAX_CHALLENGE_ATTEMPTS } from '../src/modules/auth/auth.security';

// P6 / B3 — refresh-token families (reuse detection), atomic rotation,
// JWT_REFRESH_EXPIRES_IN, 2FA per-challenge attempt cap and TOTP replay block.

const PASSWORD = 'P6-Test-pass!1';
const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
let institutionId: string;
let plainUserEmail: string;
let totpUserEmail: string;
let totpUserId: string;
const totpSecret = authenticator.generateSecret();

async function login(email: string) {
  return request(app).post('/api/v1/auth/login').send({ identifier: email, password: PASSWORD });
}
async function refresh(token: string) {
  return request(app).post('/api/v1/auth/refresh').send({ refreshToken: token });
}

beforeAll(async () => {
  const inst = await prisma.institution.create({ data: { name: 'P6 auth', slug: `p6-auth-${stamp}` } });
  institutionId = inst.id;
  const passwordHash = await bcrypt.hash(PASSWORD, 4);
  plainUserEmail = `p6-plain-${stamp}@test.local`;
  totpUserEmail = `p6-totp-${stamp}@test.local`;
  await prisma.user.create({
    data: {
      institutionId,
      email: plainUserEmail,
      passwordHash,
      role: 'TEACHER',
      firstName: 'Plain',
      lastName: 'User',
      emailVerifiedAt: new Date(),
    },
  });
  const t = await prisma.user.create({
    data: {
      institutionId,
      email: totpUserEmail,
      passwordHash,
      role: 'ADMIN',
      firstName: 'Totp',
      lastName: 'User',
      emailVerifiedAt: new Date(),
      twoFactorEnabled: true,
      twoFactorMethod: 'TOTP',
      twoFactorSecret: encryptSecret(totpSecret),
    },
  });
  totpUserId = t.id;
}, 60_000);

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { institutionId }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.refreshToken.deleteMany({ where: { userId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { institutionId } }).catch(() => undefined);
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.institution.delete({ where: { id: institutionId } });
  await disconnectFixtures();
});

describe('parseDurationMs', () => {
  it('parses jsonwebtoken-style durations', () => {
    expect(parseDurationMs('7d')).toBe(7 * 86_400_000);
    expect(parseDurationMs('12h')).toBe(12 * 3_600_000);
    expect(parseDurationMs('30m')).toBe(30 * 60_000);
    expect(parseDurationMs('90')).toBe(90_000);
    expect(parseDurationMs('nope')).toBeNull();
    expect(parseDurationMs('')).toBeNull();
  });
});

describe('refresh tokens', () => {
  it('stores expiry from JWT_REFRESH_EXPIRES_IN and starts a family at login', async () => {
    const res = await login(plainUserEmail);
    expect(res.status).toBe(200);
    const rt = res.body.data.tokens.refreshToken as string;
    const row = await prisma.refreshToken.findUnique({ where: { token: hashToken(rt) } });
    expect(row).toBeTruthy();
    expect(row!.familyId).toBe(row!.id);
    const days = (row!.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9); // default 7d
    expect(days).toBeLessThan(7.1);
  });

  it('rotation keeps the family; reuse of a rotated token after the grace window revokes the whole family', async () => {
    const l = await login(plainUserEmail);
    const first = l.body.data.tokens.refreshToken as string;
    const r1 = await refresh(first);
    expect(r1.status).toBe(200);
    const second = r1.body.data.refreshToken as string;

    const firstRow = await prisma.refreshToken.findUnique({ where: { token: hashToken(first) } });
    const secondRow = await prisma.refreshToken.findUnique({ where: { token: hashToken(second) } });
    expect(firstRow!.isRevoked).toBe(true);
    expect(firstRow!.rotatedAt).toBeTruthy();
    expect(secondRow!.familyId).toBe(firstRow!.familyId);

    // Pretend the rotation happened a minute ago (outside the race window).
    await prisma.refreshToken.update({
      where: { id: firstRow!.id },
      data: { rotatedAt: new Date(Date.now() - 60_000) },
    });

    const reuse = await refresh(first);
    expect(reuse.status).toBe(401);
    // The legitimate holder's newer token is now dead too.
    const after = await refresh(second);
    expect(after.status).toBe(401);
    const live = await prisma.refreshToken.count({ where: { familyId: firstRow!.familyId, isRevoked: false } });
    expect(live).toBe(0);
  });

  it('a rotated token presented again within the grace window is rejected without killing the family', async () => {
    const l = await login(plainUserEmail);
    const first = l.body.data.tokens.refreshToken as string;
    const r1 = await refresh(first);
    const second = r1.body.data.refreshToken as string;
    const again = await refresh(first);
    expect(again.status).toBe(401);
    const ok = await refresh(second);
    expect(ok.status).toBe(200);
  });

  it('two concurrent refreshes with the same token mint exactly one successor', async () => {
    const l = await login(plainUserEmail);
    const rt = l.body.data.tokens.refreshToken as string;
    const results = await Promise.all([refresh(rt), refresh(rt), refresh(rt)]);
    const okCount = results.filter((r) => r.status === 200).length;
    expect(okCount).toBe(1);
    const row = await prisma.refreshToken.findUnique({ where: { token: hashToken(rt) } });
    const children = await prisma.refreshToken.count({ where: { familyId: row!.familyId, NOT: { id: row!.id } } });
    expect(children).toBe(1);
  });

  it('a logged-out token is simply invalid (no family revoke needed)', async () => {
    const l = await login(plainUserEmail);
    const rt = l.body.data.tokens.refreshToken as string;
    const out = await request(app).post('/api/v1/auth/logout').send({ refreshToken: rt });
    expect(out.status).toBeLessThan(300);
    const r = await refresh(rt);
    expect(r.status).toBe(401);
  });
});

describe('2FA challenge cap and TOTP replay', () => {
  it(`allows at most ${MAX_CHALLENGE_ATTEMPTS} codes per challenge`, async () => {
    const l = await login(totpUserEmail);
    expect(l.status).toBe(200);
    expect(l.body.data.requires2FA).toBe(true);
    const challengeToken = l.body.data.challengeToken as string;
    for (let i = 0; i < MAX_CHALLENGE_ATTEMPTS; i++) {
      const bad = await request(app).post('/api/v1/auth/login/verify-2fa').send({ challengeToken, code: '000000' });
      expect(bad.status).toBe(401);
    }
    // Even the right code is refused now: the challenge is spent.
    const good = await request(app)
      .post('/api/v1/auth/login/verify-2fa')
      .send({ challengeToken, code: authenticator.generate(totpSecret) });
    expect(good.status).toBe(401);
    expect(String(good.body.message)).toMatch(/sign in again/i);
  });

  it('accepts a TOTP code once, and blocks replaying the same code or challenge', async () => {
    await prisma.totpReplayGuard.deleteMany({ where: { userId: totpUserId } });
    const l1 = await login(totpUserEmail);
    const code = authenticator.generate(totpSecret);
    const ok = await request(app)
      .post('/api/v1/auth/login/verify-2fa')
      .send({ challengeToken: l1.body.data.challengeToken, code });
    expect(ok.status).toBe(200);
    expect(ok.body.data.tokens.accessToken).toBeTruthy();

    // Same challenge again → refused.
    const sameChallenge = await request(app)
      .post('/api/v1/auth/login/verify-2fa')
      .send({ challengeToken: l1.body.data.challengeToken, code });
    expect(sameChallenge.status).toBe(401);

    // New challenge, same (still-valid) code → refused as a replay.
    const l2 = await login(totpUserEmail);
    const replay = await request(app)
      .post('/api/v1/auth/login/verify-2fa')
      .send({ challengeToken: l2.body.data.challengeToken, code });
    expect(replay.status).toBe(401);
  });

  it('challenge tokens without a server-side challenge row are refused', async () => {
    const jwt = await import('jsonwebtoken');
    const { env } = await import('../src/config/env');
    const forged = jwt.sign({ sub: totpUserId, purpose: 'MFA_CHALLENGE' }, env.JWT_REFRESH_SECRET, {
      expiresIn: '5m',
      jwtid: 'not-a-real-challenge',
    });
    const res = await request(app)
      .post('/api/v1/auth/login/verify-2fa')
      .send({ challengeToken: forged, code: authenticator.generate(totpSecret) });
    expect(res.status).toBe(401);
  });
});
