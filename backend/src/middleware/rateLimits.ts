import type { Express, Request } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { rateLimit, type Options, type Store, type IncrementResponse, type RateLimitRequestHandler } from 'express-rate-limit';
import { env } from '../config/env';
import { getRedis } from '../config/redis';
import { logger } from '../utils/logger';

// =============================================================================
// P6 (B1) — rate limits shared across instances (Redis) and keyed by account
// =============================================================================
// Before P6 every limiter was an in-memory, per-IP counter. A whole school on
// one NAT'd connection shared one bucket (100 req/min for the entire staff
// room), and with 2+ instances each one counted separately. Now:
//   • counters live in Redis, so every instance sees the same numbers;
//   • authenticated traffic is counted per user, sign-in traffic per account
//     identifier, with a much roomier per-IP ceiling on top;
//   • if Redis is slow or down, a per-process memory counter takes over so
//     limits still apply (never fail-open, never block a request on Redis).
// Exemptions for payment callbacks / provider webhooks are unchanged.
// =============================================================================

const REDIS_TIMEOUT_MS = 300;

const INCR_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
return {hits, ttl}`;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('redis timeout')), ms)),
  ]);
}

/** Minimal Redis store for express-rate-limit with an in-memory fallback. */
export class RedisRateStore implements Store {
  prefix: string;
  localKeys = false;
  private windowMs = 60_000;
  private memory = new Map<string, { hits: number; resetAt: number }>();
  private warned = false;

  constructor(name: string) {
    this.prefix = `${env.QUEUE_PREFIX}:rl:${name}:`;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private memIncrement(key: string): IncrementResponse {
    const now = Date.now();
    let entry = this.memory.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { hits: 0, resetAt: now + this.windowMs };
      this.memory.set(key, entry);
    }
    entry.hits += 1;
    if (this.memory.size > 50_000) {
      for (const [k, v] of this.memory) if (v.resetAt <= now) this.memory.delete(k);
    }
    return { totalHits: entry.hits, resetTime: new Date(entry.resetAt) };
  }

  async increment(key: string): Promise<IncrementResponse> {
    const k = this.prefix + key;
    try {
      const res = (await withTimeout(
        getRedis().eval(INCR_SCRIPT, 1, k, String(this.windowMs)) as Promise<[number, number]>,
        REDIS_TIMEOUT_MS,
      )) as [number, number];
      this.warned = false;
      return { totalHits: Number(res[0]), resetTime: new Date(Date.now() + Number(res[1])) };
    } catch (error) {
      if (!this.warned) {
        this.warned = true;
        logger.warn('Rate limit store: Redis unavailable, using per-process memory counters', {
          store: this.prefix,
          error: (error as Error).message,
        });
      }
      return this.memIncrement(k);
    }
  }

  async decrement(key: string): Promise<void> {
    const k = this.prefix + key;
    const entry = this.memory.get(k);
    if (entry && entry.hits > 0) entry.hits -= 1;
    try {
      await withTimeout(getRedis().decr(k), REDIS_TIMEOUT_MS);
    } catch {
      /* best effort */
    }
  }

  async resetKey(key: string): Promise<void> {
    const k = this.prefix + key;
    this.memory.delete(k);
    try {
      await withTimeout(getRedis().del(k), REDIS_TIMEOUT_MS);
    } catch {
      /* best effort */
    }
  }
}

// ── Keys ─────────────────────────────────────────────────────────────────────

const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex').slice(0, 32);

export function ipKey(req: Request): string {
  return `ip:${req.ip ?? req.socket?.remoteAddress ?? 'unknown'}`;
}

/**
 * The signed-in user, when the request carries a VALID access token (verified,
 * so a forged token can't pick someone else's bucket); otherwise the IP.
 */
export function userOrIpKey(req: Request): string {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET) as { sub?: string };
      if (payload?.sub) return `u:${payload.sub}`;
    } catch {
      /* fall through to IP */
    }
  }
  return ipKey(req);
}

/** Login / forgot-password / resend: the account identifier (email or phone), case-folded. */
export function identifierKey(req: Request): string {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const raw = body.identifier ?? body.email ?? body.phone;
  if (typeof raw === 'string' && raw.trim()) return `id:${sha(raw.trim().toLowerCase())}`;
  return ipKey(req);
}

/** Refresh: one bucket per refresh token (i.e. per signed-in device). */
export function refreshTokenKey(req: Request): string {
  const token = (req.body as { refreshToken?: unknown } | undefined)?.refreshToken;
  if (typeof token === 'string' && token.length > 16) return `rt:${sha(token)}`;
  return ipKey(req);
}

/** 2FA verify: the user the challenge belongs to (decoded only — the service verifies). */
export function challengeUserKey(req: Request): string {
  const token = (req.body as { challengeToken?: unknown } | undefined)?.challengeToken;
  if (typeof token === 'string') {
    const decoded = jwt.decode(token) as { sub?: string } | null;
    if (decoded?.sub) return `mfa:${decoded.sub}`;
  }
  return ipKey(req);
}

// ── Exemptions (unchanged from pre-P6 app.ts) ───────────────────────────────

const EXEMPT_PREFIXES = [
  '/api/v1/billing/gateway/',
  '/api/v1/fees/gateway/',
  '/api/v1/public/sites/pay/',
  '/api/v1/email/webhooks/',
  '/api/v1/email/unsubscribe',
  '/api/v1/sms-credits/gateway/',
  '/api/v1/sms-credits/dlr/',
  // P1 platform billing callbacks (verified with the gateway before crediting)
  '/api/v1/billing/platform-gateway/',
];

/** T16: GET /api/v1/files/:id/open or /raw (may be anonymous for PUBLIC files and signed links). */
export function isPublicFileUrl(url: string): boolean {
  return /^\/api\/v1\/files\/[A-Za-z0-9_-]+\/(open|raw)(\?|$)/.test(url);
}

export function isRateLimitExempt(url: string): boolean {
  return EXEMPT_PREFIXES.some((p) => url.startsWith(p));
}

// ── Factory ──────────────────────────────────────────────────────────────────

interface LimiterSpec {
  name: string;
  windowMs: number;
  /** Production limit; development gets `devMax` (defaults to 10×). */
  max: number;
  devMax?: number;
  key: (req: Request) => string;
  message: string;
  skip?: (req: Request) => boolean;
  /** Only count failed requests (status >= 400). */
  failuresOnly?: boolean;
  requestWasSuccessful?: Options['requestWasSuccessful'];
  /** Tests construct limiters with this to exercise them despite NODE_ENV=test. */
  enabledInTest?: boolean;
  store?: Store;
}

export function makeLimiter(spec: LimiterSpec): RateLimitRequestHandler {
  const max = env.NODE_ENV === 'development' ? (spec.devMax ?? spec.max * 10) : spec.max;
  return rateLimit({
    windowMs: spec.windowMs,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    store: spec.store ?? new RedisRateStore(spec.name),
    keyGenerator: spec.key,
    message: { success: false, message: spec.message },
    skipSuccessfulRequests: Boolean(spec.failuresOnly || spec.requestWasSuccessful),
    ...(spec.requestWasSuccessful ? { requestWasSuccessful: spec.requestWasSuccessful } : {}),
    skip: (req) => (env.NODE_ENV === 'test' && !spec.enabledInTest) || (spec.skip ? spec.skip(req) : false),
    // Our keys are not raw IPs only, so the IPv6-subnet validation is moot.
    validate: { singleCount: false },
  });
}

const MIN = 60_000;

/**
 * Mounts every limiter. Order matters only in that the global one runs first.
 * Limits (production):
 *   global          300/min per signed-in user, 100/min per anonymous IP
 *   login           10/15min per identifier + 100/15min per IP
 *   refresh         60/15min per device (refresh token) + 600/15min per IP
 *   2FA verify      20/15min per user + 200/15min per IP
 *   email-bearing   5/hour per identifier + 30/hour per IP
 *   public forms    5/15min per IP (unchanged)
 */
export function applyRateLimits(app: Express): void {
  const anon = (req: Request) => !userOrIpKey(req).startsWith('u:');
  app.use(
    '/api/',
    makeLimiter({
      name: 'global-user',
      windowMs: MIN,
      max: 300,
      key: userOrIpKey,
      message: 'Too many requests, please slow down and try again in a minute',
      skip: (req) => isRateLimitExempt(req.originalUrl) || anon(req),
    }),
    makeLimiter({
      name: 'global-ip',
      windowMs: MIN,
      max: 100,
      key: ipKey,
      message: 'Too many requests from this IP, please try again after a minute',
      skip: (req) => isRateLimitExempt(req.originalUrl) || !anon(req) || isPublicFileUrl(req.originalUrl),
    }),
  );

  // T16: anonymous file opens (public website images, signed /raw links) get
  // their own, larger bucket so one page full of images is not throttled;
  // upload slots are limited per user.
  app.use(
    '/api/v1/files',
    makeLimiter({
      name: 'files-public-ip',
      windowMs: MIN,
      max: 1000,
      key: ipKey,
      message: 'Too many file requests from this IP, please try again after a minute',
      skip: (req) => !anon(req) || !isPublicFileUrl(req.originalUrl),
    }),
    makeLimiter({
      name: 'files-upload-user',
      windowMs: MIN,
      max: 60,
      key: userOrIpKey,
      message: 'Too many uploads, please wait a minute and try again',
      skip: (req) => !(req.method === 'POST' && req.path === '/upload-url'),
    }),
  );

  app.use(
    '/api/v1/auth/login',
    makeLimiter({
      name: 'login-id',
      windowMs: 15 * MIN,
      max: 10,
      key: identifierKey,
      message: 'Too many sign-in attempts for this account, please try again after 15 minutes',
      // verify-2fa is a sub-path of /login; it has its own limiter below.
      skip: (req) => req.path !== '/' && req.path !== '',
    }),
    makeLimiter({
      name: 'login-ip',
      windowMs: 15 * MIN,
      max: 100,
      key: ipKey,
      message: 'Too many sign-in attempts from this network, please try again after 15 minutes',
      skip: (req) => req.path !== '/' && req.path !== '',
    }),
  );

  app.use(
    '/api/v1/auth/refresh',
    makeLimiter({
      name: 'refresh-device',
      windowMs: 15 * MIN,
      max: 60,
      key: refreshTokenKey,
      message: 'Too many session refreshes, please sign in again',
    }),
    makeLimiter({
      name: 'refresh-ip',
      windowMs: 15 * MIN,
      max: 600,
      key: ipKey,
      message: 'Too many session refreshes from this network, please try again later',
    }),
  );

  app.use(
    '/api/v1/auth/login/verify-2fa',
    makeLimiter({
      name: 'mfa-user',
      windowMs: 15 * MIN,
      max: 20,
      key: challengeUserKey,
      message: 'Too many verification attempts, please try again after 15 minutes',
    }),
    makeLimiter({
      name: 'mfa-ip',
      windowMs: 15 * MIN,
      max: 200,
      key: ipKey,
      message: 'Too many verification attempts from this network, please try again after 15 minutes',
    }),
  );

  // Email-bearing endpoints: mail amplifier + enumeration oracle.
  for (const path of ['/api/v1/auth/resend-verification', '/api/v1/auth/forgot-password', '/api/v1/auth/register']) {
    const slug = path.split('/').pop()!;
    app.use(
      path,
      makeLimiter({
        name: `${slug}-id`,
        windowMs: 60 * MIN,
        max: 5,
        devMax: 1000,
        key: identifierKey,
        message: 'Too many requests for this account, please try again later',
      }),
      makeLimiter({
        name: `${slug}-ip`,
        windowMs: 60 * MIN,
        max: 30,
        devMax: 1000,
        key: ipKey,
        message: 'Too many requests from this IP, please try again later',
      }),
    );
  }

  // Public, unauthenticated forms — per IP (no account to key on).
  app.use(
    '/api/v1/institution-applications/apply',
    makeLimiter({
      name: 'inst-apply',
      windowMs: 15 * MIN,
      max: 5,
      devMax: 1000,
      key: ipKey,
      message: 'Too many applications submitted from this IP, please try again later',
    }),
    // Counts ONLY 401 (unauthorized-email) responses — stops the AuthorizedEmail
    // allowlist being used as an enumeration oracle.
    makeLimiter({
      name: 'inst-apply-401',
      windowMs: 60 * MIN,
      max: 5,
      devMax: 1000,
      key: ipKey,
      requestWasSuccessful: (_req, res) => res.statusCode !== 401,
      message: 'Too many unauthorized registration attempts from this IP, please try again later',
    }),
  );
  app.use(
    '/api/v1/institution-applications/signup',
    makeLimiter({
      name: 'inst-signup',
      windowMs: 15 * MIN,
      max: 5,
      devMax: 1000,
      key: ipKey,
      message: 'Too many sign-ups from this IP, please try again later',
      // Only the form itself; the code steps below have their own limit.
      skip: (req) => req.path !== '/' && req.path !== '',
    }),
  );
  // 2026-12-20: entering the emailed code and asking for a new one. Each code
  // also allows only 5 tries and resend is once a minute (signup.service.ts).
  app.use(
    ['/api/v1/institution-applications/signup/verify', '/api/v1/institution-applications/signup/resend'],
    makeLimiter({
      name: 'inst-signup-code',
      windowMs: 15 * MIN,
      max: 30,
      devMax: 1000,
      key: ipKey,
      message: 'Too many tries from this IP, please try again later',
    }),
  );
  app.use(
    '/api/v1/leads',
    makeLimiter({
      name: 'leads',
      windowMs: 15 * MIN,
      max: 5,
      key: ipKey,
      message: 'Too many requests submitted from this IP, please try again later',
      // Super Admin's authenticated management calls share this path.
      skip: (req) => Boolean(req.headers.authorization),
    }),
  );
  app.use(
    '/api/v1/student-applications/apply',
    makeLimiter({
      name: 'student-apply',
      windowMs: 15 * MIN,
      max: 5,
      devMax: 1000,
      key: ipKey,
      message: 'Too many applications submitted from this IP, please try again later',
    }),
  );
  // P6 legal: data-deletion requests are rare by nature.
  app.use(
    '/api/v1/legal/data-deletion-requests',
    makeLimiter({
      name: 'data-deletion',
      windowMs: 60 * MIN,
      max: 5,
      key: userOrIpKey,
      message: 'Too many requests, please try again later',
      skip: (req) => req.method !== 'POST',
    }),
  );
}
