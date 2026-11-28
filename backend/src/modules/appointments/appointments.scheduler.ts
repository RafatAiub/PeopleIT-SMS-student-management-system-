import { logger } from '../../utils/logger';
import { runAppointmentReminders } from './appointments.reminders';

// =============================================================================
// T9 appointment reminder scheduler — in-process timer (same pattern as
// crm/crm.scheduler.ts). Every 5 minutes. Started from server.ts only when
// BACKGROUND_JOBS is on; double sends are impossible anyway (claimed rows).
// =============================================================================

const TICK_MS = 5 * 60 * 1000;
const STARTUP_DELAY_MS = 90 * 1000;

let timer: NodeJS.Timeout | null = null;
let running = false;

export function startAppointmentReminderJob() {
  if (timer) return;
  const tick = () => {
    if (running) return;
    running = true;
    runAppointmentReminders(new Date())
      .catch((error) => logger.error('Appointment reminder scan crashed', { error: error instanceof Error ? error.message : String(error) }))
      .finally(() => {
        running = false;
      });
  };
  timer = setTimeout(() => {
    tick();
    timer = setInterval(tick, TICK_MS);
    timer.unref();
  }, STARTUP_DELAY_MS);
  timer.unref();
}

export function stopAppointmentReminderJob() {
  if (timer) clearTimeout(timer);
  timer = null;
}
