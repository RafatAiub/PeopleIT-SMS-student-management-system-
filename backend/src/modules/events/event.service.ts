import { EventAudience, EventCategory, EventType, UserRole } from '@prisma/client';
import * as eventRepository from './event.repository';
import { toDbDate, EventData } from './event.repository';
import { getDefaultSessionYear } from '../session-years/session-year.service';
import { NotFoundError, ValidationError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { notifySafe } from '../notifications/notifications.service';
import type { CreateEventDtoType, UpdateEventDtoType, EventQueryDtoType } from './event.dto';
import { moveToTrash } from '../trash/trash.service';

// Which event audience each role belongs to. Admins see every event.
const ROLE_AUDIENCE: Partial<Record<UserRole, EventAudience>> = {
  STUDENT: 'STUDENTS',
  GUARDIAN: 'GUARDIANS',
  TEACHER: 'TEACHERS',
  ACCOUNTANT: 'STAFF',
  LIBRARIAN: 'STAFF',
  TRANSPORT_OFFICER: 'STAFF',
  MANAGEMENT: 'STAFF',
};

const AUDIENCE_ROLES: Record<EventAudience, UserRole[]> = {
  STUDENTS: ['STUDENT'],
  GUARDIANS: ['GUARDIAN'],
  TEACHERS: ['TEACHER'],
  STAFF: ['ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'],
};

function isAdmin(role: string) {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

// undefined = no audience restriction.
export function audienceForRole(role: string): EventAudience | null | undefined {
  if (isAdmin(role)) return undefined;
  return ROLE_AUDIENCE[role as UserRole] ?? null;
}

export function rolesForAudience(audience: EventAudience[]): UserRole[] {
  return [...new Set(audience.flatMap((a) => AUDIENCE_ROLES[a]))];
}

// event-rsvp: parents usually sign in with the student's login, so a student
// account also sees (and may answer) GUARDIANS events.
// undefined = every audience (admins); [] = none.
export function visibleAudiences(role: string): EventAudience[] | undefined {
  const own = audienceForRole(role);
  if (own === undefined) return undefined;
  if (own === null) return [];
  return own === 'STUDENTS' ? ['STUDENTS', 'GUARDIANS'] : [own];
}

/** Roles that may see and answer an event with this audience (event-rsvp). */
export function answerRoles(audience: EventAudience[]): UserRole[] {
  const roles = new Set(rolesForAudience(audience));
  if (audience.includes('GUARDIANS')) roles.add('STUDENT');
  return [...roles];
}

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function todayIso() {
  return formatDate(new Date());
}

function humanDate(date: Date) {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function describeWhen(e: { startDate: Date; endDate: Date; startTime: string | null; endTime: string | null }) {
  const days =
    formatDate(e.startDate) === formatDate(e.endDate)
      ? humanDate(e.startDate)
      : `${humanDate(e.startDate)} – ${humanDate(e.endDate)}`;
  if (!e.startTime) return days;
  return `${days}, ${e.startTime}${e.endTime ? `–${e.endTime}` : ''}`;
}

async function buildEventData(institutionId: string, data: CreateEventDtoType | UpdateEventDtoType): Promise<EventData> {
  const sessionYear = await eventRepository.findAcademicYear(institutionId, data.academicYearId);
  if (!sessionYear) {
    throw new NotFoundError(`Session year with ID '${data.academicYearId}' not found`);
  }

  const startDate = toDbDate(data.startDate);
  const endDate = data.type === 'MULTIPLE' && data.endDate ? toDbDate(data.endDate) : startDate;
  if (startDate < sessionYear.startDate || endDate > sessionYear.endDate) {
    throw new ValidationError(
      `Event dates must be within session year '${sessionYear.label}' (${formatDate(sessionYear.startDate)} to ${formatDate(sessionYear.endDate)})`,
    );
  }

  return {
    academicYearId: sessionYear.id,
    title: data.title,
    description: data.description || null,
    category: data.category as EventCategory,
    type: data.type as EventType,
    startDate,
    endDate,
    startTime: data.startTime || null,
    endTime: (data.startTime && data.endTime) || null,
    venue: data.venue || null,
    audience: [...new Set(data.audience)] as EventAudience[],
    imageUrl: data.imageUrl ?? null,
    // event-rsvp: undefined leaves the stored value alone on update.
    rsvpEnabled: data.rsvpEnabled,
    rsvpDeadline: data.rsvpDeadline === undefined ? undefined : data.rsvpDeadline ? new Date(data.rsvpDeadline) : null,
    capacity: data.capacity,
  };
}

export async function listEvents(institutionId: string, role: string, query: EventQueryDtoType) {
  const audience = visibleAudiences(role);
  const sessionYear = query.academicYearId
    ? await eventRepository.findAcademicYear(institutionId, query.academicYearId)
    : await getDefaultSessionYear(institutionId);
  if (!sessionYear || audience?.length === 0) {
    return { sessionYear: sessionYear ?? null, events: [] };
  }

  const today = toDbDate(todayIso());
  const events = await eventRepository.findEvents(
    institutionId,
    {
      academicYearId: sessionYear.id,
      category: query.category as EventCategory | undefined,
      audience,
      ...(query.when === 'upcoming' ? { endingFrom: today } : {}),
      ...(query.when === 'past' ? { endedBefore: today } : {}),
    },
    { order: query.when === 'past' ? 'desc' : 'asc' },
  );
  return { sessionYear, events };
}

// Next events for the viewer across all session years — for dashboards.
export async function listUpcomingEvents(institutionId: string, role: string, limit: number) {
  const audience = visibleAudiences(role);
  if (audience?.length === 0) return [];
  return eventRepository.findEvents(
    institutionId,
    { audience, endingFrom: toDbDate(todayIso()) },
    { take: limit },
  );
}

export async function getEvent(institutionId: string, role: string, id: string) {
  const event = await eventRepository.findEventById(institutionId, id);
  const audience = visibleAudiences(role);
  if (!event || (audience && !audience.some((a) => event.audience.includes(a)))) {
    throw new NotFoundError(`Event with ID '${id}' not found`);
  }
  return event;
}

export async function createEvent(institutionId: string, userId: string, data: CreateEventDtoType) {
  const eventData = await buildEventData(institutionId, data);
  const event = await eventRepository.createEvent(institutionId, userId, eventData, data.volunteerSlots ?? []);
  logger.info('Event created', { eventId: event.id, institutionId });

  if (data.notify) {
    const recipientUserIds = (await eventRepository.findActiveUserIdsByRoles(institutionId, answerRoles(event.audience)))
      .filter((id) => id !== userId);
    if (recipientUserIds.length > 0) {
      notifySafe({
        institutionId,
        type: 'EVENT_PUBLISHED',
        recipientUserIds,
        contextId: event.id,
        vars: {
          eventTitle: event.title,
          eventWhen: describeWhen(event),
          venue: event.venue ?? 'School',
        },
        data: { link: '/events' },
      });
    }
  }
  return event;
}

export async function updateEvent(institutionId: string, id: string, data: UpdateEventDtoType) {
  const existing = await eventRepository.findEventById(institutionId, id);
  if (!existing) {
    throw new NotFoundError(`Event with ID '${id}' not found`);
  }
  const eventData = await buildEventData(institutionId, data);
  if (data.volunteerSlots) {
    const current = await eventRepository.findSlots(institutionId, id);
    const byId = new Map(current.map((s) => [s.id, s]));
    for (const slot of data.volunteerSlots) {
      if (!slot.id) continue;
      const existingSlot = byId.get(slot.id);
      if (!existingSlot) throw new NotFoundError(`Volunteer slot with ID '${slot.id}' not found`);
      if (slot.needed < existingSlot.filled) {
        throw new ValidationError(`"${slot.title}" already has ${existingSlot.filled} volunteers; it can't need fewer`);
      }
    }
  }
  const event = await eventRepository.updateEvent(institutionId, id, eventData, data.volunteerSlots);
  logger.info('Event updated', { eventId: id, institutionId });
  return event;
}

export async function deleteEvent(institutionId: string, id: string, actor: { userId?: string | null; role?: string } = {}) {
  const existing = await eventRepository.findEventById(institutionId, id);
  if (!existing) {
    throw new NotFoundError(`Event with ID '${id}' not found`);
  }
  const entry = await moveToTrash({ institutionId, userId: actor.userId ?? null, role: actor.role }, 'EVENT', id);
  logger.info('Event moved to trash', { eventId: id, institutionId });
  return entry;
}
