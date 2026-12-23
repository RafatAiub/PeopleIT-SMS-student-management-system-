import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { sendSms } from '../../utils/sms.service';
import { getSmsCapacity } from '../sms-credits/smsCapacity';
import { isModuleEnabled } from '../institution/modules.service';
import { lastRemindedMap, markReminded } from '../fee-dues/reminders.service';
import { getFeeRecoverySettings } from '../ai/ai.settings.service';
import { dhakaDateKey } from '../crm/crm.logic';
import { addDays, guardianPhone, OVERDUE_WINDOW_DAYS, REMIND_DAYS_BEFORE, reminderDue, reminderText, ymd, type ReminderKind } from './coaching.logic';

// =============================================================================
// Coaching mode — automatic SMS follow-up for course-fee instalments.
//
// Only batches with `smsReminders` on. Per instalment invoice: one "due soon"
// SMS (3 days before → due day) and one "overdue" SMS (day after → 7 days
// later), only while the invoice is still open. Each send goes through
// sendSms() with the school's institutionId, so it is charged to the school's
// SMS credits and logged in SmsMessage exactly like every other school SMS.
//
// Idempotent: the stamp (dueReminderAt / overdueReminderAt) is claimed with a
// conditional update before sending, so two runs (two API instances, or the
// daily job plus "Send now") never text the same instalment twice. A send that
// did not go out (no credits, gateway off, failure) releases the stamp, so it
// is retried on a later run inside the short window — never for ever.
//
// Counts are honest: `sent` = the gateway accepted it; `skipped` = nothing
// was transmitted (no credits / SMS switched off); `failed` = gateway error.
//
// Shared fee-SMS gap (ai-fee-recovery): a student whose family got a fee SMS
// from any route (dues page, AI fee recovery, an earlier instalment) within
// the school's `minDaysBetween` days is not texted (`recentlyReminded`); the
// instalment stays unstamped so a later run inside its window can still send.
// A sent reminder stamps StudentFeeStatus.lastRemindedAt for the others.
// =============================================================================

export interface ReminderRunResult {
  dryRun: boolean;
  /** The plan does not include SMS: nothing was attempted. */
  planLocked: boolean;
  /** Instalments that need a reminder today. */
  due: number;
  sent: number;
  skipped: number;
  failed: number;
  noPhone: number;
  /** Claimed by a parallel run first. */
  alreadySent: number;
  /** Not texted: the family had a fee SMS inside the shared reminder gap. */
  recentlyReminded: number;
}

const empty = (dryRun: boolean): ReminderRunResult => ({ dryRun, planLocked: false, due: 0, sent: 0, skipped: 0, failed: 0, noPhone: 0, alreadySent: 0, recentlyReminded: 0 });

const stampField = (kind: ReminderKind) => (kind === 'DUE' ? 'dueReminderAt' : 'overdueReminderAt');

