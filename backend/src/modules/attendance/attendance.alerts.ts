import type { NotificationChannel } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { notifySafe } from '../notifications/notifications.service';
import { assertCanSendSchoolSms, getSmsCapacity, type SmsCapacity } from '../sms-credits/smsCapacity';
import { previewSchoolSmsBatch, sendSchoolSmsBatch, type SchoolSmsBatchResult, type SchoolSmsTarget } from '../sms-credits/schoolSmsBatch';
import { absenceAlertContextId, normalizeAttendanceDate } from './attendance.logic';
import { assertTeacherSection } from './attendance.scope';

/**
 * Sends ABSENCE_ALERT through the notifications `notify()` path (instead of
 * the old feeReminders queue job).
 *
 * Recipients: every linked guardian that has a login (IN_APP + SMS). When a
 * student has no guardian account, the alert falls back to the student's own
 * account over SMS — exactly what the old queue worker did.
 *
 * Dedupe: contextId = `${studentId}:${date ISO}` (same format the old worker
 * used), so NotificationDelivery.dedupeKey makes a second alert for the same
 * student/day/recipient/channel a no-op even if the sheet is re-submitted.
 * Fire-and-forget: never fails or delays the attendance save.
 *
 * Parent loop (gap review D): `channels` narrows what goes out. The register
 * page saves with in-app only and then asks "send SMS to their parents?";
 * the SMS half is sent by sendSectionAbsenceSms() below.
 */
export async function sendAbsenceAlerts(
  institutionId: string,
  normalizedDate: Date,
  studentIds: string[],
  channels: NotificationChannel[] = ['IN_APP', 'SMS'],
): Promise<void> {
  if (studentIds.length === 0 || channels.length === 0) return;
  try {
    const students = await prisma.student.findMany({
      where: { institutionId, id: { in: studentIds } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        userId: true,
        guardians: { select: { guardian: { select: { userId: true } } } },
      },
    });

    const dateLabel = normalizedDate.toDateString();
    const studentChannels = channels.filter((c) => c === 'SMS');
    for (const s of students) {
      const guardianUserIds = s.guardians
        .map((g) => g.guardian?.userId)
        .filter((id): id is string => Boolean(id));
      const vars = { studentName: `${s.firstName} ${s.lastName}`.trim(), date: dateLabel };
      const contextId = absenceAlertContextId(s.id, normalizedDate);

      if (guardianUserIds.length > 0) {
        notifySafe({
          institutionId,
          type: 'ABSENCE_ALERT',
          recipientUserIds: guardianUserIds,
          contextId,
          channels,
          data: { link: '/attendance', studentId: s.id },
          vars,
        });
      } else if (s.userId && studentChannels.length > 0) {
        notifySafe({
          institutionId,
          type: 'ABSENCE_ALERT',
          recipientUserIds: [s.userId],
          contextId,
          channels: studentChannels,
          data: { link: '/attendance' },
          vars,
        });
      } else if (!s.userId && guardianUserIds.length === 0) {
        logger.warn('Absence alert skipped: no guardian or student account', { studentId: s.id });
      }
    }
  } catch (error) {
    logger.error('Failed to send absence alerts', {
      institutionId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

// ── Parent loop: preview + on-demand SMS for one register ───────────────────

export interface SectionDayQuery {
  className: string;
  sectionName: string;
  /** YYYY-MM-DD (or any date string; normalised like the register save). */
  date: string;
}

export interface AbsencePreview {
  absent: number;
  /** Accounts that would get the SMS (guardians, or the student when no guardian has a login). */
  recipients: number;
  /** Of those, how many have a phone number on file. */
  withPhone: number;
  /** What pressing Send would do right now (queued = would be sent). */
  plan: SchoolSmsBatchResult;
  sms: SmsCapacity;
}

export interface AbsenceSmsResult extends SchoolSmsBatchResult {
  absent: number;
}

interface Actor {
  userId: string;
  role: string;
}

/**
 * Saved ABSENT rows for one class/section/day, tenant-scoped (teachers: own
 * sections only), as SMS targets that mirror sendAbsenceAlerts(): guardians
 * with a login, else the student's own account; same contextId and vars, so
 * the dedupe key matches the automatic path.
 */
async function sectionAbsenceTargets(institutionId: string, q: SectionDayQuery, actor: Actor) {
  if (actor.role === 'TEACHER') await assertTeacherSection(institutionId, actor.userId, q.className, q.sectionName);
  const date = normalizeAttendanceDate(new Date(q.date));
  const rows = await prisma.attendance.findMany({
    where: {
      institutionId,
      date,
      status: 'ABSENT',
      student: { institutionId, class: { name: q.className }, section: { name: q.sectionName } },
    },
    select: {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          userId: true,
          guardians: { select: { guardian: { select: { userId: true } } } },
        },
      },
    },
  });
  const dateLabel = date.toDateString();
  const targets: SchoolSmsTarget[] = [];
  for (const { student: s } of rows) {
    const g = s.guardians.map((x) => x.guardian?.userId).filter((id): id is string => Boolean(id));
    const recipientUserIds = g.length ? g : s.userId ? [s.userId] : [];
    targets.push({
      contextId: absenceAlertContextId(s.id, date),
      recipientUserIds,
      vars: { studentName: `${s.firstName} ${s.lastName}`.trim(), date: dateLabel },
      data: { link: '/attendance', studentId: s.id },
    });
  }
  const recipientIds = [...new Set(targets.flatMap((t) => t.recipientUserIds))];
  return { absent: rows.length, targets, recipientIds };
}

export async function absenceAlertPreview(institutionId: string, q: SectionDayQuery, actor: Actor): Promise<AbsencePreview> {
  const { absent, targets, recipientIds } = await sectionAbsenceTargets(institutionId, q, actor);
  const sms = await getSmsCapacity(institutionId);
  const [withPhone, plan] = await Promise.all([
    recipientIds.length
      ? prisma.user.count({ where: { institutionId, id: { in: recipientIds }, phone: { not: null } } })
      : Promise.resolve(0),
    previewSchoolSmsBatch(institutionId, 'ABSENCE_ALERT', targets, sms),
  ]);
  return { absent, recipients: recipientIds.length, withPhone, plan, sms };
}

/**
 * "Send SMS to their parents" — the SMS half of ABSENCE_ALERT for every
 * student saved ABSENT in that register. Same template and dedupe key as the
 * automatic path, so pressing it twice (or after an automatic send) never
 * texts a parent twice; an earlier failed / no-credit try is retried.
 * Plan lock → 402, no credits at all → 400. Returns honest counts.
 */
export async function sendSectionAbsenceSms(institutionId: string, q: SectionDayQuery, actor: Actor): Promise<AbsenceSmsResult> {
  const { absent, targets } = await sectionAbsenceTargets(institutionId, q, actor);
  if (absent === 0) return { absent: 0, queued: 0, alreadySent: 0, noPhone: 0, optedOut: 0, blockedNoCredits: 0 };
  const cap = await assertCanSendSchoolSms(institutionId);
  const r = await sendSchoolSmsBatch(institutionId, 'ABSENCE_ALERT', targets, cap);
  logger.info('Absence SMS sent on request', { institutionId, absent, by: actor.userId, ...r });
  return { absent, ...r };
}
