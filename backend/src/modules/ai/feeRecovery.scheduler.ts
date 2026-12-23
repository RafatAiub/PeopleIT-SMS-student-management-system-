import { logger } from '../../utils/logger';
import { withAdvisoryLock } from '../../utils/advisoryLock';
import { dhakaDateKey, dhakaHour } from '../crm/crm.logic';
import { runAutoPrepareAll } from './feeRecovery.service';

// =============================================================================
// AI fee recovery — daily auto-prepare at about 09:00 Asia/Dhaka for schools
// that switched it on (AiSettings.feeRecovery.autoPrepare). It only PREPARES
// drafts so they wait for staff in the morning; it never sends an SMS.
// In-process timer (same pattern as coaching.scheduler.ts); started from
// server.ts only when BACKGROUND_JOBS is on; one instance runs it (lock).
// =============================================================================

const CHECK_MS = 30 * 60 * 1000;
export const PREPARE_HOUR = 9;

let timer: NodeJS.Timeout | null = null;
let lastRunDay: string | null = null;

export function startFeeRecoveryJob() {
  if (timer) return;
  const tick = () => {
    const now = new Date();
    const day = dhakaDateKey(now);
    if (lastRunDay === day || dhakaHour(now) < PREPARE_HOUR) return;
    lastRunDay = day;
    withAdvisoryLock('ai-fee-recovery-auto-prepare', () => runAutoPrepareAll(now))
      .then((r) => r.ran && logger.info('AI fee recovery auto-prepare done', r.result))
      .catch((error) => {
        lastRunDay = null; // retry on the next tick
        logger.error('AI fee recovery auto-prepare crashed', { error: error instanceof Error ? error.message : String(error) });
      });
  };
  timer = setInterval(tick, CHECK_MS);
  timer.unref();
}

export function stopFeeRecoveryJob() {
  if (timer) clearInterval(timer);
  timer = null;
}