export async function runCoachingReminders(
  institutionId: string,
  opts: { dryRun?: boolean; now?: Date } = {},
): Promise<ReminderRunResult> {
  const dryRun = Boolean(opts.dryRun);
  const now = opts.now ?? new Date();
  const today = dhakaDateKey(now);
  const out = empty(dryRun);

  const links = await prisma.coachingEnrolmentInvoice.findMany({
    where: {
      institutionId,
      dueDate: { gte: new Date(`${addDays(today, -OVERDUE_WINDOW_DAYS)}T00:00:00Z`), lte: new Date(`${addDays(today, REMIND_DAYS_BEFORE)}T00:00:00Z`) },
      OR: [{ dueReminderAt: null }, { overdueReminderAt: null }],
      enrolment: { institutionId, status: 'ACTIVE', batch: { institutionId, smsReminders: true, isActive: true } },
    },
    include: { enrolment: { select: { studentId: true, batch: { select: { course: true } } } } },
    take: 5000,
  });
  if (!links.length) return out;

  const invoices = await prisma.invoice.findMany({
    where: { institutionId, id: { in: links.map((l) => l.invoiceId) } },
    select: { id: true, status: true, dueAmount: true },
  });
  const invOf = new Map(invoices.map((i) => [i.id, i]));
  const todo = links
    .map((l) => {
      const inv = invOf.get(l.invoiceId);
      const kind = inv ? reminderDue({ dueDate: ymd(l.dueDate), dueReminderAt: l.dueReminderAt, overdueReminderAt: l.overdueReminderAt }, inv.status, today) : null;
      return kind && inv ? { link: l, inv, kind } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  out.due = todo.length;
  if (!todo.length) return out;

  const cap = await getSmsCapacity(institutionId, now);
  if (!cap.planIncludesSms) return { ...out, planLocked: true };

  const studentIds = [...new Set(todo.map((t) => t.link.enrolment.studentId))];
  const [students, school] = await Promise.all([
    prisma.student.findMany({
      where: { institutionId, id: { in: studentIds } },
      select: { id: true, firstName: true, lastName: true, phone: true, guardians: { select: { isPrimary: true, guardian: { select: { phone: true } } } } },
    }),
    prisma.institution.findUnique({ where: { id: institutionId }, select: { name: true } }),
  ]);
  const stuOf = new Map(students.map((s) => [s.id, s]));
  const { minDaysBetween } = await getFeeRecoverySettings(institutionId);
  const lastReminded = await lastRemindedMap(institutionId, studentIds);
  const gapMs = minDaysBetween * 86_400_000;

  for (const t of todo) {
    const s = stuOf.get(t.link.enrolment.studentId);
    const phone = s ? guardianPhone(s.guardians.map((g) => ({ isPrimary: g.isPrimary, phone: g.guardian.phone })), s.phone) : null;
    if (!phone) {
      out.noPhone++;
      continue;
    }
    const last = lastReminded.get(t.link.enrolment.studentId);
    if (gapMs > 0 && last && now.getTime() - last.getTime() < gapMs) {
      out.recentlyReminded++;
      continue;
    }
    if (dryRun) continue;
    const field = stampField(t.kind);
    const claimed = await prisma.coachingEnrolmentInvoice.updateMany({
      where: { id: t.link.id, institutionId, [field]: null },
      data: { [field]: now },
    });
    if (claimed.count === 0) {
      out.alreadySent++;
      continue;
    }
    const due = Number(t.inv.dueAmount);
    const text = reminderText(t.kind, {
      school: school?.name ?? '',
      student: s ? `${s.firstName} ${s.lastName}` : '',
      course: t.link.enrolment.batch.course,
      amount: due > 0 ? due : Number(t.link.amount),
      dueDate: ymd(t.link.dueDate),
    });
    let status: 'SENT' | 'SKIPPED' | 'FAILED' = 'FAILED';
    try {
      status = (await sendSms(phone, text, { institutionId, purpose: 'FEE_REMINDER', sourceRef: t.inv.id })).status;
    } catch (error) {
      logger.error('Coaching reminder: send threw', { institutionId, invoiceId: t.inv.id, error: (error as Error).message });
    }
    if (status === 'SENT') {
      out.sent++;
      lastReminded.set(t.link.enrolment.studentId, now);
      await markReminded(institutionId, [t.link.enrolment.studentId], now).catch((error) =>
        logger.error('Coaching reminder: could not stamp lastRemindedAt', { institutionId, error: (error as Error).message }),
      );
      continue;
    }
    if (status === 'SKIPPED') out.skipped++;
    else out.failed++;
    // Not delivered: release the stamp so a later run inside the window retries.
    await prisma.coachingEnrolmentInvoice.updateMany({ where: { id: t.link.id, institutionId, [field]: now }, data: { [field]: null } });
  }
  if (!dryRun) logger.info('Coaching reminders run', { institutionId, ...out });
  return out;
}

/** Daily job body: every school that has a batch with reminders on and the module switched on. */
export async function runAllCoachingReminders(now: Date = new Date()) {
  const schools = await prisma.coachingBatch.findMany({
    where: { smsReminders: true, isActive: true },
    select: { institutionId: true },
    distinct: ['institutionId'],
  });
  const totals = { schools: 0, sent: 0, skipped: 0, failed: 0, noPhone: 0 };
  for (const { institutionId } of schools) {
    try {
      if (!(await isModuleEnabled(institutionId, 'coaching'))) continue;
      const r = await runCoachingReminders(institutionId, { now });
      totals.schools++;
      totals.sent += r.sent;
      totals.skipped += r.skipped;
      totals.failed += r.failed;
      totals.noPhone += r.noPhone;
    } catch (error) {
      logger.error('Coaching reminders: school failed', { institutionId, error: (error as Error).message });
    }
  }
  return totals;
}
