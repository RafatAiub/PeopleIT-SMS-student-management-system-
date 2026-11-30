import crypto from 'crypto';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';

// =============================================================================
// P6 (B3) — refresh-token families, 2FA challenge attempt cap, TOTP replay guard
// =============================================================================

// ── Durations ────────────────────────────────────────────────────────────────

const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

/**
 * Parse "7d", "12h", "30m", "45s", "500ms" or a bare number of seconds (the
 * same shapes jsonwebtoken accepts). Returns null for anything else.
 */
export function parseDurationMs(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w)?\s*$/i.exec(raw);
  if (!m) return null;
  const value = Number(m[1]);
  const unit = (m[2] ?? 's').toLowerCase();
  const ms = value * UNIT_MS[unit];
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

const DEFAULT_REFRESH_MS = 7 * UNIT_MS.d;

/** Expiry for a newly issued refresh token, from JWT_REFRESH_EXPIRES_IN (default 7d). */
export function refreshTokenExpiry(now = Date.now()): Date {
  const ms = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN) ?? DEFAULT_REFRESH_MS;
  return new Date(now + ms);
}

// ── Refresh-token families ───────────────────────────────────────────────────

/**
 * Two tabs refreshing the same token at the same moment is normal, so a
 * rotated token presented again within this window is treated as a benign
 * race (that request just gets 401). Later than this, it can only be a copy
 * of the token held by someone else: the whole family is revoked.
 */
export const REUSE_GRACE_MS = 30_000;

/** Revoke every live token that descends from the same login. */
export async function revokeTokenFamily(familyId: string): Promise<number> {
  const res = await prisma.refreshToken.updateMany({
    where: { OR: [{ familyId }, { id: familyId }], isRevoked: false },
    data: { isRevoked: true },
  });
  return res.count;
}

/**
 * Called when a revoked refresh token is presented. Revokes the family when
 * the token was rotated (not merely logged out) longer ago than the grace
 * window. Returns true when the family was revoked.
 */
export async function handleRevokedTokenPresented(stored: {
  id: string;
  userId: string;
  familyId: string | null;
  rotatedAt: Date | null;
}): Promise<boolean> {
  if (!stored.rotatedAt) return false; // logged out / revoked by an admin — just invalid
  if (Date.now() - stored.rotatedAt.getTime() <= REUSE_GRACE_MS) return false;
  const familyId = stored.familyId ?? stored.id;
  const revoked = await revokeTokenFamily(familyId);
  logger.warn('Refresh token reuse detected — whole session family revoked', {
    userId: stored.userId,
    familyId,
    revoked,
  });
  return true;
}

// ── 2FA challenges ───────────────────────────────────────────────────────────

/** Wrong (or right) codes allowed per challenge before a fresh sign-in is needed. */
export const MAX_CHALLENGE_ATTEMPTS = 5;

export function newChallengeId(): string {
  return crypto.randomUUID();
}

export async function createMfaChallenge(id: string, userId: string, expiresAt: Date): Promise<void> {
  // Housekeeping: drop this user's long-dead challenges (keeps the table tiny).
  await prisma.mfaChallenge.deleteMany({ where: { userId, expiresAt: { lt: new Date(Date.now() - 86_400_000) } } });
  await prisma.mfaChallenge.create({ data: { id, userId, expiresAt }, select: { id: true } });
}

/**
 * Atomically spend one attempt on a live challenge. False when the challenge
 * is unknown, expired, already used, or out of attempts.
 */
export async function spendChallengeAttempt(id: string, userId: string): Promise<boolean> {
  const res = await prisma.mfaChallenge.updateMany({
    where: {
      id,
      userId,
      consumedAt: null,
      attempts: { lt: MAX_CHALLENGE_ATTEMPTS },
      expiresAt: { gt: new Date() },
    },
    data: { attempts: { increment: 1 } },
  });
  return res.count === 1;
}

/** Mark the challenge used; false if another request already used it. */
export async function consumeChallenge(id: string): Promise<boolean> {
  const res = await prisma.mfaChallenge.updateMany({
    where: { id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  return res.count === 1;
}

// ── TOTP replay guard ────────────────────────────────────────────────────────

/**
 * Record `step` as the user's last accepted TOTP step, but only if it is newer
 * than the one stored. Returns false when the step was already used (replay).
 * Single statement, so two concurrent requests with the same code cannot both win.
 */
export async function claimTotpStep(userId: string, step: number): Promise<boolean> {
  const affected = await prisma.$executeRaw`
    INSERT INTO "TotpReplayGuard" ("userId", "lastStep", "updatedAt")
    VALUES (${userId}, ${step}, NOW())
    ON CONFLICT ("userId") DO UPDATE
      SET "lastStep" = EXCLUDED."lastStep", "updatedAt" = NOW()
      WHERE "TotpReplayGuard"."lastStep" < EXCLUDED."lastStep"`;
  return affected === 1;
}
