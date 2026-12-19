// =============================================================================
// Self-serve sign-up from the website (2026-12-20), in two steps:
//   1. startSignup   — checks the form, keeps it as a PendingSignup and emails
//                      a 6-digit code. Nothing is created or reserved yet.
//   2. verifySignup  — the right code creates the school (Free plan), its admin
//                      and, with `wantTrial`, the 30-day trial of the paid plan.
// EIIN is optional (coaching centres have none): a blank one gets a generated
// 8-digit code starting with 9 (real EIINs are 6 digits, so they never clash).
// Codes and passwords are stored only as hashes. A code lives 10 minutes and
// allows 5 tries; a new code can be sent once a minute.
// =============================================================================
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { AppError, BadRequestError, ConflictError } from '../../utils/AppError';
import { provisionInstitutionAndAdmin } from '../institution/institution.service';
import { startTrial } from '../platformBilling/planUpgrade.service';
import { generateNumericCode, hashToken, safeEqual } from '../auth/auth.crypto';
import { sendSignupCodeEmail } from '../auth/auth.mail';
import { currentTransportMode } from '../email/transport';
import type { ResendSignupDtoType, SignupDtoType, VerifySignupDtoType } from './institution-application.dto';

export const SIGNUP_CODE_MINUTES = 10;
export const SIGNUP_CODE_MAX_TRIES = 5;
export const SIGNUP_RESEND_SECONDS = 60;
const PENDING_KEEP_HOURS = 24;

const MSG_EXPIRED = 'This code has expired. Please ask for a new code.';
const MSG_LOCKED = 'Too many wrong codes. Please ask for a new code.';
const MSG_WAIT = 'Please wait a minute before asking for a new code.';
const MSG_RESENT = 'If a sign-up is waiting for this email, a new code is on its way.';

const slugTaken = (slug: string) => prisma.institution.findUnique({ where: { slug }, select: { id: true } });
const emailTaken = (email: string) =>
  prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } });

async function assertFree(slug: string | null, email: string): Promise<void> {
  if (slug && (await slugTaken(slug))) throw new ConflictError(`Institution Code / EIIN '${slug}' is already registered`);
  if (await emailTaken(email)) throw new ConflictError('This email already has an account. Please sign in');
}

/** 8 digits, first digit 9: never a real (6-digit) EIIN. */
async function generateSchoolCode(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const code = `9${generateNumericCode(7)}`;
    if (!(await slugTaken(code))) return code;
  }
  throw new AppError('Could not create a school code. Please try again.', 503);
}

async function mailCode(id: string, to: string, firstName: string, code: string): Promise<void> {
  try {
    await sendSignupCodeEmail({ to, firstName, code, expiresInMinutes: SIGNUP_CODE_MINUTES });
  } catch (err) {
    // Let them ask again straight away: the mail never left.
    await prisma.pendingSignup.update({ where: { id }, data: { lastSentAt: new Date(0) } }).catch(() => undefined);
    logger.error('Sign-up code email failed', { error: (err as Error).message });
    throw new AppError('We could not send the email. Please check the address and try again.', 502);
  }
  if (currentTransportMode() === 'demo') {
    if (process.env.NODE_ENV === 'production') logger.error('Sign-up code not sent: email is switched off in production');
    // Local runs without email: the tester reads the code from the server log.
    else logger.warn('Sign-up code (email is off, shown for local testing only)', { email: to, code });
  }
}

const newCode = () => {
  const code = generateNumericCode(6);
  const now = new Date();
  return {
    code,
    data: { codeHash: hashToken(code), attempts: 0, expiresAt: new Date(now.getTime() + SIGNUP_CODE_MINUTES * 60_000), lastSentAt: now },
  };
};

