import { logger } from '../../utils/logger';
import { runFileCleanup } from './files.service';

// =============================================================================
// T16 daily file cleanup — in-process timer (same pattern as
// trash/trash.scheduler.ts). Started from server.ts only when BACKGROUND_JOBS
// is on. Idempotent: a second instance finds nothing left to delete.
//   - PENDING uploads older than 24 h (never completed) → row + object removed
//   - DELETED files older than 30 days (trash window over) → row + object removed
// =============================================================================

const DAY_MS = 24 * 60 * 60 * 1000;
const STARTUP_DELAY_MS = 7 * 60 * 1000;

let timer: NodeJS.Timeout | null = null;

export function startFileCleanupJob() {
  if (timer) return;
  const run = () =>
    runFileCleanup().catch((error) => {
      logger.error('File cleanup job crashed', { error: error instanceof Error ? error.message : String(error) });
    });
  timer = setTimeout(() => {
    run();
    timer = setInterval(run, DAY_MS);
    timer.unref();
  }, STARTUP_DELAY_MS);
  timer.unref();
}

export function stopFileCleanupJob() {
  if (timer) clearTimeout(timer);
  timer = null;
}
