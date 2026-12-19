// =============================================================================
// Self-serve sign-up from the website (2026-12-20), in two steps:
//   1. startSignup   — checks the form, keeps it as a PendingSignup and emails
//                      a 6-digit code. Nothing is created or reserved yet.
//   2. verifySignup  — the right code creates the school (Free plan), its admin
//                      and, with `wantTrial`, the 30-day trial of the paid plan.
// EIIN is optional (coaching centres have none): a blank one gets a generated
// 8-digit code starting with 9 (real EIINs are 6 digits, so they never clash).
// Codes and passwords are stored only as hashes. A code lives 10 minutes and
// allows 5 tries; a new code can be sent once a minute (10 codes at most), and
// tries add up to 15 per email per 24 h whatever new codes are sent.
// Review I1: step 1 hands the browser a random token (only its hash is kept);
// verify/resend need it, so whoever re-submits the form for someone else's
// email cannot have the real owner finish *their* form.
// =============================================================================
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { AppError, BadRequestError, ConflictError } from '../../utils/AppError';
import { provisionInstitutionAndAdmin } from '../institution/institution.service';
import { startTrial } from '../platformBilling/planUpgrade.service';
import { Prisma } from '@prisma/client';
import { generateNumericCode, generateUrlToken, hashToken, safeEqual } from '../auth/auth.crypto';
import { sendSignupCodeEmail } from '../auth/auth.mail';
import { currentTransportMode } from '../email/transport';
import type { ResendSignupDtoType, SignupDtoType, VerifySignupDtoType } from './institution-application.dto';

export const SIGNUP_CODE_MINUTES = 10;
export const SIGNUP_CODE_MAX_TRIES = 5;
export const SIGNUP_RESEND_SECONDS = 60;
export const SIGNUP_TOTAL_TRIES = 15;
export const SIGNUP_MAX_CODES = 10;
const PENDING_KEEP_HOURS = 24;

const MSG_EXPIRED = 'This code has expired. Please ask for a new code.';
const MSG_LOCKED = 'Too many wrong codes. Please ask for a new code.';
const MSG_LOCKED_DAY = 'Too many wrong codes for this email. Please try again tomorrow.';
const MSG_WAIT = 'Please wait a minute before asking for a new code.';
const MSG_TOO_MANY_CODES = 'Too many codes sent. Please try again tomorrow.';
const MSG_RESENT = 'If a sign-up is waiting for this email, a new code is on its way.';
const MSG_STALE = 'This sign-up was started somewhere else. Please fill in the form again.';
const MSG_EMAIL_TAKEN = 'This email already has an account. Please sign in';

const isUniqueClash = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
const freshCutoff = () => new Date(Date.now() - PENDING_KEEP_HOURS * 3_600_000);

const slugTaken = (slug: string) => prisma.institution.findUnique({ where: { slug }, select: { id: true } });
const emailTaken = (email: string) =>
  prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } });

async function assertFree(slug: string | null, email: string): Promise<void> {
  if (slug && (await slugTaken(slug))) throw new ConflictError(`Institution Code / EIIN '${slug}' is already registered`);
  if (await emailTaken(email)) throw new ConflictError(MSG_EMAIL_TAKEN);
}

/** The waiting row for this email, if this browser's token matches it. */
function assertToken(row: { tokenHash: string }, signupToken: string): void {
  if (!safeEqual(hashToken(signupToken), row.tokenHash)) throw new BadRequestError(MSG_STALE);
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
    // Local runs without email: the tester reads the code from the server log.
    logger.warn('Sign-up code (email is off, shown for local testing only)', { email: to, code });
  }
}

