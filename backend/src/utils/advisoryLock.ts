import { prisma } from '../config/prisma';
import { logger } from './logger';

// =============================================================================
// P6 (C2) — run a scheduler tick on ONE instance only.
//
// With 2+ API instances every in-process timer fires on each of them. Jobs
// that send mail/SMS or move money must not run twice at the same moment, so
// the tick body runs inside withAdvisoryLock(key, fn): the first instance takes
// a Postgres transaction-scoped advisory lock and runs fn; the others see the
// lock held and skip this tick (they try again on their next tick).
//
// The lock lives on one pooled connection held by an open transaction for as
// long as fn runs; fn itself uses the normal client. If fn outlives
// `maxHoldMs` the transaction ends, the lock is released and fn keeps going —
// the worst case is the old behaviour (possible overlap), never a deadlock.
// Two-int form (namespace, key) keeps these locks apart from the single-int
// advisory locks used elsewhere (e.g. donations).
// =============================================================================

const NAMESPACE = 'sms-scheduler';

export type LockOutcome<T> = { ran: true; result: T } | { ran: false };

export async function withAdvisoryLock<T>(
  key: string,
  fn: () => Promise<T>,
  opts: { maxHoldMs?: number } = {},
): Promise<LockOutcome<T>> {
  const maxHoldMs = opts.maxHoldMs ?? 30 * 60 * 1000;
  let outcome: LockOutcome<T> = { ran: false };
  let fnError: unknown = null;
  try {
    await prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<Array<{ locked: boolean }>>`
          SELECT pg_try_advisory_xact_lock(hashtext(${NAMESPACE}), hashtext(${key})) AS locked`;
        if (!rows[0]?.locked) {
          logger.debug('Scheduler tick skipped — another instance holds the lock', { key });
          return;
        }
        try {
          outcome = { ran: true, result: await fn() };
        } catch (error) {
          fnError = error;
        }
      },
      { maxWait: 10_000, timeout: maxHoldMs },
    );
  } catch (error) {
    // Transaction timed out (fn ran too long) or the DB was unreachable. If fn
    // already finished, its outcome stands; otherwise report the lock failure.
    if (!outcome.ran && !fnError) throw error;
  }
  if (fnError) throw fnError;
  return outcome;
}
