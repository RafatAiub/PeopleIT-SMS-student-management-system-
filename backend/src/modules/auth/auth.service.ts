import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import {
  UnauthorizedError,
  NotFoundError,
  ForbiddenError,
  LockedError,
  AuthRequirementError,
} from '../../utils/AppError';
import { normalizeBdMobile } from '../../utils/phone';
import { classifyIdentifier } from './auth.dto';
import {
  hashToken,
  safeEqual,
  generateNumericCode,
  normalizeBackupCode,
  decryptSecret,
  totpStepFor,
} from './auth.crypto';
import {
  refreshTokenExpiry,
  handleRevokedTokenPresented,
  newChallengeId,
  createMfaChallenge,
  spendChallengeAttempt,
  consumeChallenge,
  claimTotpStep,
} from './auth.security'; // P6
import { sendTwoFactorCodeEmail } from './auth.mail';
import type { LoginDtoType, RefreshDtoType, VerifyTwoFactorDtoType } from './auth.dto';
import type { JwtPayload } from '../../middleware/auth.middleware';
import { recordSessionMeta } from './sessions.service';
import type { SessionContext } from './sessions.logic';
import { assertPortalLoginAllowed } from '../fee-dues/restriction.middleware'; // P4
import { currentTransportMode } from '../email/transport';
import { isFeatureEnabled } from '../saas/entitlements.service';

// =============================================================================
// Auth Service — Login, Refresh, Logout
// =============================================================================

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

// Lock the account for LOCKOUT_MINUTES after MAX_FAILED_ATTEMPTS consecutive
// wrong-password attempts. We deliberately never expose a remaining-attempts
// count to the client (only the eventual lockout message) — surfacing a
// counter would let an attacker time a brute-force run around it.
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

interface AuthResult {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    institutionId: string;
  };
  tokens: TokenPair;
  requires2FA?: false;
}

/**
 * The half-finished login handed back when 2FA is on. Carries no session
 * credentials — `challengeToken` only proves the password step was passed and
 * is useless for anything but /auth/login/verify-2fa.
 */
export interface TwoFactorChallenge {
  requires2FA: true;
  method: 'EMAIL' | 'TOTP';
  challengeToken: string;
  expiresInSeconds: number;
  /** Masked, so the UI can say where the code went without exposing the address. */
  sentTo?: string;
}

export type LoginOutcome = AuthResult | TwoFactorChallenge;

// A 6-digit code has a million possibilities; capping attempts is what makes
// that enough. Five tries per code, then the code is dead and a new one is
// required — the login rate limiter caps how fast new ones can be requested.
const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MINUTES = 5;

/**
 * Issue a JWT access token
 */
function signAccessToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as any,
  });
}

/**
 * Issue an opaque refresh token (random, hashed before storage)
 */
function generateRefreshToken(): string {
  return crypto.randomBytes(64).toString('hex');
}

// ── Login ──────────────────────────────────────────────────────────────────────

// Every field login needs. Kept as one constant so the two lookup paths below
// cannot drift apart and silently omit, say, twoFactorEnabled.
const LOGIN_SELECT = {
  id: true,
  email: true,
  phone: true,
  passwordHash: true,
  firstName: true,
  lastName: true,
  role: true,
  isActive: true,
  status: true,
  institutionId: true,
  emailVerifiedAt: true,
  twoFactorEnabled: true,
  twoFactorMethod: true,
  failedLoginAttempts: true,
  lockedUntil: true,
} as const;

/**
 * Turn the submitted identifier into a Prisma `where` fragment.
 *
 * Email and phone are both globally unique, so the identifier alone is enough
 * to find the account — the institution code is a *constraint* on the result,
 * not part of the lookup. A phone number that does not normalise yields an
 * unmatchable clause rather than an error, keeping the response identical to
 * "no such user" and giving away nothing.
 */
function identifierWhere(identifier: string): { email: string } | { phone: string } {
  if (classifyIdentifier(identifier) === 'phone') {
    return { phone: normalizeBdMobile(identifier) ?? '\u0000no-match' };
  }
  return { email: identifier.trim().toLowerCase() };
}