export async function startSignup(dto: SignupDtoType): Promise<{ email: string; expiresInMinutes: number }> {
  const slug = dto.slug ? dto.slug : null;
  const email = dto.email.toLowerCase();
  await assertFree(slug, email);

  const cutoff = new Date(Date.now() - PENDING_KEEP_HOURS * 3_600_000);
  await prisma.pendingSignup.deleteMany({ where: { createdAt: { lt: cutoff } } });

  const existing = await prisma.pendingSignup.findUnique({ where: { email }, select: { lastSentAt: true } });
  if (existing && existing.lastSentAt.getTime() > Date.now() - SIGNUP_RESEND_SECONDS * 1000) {
    throw new AppError(MSG_WAIT, 429);
  }

  const { code, data } = newCode();
  const form = {
    slug,
    institutionName: dto.institutionName,
    firstName: dto.firstName,
    lastName: dto.lastName,
    phone: dto.phone,
    passwordHash: await bcrypt.hash(dto.password, 12),
    wantTrial: !!dto.wantTrial,
  };
  // Signing up again with the same email replaces the waiting form and its code.
  const row = await prisma.pendingSignup.upsert({
    where: { email },
    create: { email, ...form, ...data },
    update: { ...form, ...data, createdAt: new Date() },
  });
  await mailCode(row.id, email, dto.firstName, code);
  logger.info('Self-serve sign-up code sent', { pendingId: row.id });
  return { email, expiresInMinutes: SIGNUP_CODE_MINUTES };
}

export async function verifySignup(
  dto: VerifySignupDtoType,
): Promise<{ slug: string; email: string; trialEndsAt: string | null; generatedCode: boolean }> {
  const email = dto.email.toLowerCase();
  const row = await prisma.pendingSignup.findUnique({ where: { email } });
  if (!row || row.expiresAt.getTime() < Date.now()) throw new BadRequestError(MSG_EXPIRED);

  // Claim one try atomically, so parallel guesses can never exceed the limit.
  const claimed = await prisma.pendingSignup.updateMany({
    where: { id: row.id, codeHash: row.codeHash, attempts: { lt: SIGNUP_CODE_MAX_TRIES } },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count === 0) {
    const now = await prisma.pendingSignup.findUnique({ where: { id: row.id }, select: { codeHash: true } });
    // The code was replaced in between: this guess was against an old code.
    if (now && now.codeHash !== row.codeHash) throw new BadRequestError(MSG_EXPIRED);
    throw new BadRequestError(MSG_LOCKED);
  }
  if (!safeEqual(hashToken(dto.code), row.codeHash)) {
    const left = Math.max(0, SIGNUP_CODE_MAX_TRIES - (row.attempts + 1));
    throw new BadRequestError(left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : MSG_LOCKED);
  }

  await assertFree(row.slug, email);
  const generatedCode = !row.slug;
  const slug = row.slug ?? (await generateSchoolCode());

  const result = await provisionInstitutionAndAdmin({
    name: row.institutionName,
    slug,
    adminEmail: email,
    adminPassword: '',
    adminPasswordHash: row.passwordHash,
    adminFirstName: row.firstName,
    adminLastName: row.lastName,
    phone: row.phone,
    planChoice: 'FREE',
  });
  await prisma.pendingSignup.delete({ where: { id: row.id } }).catch(() => undefined);

  let trialEndsAt: string | null = null;
  if (row.wantTrial) {
    const trial = await startTrial(result.institution.id, result.admin.id);
    trialEndsAt = trial.trialEndsAt ? trial.trialEndsAt.toISOString().slice(0, 10) : null;
  }

  await prisma.auditLog
    .create({
      data: {
        institutionId: result.institution.id,
        userId: result.admin.id,
        action: 'SELF_SIGNUP',
        resource: 'Institution',
        resourceId: result.institution.id,
        metadata: { slug, generatedCode, wantTrial: row.wantTrial, emailConfirmed: true },
      },
    })
    .catch((err: Error) => logger.error('Audit write failed (self sign-up)', { error: err.message }));
  logger.info('Self-serve sign-up', { institutionId: result.institution.id, slug, wantTrial: row.wantTrial });

  return { slug: result.institution.slug, email: result.admin.email, trialEndsAt, generatedCode };
}

export async function resendSignupCode(dto: ResendSignupDtoType): Promise<{ message: string }> {
  const email = dto.email.toLowerCase();
  const row = await prisma.pendingSignup.findUnique({ where: { email } });
  if (!row) return { message: MSG_RESENT };

  const { code, data } = newCode();
  // Conditional on the cooldown, so two quick clicks send one email.
  const updated = await prisma.pendingSignup.updateMany({
    where: { id: row.id, lastSentAt: { lte: new Date(Date.now() - SIGNUP_RESEND_SECONDS * 1000) } },
    data,
  });
  if (updated.count === 0) throw new AppError(MSG_WAIT, 429);
  await mailCode(row.id, email, row.firstName, code);
  return { message: MSG_RESENT };
}
