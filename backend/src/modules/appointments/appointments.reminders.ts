import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { isModuleEnabled } from '../institution/modules.service';
import { remindersDue, type ReminderKind } from './appointments.logic';
import { getSettings, notifyReminder } from './appointments.service';

// =============================================================================
// T9 appointment reminders (24h and 1h before). Called every 5 minutes by
// appointments.scheduler.ts (BACKGROUND_JOBS only) and directly by tests.
//
// Idempotent twice over: each reminder is claimed with a conditional UPDATE
// (reminder24SentAt / reminder1SentAt IS NULL), so two app instances or a
// re-run can never send it again; and the notification dedupe key carries
// `${appointmentId}:${kind}`.
// =============================================================================

export async function runAppointmentReminders(now = new Date()): Promise<{ sent: number; skipped: number }> {
  const horizon = new Date(now.getTime() + 24 * 3_600_000);
  const rows = await prisma.appointment.findMany({
    where: {
      status: 'CONFIRMED',
      startAt: { gt: now, lte: horizon },
      OR: [{ reminder24SentAt: null }, { reminder1SentAt: null }],
    },
    take: 2000,
    orderBy: { startAt: 'asc' },
  });
  let sent = 0;
  let skipped = 0;
  const schoolOk = new Map<string, Awaited<ReturnType<typeof getSettings>> | null>();
  for (const a of rows) {
    const due = remindersDue(a, now);
    if (due.length === 0) continue;
    if (!schoolOk.has(a.institutionId)) {
      const on = await isModuleEnabled(a.institutionId, 'appointments').catch(() => false);
      const s = on ? await getSettings(a.institutionId) : null;
      schoolOk.set(a.institutionId, s && s.remindersEnabled ? s : null);
    }
    const settings = schoolOk.get(a.institutionId);
    // The 1h reminder supersedes a missed 24h one — never send both at once.
    const kind: ReminderKind = due.includes('1h') ? '1h' : '24h';
    const field = kind === '1h' ? 'reminder1SentAt' : 'reminder24SentAt';
    const claim = await prisma.appointment.updateMany({
      where: { id: a.id, status: 'CONFIRMED', [field]: null },
      data: kind === '1h' ? { reminder1SentAt: now, reminder24SentAt: a.reminder24SentAt ?? now } : { reminder24SentAt: now },
    });
    if (claim.count === 0) continue;
    if (!settings) {
      skipped++; // module or reminders off: claimed so it isn't retried every 5 minutes
      continue;
    }
    try {
      await notifyReminder(a, settings, kind);
      sent++;
    } catch (error) {
      logger.error('Appointment reminder failed', { appointmentId: a.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (sent || skipped) logger.info('Appointment reminders', { sent, skipped });
  return { sent, skipped };
}
