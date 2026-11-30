import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app';
import { env } from '../src/config/env';
import { prisma as appPrisma } from '../src/config/prisma';
import {
  makeLimiter,
  RedisRateStore,
  identifierKey,
  userOrIpKey,
  refreshTokenKey,
  isRateLimitExempt,
} from '../src/middleware/rateLimits';
import { buildAllowedOrigins, redactUrl } from '../src/config/httpSecurity';
import { withAdvisoryLock } from '../src/utils/advisoryLock';
import { closeRedis } from '../src/config/redis';

// P6 — B1 rate-limit keying (Redis), B5 CORS 403, C1 /ready, C2 advisory
// lock, C5 access-log redaction.

const run = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

afterAll(async () => {
  await appPrisma.$disconnect();
  await closeRedis();
});

function miniApp(limiter: express.RequestHandler) {
  const a = express();
  a.use(express.json());
  a.post('/t', limiter, (_req, res) => {
    res.json({ ok: true });
  });
  return a;
}

describe('B1 rate limits', () => {
  it('keys sign-in limits by account identifier, so one IP can serve many accounts', async () => {
    const a = miniApp(
      makeLimiter({
        name: `t-login-${run}`,
        windowMs: 60_000,
        max: 2,
        key: identifierKey,
        message: 'limited',
        enabledInTest: true,
      }),
    );
    expect((await request(a).post('/t').send({ identifier: 'one@x.test' })).status).toBe(200);
    expect((await request(a).post('/t').send({ identifier: 'ONE@x.test ' })).status).toBe(200);
    // Third attempt for the same account (case/space-insensitive) → 429.
    const third = await request(a).post('/t').send({ identifier: 'one@x.test' });
    expect(third.status).toBe(429);
    expect(third.body.message).toBe('limited');
    // A different account from the same IP is unaffected.
    expect((await request(a).post('/t').send({ identifier: 'two@x.test' })).status).toBe(200);
  });

  it('counts in Redis, so two app instances share one bucket', async () => {
    const name = `t-shared-${run}`;
    const mk = () =>
      miniApp(makeLimiter({ name, windowMs: 60_000, max: 3, key: () => 'k', message: 'limited', enabledInTest: true }));
    const inst1 = mk();
    const inst2 = mk();
    expect((await request(inst1).post('/t')).status).toBe(200);
    expect((await request(inst2).post('/t')).status).toBe(200);
    expect((await request(inst1).post('/t')).status).toBe(200);
    expect((await request(inst2).post('/t')).status).toBe(429);
  });

  it('keys authenticated traffic by the verified user, not the IP; forged tokens fall back to IP', () => {
    const good = jwt.sign({ sub: 'user-123', role: 'TEACHER', email: 'a@b.c' }, env.JWT_ACCESS_SECRET);
    const forged = jwt.sign({ sub: 'user-123', role: 'TEACHER', email: 'a@b.c' }, 'wrong-secret-wrong-secret-wrong-secret');
    const req = (auth?: string) =>
      ({ headers: auth ? { authorization: `Bearer ${auth}` } : {}, ip: '10.0.0.1', socket: {} }) as unknown as express.Request;
    expect(userOrIpKey(req(good))).toBe('u:user-123');
    expect(userOrIpKey(req(forged))).toBe('ip:10.0.0.1');
    expect(userOrIpKey(req())).toBe('ip:10.0.0.1');
  });

  it('keys refresh by device (token hash) and never echoes the token', () => {
    const req = { body: { refreshToken: 'a'.repeat(128) }, headers: {}, ip: '1.1.1.1', socket: {} } as unknown as express.Request;
    const key = refreshTokenKey(req);
    expect(key.startsWith('rt:')).toBe(true);
    expect(key).not.toContain('aaaa');
  });

  it('keeps payment-callback and webhook exemptions', () => {
    expect(isRateLimitExempt('/api/v1/fees/gateway/sslcommerz/ipn')).toBe(true);
    expect(isRateLimitExempt('/api/v1/billing/gateway/success')).toBe(true);
    expect(isRateLimitExempt('/api/v1/billing/platform-gateway/ipn')).toBe(true);
    expect(isRateLimitExempt('/api/v1/sms-credits/dlr/x')).toBe(true);
    expect(isRateLimitExempt('/api/v1/email/webhooks/brevo')).toBe(true);
    expect(isRateLimitExempt('/api/v1/students')).toBe(false);
  });

  it('falls back to per-process memory counting when Redis does not answer', async () => {
    const store = new RedisRateStore(`t-fallback-${run}`);
    store.init({ windowMs: 60_000 } as never);
    // Point at a dead Redis by monkey-patching the eval used by the store.
    const redisMod = await import('../src/config/redis');
    const spy = jest.spyOn(redisMod.getRedis(), 'eval').mockImplementation((() => new Promise(() => undefined)) as never);
    const r1 = await store.increment('x');
    const r2 = await store.increment('x');
    spy.mockRestore();
    expect(r1.totalHits).toBe(1);
    expect(r2.totalHits).toBe(2);
  });
});