export async function login(dto: LoginDtoType, ctx?: SessionContext): Promise<LoginOutcome> {
  const where = identifierWhere(dto.identifier);
  const hasCode = Boolean(dto.institutionCode && dto.institutionCode.trim() !== '');

  let institution: { id: string; isActive: boolean; name: string } | null = null;

  if (hasCode) {
    institution = await prisma.institution.findUnique({
      where: { slug: dto.institutionCode!.trim() },
      select: { id: true, isActive: true, name: true },
    });

    if (!institution) {
      throw new NotFoundError('Institution not found');
    }
    // P1: a switched-off (DISABLED) school can still sign in — the tenant
    // middleware then allows only the billing pages and auth, so the school
    // admin can pay and reactivate the account. Nothing else is reachable.
  }

  // One lookup either way. When a code was supplied it narrows the query, so a
  // right-password/wrong-institution attempt fails exactly like a wrong
  // password rather than confirming the account exists elsewhere.
  const user = await prisma.user.findFirst({
    where: institution ? { ...where, institutionId: institution.id } : where,
    select: LOGIN_SELECT,
  });

  // Reject before the password check if this account is already locked out,
  // so a locked user gets an immediate, clear countdown instead of another
  // "invalid password" attempt burning against nothing.
  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    const retryAfterSeconds = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000);
    const minutesLeft = Math.ceil(retryAfterSeconds / 60);
    throw new LockedError(
      `Too many failed login attempts. Please try again in ${minutesLeft} minute${minutesLeft === 1 ? '' : 's'}.`,
      retryAfterSeconds,
    );
  }

  // Use a constant-time comparison path to avoid user enumeration
  const dummyHash = '$2a$12$invalidhashforsecuritypurposesonly000000000000000000000';
  const hashToCompare = user ? user.passwordHash : dummyHash;
  const passwordMatch = await bcrypt.compare(dto.password, hashToCompare);

  if (!user || !passwordMatch) {
    // Only a known user can accrue lockout state — this mirrors the existing
    // enumeration-safe design (unknown emails never touch the database again).
    if (user) {
      const attempts = user.failedLoginAttempts + 1;
      if (attempts >= MAX_FAILED_ATTEMPTS) {
        const lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
        await prisma.user.update({
          where: { id: user.id },
          data: { failedLoginAttempts: 0, lockedUntil },
        });
        throw new LockedError(
          `Too many failed login attempts. Please try again in ${LOCKOUT_MINUTES} minutes.`,
          LOCKOUT_MINUTES * 60,
        );
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: attempts },
      });
    }
    // Message stays "email or password" shaped but covers both identifiers.
    throw new UnauthorizedError('Invalid credentials');
  }

  // Password was correct — from here the account definitely exists, so the
  // remaining checks can be specific without leaking anything new.
  assertAccountUsable(user);
  await assertEmailVerifiedIfRequired(user);
  // P4: school may pause student/guardian portal sign-in for unpaid fees (403 FEE_RESTRICTED). Staff never.
  await assertPortalLoginAllowed(user);
  // Free plan (2026-12-19): no student/parent portal. Staff are never blocked.
  await assertPortalIncludedInPlan(user);

  // Successful login — clear any accrued failed-attempt state.
  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  // Two-step verification: stop here and hand back a challenge instead of
  // tokens. Nothing that authenticates the session is issued until the second
  // factor is proven.
  if (user.twoFactorEnabled && user.twoFactorMethod) {
    return startTwoFactorChallenge(user);
  }

  return issueSession(user, ctx);
}

/**
 * Gate checks that run only after the password has been verified.
 * Ordered most-actionable first: a user who is both unapproved and unverified
 * is told about approval, because verifying their email would not let them in.
 */
function assertAccountUsable(user: { status: string; isActive: boolean }): void {
  if (user.status === 'PENDING_APPROVAL') {
    throw new AuthRequirementError(
      'ACCOUNT_PENDING_APPROVAL',
      'Your account is waiting for an administrator to approve it. You will be emailed once it is active.',
    );
  }
  if (user.status === 'REJECTED') {
    throw new AuthRequirementError(
      'ACCOUNT_REJECTED',
      'Your registration was not approved. Please contact your institution.',
    );
  }
  if (user.status === 'SUSPENDED' || !user.isActive) {
    throw new AuthRequirementError(
      'ACCOUNT_SUSPENDED',
      'Your account has been deactivated. Please contact your institution.',
    );
  }
}

