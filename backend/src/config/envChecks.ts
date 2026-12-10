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

// =============================================================================
// T16 — storage settings. With STORAGE_PROVIDER=s3 a missing bucket, keys or
// endpoint/region is a production boot error. STORAGE_PROVIDER=local in
// production is only a warning (files vanish on Render redeploys) — see
// storageEnvWarnings(), logged at boot by modules/files/storage/index.ts.
// =============================================================================

export interface StorageEnvInput {
  STORAGE_PROVIDER?: string;
  S3_ENDPOINT?: string;
  S3_REGION?: string;
  S3_BUCKET?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  S3_PUBLIC_BASE_URL?: string;
  AWS_ACCESS_KEY_ID?: string;
  AWS_SECRET_ACCESS_KEY?: string;
  AWS_REGION?: string;
  AWS_S3_BUCKET?: string;
}

export function storageEnvIssues(e: StorageEnvInput): Array<{ key: keyof StorageEnvInput; message: string }> {
  const issues: Array<{ key: keyof StorageEnvInput; message: string }> = [];
  if (e.STORAGE_PROVIDER !== 's3') return issues;
  if (!(e.S3_BUCKET || e.AWS_S3_BUCKET)) issues.push({ key: 'S3_BUCKET', message: 'S3_BUCKET is required when STORAGE_PROVIDER=s3.' });
  if (!(e.S3_ACCESS_KEY_ID || e.AWS_ACCESS_KEY_ID)) {
    issues.push({ key: 'S3_ACCESS_KEY_ID', message: 'S3_ACCESS_KEY_ID is required when STORAGE_PROVIDER=s3.' });
  }
  if (!(e.S3_SECRET_ACCESS_KEY || e.AWS_SECRET_ACCESS_KEY)) {
    issues.push({ key: 'S3_SECRET_ACCESS_KEY', message: 'S3_SECRET_ACCESS_KEY is required when STORAGE_PROVIDER=s3.' });
  }
  if (!e.S3_ENDPOINT && !(e.S3_REGION || e.AWS_REGION)) {
    issues.push({ key: 'S3_ENDPOINT', message: 'S3_ENDPOINT (R2/B2/MinIO) or S3_REGION (AWS) is required when STORAGE_PROVIDER=s3.' });
  }
  for (const key of ['S3_ENDPOINT', 'S3_PUBLIC_BASE_URL'] as const) {
    const v = e[key];
    if (v && !/^https?:\/\/\S+$/i.test(v)) issues.push({ key, message: `${key} must be an http(s) URL.` });
  }
  return issues;
}

export function storageEnvWarnings(e: StorageEnvInput & { NODE_ENV?: string }): string[] {
  if (e.NODE_ENV === 'production' && e.STORAGE_PROVIDER !== 's3') {
    return ["STORAGE_PROVIDER=local in production: uploaded files live on this server's disk and are lost on a redeploy (Render). Set STORAGE_PROVIDER=s3 (Cloudflare R2)."];
  }
  return [];
}
