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

export async function upsertSubscription(
  institutionId: string,
  userId: string,
  sub: PushSubscriptionInput,
  userAgent?: string,
): Promise<void> {
  const data = {
    institutionId,
    userId,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    userAgent: userAgent?.slice(0, 300) ?? null,
  };
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { endpoint: sub.endpoint, ...data },
    update: data,
  });
}

/** Removes the caller's own row only; another user's endpoint is left alone. */
export async function removeSubscription(institutionId: string, userId: string, endpoint: string): Promise<void> {
  await prisma.pushSubscription.deleteMany({ where: { institutionId, userId, endpoint } });
}

export function listForUser(institutionId: string, userId: string): Promise<PushSubscription[]> {
  return prisma.pushSubscription.findMany({ where: { institutionId, userId } });
}

/** Which of these active users (in this school) have at least one device registered. One query per notify() call. */
export async function usersWithPush(institutionId: string, userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const rows = await prisma.pushSubscription.findMany({
    // Deactivated, suspended or trashed users never get a push.
    where: { institutionId, userId: { in: userIds }, user: { isActive: true, status: 'ACTIVE', deletedAt: null } },
    select: { userId: true },
    distinct: ['userId'],
  });
  return new Set(rows.map((r) => r.userId));
}

/** Called when the push service says the endpoint is gone (404/410). */
export async function deleteByEndpoint(endpoint: string): Promise<void> {
  await prisma.pushSubscription.deleteMany({ where: { endpoint } });
}

export async function markUsed(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await prisma.pushSubscription.updateMany({ where: { id: { in: ids } }, data: { lastUsedAt: new Date() } });
}