/**
 * B059/B041/B060: the email-confirmation gate applies ONLY to self sign-ups,
 * and only while the platform can actually send email. Accounts an admin
 * created (Users, Add Teacher, Staff, HR, school approval) are trusted — the
 * admin vouches for them — and so is anyone who set a password through a
 * one-time link (that proves mailbox control; resetPassword stamps
 * emailVerifiedAt). A self sign-up is recognised by the EMAIL_VERIFICATION
 * token that register() writes in the same transaction as the user row;
 * a "resend link" token minted later does not count, so a legacy admin-made
 * account that once pressed "Send a new link" is not re-locked. A self
 * sign-up an admin approved without waiting for confirmation (recorded in
 * the audit log as REGISTRATION_APPROVED) is vouched for by that admin.
 */
async function assertEmailVerifiedIfRequired(user: {
  id: string;
  emailVerifiedAt: Date | null;
  email: string;
}): Promise<void> {
  if (user.emailVerifiedAt) return;
  if (currentTransportMode() === 'demo') return; // email is off: nobody could ever confirm
  if (!(await isUnvouchedSelfSignup(user.id))) return;
  // `email` is echoed back so the sign-in page can offer "resend to <addr>"
  // without a second round-trip. Safe: they just proved they own the account.
  throw new AuthRequirementError(
    'EMAIL_NOT_VERIFIED',
    'Please confirm your email address before signing in. Check your inbox for the confirmation link.',
    { email: user.email },
  );
}

/** True for a self sign-up (token written with the row) that no admin has approved. */
export async function isUnvouchedSelfSignup(userId: string): Promise<boolean> {
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
  if (!row) return false;
  const signupToken = await prisma.verificationToken.findFirst({
    where: {
      userId,
      purpose: 'EMAIL_VERIFICATION',
      createdAt: { lte: new Date(row.createdAt.getTime() + 60_000) },
    },
    select: { id: true },
  });
  if (!signupToken) return false;
  const approval = await prisma.auditLog.findFirst({
    where: { resource: 'User', resourceId: userId, action: 'REGISTRATION_APPROVED' },
    select: { id: true },
  });
  return !approval;
}

/** Mint the access + refresh pair and record the login. */
async function issueSession(
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    institutionId: string | null;
  },
  ctx?: SessionContext,
): Promise<AuthResult> {
  // The refresh-token row id doubles as the session id carried in the access
  // token, so Settings → Security can flag "this device".
  const sessionId = crypto.randomUUID();
  const jwtPayload: Omit<JwtPayload, 'iat' | 'exp'> = {
    sub: user.id,
    institutionId: user.institutionId,
    role: user.role,
    email: user.email,
    sessionId,
  };

  const accessToken = signAccessToken(jwtPayload);
  const refreshToken = generateRefreshToken();
  const refreshTokenHash = hashToken(refreshToken);

  // P6: honours JWT_REFRESH_EXPIRES_IN (default 7d).
  const expiresAt = refreshTokenExpiry();

  // Narrow `select`s: RETURNING only pre-existing columns keeps login working
  // even before the Wave C migration adds RefreshToken/User columns.
  await prisma.$transaction([
    prisma.refreshToken.create({
      // P6: a login starts a new token family named after its first token.
      data: { id: sessionId, userId: user.id, token: refreshTokenHash, expiresAt, familyId: sessionId },
      select: { id: true },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
      select: { id: true },
    }),
  ]);
  await recordSessionMeta(sessionId, ctx);

  logger.info('User logged in', { userId: user.id, institutionId: user.institutionId });

  return {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      institutionId: user.institutionId as string,
    },
    tokens: { accessToken, refreshToken },
  };
}

// ── Two-step verification ─────────────────────────────────────────────────────

/**
 * Signed with JWT_REFRESH_SECRET rather than the access secret — deliberate
 * domain separation. `authenticate` only ever verifies against
 * JWT_ACCESS_SECRET, so a challenge token can never be replayed as a session
 * token even if the purpose claim were somehow ignored.
 */
