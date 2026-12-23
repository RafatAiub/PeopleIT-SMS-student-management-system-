import { EventAudience, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { ForbiddenError, NotFoundError, ValidationError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { notifySafe } from '../notifications/notifications.service';
import { answerRoles, describeWhen } from './event.service';
import type { RsvpDtoType } from './rsvp.dto';

// =============================================================================
// event-rsvp: answers (Going / Maybe / Not going + headcount), capacity,
// deadline, volunteer slots, and the staff list / CSV / reminder.
//
// Parents usually sign in with the student's login, so a GUARDIANS event also
// accepts answers from student accounts; that answer is the family's answer.
// Every query is scoped by institutionId; an event of another school is 404.
// =============================================================================

export interface RsvpCtx {
  institutionId: string;
  userId: string;
  role: string;
}

export function canAnswer(role: string, audience: EventAudience[]): boolean {
  return answerRoles(audience).includes(role as UserRole);
}

/** Closed once the deadline has passed, or once the event's last day is over. */
export function isClosed(e: { rsvpDeadline: Date | null; endDate: Date }, now = new Date()): boolean {
  if (e.rsvpDeadline && now.getTime() > e.rsvpDeadline.getTime()) return true;
  const dayAfterEnd = e.endDate.getTime() + 24 * 60 * 60 * 1000;
  return now.getTime() >= dayAfterEnd;
}

async function findEvent(institutionId: string, eventId: string) {
  const event = await prisma.event.findFirst({ where: { id: eventId, institutionId } });
  if (!event) throw new NotFoundError(`Event with ID '${eventId}' not found`);
  return event;
}

async function findEventForAnswer(ctx: RsvpCtx, eventId: string) {
  const event = await findEvent(ctx.institutionId, eventId);
  if (!canAnswer(ctx.role, event.audience)) {
    throw new ForbiddenError('This event is not for your account');
  }
  return event;
}

function assertOpen(event: { rsvpEnabled: boolean; rsvpDeadline: Date | null; endDate: Date }) {
  if (!event.rsvpEnabled) throw new ValidationError('RSVP is not open for this event');
  if (isClosed(event)) throw new ValidationError('RSVP is closed for this event');
}

const headcount = (r: { adults: number; children: number }) => r.adults + r.children;

// ── Answering ────────────────────────────────────────────────────────────────

export async function setRsvp(ctx: RsvpCtx, eventId: string, dto: RsvpDtoType) {
  const event = await findEventForAnswer(ctx, eventId);
  assertOpen(event);
  const adults = dto.adults;
  const children = dto.children;

  return prisma.$transaction(async (tx) => {
    // One writer per event at a time, so two families can't both take the
    // last places.
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} AND "institutionId" = ${ctx.institutionId} FOR UPDATE`;
    if (dto.answer === 'GOING' && event.capacity != null) {
      const others = await tx.eventRsvp.aggregate({
        where: { institutionId: ctx.institutionId, eventId, answer: 'GOING', userId: { not: ctx.userId } },
        _sum: { adults: true, children: true },
      });
      const taken = (others._sum.adults ?? 0) + (others._sum.children ?? 0);
      if (taken + adults + children > event.capacity) {
        const left = Math.max(0, event.capacity - taken);
        throw new ValidationError(left > 0 ? `Full: only ${left} place${left === 1 ? '' : 's'} left` : 'Full: no places left');
      }
    }
    const row = await tx.eventRsvp.upsert({
      where: { eventId_userId: { eventId, userId: ctx.userId } },
      create: { institutionId: ctx.institutionId, eventId, userId: ctx.userId, answer: dto.answer, adults, children },
      update: { answer: dto.answer, adults, children },
    });
    return { answer: row.answer, adults: row.adults, children: row.children, updatedAt: row.updatedAt };
  });
}

async function findSlot(institutionId: string, eventId: string, slotId: string) {
  const slot = await prisma.eventVolunteerSlot.findFirst({ where: { id: slotId, eventId, institutionId } });
  if (!slot) throw new NotFoundError(`Volunteer slot with ID '${slotId}' not found`);
  return slot;
}

export async function signUp(ctx: RsvpCtx, eventId: string, slotId: string) {
  const event = await findEventForAnswer(ctx, eventId);
  assertOpen(event);
  await findSlot(ctx.institutionId, eventId, slotId);

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.eventVolunteerSignup.findUnique({ where: { slotId_userId: { slotId, userId: ctx.userId } } });
      if (existing) return;
      // Conditional increment: under concurrency only one caller can move
      // filled from needed-1 to needed; the other updates 0 rows.
      const updated = await tx.$executeRaw`
        UPDATE "EventVolunteerSlot" SET filled = filled + 1
        WHERE id = ${slotId} AND "institutionId" = ${ctx.institutionId} AND filled < needed`;
      if (updated === 0) throw new ValidationError('This volunteer slot is full');
      await tx.eventVolunteerSignup.create({ data: { institutionId: ctx.institutionId, slotId, userId: ctx.userId } });
    });
  } catch (err) {
    // Same user twice at once: the second insert loses on the unique key and
    // its increment is rolled back with it, so the user is simply signed up.
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
  }
  return { slotId, signedUp: true };
}

export async function cancelSignUp(ctx: RsvpCtx, eventId: string, slotId: string) {
  await findEventForAnswer(ctx, eventId);
  await findSlot(ctx.institutionId, eventId, slotId);
  await prisma.$transaction(async (tx) => {
    const removed = await tx.eventVolunteerSignup.deleteMany({
      where: { slotId, userId: ctx.userId, institutionId: ctx.institutionId },
    });
    if (removed.count > 0) {
      await tx.$executeRaw`
        UPDATE "EventVolunteerSlot" SET filled = filled - 1
        WHERE id = ${slotId} AND "institutionId" = ${ctx.institutionId} AND filled > 0`;
    }
  });
  return { slotId, signedUp: false };
}

// ── What the viewer sees on each event ──────────────────────────────────────

type EventLike = {
  id: string;
  rsvpEnabled: boolean;
  rsvpDeadline: Date | null;
  capacity: number | null;
  endDate: Date;
};

/** Adds `rsvp` (my answer, GOING headcount, full/closed) and my slot signups. */
export async function withRsvpInfo<T extends EventLike>(institutionId: string, userId: string, events: T[]) {
  const ids = events.map((e) => e.id);
  if (ids.length === 0) return [];
  const [mine, going, slots] = await Promise.all([
    prisma.eventRsvp.findMany({ where: { institutionId, userId, eventId: { in: ids } } }),
    prisma.eventRsvp.groupBy({
      by: ['eventId'],
      where: { institutionId, eventId: { in: ids }, answer: 'GOING' },
      _sum: { adults: true, children: true },
    }),
    prisma.eventVolunteerSlot.findMany({
      where: { institutionId, eventId: { in: ids } },
      orderBy: { createdAt: 'asc' },
      include: { signups: { where: { userId }, select: { id: true } } },
    }),
  ]);
  const mineBy = new Map(mine.map((r) => [r.eventId, r]));
  const goingBy = new Map(going.map((g) => [g.eventId, (g._sum.adults ?? 0) + (g._sum.children ?? 0)]));
  return events.map((e) => {
    const my = mineBy.get(e.id);
    const goingHeadcount = goingBy.get(e.id) ?? 0;
    return {
      ...e,
      rsvp: {
        mine: my ? { answer: my.answer, adults: my.adults, children: my.children } : null,
        goingHeadcount,
        full: e.capacity != null && goingHeadcount >= e.capacity,
        closed: isClosed(e),
      },
      volunteerSlots: slots
        .filter((s) => s.eventId === e.id)
        .map((s) => ({ id: s.id, title: s.title, needed: s.needed, filled: s.filled, mine: s.signups.length > 0 })),
    };
  });
}

// ── Staff: list, CSV, reminder ──────────────────────────────────────────────

function nameOf(u: { firstName: string; lastName: string; email: string }) {
  return [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.email || '';
}

export async function listRsvps(institutionId: string, eventId: string) {
  const event = await findEvent(institutionId, eventId);
  const roles = answerRoles(event.audience);
  const [rsvps, noAnswer, slots] = await Promise.all([
    prisma.eventRsvp.findMany({
      where: { institutionId, eventId },
      orderBy: [{ answer: 'asc' }, { updatedAt: 'desc' }],
      include: {
        user: {
          select: {
            id: true, firstName: true, lastName: true, email: true, phone: true, role: true,
            studentProfile: { select: { id: true, studentId: true, familyMember: { select: { familyId: true } } } },
            guardianProfile: { select: { familyMember: { select: { familyId: true } } } },
          },
        },
      },
    }),
    prisma.user.count({
      where: { institutionId, role: { in: roles }, isActive: true, eventRsvps: { none: { eventId } } },
    }),
    prisma.eventVolunteerSlot.findMany({
      where: { institutionId, eventId },
      orderBy: { createdAt: 'asc' },
      include: { signups: { include: { user: { select: { firstName: true, lastName: true, email: true, phone: true } } } } },
    }),
  ]);

  const rows = rsvps.map((r) => ({
    userId: r.userId,
    name: nameOf(r.user),
    role: r.user.role,
    phone: r.user.phone,
    studentCode: r.user.studentProfile?.studentId ?? null,
    answer: r.answer,
    adults: r.answer === 'NOT_GOING' ? 0 : r.adults,
    children: r.answer === 'NOT_GOING' ? 0 : r.children,
    updatedAt: r.updatedAt,
  }));

  const goingRows = rsvps.filter((r) => r.answer === 'GOING');
  // Siblings answer on their own accounts; group them into households via
  // Family when the school has families set up. No family = its own household.
  const households = new Set(
    goingRows.map((r) => r.user.studentProfile?.familyMember?.familyId ?? r.user.guardianProfile?.familyMember?.familyId ?? `user:${r.userId}`),
  );
  const adults = goingRows.reduce((s, r) => s + r.adults, 0);
  const children = goingRows.reduce((s, r) => s + r.children, 0);

  return {
    event: { id: event.id, title: event.title, rsvpEnabled: event.rsvpEnabled, rsvpDeadline: event.rsvpDeadline, capacity: event.capacity },
    summary: {
      going: goingRows.length,
      maybe: rsvps.filter((r) => r.answer === 'MAYBE').length,
      notGoing: rsvps.filter((r) => r.answer === 'NOT_GOING').length,
      noAnswer,
      adults,
      children,
      headcount: adults + children,
      families: households.size,
      capacity: event.capacity,
    },
    rows,
    slots: slots.map((s) => ({
      id: s.id,
      title: s.title,
      needed: s.needed,
      filled: s.filled,
      volunteers: s.signups.map((v) => ({ userId: v.userId, name: nameOf(v.user), phone: v.user.phone })),
    })),
  };
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1"); // no spreadsheet formulas
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function rsvpCsv(institutionId: string, eventId: string) {
  const data = await listRsvps(institutionId, eventId);
  const volunteering = new Map<string, string[]>();
  for (const s of data.slots) {
    for (const v of s.volunteers) volunteering.set(v.userId, [...(volunteering.get(v.userId) ?? []), s.title]);
  }
  const lines = [['Name', 'Account', 'Student ID', 'Phone', 'Answer', 'Adults', 'Children', 'Volunteering', 'Answered at'].join(',')];
  for (const r of data.rows) {
    lines.push(
      [r.name, r.role, r.studentCode, r.phone, r.answer, r.adults, r.children, (volunteering.get(r.userId) ?? []).join('; '), r.updatedAt.toISOString()]
        .map(csvCell)
        .join(','),
    );
  }
  return { title: data.event.title, csv: lines.join('\n') };
}

export async function sendReminder(institutionId: string, eventId: string, actorUserId: string) {
  const event = await findEvent(institutionId, eventId);
  if (!event.rsvpEnabled) throw new ValidationError('RSVP is not open for this event');
  if (isClosed(event)) throw new ValidationError('RSVP is closed for this event');
  const users = await prisma.user.findMany({
    where: {
      institutionId,
      role: { in: answerRoles(event.audience) },
      isActive: true,
      id: { not: actorUserId },
      eventRsvps: { none: { eventId } },
    },
    select: { id: true },
  });
  const recipientUserIds = users.map((u) => u.id);
  if (recipientUserIds.length > 0) {
    notifySafe({
      institutionId,
      type: 'EVENT_RSVP_REMINDER',
      recipientUserIds,
      contextId: event.id,
      vars: {
        eventTitle: event.title,
        eventWhen: describeWhen(event),
        deadline: event.rsvpDeadline
          ? event.rsvpDeadline.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' })
          : 'the event day',
      },
      data: { link: '/events' },
    });
  }
  logger.info('Event RSVP reminder sent', { eventId, institutionId, recipients: recipientUserIds.length });
  return { sent: recipientUserIds.length };
}
