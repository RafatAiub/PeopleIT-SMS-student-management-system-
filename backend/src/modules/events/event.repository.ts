import { prisma } from '../../config/prisma';
import { ValidationError } from '../../utils/AppError';
import { EventAudience, EventCategory, EventType, Prisma, UserRole } from '@prisma/client';

export function toDbDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

const EVENT_INCLUDE = {
  academicYear: { select: { id: true, label: true } },
} as const;

export interface EventData {
  academicYearId: string;
  title: string;
  description: string | null;
  category: EventCategory;
  type: EventType;
  startDate: Date;
  endDate: Date;
  startTime: string | null;
  endTime: string | null;
  venue: string | null;
  audience: EventAudience[];
  imageUrl: string | null;
  // event-rsvp (undefined = leave as stored)
  rsvpEnabled?: boolean;
  rsvpDeadline?: Date | null;
  capacity?: number | null;
}

export interface SlotInput {
  id?: string;
  title: string;
  needed: number;
}

export async function findEvents(
  institutionId: string,
  filters: {
    academicYearId?: string;
    category?: EventCategory;
    audience?: EventAudience[]; // undefined = every audience (admins)
    endingFrom?: Date; // upcoming: still running on/after this day
    endedBefore?: Date; // past: finished before this day
  },
  options: { take?: number; order?: Prisma.SortOrder } = {},
) {
  return prisma.event.findMany({
    where: {
      institutionId,
      ...(filters.academicYearId ? { academicYearId: filters.academicYearId } : {}),
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.audience ? { audience: { hasSome: filters.audience } } : {}),
      ...(filters.endingFrom ? { endDate: { gte: filters.endingFrom } } : {}),
      ...(filters.endedBefore ? { endDate: { lt: filters.endedBefore } } : {}),
    },
    include: EVENT_INCLUDE,
    orderBy: [{ startDate: options.order ?? 'asc' }, { startTime: 'asc' }],
    ...(options.take ? { take: options.take } : {}),
  });
}

export async function findEventById(institutionId: string, id: string) {
  return prisma.event.findFirst({ where: { id, institutionId }, include: EVENT_INCLUDE });
}

export async function createEvent(institutionId: string, createdByUserId: string, data: EventData, slots: SlotInput[] = []) {
  return prisma.event.create({
    data: {
      ...data,
      institutionId,
      createdByUserId,
      volunteerSlots: { create: slots.map((s) => ({ institutionId, title: s.title, needed: s.needed })) },
    },
    include: EVENT_INCLUDE,
  });
}

/** slots undefined = leave volunteer slots alone; otherwise the list replaces them (by id). */
export async function updateEvent(institutionId: string, id: string, data: EventData, slots?: SlotInput[]) {
  return prisma.$transaction(async (tx) => {
    if (slots) {
      const keep = slots.filter((s) => s.id).map((s) => s.id as string);
      await tx.eventVolunteerSlot.deleteMany({ where: { institutionId, eventId: id, id: { notIn: keep } } });
      for (const s of slots) {
        if (s.id) {
          // Guarded so a signup racing this edit can't leave filled > needed.
          const res = await tx.eventVolunteerSlot.updateMany({
            where: { id: s.id, institutionId, eventId: id, filled: { lte: s.needed } },
            data: { title: s.title, needed: s.needed },
          });
          if (res.count === 0) throw new ValidationError(`"${s.title}" already has more volunteers than that`);
        } else {
          await tx.eventVolunteerSlot.create({ data: { institutionId, eventId: id, title: s.title, needed: s.needed } });
        }
      }
    }
    return tx.event.update({ where: { id, institutionId }, data, include: EVENT_INCLUDE });
  });
}

export async function findSlots(institutionId: string, eventId: string) {
  return prisma.eventVolunteerSlot.findMany({ where: { institutionId, eventId } });
}

export async function deleteEvent(institutionId: string, id: string) {
  return prisma.event.delete({ where: { id, institutionId } });
}

export async function findAcademicYear(institutionId: string, id: string) {
  return prisma.academicYear.findFirst({ where: { id, institutionId } });
}

export async function findActiveUserIdsByRoles(institutionId: string, roles: UserRole[]) {
  const users = await prisma.user.findMany({
    where: { institutionId, role: { in: roles }, isActive: true },
    select: { id: true },
  });
  return users.map((u) => u.id);
}
