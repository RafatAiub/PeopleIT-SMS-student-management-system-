import type { Request, Response } from 'express';
import { productionEnvIssues, looksLikePlaceholder } from '../src/config/envChecks';
import { webhookTokenFrom } from '../src/modules/email/email.public.routes';
import { requireTurnstile, turnstileEnabled } from '../src/modules/institution-application/turnstile';
import { institutionApprovedEmail } from '../src/modules/email/templates/institution-application.templates';
import { env } from '../src/config/env';

const good = {
  JWT_ACCESS_SECRET: 'a8f3k2jd93hf74kd02jfn38dkq92mf74hd83kd92',
  JWT_REFRESH_SECRET: 'z7x1c5v9b3n7m1q5w9e3r7t1y5u9i3o7p1a5s9d3',
  ENCRYPTION_KEY: 'k9d3j7h1g5f9s3a7p1o5i9u3y7t1r5e9w3q7m1n5',
  QR_SECRET: 'qr-9d3j7h1g5f9s3a7',
};

describe('P6 production env checks (B4)', () => {
  it('accepts real, distinct secrets', () => {
    expect(productionEnvIssues(good)).toEqual([]);
  });

  it('flags placeholders, equal JWT secrets, and a missing ENCRYPTION_KEY / QR_SECRET', () => {
    const keys = productionEnvIssues({
      JWT_ACCESS_SECRET: 'CHANGE_ME_ACCESS_SECRET_MIN_64_CHARS',
      JWT_REFRESH_SECRET: 'CHANGE_ME_ACCESS_SECRET_MIN_64_CHARS',
    }).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'ENCRYPTION_KEY', 'QR_SECRET']));
    expect(looksLikePlaceholder('aaaaaaaaaaaaaaaaaaaaaaaa')).toBe(true);
  });

  it('requires EMAIL_WEBHOOK_TOKEN only when Brevo is configured; Turnstile never blocks boot', () => {
    expect(productionEnvIssues({ ...good, BREVO_API_KEY: 'xkeysib-abc' }).map((i) => i.key)).toContain('EMAIL_WEBHOOK_TOKEN');
    expect(productionEnvIssues({ ...good, BREVO_API_KEY: 'xkeysib-abc', EMAIL_WEBHOOK_TOKEN: 'w'.repeat(20) })).toEqual([]);
    expect(productionEnvIssues(good).map((i) => i.key)).not.toContain('TURNSTILE_SECRET_KEY');
  });
});

describe('Brevo webhook token (C5)', () => {
  const req = (headers: Record<string, string>, query: Record<string, string> = {}) =>
    ({ headers, query }) as unknown as Request;

  it('prefers Authorization: Bearer, then X-Webhook-Token, then the deprecated query token', () => {
    expect(webhookTokenFrom(req({ authorization: 'Bearer abc' }, { token: 'q' }))).toEqual({ value: 'abc', source: 'header' });
    expect(webhookTokenFrom(req({ 'x-webhook-token': 'xyz' }))).toEqual({ value: 'xyz', source: 'header' });
    expect(webhookTokenFrom(req({}, { token: 'q' }))).toEqual({ value: 'q', source: 'query' });
    expect(webhookTokenFrom(req({}))).toEqual({ value: '', source: 'none' });
  });
});

describe('P7 application form', () => {
  it('skips Turnstile when no secret is configured and strips the token field', async () => {
    expect(env.TURNSTILE_SECRET_KEY).toBeFalsy();
    expect(turnstileEnabled()).toBe(false);
    const r = { headers: {}, body: { turnstileToken: 'x', slug: '1234' } } as unknown as Request;
    const next = jest.fn();
    await requireTurnstile(r, {} as Response, next);
    expect(next).toHaveBeenCalledWith();
    expect(r.body).toEqual({ slug: '1234' });
  });

  it('approval email carries a set-password link and no password', () => {
    const mail = institutionApprovedEmail({
      institutionName: 'Green Valley',
      adminFirstName: 'Shahidul',
      adminEmail: 'admin@greenvalley.example',
      setPasswordUrl: 'https://app.example.com/reset-password?token=abc123',
      expiresInHours: 72,
      loginUrl: 'https://app.example.com/login',
    });
    for (const body of [mail.html, mail.text]) {
      expect(body).toContain('reset-password?token=abc123');
      expect(body.toLowerCase()).not.toContain('temporary password');
    }
  });
});
