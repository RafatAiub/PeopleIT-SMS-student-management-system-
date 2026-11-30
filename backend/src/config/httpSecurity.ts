import express, { type Request, type Response, type RequestHandler, Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './env';
import { prisma } from './prisma';
import { pingRedis } from './redis';
import { ForbiddenError } from '../utils/AppError';
import { logger } from '../utils/logger';

// =============================================================================
// P6 — HTTP hardening shared by app.ts: CORS (B5), helmet (B5), access-log
// redaction (C5) and the /ready probe (C1).
// =============================================================================

// ── CORS (B5) ────────────────────────────────────────────────────────────────

/**
 * Explicit allow-list only — no wildcard suffix matching. localhost origins
 * (Vite dev, local preview) and the old dev-branch preview are accepted only
 * outside production. Anything else goes through ALLOWED_ORIGINS.
 */
export function buildAllowedOrigins(nodeEnv: string = env.NODE_ENV): string[] {
  const list = [
    env.FRONTEND_URL,
    'https://peopleitsms.vercel.app',
    'https://people-it-sms-student-management-sy.vercel.app',
    ...(env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean) : []),
  ];
  if (nodeEnv !== 'production') {
    list.push(
      'http://localhost:5173',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
      'https://people-it-sms-student-management-system-git-dev-saimon7.vercel.app',
    );
    return Array.from(new Set(list));
  }
  // Production: never a loopback origin, whatever the env vars say.
  return Array.from(new Set(list)).filter((o) => !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/i.test(o));
}

/**
 * Paths hit by third-party servers or public school websites on any domain.
 * They never use credentials, so any origin is fine.
 */
const OPEN_CORS_PREFIXES = [
  // Payment gateway callbacks (SSLCommerz/bKash/Nagad servers & hosted pages)
  '/api/v1/billing/gateway/',
  '/api/v1/billing/platform-gateway/',
  '/api/v1/fees/gateway/',
  // P5: SMS credit pack payment callbacks + provider delivery reports
  '/api/v1/sms-credits/gateway/',
  '/api/v1/sms-credits/dlr/',
  // Brevo webhook + mail-client one-click unsubscribe
  '/api/v1/email/webhooks/',
  '/api/v1/email/unsubscribe',
  // Public school websites (custom domains); read-only + rate-limited forms
  '/api/v1/public/sites/',
  // Browser CSP violation reports
  '/api/v1/security/csp-report',
];

export function corsMiddleware(): RequestHandler {
  const allowed = buildAllowedOrigins();
  return cors((req, callback) => {
    if (OPEN_CORS_PREFIXES.some((p) => req.path.startsWith(p))) {
      callback(null, { origin: true, credentials: false });
      return;
    }
    const origin = req.headers.origin;
    if (!origin || allowed.includes(origin)) {
      callback(null, { origin: true, credentials: true });
      return;
    }
    // B5: an unknown origin is a 403 (it used to surface as a 500).
    callback(new ForbiddenError('Origin not allowed'), { origin: false });
  });
}

// ── Helmet (B5) ──────────────────────────────────────────────────────────────

/**
 * The API answers JSON (plus a couple of tiny HTML pages such as the email
 * unsubscribe confirmation), so helmet's default CSP — self-only scripts,
 * inline styles allowed — fits it. A CSP for the dashboard itself (the SPA) would be set where the
 * SPA is served (vercel.json); not configured yet, see docs/features/P6-security.md.
 */
export function helmetMiddleware(): RequestHandler {
  return helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'no-referrer-when-downgrade' },
    // Helmet defaults kept on purpose (frame-ancestors 'self' — same-origin
    // dashboards may preview API PDFs in an iframe on the Caddy deployment).
  });
}

// ── Access-log redaction (C5) ────────────────────────────────────────────────

const SECRET_PARAMS = /([?&](?:token|access_token|refresh_token|refreshToken|api_key|apikey|key|secret|signature|sig|password|otp|code)=)[^&#\s]*/gi;

/** Replace secret-bearing query values with [REDACTED]. */
export function redactUrl(url: string | undefined): string {
  if (!url) return '-';
  return url.replace(SECRET_PARAMS, '$1[REDACTED]');
}

morgan.token('safe-url', (req: Request) => redactUrl(req.originalUrl || req.url));
morgan.token('safe-referrer', (req: Request) => redactUrl(req.headers.referer || req.headers.referrer as string | undefined));

const COMBINED_SAFE =
  ':remote-addr - :remote-user [:date[clf]] ":method :safe-url HTTP/:http-version" :status :res[content-length] ":safe-referrer" ":user-agent"';
const DEV_SAFE = ':method :safe-url :status :response-time ms - :res[content-length]';

export function requestLogger(): RequestHandler {
  return morgan(env.NODE_ENV === 'development' ? DEV_SAFE : COMBINED_SAFE) as RequestHandler;
}

// ── /ready (C1) ──────────────────────────────────────────────────────────────

async function dbOk(timeoutMs = 3000): Promise<boolean> {
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('db timeout')), timeoutMs)),
    ]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Readiness: 200 only when the database AND Redis answer. /health stays a
 * cheap liveness probe (process is up) so a Redis blip never restarts the app.
 */
export async function readyHandler(_req: Request, res: Response): Promise<void> {
  const [database, redis] = await Promise.all([dbOk(), pingRedis(2000)]);
  const ok = database && redis;
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ready' : 'not_ready',
    checks: { database: database ? 'ok' : 'fail', redis: redis ? 'ok' : 'fail' },
    timestamp: new Date(),
  });
}

// ── CSP violation reports (B5) ───────────────────────────────────────────────

export const cspReportRouter = Router();
cspReportRouter.post(
  '/',
  express.json({ type: ['application/csp-report', 'application/reports+json', 'application/json'], limit: '20kb' }),
  (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | unknown[];
    const report = Array.isArray(body) ? body[0] : (body as Record<string, unknown>)?.['csp-report'] ?? body;
    const r = (report ?? {}) as Record<string, unknown>;
    logger.warn('CSP violation (report-only)', {
      directive: r['violated-directive'] ?? r['effectiveDirective'] ?? r['effective-directive'],
      blocked: redactUrl(String(r['blocked-uri'] ?? r['blockedURL'] ?? '')),
      page: redactUrl(String(r['document-uri'] ?? r['documentURL'] ?? '')),
    });
    res.status(204).end();
  },
);
