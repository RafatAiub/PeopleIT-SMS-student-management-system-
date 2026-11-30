import type { Request, Response, NextFunction } from 'express';
import { env } from '../../config/env';
import { BadRequestError, AppError } from '../../utils/AppError';
import { logger } from '../../utils/logger';

// =============================================================================
// P7 — Cloudflare Turnstile on the public institution application form.
//
// Degrades gracefully: with TURNSTILE_SECRET_KEY unset the check is skipped
// (the IP rate limits still apply), so local dev, tests and deployments that
// have not set it up keep working. Once the secret is set, a valid token from
// the form's widget is required. The token is read from the body field
// `turnstileToken` (or the `X-Turnstile-Token` header) and removed from the
// body so the strict DTO never sees it.
// =============================================================================

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TIMEOUT_MS = 5000;

export function turnstileEnabled(): boolean {
  return Boolean(env.TURNSTILE_SECRET_KEY?.trim());
}

export async function verifyTurnstileToken(token: string, remoteIp?: string): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  const form = new URLSearchParams({ secret, response: token });
  if (remoteIp) form.set('remoteip', remoteIp);
  const res = await fetch(VERIFY_URL, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Turnstile siteverify HTTP ${res.status}`);
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}

export async function requireTurnstile(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const fromBody = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
  if ('turnstileToken' in body) delete body.turnstileToken;
  if (!turnstileEnabled()) {
    next();
    return;
  }
  const header = req.headers['x-turnstile-token'];
  const token = fromBody || (typeof header === 'string' ? header : '');
  if (!token) {
    next(new BadRequestError('Please complete the human-verification check and try again.'));
    return;
  }
  try {
    const ok = await verifyTurnstileToken(token, req.ip);
    if (!ok) {
      next(new BadRequestError('Human verification failed. Please reload the page and try again.'));
      return;
    }
    next();
  } catch (error) {
    // Cloudflare unreachable: fail closed (a configured CAPTCHA must not be
    // bypassable by making the check error out) but tell the user to retry.
    logger.warn('Turnstile verification unavailable', { error: error instanceof Error ? error.message : String(error) });
    next(new AppError('Human verification is temporarily unavailable. Please try again in a minute.', 503));
  }
}
