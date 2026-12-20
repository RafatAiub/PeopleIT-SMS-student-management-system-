import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { buildDedupeKey, notify } from '../notifications/notifications.service';
import type { NotificationType } from '../notifications/notifications.dto';
import type { TemplateVars } from '../notifications/renderer';
import { getSmsCapacity, type SmsCapacity } from './smsCapacity';
import { planSmsBatch, type PriorStatus, type SmsUnit } from './schoolSmsBatch.logic';

// =============================================================================
// Parent loop (gap review D): an on-demand school SMS batch (absence SMS after
// attendance, "results are out" after publishing). Goes through the normal
// notify() → queue → sms.channel → sendSms() path, so the school's SMS
// credits are charged per message exactly like every other school SMS.
//
// Before queueing, every (message × recipient) is checked against its
// NotificationDelivery row (same dedupeKey notify() uses), the recipient's
// phone and SMS opt-out, and the credits left — so the reply is an honest
// count and a second press never texts anyone twice.
// =============================================================================

export interface SchoolSmsTarget {
  contextId: string;
  recipientUserIds: string[];
  vars: TemplateVars;
  data?: Record<string, unknown>;
}

export interface SchoolSmsBatchResult {
  /** Messages handed to the SMS queue now. */
  queued: number;
  alreadySent: number;
  noPhone: number;
  optedOut: number;
  blockedNoCredits: number;
}

interface PlannedUnit {
  key: string;
  target: SchoolSmsTarget;
  userId: string;
}

async function planFor(institutionId: string, type: NotificationType, targets: SchoolSmsTarget[], cap: SmsCapacity) {
  const planned: PlannedUnit[] = [];
  const seen = new Set<string>();
  for (const target of targets) {
    for (const userId of new Set(target.recipientUserIds.filter(Boolean))) {
      const key = buildDedupeKey(institutionId, type, userId, 'SMS', target.contextId);
      if (seen.has(key)) continue;
      seen.add(key);
      planned.push({ key, target, userId });
    }
  }
  if (planned.length === 0) {
    return { planned, plan: planSmsBatch([], cap.available) };
  }

  const userIds = [...new Set(planned.map((p) => p.userId))];
  const [users, optOuts, priors] = await Promise.all([
    prisma.user.findMany({ where: { institutionId, id: { in: userIds } }, select: { id: true, phone: true } }),
    prisma.notificationPreference.findMany({
      where: { institutionId, userId: { in: userIds }, type, channel: 'SMS', enabled: false },
      select: { userId: true },
    }),
    prisma.notificationDelivery.findMany({
      where: { institutionId, dedupeKey: { in: planned.map((p) => p.key) } },
      select: { dedupeKey: true, status: true, error: true },
    }),
  ]);
  const phoneOf = new Map(users.map((x) => [x.id, x.phone]));
  const optedOut = new Set(optOuts.map((x) => x.userId));
  const priorOf = new Map(priors.map((x) => [x.dedupeKey, { status: x.status as PriorStatus, error: x.error }]));

  const units: SmsUnit[] = planned.map((p) => ({
    id: p.key,
    hasPhone: Boolean(phoneOf.get(p.userId)?.trim()),
    optedOut: optedOut.has(p.userId),
    prior: priorOf.get(p.key) ?? null,
  }));
  // Usable credits: a plan without SMS can send nothing.
  const available = cap.planIncludesSms ? cap.available : 0;
  return { planned, plan: planSmsBatch(units, available) };
}

const toResult = (plan: ReturnType<typeof planSmsBatch>): SchoolSmsBatchResult => ({
  queued: plan.send.length,
  alreadySent: plan.alreadySent,
  noPhone: plan.noPhone,
  optedOut: plan.optedOut,
  blockedNoCredits: plan.blockedNoCredits,
});

/** Dry run for the prompt: what pressing Send would do right now. */
export async function previewSchoolSmsBatch(
  institutionId: string,
  type: NotificationType,
  targets: SchoolSmsTarget[],
  cap?: SmsCapacity,
): Promise<SchoolSmsBatchResult> {
  const { plan } = await planFor(institutionId, type, targets, cap ?? (await getSmsCapacity(institutionId)));
  return toResult(plan);
}

/** Queue the SMS for everyone the plan allows and report the honest counts. */
export async function sendSchoolSmsBatch(
  institutionId: string,
  type: NotificationType,
  targets: SchoolSmsTarget[],
  cap?: SmsCapacity,
): Promise<SchoolSmsBatchResult> {
  const { planned, plan } = await planFor(institutionId, type, targets, cap ?? (await getSmsCapacity(institutionId)));

  // Staff pressed Send again after an earlier try failed or ran out of
  // credits: put those rows back to QUEUED so the worker may claim them.
  if (plan.reset.length) {
    await prisma.notificationDelivery.updateMany({
      where: { institutionId, dedupeKey: { in: plan.reset }, status: { in: ['FAILED', 'SKIPPED'] } },
      data: { status: 'QUEUED', error: null },
    });
  }

  const sendKeys = new Set(plan.send);
  const byTarget = new Map<SchoolSmsTarget, string[]>();
  for (const p of planned) {
    if (!sendKeys.has(p.key)) continue;
    byTarget.set(p.target, [...(byTarget.get(p.target) ?? []), p.userId]);
  }
  for (const [target, recipientUserIds] of byTarget) {
    await notify({
      institutionId,
      type,
      recipientUserIds,
      contextId: target.contextId,
      channels: ['SMS'],
      data: target.data,
      vars: target.vars,
    });
  }

  const result = toResult(plan);
  logger.info('School SMS batch', { institutionId, type, ...result });
  return result;
}
