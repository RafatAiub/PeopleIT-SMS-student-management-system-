// =============================================================================
// Parent loop (gap review D): plan an on-demand school SMS batch — pure.
// Decides, before anything is queued, who gets a text and why the others
// don't, so staff see an honest result and pressing Send twice never
// re-texts a parent. Tested by tests/mobilenav-sms-batch.test.ts.
// =============================================================================

export type PriorStatus = 'QUEUED' | 'SENT' | 'FAILED' | 'SKIPPED';

export interface PriorDelivery {
  status: PriorStatus;
  error: string | null;
}

/** One (message × recipient): its NotificationDelivery dedupeKey is the id. */
export interface SmsUnit {
  id: string;
  hasPhone: boolean;
  optedOut: boolean;
  /** The delivery row already stored for this dedupeKey, if any. */
  prior: PriorDelivery | null;
}

export interface SmsBatchPlan {
  /** Unit ids to queue now, in input order. */
  send: string[];
  /** Of `send`, rows from an earlier failed/skipped try that must go back to QUEUED. */
  reset: string[];
  /** No usable phone (none on file, or an earlier try found it invalid). */
  noPhone: number;
  optedOut: number;
  /** Sent before, or still waiting in the queue — never sent twice. */
  alreadySent: number;
  /** Reachable but beyond the school's SMS credits. */
  blockedNoCredits: number;
}

const NOT_RETRYABLE = /opted out|no phone|no sms address|invalid_number|invalid bd mobile/i;

/** An earlier try that may be sent again when staff press Send again. */
export function isRetryablePrior(prior: PriorDelivery | null): boolean {
  if (!prior) return false;
  if (prior.status === 'FAILED') return true;
  if (prior.status === 'SKIPPED') return !NOT_RETRYABLE.test(prior.error ?? '');
  return false;
}

/**
 * @param available credits the school can spend now (balance + free left);
 *   null when credits are not enforced. One credit per message is assumed;
 *   the wallet still has the final say per message when it is sent.
 */
export function planSmsBatch(units: SmsUnit[], available: number | null): SmsBatchPlan {
  const plan: SmsBatchPlan = { send: [], reset: [], noPhone: 0, optedOut: 0, alreadySent: 0, blockedNoCredits: 0 };
  let budget = available === null ? Infinity : Math.max(0, available);

  for (const unit of units) {
    const prior = unit.prior;
    if (prior && (prior.status === 'SENT' || prior.status === 'QUEUED')) {
      plan.alreadySent++;
      continue;
    }
    if (unit.optedOut || (prior?.status === 'SKIPPED' && /opted out/i.test(prior.error ?? ''))) {
      plan.optedOut++;
      continue;
    }
    if (!unit.hasPhone || (prior && !isRetryablePrior(prior))) {
      plan.noPhone++;
      continue;
    }
    if (budget <= 0) {
      plan.blockedNoCredits++;
      continue;
    }
    budget--;
    plan.send.push(unit.id);
    if (prior) plan.reset.push(unit.id);
  }
  return plan;
}
