import { prisma } from '../../config/prisma';
import { isSmsConfigured } from '../../utils/sms.service';
import { isFeatureEnabled } from '../saas/entitlements.service';
import { PlanRestrictionError } from '../saas/entitlements.middleware';
import { BadRequestError } from '../../utils/AppError';
import { creditsEnforced, getFreeAllowance } from './smsWallet.service';
import { dhakaMonthKey, freeRemaining } from './smsCredits.logic';

// =============================================================================
// Parent loop (gap review D): "can this school send N school SMS right now?"
// Read-only (no wallet is created). Used by the absence-alert and
// results-published prompts so staff see the plan lock and credits before
// pressing Send. The real deduction still happens per message in sendSms().
// =============================================================================

export interface SmsCapacity {
  /** The plan includes SMS (free plan: locked). */
  planIncludesSms: boolean;
  /** A real gateway is configured (otherwise messages are logged as SKIPPED). */
  smsLive: boolean;
  /** Credits are deducted (SMS_CREDITS_ENFORCED). */
  enforced: boolean;
  balance: number;
  freeRemaining: number;
  /** balance + free this month; null when credits are not enforced. */
  available: number | null;
}

export async function getSmsCapacity(institutionId: string, now: Date = new Date()): Promise<SmsCapacity> {
  const [feature, wallet, allowance] = await Promise.all([
    isFeatureEnabled(institutionId, 'sms').catch(() => ({ enabled: true })),
    prisma.smsWallet.findUnique({ where: { institutionId }, select: { balance: true, freeMonth: true, freeUsed: true } }),
    getFreeAllowance(institutionId),
  ]);
  const balance = wallet?.balance ?? 0;
  const free = wallet ? freeRemaining(wallet, allowance, dhakaMonthKey(now)) : allowance;
  const enforced = creditsEnforced();
  return {
    planIncludesSms: feature.enabled,
    smsLive: isSmsConfigured(),
    enforced,
    balance,
    freeRemaining: free,
    available: enforced ? balance + free : null,
  };
}

/** Throws 402 (plan) or 400 (no credits at all) before any school SMS is queued. */
export async function assertCanSendSchoolSms(institutionId: string): Promise<SmsCapacity> {
  const cap = await getSmsCapacity(institutionId);
  if (!cap.planIncludesSms) throw new PlanRestrictionError('SMS messaging is not included in your current plan.');
  if (cap.available !== null && cap.available <= 0) {
    throw new BadRequestError('Your school has no SMS credits left. Buy credits on the SMS Credits page.');
  }
  return cap;
}