describe('B5 CORS', () => {
  it('rejects an unknown origin with 403 (not 500)', async () => {
    const res = await request(app).get('/api/v1/auth/2fa').set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(403);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows the configured frontend and open callback paths', async () => {
    const ok = await request(app).get('/health').set('Origin', env.FRONTEND_URL);
    expect(ok.status).toBe(200);
    const cb = await request(app)
      .options('/api/v1/fees/gateway/sslcommerz/ipn')
      .set('Origin', 'https://sandbox.sslcommerz.com')
      .set('Access-Control-Request-Method', 'POST');
    expect(cb.status).toBeLessThan(300);
  });

  it('allows localhost only outside production', () => {
    expect(buildAllowedOrigins('development')).toContain('http://localhost:5173');
    expect(buildAllowedOrigins('production')).not.toContain('http://localhost:5173');
    expect(buildAllowedOrigins('production').some((o) => o.includes('localhost'))).toBe(false);
  });
});

describe('C1 /ready', () => {
  it('reports database and Redis status', async () => {
    const res = await request(app).get('/ready');
    expect([200, 503]).toContain(res.status);
    expect(res.body.checks.database).toBe('ok');
    if (res.status === 200) expect(res.body.checks.redis).toBe('ok');
  });
});

describe('C2 withAdvisoryLock', () => {
  it('runs a tick on one caller only while the lock is held', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let runs = 0;
    const first = withAdvisoryLock(`test-lock-${run}`, async () => {
      runs++;
      await gate;
      return 'first';
    });
    // Give the first caller time to take the lock.
    await new Promise((r) => setTimeout(r, 300));
    const second = await withAdvisoryLock(`test-lock-${run}`, async () => {
      runs++;
      return 'second';
    });
    expect(second.ran).toBe(false);
    release();
    const firstOut = await first;
    expect(firstOut).toEqual({ ran: true, result: 'first' });
    expect(runs).toBe(1);
    // Released afterwards — the next tick runs.
    const third = await withAdvisoryLock(`test-lock-${run}`, async () => 'third');
    expect(third).toEqual({ ran: true, result: 'third' });
  });

  it('propagates errors from the job', async () => {
    await expect(
      withAdvisoryLock(`test-lock-err-${run}`, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});

describe('C5 access-log redaction', () => {
  it('strips token-like query values', () => {
    expect(redactUrl('/api/v1/email/webhooks/brevo?token=supersecret')).toBe('/api/v1/email/webhooks/brevo?token=[REDACTED]');
    expect(redactUrl('/x?a=1&access_token=abc&b=2')).toBe('/x?a=1&access_token=[REDACTED]&b=2');
    expect(redactUrl('/verify?code=123456')).toBe('/verify?code=[REDACTED]');
    expect(redactUrl('/plain/path')).toBe('/plain/path');
  });
});
