// =============================================================================
// P6 (B4) — production-only environment checks.
//
// Called from env.ts's superRefine when NODE_ENV=production; returns one
// message per problem so the boot log lists everything at once. Development
// and test keep their convenient fallbacks (derived keys, example secrets).
// =============================================================================

export interface ProdEnvInput {
  JWT_ACCESS_SECRET?: string;
  JWT_REFRESH_SECRET?: string;
  ENCRYPTION_KEY?: string;
  QR_SECRET?: string;
  BREVO_API_KEY?: string;
  EMAIL_WEBHOOK_TOKEN?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_SITE_KEY?: string;
}

/** Placeholder fragments from .env.example, docs and test setup. */
const PLACEHOLDER = /change[_-]?me|example|your[_-]|not[_-]for[_-]production|placeholder|^secret$|^password$|test-(access|refresh)-secret/i;

export function looksLikePlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  if (PLACEHOLDER.test(value)) return true;
  // One repeated character ("aaaa…") is not a secret.
  return new Set(value).size < 6;
}

export function productionEnvIssues(e: ProdEnvInput): Array<{ key: keyof ProdEnvInput; message: string }> {
  const issues: Array<{ key: keyof ProdEnvInput; message: string }> = [];

  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
    if (looksLikePlaceholder(e[key])) {
      issues.push({ key, message: `${key} is a placeholder/example value — generate a random secret for production.` });
    }
  }
  if (e.JWT_ACCESS_SECRET && e.JWT_ACCESS_SECRET === e.JWT_REFRESH_SECRET) {
    issues.push({ key: 'JWT_REFRESH_SECRET', message: 'JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET.' });
  }

  if (!e.ENCRYPTION_KEY || e.ENCRYPTION_KEY.length < 32 || looksLikePlaceholder(e.ENCRYPTION_KEY)) {
    issues.push({
      key: 'ENCRYPTION_KEY',
      message: 'ENCRYPTION_KEY (32+ random chars) is required in production — it encrypts 2FA secrets.',
    });
  } else if (e.ENCRYPTION_KEY === e.JWT_ACCESS_SECRET || e.ENCRYPTION_KEY === e.JWT_REFRESH_SECRET) {
    issues.push({ key: 'ENCRYPTION_KEY', message: 'ENCRYPTION_KEY must not reuse a JWT secret.' });
  }

  if (!e.QR_SECRET || e.QR_SECRET.length < 16 || looksLikePlaceholder(e.QR_SECRET)) {
    issues.push({
      key: 'QR_SECRET',
      message: 'QR_SECRET (16+ random chars) is required in production — it signs check-in QR codes.',
    });
  }

  if (e.BREVO_API_KEY?.trim() && (!e.EMAIL_WEBHOOK_TOKEN || e.EMAIL_WEBHOOK_TOKEN.length < 16)) {
    issues.push({
      key: 'EMAIL_WEBHOOK_TOKEN',
      message: 'EMAIL_WEBHOOK_TOKEN (16+ chars) is required when BREVO_API_KEY is set — it authenticates Brevo webhooks.',
    });
  }

  // Turnstile (P7) is deliberately NOT a boot failure: without its secret the
  // public application form just skips the CAPTCHA (see
  // institution-application/turnstile.ts) and relies on the IP rate limits.

  return issues;
}