interface MfaChallengePayload {
  sub: string;
  purpose: 'MFA_CHALLENGE';
  /** P6: id of the MfaChallenge row that counts attempts and makes it single-use. */
  jti?: string;
}

async function signChallengeToken(userId: string): Promise<string> {
  // P6: every challenge gets a server-side row (attempt cap + single use).
  const jti = newChallengeId();
  const token = jwt.sign({ sub: userId, purpose: 'MFA_CHALLENGE' }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.MFA_CHALLENGE_EXPIRES_IN as any,
    jwtid: jti,
  });
  const decoded = jwt.decode(token) as { exp?: number } | null;
  const expiresAt = new Date((decoded?.exp ?? Math.floor(Date.now() / 1000) + OTP_TTL_MINUTES * 60) * 1000);
  await createMfaChallenge(jti, userId, expiresAt);
  return token;
}

function verifyChallengeToken(token: string): { userId: string; challengeId: string } {
  let decoded: MfaChallengePayload;
  try {
    decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as MfaChallengePayload;
  } catch {
    throw new UnauthorizedError('Your sign-in session expired. Please sign in again.');
  }
  if (decoded.purpose !== 'MFA_CHALLENGE' || !decoded.sub) {
    throw new UnauthorizedError('Invalid sign-in session');
  }
  // Challenge tokens minted before P6 carry no jti; they expire within
  // minutes anyway, so asking for a fresh sign-in is safe.
  if (!decoded.jti) {
    throw new UnauthorizedError('Your sign-in session expired. Please sign in again.');
  }
  return { userId: decoded.sub, challengeId: decoded.jti };
}

/** `ha****@example.com` — enough to recognise, not enough to harvest. */
function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '****';
  const head = local.slice(0, 2);
  return `${head}${'*'.repeat(Math.max(local.length - 2, 2))}@${domain}`;
}

async function startTwoFactorChallenge(user: {
  id: string;
  email: string;
  firstName: string;
  twoFactorMethod: string | null;
  institutionId: string | null;
}): Promise<TwoFactorChallenge> {
  const method = user.twoFactorMethod === 'TOTP' ? 'TOTP' : 'EMAIL';
  const challengeToken = await signChallengeToken(user.id);
  const expiresInSeconds = OTP_TTL_MINUTES * 60;

  if (method === 'TOTP') {
    // Nothing to send — the code is generated on the user's own device.
    logger.info('2FA challenge issued (TOTP)', { userId: user.id });
    return { requires2FA: true, method, challengeToken, expiresInSeconds };
  }

  const code = generateNumericCode(6);

  // Retire any outstanding codes first: leaving several live at once would
  // multiply the guessing surface for the same attempt budget.
  await prisma.$transaction([
    prisma.otpCode.updateMany({
      where: { userId: user.id, purpose: 'LOGIN_2FA', consumedAt: null },
      data: { consumedAt: new Date() },
    }),
    prisma.otpCode.create({
      data: {
        userId: user.id,
        purpose: 'LOGIN_2FA',
        codeHash: hashToken(code),
        expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000),
      },
    }),
  ]);

  await sendTwoFactorCodeEmail({
    to: user.email,
    firstName: user.firstName,
    code,
    expiresInMinutes: OTP_TTL_MINUTES,
    institutionId: user.institutionId,
  });

  logger.info('2FA challenge issued (EMAIL)', { userId: user.id });

  return {
    requires2FA: true,
    method,
    challengeToken,
    expiresInSeconds,
    sentTo: maskEmail(user.email),
  };
}

/**
 * Second step of login: exchange a challenge token plus a code for a session.
 * Accepts an emailed OTP, a TOTP code, or a one-time backup code.
 */