/** Production with email switched off would say "code sent" and send nothing: refuse up front. */
function assertCanEmail(): void {
  if (currentTransportMode() === 'demo' && process.env.NODE_ENV === 'production') {
    logger.error('Self-serve sign-up refused: email is switched off in production');
    throw new AppError('Sign-up is unavailable right now. Please call or WhatsApp us.', 503);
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

export async function startSignup(
  dto: SignupDtoType,
): Promise<{ email: string; expiresInMinutes: number; signupToken: string }> {
  assertCanEmail();
  const slug = dto.slug ? dto.slug : null;
  const email = dto.email.toLowerCase();
  await assertFree(slug, email);

  // Waiting sign-ups older than 24 h are dropped (and with them their try count).
  await prisma.pendingSignup.deleteMany({ where: { createdAt: { lt: freshCutoff() } } });

  const existing = await prisma.pendingSignup.findUnique({ where: { email }, select: { lastSentAt: true, codesSent: true } });
  if (existing && existing.lastSentAt.getTime() > Date.now() - SIGNUP_RESEND_SECONDS * 1000) {
    throw new AppError(MSG_WAIT, 429);
  }
  if (existing && existing.codesSent >= SIGNUP_MAX_CODES) throw new AppError(MSG_TOO_MANY_CODES, 429);

  const { code, data } = newCode();
  const signupToken = generateUrlToken();
  const form = {
    slug,
    institutionName: dto.institutionName,
    firstName: dto.firstName,
    lastName: dto.lastName,
    phone: dto.phone,
    passwordHash: await bcrypt.hash(dto.password, 12),
    wantTrial: !!dto.wantTrial,
    tokenHash: hashToken(signupToken),
  };
  // Signing up again with the same email replaces the waiting form, its code and
  // its token. createdAt and totalAttempts are kept, so the 24 h / 15-try limits hold.
  let row;
  try {
    row = await prisma.pendingSignup.upsert({
      where: { email },
      create: { email, ...form, ...data },
      update: { ...form, ...data, codesSent: { increment: 1 } },
    });
  } catch (err) {
    if (isUniqueClash(err)) throw new AppError(MSG_WAIT, 429); // the same email sent twice at once
    throw err;
  }
  await mailCode(row.id, email, dto.firstName, code);
  logger.info('Self-serve sign-up code sent', { pendingId: row.id });
  return { email, expiresInMinutes: SIGNUP_CODE_MINUTES, signupToken };
}

export async function verifySignup(
  dto: VerifySignupDtoType,
): Promise<{ slug: string; email: string; trialEndsAt: string | null; generatedCode: boolean }> {
  const email = dto.email.toLowerCase();
  const row = await prisma.pendingSignup.findUnique({ where: { email } });
  if (!row || row.expiresAt.getTime() < Date.now() || row.createdAt < freshCutoff()) throw new BadRequestError(MSG_EXPIRED);
  assertToken(row, dto.signupToken);
  if (row.totalAttempts >= SIGNUP_TOTAL_TRIES) throw new BadRequestError(MSG_LOCKED_DAY);

  // Claim one try atomically, so parallel guesses can never exceed either limit.
  const claimed = await prisma.pendingSignup.updateMany({
    where: {
      id: row.id,
      codeHash: row.codeHash,
      attempts: { lt: SIGNUP_CODE_MAX_TRIES },
      totalAttempts: { lt: SIGNUP_TOTAL_TRIES },
    },
    data: { attempts: { increment: 1 }, totalAttempts: { increment: 1 } },
  });
  if (claimed.count === 0) {
    const now = await prisma.pendingSignup.findUnique({ where: { id: row.id }, select: { codeHash: true, totalAttempts: true } });
    // Gone: the twin request already created the school. Replaced: guess was against an old code.
    if (!now) throw new ConflictError(MSG_EMAIL_TAKEN);
    if (now.codeHash !== row.codeHash) throw new BadRequestError(MSG_EXPIRED);
    throw new BadRequestError(now.totalAttempts >= SIGNUP_TOTAL_TRIES ? MSG_LOCKED_DAY : MSG_LOCKED);
  }
  if (!safeEqual(hashToken(dto.code), row.codeHash)) {
    if (row.totalAttempts + 1 >= SIGNUP_TOTAL_TRIES) throw new BadRequestError(MSG_LOCKED_DAY);
    const left = Math.max(0, SIGNUP_CODE_MAX_TRIES - (row.attempts + 1));
    throw new BadRequestError(left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : MSG_LOCKED);
  }

  await assertFree(row.slug, email);
  const generatedCode = !row.slug;
  const slug = row.slug ?? (await generateSchoolCode());

  let result;
  try {
    result = await provisionInstitutionAndAdmin({
      name: row.institutionName,
      slug,
      // Review I3: a generated code is not an EIIN and must never be printed as one.
      eiin: generatedCode ? null : slug,
      adminEmail: email,
      adminPassword: '',
      adminPasswordHash: row.passwordHash,
      adminFirstName: row.firstName,
      adminLastName: row.lastName,
      phone: row.phone,
      planChoice: 'FREE',
    });
  } catch (err) {
    // Two requests with the right code, or two waiting sign-ups with one EIIN,
    // racing: the database's unique keys stop the second; say so plainly.
    if (isUniqueClash(err) || err instanceof ConflictError) {
      if (await emailTaken(email)) throw new ConflictError(MSG_EMAIL_TAKEN);
      if (row.slug) throw new ConflictError(`Institution Code / EIIN '${row.slug}' is already registered`);
    }
    throw err;
  }
  await prisma.pendingSignup.delete({ where: { id: row.id } }).catch(() => undefined);

  let trialEndsAt: string | null = null;
  if (row.wantTrial) {
    // The school exists now; a trial hiccup must not turn sign-up into an error.
    try {
      const trial = await startTrial(result.institution.id, result.admin.id);
      trialEndsAt = trial.trialEndsAt ? trial.trialEndsAt.toISOString().slice(0, 10) : null;
    } catch (err) {
      logger.error('Trial could not start after sign-up', { institutionId: result.institution.id, error: (err as Error).message });
    }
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
  assertCanEmail();
  const email = dto.email.toLowerCase();
  const row = await prisma.pendingSignup.findUnique({ where: { email } });
  if (!row || row.createdAt < freshCutoff()) return { message: MSG_RESENT };
  assertToken(row, dto.signupToken);
  if (row.codesSent >= SIGNUP_MAX_CODES) throw new AppError(MSG_TOO_MANY_CODES, 429);

  const { code, data } = newCode();
  // Conditional on the cooldown and the cap, so two quick clicks send one email.
  const updated = await prisma.pendingSignup.updateMany({
    where: {
      id: row.id,
      lastSentAt: { lte: new Date(Date.now() - SIGNUP_RESEND_SECONDS * 1000) },
      codesSent: { lt: SIGNUP_MAX_CODES },
    },
    data: { ...data, codesSent: { increment: 1 } },
  });
  if (updated.count === 0) throw new AppError(MSG_WAIT, 429);
  await mailCode(row.id, email, row.firstName, code);
  return { message: MSG_RESENT };
}
