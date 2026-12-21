import './blockProdDotenv';
import dotenv from 'dotenv';
import path from 'path';

// Load env file from current CWD or subfolder fallback. SKIP_DOTENV=true makes
// the process use only its own environment — scripts/dev-local.cmd sets it so
// a local dev server can never pick up production values from backend/.env.
if (process.env.SKIP_DOTENV !== 'true') {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  dotenv.config({ path: path.resolve(process.cwd(), 'backend', '.env') });
}

import { z } from 'zod';
import { productionEnvIssues, storageEnvIssues } from './envChecks'; // P6 (B4), T16


// =============================================================================
// Environment Variable Schema — Validated at startup
// Any missing/invalid var will crash the app immediately with a clear message.
// =============================================================================

const envSchema = z.object({
  // Application
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  APP_NAME: z.string().default('PeopleNIT SMS'),
  APP_URL: z.string().url().default('http://localhost:3001'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  // Comma-separated list of additional allowed CORS origins (e.g. Vercel preview URLs).
  // Must be explicit hosts — no wildcard domain suffixes are honored.
  ALLOWED_ORIGINS: z.string().optional(),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Redis
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),

  // Authentication
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 chars'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),

  // Encrypts TOTP secrets at rest (AES-256-GCM). Optional: when unset the key
  // is derived from JWT_ACCESS_SECRET so local dev works out of the box.
  // Set it explicitly in production — sharing one secret across two purposes
  // means rotating the JWT secret would silently lock out every 2FA user.
  ENCRYPTION_KEY: z.string().min(32, 'ENCRYPTION_KEY must be at least 32 chars').optional(),

  // Signs the short-lived token that carries a half-finished login between
  // the password step and the 2FA step.
  MFA_CHALLENGE_EXPIRES_IN: z.string().default('5m'),

  // Payment Gateways
  BKASH_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  BKASH_APP_KEY: z.string().optional(),
  BKASH_APP_SECRET: z.string().optional(),
  BKASH_USERNAME: z.string().optional(),
  BKASH_PASSWORD: z.string().optional(),
  BKASH_BASE_URL: z.string().url().optional(),

  NAGAD_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  NAGAD_MERCHANT_ID: z.string().optional(),
  NAGAD_MERCHANT_PRIVATE_KEY: z.string().optional(),
  NAGAD_MERCHANT_PUBLIC_KEY: z.string().optional(),
  NAGAD_BASE_URL: z.string().url().optional(),

  SSLCOMMERZ_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  SSLCOMMERZ_STORE_ID: z.string().optional(),
  SSLCOMMERZ_STORE_PASSWORD: z.string().optional(),
  SSLCOMMERZ_BASE_URL: z.string().url().optional(),

  // SMS
  SMS_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  SMS_PROVIDER: z.string().optional(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),
  // Greenweb — the Bangladesh SMS gateway named in reminderWorker.ts as the
  // intended provider. Gated behind SMS_ENABLED, same as Twilio above.
  GREENWEB_API_TOKEN: z.string().optional(),
  GREENWEB_BASE_URL: z.string().url().default('https://api.greenweb.com.bd/api.php'),
  // P5 provider layer + SMS credits. Declared here only so the SKIP_DOTENV
  // guard covers them; the code reads them from process.env at call time.
  SMS_PROVIDER_PRIMARY: z.string().optional(),
  SMS_PROVIDER_FALLBACK: z.string().optional(),
  BULKSMSBD_API_KEY: z.string().optional(),
  BULKSMSBD_SENDER_ID: z.string().optional(),
  BULKSMSBD_BASE_URL: z.string().optional(),
  SSLWIRELESS_API_TOKEN: z.string().optional(),
  SSLWIRELESS_SID: z.string().optional(),
  SSLWIRELESS_BASE_URL: z.string().optional(),
  SMSBD_API_KEY: z.string().optional(),
  // Web push (VAPID). Push is off while either key is missing; the server still starts.
  // Generate with `npx web-push generate-vapid-keys`. Never reuse local keys in production.
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default('mailto:support@takesolutiontoday.com'),
  SMSBD_SENDER_ID: z.string().optional(),
  SMSBD_BASE_URL: z.string().optional(),
  SMS_CREDITS_ENFORCED: z.string().optional(),
  SMS_WELCOME_CREDITS: z.string().optional(),
  SMS_DLR_TOKEN: z.string().optional(),
  SMS_STATUS_POLL: z.string().optional(),
  SMS_REFUND_ON_DLR_FAILURE: z.string().optional(),

  // Email — Brevo (transactional HTTP API preferred) or SMTP relay via
  // nodemailer, selected at send time by utils/mailer.ts:
  //   1. BREVO_API_KEY set             -> Brevo HTTP API (api.brevo.com)
  //   2. else EMAIL_ENABLED + SMTP_HOST -> SMTP relay (e.g. Brevo SMTP relay)
  //   3. else                           -> demo mode: rendered, logged, never sent
  // Disabled by default: with neither configured, every message still renders
  // and "sends" through nodemailer's jsonTransport (recorded SENT, no network
  // call, no real delivery) — see modules/notifications/channels/email.channel.ts.
  EMAIL_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Schedulers (overdue marking, report emails, domain checks …) and the
  // BullMQ queue workers. On by default; set BACKGROUND_JOBS=false for a
  // light local dev server that only answers API requests.
  BACKGROUND_JOBS: z
    .string()
    .transform((v) => v !== 'false')
    .default('true'),
  // P0: BullMQ key prefix for every Queue AND Worker. Default "bull" is
  // BullMQ's own default, so existing production jobs keep being processed.
  // A dev/staging service that shares a Redis must use a different prefix
  // (e.g. "dev") so it can never consume production's jobs, and vice versa.
  QUEUE_PREFIX: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]+$/, 'QUEUE_PREFIX may only contain letters, digits, _ and -')
    .default('bull'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  EMAIL_FROM: z.string().default('PeopleNIT SMS <noreply@peopleit.com>'),
  // Brevo transactional API key (Settings > SMTP & API > API Keys in Brevo).
  // When set, takes priority over SMTP_HOST for every outbound email.
  BREVO_API_KEY: z.string().optional(),
  // Optional overrides split out from EMAIL_FROM ("Name <email>"); when unset,
  // the name/address are parsed out of EMAIL_FROM itself.
  EMAIL_FROM_NAME: z.string().optional(),
  EMAIL_REPLY_TO: z.string().email().optional(),
  // Per-send network timeout for both the Brevo API call and the SMTP socket.
  EMAIL_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  // Brevo free plan hard cap: 300 emails/day, TOTAL across every institution.
  // Counted per UTC calendar day (modules/email/budget.ts). 50 of these are
  // reserved exclusively for P0_SECURITY mail (OTP/reset/verify/invites) —
  // see EmailPriority in schema.prisma and modules/email/sender.ts.
  EMAIL_DAILY_LIMIT: z.coerce.number().int().positive().default(300),
  // Within the non-reserved pool (limit - 50), P1 transactional mail (the
  // "comes next" tier) gets this many slots reserved ahead of P2 bulk mail —
  // P2 starts deferring to the next UTC day once usedToday crosses
  // (limit - 50 - EMAIL_P1_HEADROOM), while P1 keeps sending up to
  // (limit - 50). See modules/email/budget.ts.
  EMAIL_P1_HEADROOM: z.coerce.number().int().min(0).default(50),
  // Shared secret the Brevo webhook URL must carry as ?token=; without it any
  // caller could forge bounce/spam events and suppress arbitrary addresses.
  // Required only once BREVO_API_KEY (or SMTP over the Brevo relay) is
  // actually in use — see modules/email/email.public.routes.ts.
  EMAIL_WEBHOOK_TOKEN: z.string().optional(),

  // P6: signs check-in QR codes (required in production — see envChecks.ts).
  QR_SECRET: z.string().optional(),
  // P7: Cloudflare Turnstile on the public institution application form.
  // Unset = verification skipped (graceful); once TURNSTILE_SECRET_KEY is set
  // the form must send a valid widget token (institution-application/turnstile.ts).
  TURNSTILE_SITE_KEY: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),

  // T16 file storage (docs/features/T16-file-storage.md). `local` writes to
  // STORAGE_LOCAL_PATH; `s3` talks to any S3-compatible bucket (Cloudflare
  // R2, Backblaze B2, MinIO). The old AWS_* names are read as fallbacks.
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_PATH: z.string().default('./uploads'),
  STORAGE_MAX_FILE_MB: z.coerce.number().positive().max(1024).default(25),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_PUBLIC_BASE_URL: z.string().optional(),
  S3_FORCE_PATH_STYLE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_REGION: z.string().optional(),
  AWS_S3_BUCKET: z.string().optional(),

  // Logging
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('info'),
  LOG_FORMAT: z.enum(['pretty', 'json']).default('json'),
}).superRefine((data, ctx) => {
  // Fail fast at startup: if the SSLCommerz platform-billing gateway is
  // enabled, its credentials must be fully present — a partially-configured
  // gateway would otherwise only fail at first checkout, in production.
  if (data.SSLCOMMERZ_ENABLED) {
    if (!data.SSLCOMMERZ_STORE_ID) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'SSLCOMMERZ_STORE_ID is required when SSLCOMMERZ_ENABLED=true',
        path: ['SSLCOMMERZ_STORE_ID'],
      });
    }
    if (!data.SSLCOMMERZ_STORE_PASSWORD) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'SSLCOMMERZ_STORE_PASSWORD is required when SSLCOMMERZ_ENABLED=true',
        path: ['SSLCOMMERZ_STORE_PASSWORD'],
      });
    }
    if (!data.SSLCOMMERZ_BASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'SSLCOMMERZ_BASE_URL is required when SSLCOMMERZ_ENABLED=true',
        path: ['SSLCOMMERZ_BASE_URL'],
      });
    }
  }

  // Same fail-fast contract as the gateway above: a half-configured mail
  // transport must crash at boot, not at the first invoice email in production.
  // P0: Brevo's HTTP API takes priority over SMTP (see email/transport.ts), so
  // with BREVO_API_KEY set the SMTP_* trio is not needed at all.
  if (data.EMAIL_ENABLED && !data.BREVO_API_KEY?.trim()) {
    for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'] as const) {
      if (!data[key]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${key} is required when EMAIL_ENABLED=true and BREVO_API_KEY is not set`,
          path: [key],
        });
      }
    }
  }

  // APP_URL and FRONTEND_URL both default to localhost for local dev, so they
  // can't be `z.string().url()`-constrained globally. In production they are
  // load-bearing: APP_URL builds every SSLCommerz callback (successUrl,
  // failUrl, cancelUrl, ipnUrl — see billing.service.ts) and FRONTEND_URL is
  // the post-payment browser redirect target. A leftover localhost value here
  // doesn't fail at boot or even at "initiate checkout" — the gateway accepts
  // it happily — it only surfaces once a real payment finishes and the
  // redirect/webhook has nowhere reachable to land. This shipped to
  // production once already (2026-09) and was only caught by a live sandbox
  // renewal test, so it now fails startup instead of just warning — a bad
  // value here is exactly as fatal as a missing DB/JWT secret.
  if (data.NODE_ENV === 'production') {
    // P6 (B4): real, distinct secrets; ENCRYPTION_KEY, QR_SECRET; webhook token with Brevo.
    for (const issue of productionEnvIssues(data)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: issue.message, path: [issue.key] });
    }
    // T16: STORAGE_PROVIDER=s3 needs a bucket, keys and an endpoint/region.
    for (const issue of storageEnvIssues(data)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: issue.message, path: [issue.key] });
    }
    for (const key of ['APP_URL', 'FRONTEND_URL'] as const) {
      const value = data[key];
      if (!value.startsWith('https://')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${key} is "${value}" — must be the real https:// public URL in production (SSLCommerz callbacks and the post-payment redirect depend on it).`,
          path: [key],
        });
      }
    }
  }
});

// Validate at module load time — throws on startup if env is invalid
// An empty value counts as unset, so defaults apply (blockProdDotenv claims
// names as '' to keep Prisma from filling them from backend/.env).
const parseResult = envSchema.safeParse(
  Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== '')),
);

if (!parseResult.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parseResult.error.format());
  process.exit(1);
}

export const env = parseResult.data;
export type Env = z.infer<typeof envSchema>;