export async function verifyTwoFactor(dto: VerifyTwoFactorDtoType, ctx?: SessionContext): Promise<AuthResult> {
  const { userId, challengeId } = verifyChallengeToken(dto.challengeToken);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: LOGIN_SELECT,
  });

  if (!user || !user.twoFactorEnabled) {
    throw new UnauthorizedError('Invalid sign-in session');
  }

  // Re-check the gates: an admin may have suspended the account during the
  // few minutes between the password step and this one.
  assertAccountUsable(user);
  await assertEmailVerifiedIfRequired(user);

  // P6: at most MAX_CHALLENGE_ATTEMPTS codes per challenge, for every method
  // (TOTP and backup codes have no per-code counter of their own).
  if (!(await spendChallengeAttempt(challengeId, user.id))) {
    logger.warn('2FA challenge exhausted, expired or already used', { userId: user.id });
    throw new UnauthorizedError('Too many attempts or this sign-in has expired. Please sign in again.');
  }

  const code = dto.code.trim();
  const accepted =
    (await tryBackupCode(user.id, code)) ||
    (user.twoFactorMethod === 'TOTP'
      ? await tryTotpCode(user.id, code)
      : await tryEmailOtp(user.id, code));

  if (!accepted) {
    logger.warn('2FA verification failed', { userId: user.id, method: user.twoFactorMethod });
    throw new UnauthorizedError('That code is not valid or has expired. Please try again.');
  }

  // P6: a challenge mints one session only, even if two requests race.
  if (!(await consumeChallenge(challengeId))) {
    throw new UnauthorizedError('This sign-in was already completed. Please sign in again.');
  }

  logger.info('2FA verification succeeded', { userId: user.id, method: user.twoFactorMethod });
  return issueSession(user, ctx);
}

async function tryEmailOtp(userId: string, code: string): Promise<boolean> {
  const otp = await prisma.otpCode.findFirst({
    where: { userId, purpose: 'LOGIN_2FA', consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (!otp) return false;

  if (otp.expiresAt < new Date() || otp.attempts >= MAX_OTP_ATTEMPTS) {
    // Burn it so a stale or exhausted code cannot be retried later.
    await prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
    return false;
  }

  if (!safeEqual(otp.codeHash, hashToken(code))) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: otp.attempts + 1 } });
    return false;
  }

  // P6: atomic — a code can be redeemed by one request only.
  const used = await prisma.otpCode.updateMany({
    where: { id: otp.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  return used.count === 1;
}

async function tryTotpCode(userId: string, code: string): Promise<boolean> {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: { twoFactorSecret: true },
  });
  if (!row?.twoFactorSecret) return false;

  let secret: string;
  try {
    secret = decryptSecret(row.twoFactorSecret);
  } catch {
    // A secret that will not decrypt means ENCRYPTION_KEY changed under us.
    // Log loudly: every TOTP user is locked out until it is restored.
    logger.error('Could not decrypt TOTP secret — check ENCRYPTION_KEY', { userId });
    return false;
  }
  // P6: replay block — each 30-second code is accepted once.
  const step = totpStepFor(secret, code);
  if (step === null) return false;
  const fresh = await claimTotpStep(userId, step);
  if (!fresh) logger.warn('TOTP code replay rejected', { userId });
  return fresh;
}

/**
 * Backup codes are tried first on every attempt, and their format (8 chars
 * from a letter-heavy alphabet) cannot collide with a 6-digit OTP or TOTP.
 */
