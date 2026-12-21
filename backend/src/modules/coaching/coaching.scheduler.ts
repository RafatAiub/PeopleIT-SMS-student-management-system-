import { logger } from '../../utils/logger';
import { withAdvisoryLock } from '../../utils/advisoryLock';
import { dhakaDateKey, dhakaHour } from '../crm/crm.logic';
import { runAllCoachingReminders } from './coaching.reminders';

// =============================================================================
// Coaching mode — daily instalment SMS follow-up at about 10:00 Asia/Dhaka.
// In-process timer (same pattern as crm.scheduler.ts); started from server.ts
// only when BACKGROUND_JOBS is on. One instance runs it (advisory lock) and
// every instalment stamp is claimed before sending, so nobody is texted twice.
// =============================================================================

const CHECK_MS = 30 * 60 * 1000;
export const REMINDER_HOUR = 10;

let timer: NodeJS.Timeout | null = null;
let lastRunDay: string | null = null;

export function startCoachingReminderJob() {
  if (timer) return;
  const tick = () => {
    const now = new Date();
    const day = dhakaDateKey(now);
    if (lastRunDay === day || dhakaHour(now) < REMINDER_HOUR) return;
    lastRunDay = day;
    withAdvisoryLock('coaching-instalment-reminders', () => runAllCoachingReminders(now))
      .then((r) => r.ran && logger.info('Coaching instalment reminders done', r.result))
      .catch((error) => {
        lastRunDay = null; // retry on the next tick
        logger.error('Coaching instalment reminders crashed', { error: error instanceof Error ? error.message : String(error) });
      });
  };
  timer = setInterval(tick, CHECK_MS);
  timer.unref();
}

export function stopCoachingReminderJob() {
  if (timer) clearInterval(timer);
  timer = null;
}
