import type { PushSubscription } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';

// =============================================================================
// Web push subscriptions. One row per device endpoint; the endpoint is unique,
// so a phone that signs in as a different user (or school) moves to them and
// the previous owner stops receiving on that device.
// =============================================================================

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** True when VAPID keys are set; without them push is off and deliveries are SKIPPED. */
export function isPushConfigured(): boolean {
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

export function publicKey(): string | null {
  return isPushConfigured() ? env.VAPID_PUBLIC_KEY ?? null : null;
}

/** A user keeps at most this many devices; the least recently seen one is dropped. */
export const MAX_DEVICES_PER_USER = 10;

/** The sign-in family (RefreshToken.familyId) of the caller's current session, if known. */
async function familyOf(userId: string, sessionId: string | undefined): Promise<string | null> {
  if (!sessionId) return null;
  const row = await prisma.refreshToken.findFirst({ where: { id: sessionId, userId }, select: { familyId: true } });
  return row ? row.familyId ?? sessionId : null;
}

export async function upsertSubscription(
  institutionId: string,
  userId: string,
  sub: PushSubscriptionInput,
  userAgent?: string,
  sessionId?: string,
): Promise<void> {
  const data = {
    institutionId,
    userId,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    userAgent: userAgent?.slice(0, 300) ?? null,
    sessionFamilyId: await familyOf(userId, sessionId),
    lastUsedAt: new Date(),
  };
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { endpoint: sub.endpoint, ...data },
    update: data,
  });
  // Cap devices per user so one account can't make the worker fan out to thousands of endpoints.
  const extra = await prisma.pushSubscription.findMany({
    where: { userId },
    orderBy: [{ lastUsedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    skip: MAX_DEVICES_PER_USER,
    select: { id: true },
  });
  if (extra.length > 0) await prisma.pushSubscription.deleteMany({ where: { id: { in: extra.map((r) => r.id) } } });
}

/**
 * Keeps only devices whose sign-in is still live (a non-revoked, unexpired
 * refresh token in the same family). Devices registered without a known
 * session (sessionFamilyId null) are kept.
 */
async function withLiveSession<T extends { sessionFamilyId: string | null }>(rows: T[]): Promise<T[]> {
  const families = [...new Set(rows.map((r) => r.sessionFamilyId).filter((f): f is string => Boolean(f)))];
  if (families.length === 0) return rows;
  const live = await prisma.refreshToken.findMany({
    where: { familyId: { in: families }, isRevoked: false, expiresAt: { gt: new Date() } },
    select: { familyId: true },
    distinct: ['familyId'],
  });
  const ok = new Set(live.map((r) => r.familyId));
  return rows.filter((r) => r.sessionFamilyId === null || ok.has(r.sessionFamilyId));
}

/** Removes the caller's own row only; another user's endpoint is left alone. */
export async function removeSubscription(institutionId: string, userId: string, endpoint: string): Promise<void> {
  await prisma.pushSubscription.deleteMany({ where: { institutionId, userId, endpoint } });
}

export async function listForUser(institutionId: string, userId: string): Promise<PushSubscription[]> {
  return withLiveSession(await prisma.pushSubscription.findMany({ where: { institutionId, userId } }));
}

/** Which of these active users (in this school) have at least one device registered. One query per notify() call. */
export async function usersWithPush(institutionId: string, userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const rows = await prisma.pushSubscription.findMany({
    // Deactivated, suspended or trashed users never get a push.
    where: { institutionId, userId: { in: userIds }, user: { isActive: true, status: 'ACTIVE', deletedAt: null } },
    select: { userId: true, sessionFamilyId: true },
  });
  return new Set((await withLiveSession(rows)).map((r) => r.userId));
}

/** Called when the push service says the subscription is gone or invalid (404/410/401/403). */
export async function deleteByEndpoint(endpoint: string): Promise<void> {
  await prisma.pushSubscription.deleteMany({ where: { endpoint } });
}

export async function markUsed(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await prisma.pushSubscription.updateMany({ where: { id: { in: ids } }, data: { lastUsedAt: new Date() } });
}