async function tryBackupCode(userId: string, code: string): Promise<boolean> {
  const normalized = normalizeBackupCode(code);
  if (normalized.length !== 8) return false;

  const candidate = await prisma.backupCode.findFirst({
    where: { userId, usedAt: null, codeHash: hashToken(normalized) },
  });
  if (!candidate) return false;

  // P6: atomic single use.
  const used = await prisma.backupCode.updateMany({
    where: { id: candidate.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (used.count !== 1) return false;
  logger.warn('Backup code consumed for sign-in', { userId });
  return true;
}

// ── Refresh Token ──────────────────────────────────────────────────────────────

export async function refreshToken(dto: RefreshDtoType, ctx?: SessionContext): Promise<TokenPair> {
  const tokenHash = hashToken(dto.refreshToken);

  const stored = await prisma.refreshToken.findUnique({
    where: { token: tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      isRevoked: true,
      familyId: true,
      rotatedAt: true,
      user: {
        select: {
          id: true,
          email: true,
          role: true,
          institutionId: true,
          isActive: true,
        },
      },
    },
  });

  if (!stored) {
    throw new UnauthorizedError('Invalid or revoked refresh token');
  }
  if (stored.isRevoked) {
    // P6: a rotated token coming back means two parties hold the same login
    // — revoke the whole family so the thief's copy dies too.
    await handleRevokedTokenPresented(stored);
    throw new UnauthorizedError('Invalid or revoked refresh token');
  }

  if (stored.expiresAt < new Date()) {
    // Cleanup expired token
    await prisma.refreshToken.delete({ where: { id: stored.id }, select: { id: true } });
    throw new UnauthorizedError('Refresh token has expired');
  }

  if (!stored.user.isActive) {
    throw new ForbiddenError('Account has been deactivated');
  }
  // P4: an open student/guardian session ends at the next refresh once sign-in is blocked for fees.
  await assertPortalLoginAllowed(stored.user);
  // Pricing 2026-12-19: and once the school is on a plan without student/parent sign-in.
  await assertPortalIncludedInPlan(stored.user);

  // Rotate refresh token (revoke old, issue new)
  const newRefreshToken = generateRefreshToken();
  const newRefreshTokenHash = hashToken(newRefreshToken);
  const newExpiresAt = refreshTokenExpiry(); // P6: JWT_REFRESH_EXPIRES_IN
  const newSessionId = crypto.randomUUID();
  const familyId = stored.familyId ?? stored.id;

  // P6: atomic revoke — only the request that flips isRevoked false→true may
  // mint the successor. A concurrent second request gets 401, never a twin.
  const rotated = await prisma.$transaction(async (tx) => {
    const claim = await tx.refreshToken.updateMany({
      where: { id: stored.id, isRevoked: false },
      data: { isRevoked: true, rotatedAt: new Date() },
    });
    if (claim.count !== 1) return false;
    await tx.refreshToken.create({
      data: {
        id: newSessionId,
        userId: stored.userId,
        token: newRefreshTokenHash,
        expiresAt: newExpiresAt,
        familyId,
      },
      select: { id: true },
    });
    return true;
  });
  if (!rotated) {
    throw new UnauthorizedError('Invalid or revoked refresh token');
  }
  await recordSessionMeta(newSessionId, ctx);

  const jwtPayload: Omit<JwtPayload, 'iat' | 'exp'> = {
    sub: stored.user.id,
    institutionId: stored.user.institutionId,
    role: stored.user.role,
    email: stored.user.email,
    sessionId: newSessionId,
  };

  const accessToken = signAccessToken(jwtPayload);

  logger.info('Token refreshed', { userId: stored.userId });

  return {
    accessToken,
    refreshToken: newRefreshToken,
  };
}

// ── Logout ────────────────────────────────────────────────────────────────────

export async function logout(refreshTokenValue: string): Promise<void> {
  const tokenHash = hashToken(refreshTokenValue);

  // P6: single atomic statement (no read-then-write window).
  const res = await prisma.refreshToken.updateMany({
    where: { token: tokenHash, isRevoked: false },
    data: { isRevoked: true },
  });
  if (res.count > 0) {
    logger.info('Refresh token revoked on logout');
  }
  // Silently succeed even if token not found (idempotent)
}

/**
 * Free-plan schools have no student/parent portal (feature `parent_portal`).
 * Runs after the password check, so it reveals nothing to a stranger. A broken
 * entitlement lookup lets the user in, like requireFeature does.
 */
async function assertPortalIncludedInPlan(user: { role: string; institutionId: string | null }): Promise<void> {
  if ((user.role !== 'STUDENT' && user.role !== 'GUARDIAN') || !user.institutionId) return;
  let enabled = true;
  try {
    enabled = (await isFeatureEnabled(user.institutionId, 'parent_portal')).enabled;
  } catch (e) {
    logger.error('Portal plan check failed — allowing sign-in', { error: (e as Error).message });
  }
  if (!enabled) {
    throw new AuthRequirementError(
      'PLAN_FEATURE_LOCKED',
      'Your school is on the free plan, which does not include student and parent sign-in. Please contact your school.',
    );
  }
}

