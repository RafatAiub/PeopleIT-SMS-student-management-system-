import { Prisma, type Appointment, type AppointmentSettings, type NotificationChannel } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/AppError';
import { notifySafe } from '../notifications/notifications.service';
import type { NotificationType } from '../notifications/notifications.dto';
import * as guardianRepository from '../guardians/guardian.repository';
import * as studentRepository from '../students/student.repository';
import { teacherSectionIds } from '../reports/analytics.scope';
import {
  ACTIVE_STATUSES,
  addDays,
  buildIcs,
  canFamilyChange,
  dateKeyIn,
  formatDateBn,
  formatDateEn,
  formatTimeEn,
  generateSlots,
  hhmmIn,
  ptmSlotsPerTeacher,
  safeTimeZone,
  slotKey,
  withinBookingWindow,
  type ModeName,
  type PtmRule,
  type Slot,
  type WeeklyRule,
} from './appointments.logic';
import type {
  CreateAvailabilityDtoType,
  CreateBookingDtoType,
  CreateExceptionDtoType,
  CreatePtmDtoType,
  UpdateAvailabilityDtoType,
  UpdatePtmDtoType,
  UpdateSettingsDtoType,
} from './appointments.dto';

// =============================================================================
// T9 Parent–teacher appointments — service. Every query is scoped by
// ctx.institutionId; every id from the client is re-checked against it.
//
// Who may do what:
//   MANAGER (SUPER_ADMIN in a support session, ADMIN, MANAGEMENT): settings,
//     any teacher's availability/exceptions, PTM days, every booking.
//   TEACHER: own availability, exceptions and bookings; history of students
//     they teach.
//   GUARDIAN / STUDENT (if the school allows): book with their own child's
//     class teacher or subject teachers; cancel/reschedule before the cut-off.
// =============================================================================

export interface Ctx {
  institutionId: string;
  userId: string;
  role: string;
}

const MANAGER_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT']);
const FAMILY_ROLES = new Set(['GUARDIAN', 'STUDENT']);
export const isManager = (ctx: Ctx) => MANAGER_ROLES.has(ctx.role);
export const isFamily = (ctx: Ctx) => FAMILY_ROLES.has(ctx.role);
const ACTIVE = [...ACTIVE_STATUSES] as Array<'PENDING' | 'CONFIRMED'>;

/**
 * Explicit audit row for staff changes (resource `appointments.*`), on top of
 * the generic auditLog middleware. Never fails the request.
 */
async function audit(ctx: Ctx, action: string, resource: string, resourceId: string | null, metadata?: Record<string, unknown>) {
  await prisma.auditLog
    .create({
      data: {
        institutionId: ctx.institutionId,
        userId: ctx.userId,
        action,
        resource: `appointments.${resource}`,
        resourceId,
        metadata: metadata ? (JSON.parse(JSON.stringify(metadata)) as Prisma.InputJsonValue) : undefined,
      },
    })
    .catch(() => undefined);
}

const toDbDate = (key: string) => new Date(`${key}T00:00:00Z`);
const keyOf = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

// ── Settings ─────────────────────────────────────────────────────────────────

export type ResolvedSettings = Omit<AppointmentSettings, 'id' | 'institutionId' | 'updatedAt' | 'updatedByUserId'>;

export const DEFAULT_SETTINGS: ResolvedSettings = {
  autoConfirm: true,
  cancelCutoffHours: 12,
  bookingWindowDays: 30,
  allowGuardians: true,
  allowStudents: false,
  blockHolidays: true,
  remindersEnabled: true,
  notifyInApp: true,
  notifyEmail: true,
  notifySms: false,
};

export async function getSettings(institutionId: string): Promise<ResolvedSettings & { timeZone: string }> {
  const [row, inst] = await Promise.all([
    prisma.appointmentSettings.findUnique({ where: { institutionId } }),
    prisma.institution.findUnique({ where: { id: institutionId }, select: { timezone: true } }),
  ]);
  const out = { ...DEFAULT_SETTINGS, timeZone: safeTimeZone(inst?.timezone) };
  if (row) {
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof ResolvedSettings)[]) {
      (out as Record<string, unknown>)[k] = row[k];
    }
  }
  return out;
}

export async function updateSettings(ctx: Ctx, input: UpdateSettingsDtoType) {
  await prisma.appointmentSettings.upsert({
    where: { institutionId: ctx.institutionId },
    create: { institutionId: ctx.institutionId, ...input, updatedByUserId: ctx.userId },
    update: { ...input, updatedByUserId: ctx.userId },
  });
  await audit(ctx, 'APPOINTMENT_SETTINGS_UPDATED', 'settings', ctx.institutionId, input);
  return getSettings(ctx.institutionId);
}

// ── Teachers ─────────────────────────────────────────────────────────────────

const teacherSelect = { id: true, userId: true, user: { select: { firstName: true, lastName: true, avatarUrl: true, email: true } } } as const;
type TeacherRow = Prisma.TeacherGetPayload<{ select: typeof teacherSelect }>;
const teacherName = (t: { user: { firstName: string; lastName: string } }) => `${t.user.firstName} ${t.user.lastName}`.trim();

async function teacherInSchool(institutionId: string, teacherId: string): Promise<TeacherRow> {
  const t = await prisma.teacher.findFirst({ where: { id: teacherId, user: { institutionId } }, select: teacherSelect });
  if (!t) throw new NotFoundError('Teacher not found');
  return t;
}

async function ownTeacher(ctx: Ctx): Promise<TeacherRow | null> {
  return prisma.teacher.findFirst({ where: { userId: ctx.userId, user: { institutionId: ctx.institutionId } }, select: teacherSelect });
}

/**
 * The teacher a staff request acts on. Teachers: always themselves. Managers:
 * the requested teacher, or themselves when they also teach.
 */
async function resolveTeacherId(ctx: Ctx, requested?: string | null): Promise<string> {
  if (isManager(ctx)) {
    if (requested) return (await teacherInSchool(ctx.institutionId, requested)).id;
    const own = await ownTeacher(ctx);
    if (!own) throw new BadRequestError('Choose a teacher');
    return own.id;
  }
  const own = await ownTeacher(ctx);
  if (!own) throw new ForbiddenError('Your account has no teacher profile');
  if (requested && requested !== own.id) throw new ForbiddenError('You can only manage your own appointments');
  return own.id;
}

export async function listTeachers(ctx: Ctx) {
  const rows = await prisma.teacher.findMany({
    where: { user: { institutionId: ctx.institutionId, status: 'ACTIVE' } },
    select: teacherSelect,
    orderBy: [{ user: { firstName: 'asc' } }, { user: { lastName: 'asc' } }],
  });
  const own = rows.find((r) => r.userId === ctx.userId);
  return {
    teachers: rows.map((t) => ({ id: t.id, name: teacherName(t), avatarUrl: t.user.avatarUrl })),
    myTeacherId: own?.id ?? null,
  };
}

/** Class teacher + timetable (subject) teachers of a student's section. */
export async function teachersForStudent(institutionId: string, studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, institutionId },
    select: { id: true, section: { select: { name: true, classTeacherId: true, class: { select: { name: true, branchId: true } } } } },
  });
  if (!student?.section) return [];
  const sec = student.section;
  const slots = await prisma.timetableSlot.findMany({
    where: { institutionId, branchId: sec.class.branchId, className: sec.class.name, sectionName: sec.name, teacherId: { not: null } },
    select: { teacherId: true, subject: true },
  });
  const subjects = new Map<string, Set<string>>();
  for (const s of slots) {
    if (!s.teacherId) continue;
    if (!subjects.has(s.teacherId)) subjects.set(s.teacherId, new Set());
    if (s.subject) subjects.get(s.teacherId)!.add(s.subject);
  }
  const ids = new Set<string>(subjects.keys());
  if (sec.classTeacherId) ids.add(sec.classTeacherId);
  if (ids.size === 0) return [];
  const teachers = await prisma.teacher.findMany({ where: { id: { in: [...ids] }, user: { institutionId, status: 'ACTIVE' } }, select: teacherSelect });
  return teachers
    .map((t) => ({
      id: t.id,
      name: teacherName(t),
      avatarUrl: t.user.avatarUrl,
      isClassTeacher: t.id === sec.classTeacherId,
      subjects: [...(subjects.get(t.id) ?? [])].sort(),
    }))
    .sort((a, b) => Number(b.isClassTeacher) - Number(a.isClassTeacher) || a.name.localeCompare(b.name));
}

async function familyStudentIds(ctx: Ctx): Promise<string[]> {
  if (ctx.role === 'GUARDIAN') return guardianRepository.findLinkedStudentIdsByUserId(ctx.institutionId, ctx.userId);
  if (ctx.role === 'STUDENT') {
    const own = await studentRepository.findByUserId(ctx.institutionId, ctx.userId);
    return own ? [own.id] : [];
  }
  return [];
}

async function assertFamilyStudent(ctx: Ctx, studentId: string) {
  const ids = await familyStudentIds(ctx);
  if (!ids.includes(studentId)) throw new NotFoundError('Student not found');
}

function assertMayBook(ctx: Ctx, s: ResolvedSettings) {
  if (ctx.role === 'GUARDIAN' && !s.allowGuardians) throw new ForbiddenError('Online booking is switched off for guardians');
  if (ctx.role === 'STUDENT' && !s.allowStudents) throw new ForbiddenError('Students cannot book appointments at this school');
  if (!isFamily(ctx)) throw new ForbiddenError('Only guardians or students can book appointments');
}

async function assertTeachesStudent(institutionId: string, studentId: string, teacherId: string) {
  const list = await teachersForStudent(institutionId, studentId);
  if (!list.some((t) => t.id === teacherId)) throw new ForbiddenError("You can only book your child's own teachers");
}

/** Guardian/student: each child with the teachers they may book. */
export async function myTeachers(ctx: Ctx) {
  const settings = await getSettings(ctx.institutionId);
  const ids = await familyStudentIds(ctx);
  const students = ids.length
    ? await prisma.student.findMany({
        where: { institutionId: ctx.institutionId, id: { in: ids } },
        select: { id: true, firstName: true, lastName: true, avatarUrl: true, class: { select: { name: true } }, section: { select: { name: true } } },
        orderBy: { firstName: 'asc' },
      })
    : [];
  const canBook = (ctx.role === 'GUARDIAN' && settings.allowGuardians) || (ctx.role === 'STUDENT' && settings.allowStudents);
  return {
    canBook,
    settings: { cancelCutoffHours: settings.cancelCutoffHours, bookingWindowDays: settings.bookingWindowDays, timeZone: settings.timeZone },
    children: await Promise.all(
      students.map(async (s) => ({
        student: { id: s.id, firstName: s.firstName, lastName: s.lastName, avatarUrl: s.avatarUrl, className: s.class?.name ?? null, sectionName: s.section?.name ?? null },
        teachers: await teachersForStudent(ctx.institutionId, s.id),
      })),
    ),
  };
}

// ── Availability ─────────────────────────────────────────────────────────────

const presentRule = <T extends { validFrom: Date | null; validTo: Date | null }>(r: T) => ({ ...r, validFrom: keyOf(r.validFrom), validTo: keyOf(r.validTo) });

export async function listAvailability(ctx: Ctx, teacherId?: string) {
  const tid = await resolveTeacherId(ctx, teacherId);
  const rows = await prisma.appointmentAvailability.findMany({
    where: { institutionId: ctx.institutionId, teacherId: tid },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });
  return { teacherId: tid, rules: rows.map(presentRule) };
}

async function ruleOrThrow(ctx: Ctx, id: string) {
  const r = await prisma.appointmentAvailability.findFirst({ where: { id, institutionId: ctx.institutionId } });
  if (!r) throw new NotFoundError('Availability not found');
  await resolveTeacherId(ctx, r.teacherId); // teachers: own only
  return r;
}

export async function createAvailability(ctx: Ctx, input: CreateAvailabilityDtoType) {
  const teacherId = await resolveTeacherId(ctx, input.teacherId);
  const { teacherId: _t, validFrom, validTo, ...rest } = input;
  void _t;
  const row = await prisma.appointmentAvailability.create({
    data: {
      ...rest,
      institutionId: ctx.institutionId,
      teacherId,
      validFrom: validFrom ? toDbDate(validFrom) : null,
      validTo: validTo ? toDbDate(validTo) : null,
      createdByUserId: ctx.userId,
    },
  });
  await audit(ctx, 'APPOINTMENT_AVAILABILITY_CREATED', 'availability', row.id, { teacherId, ...input });
  return presentRule(row);
}

export async function updateAvailability(ctx: Ctx, id: string, input: UpdateAvailabilityDtoType) {
  const existing = await ruleOrThrow(ctx, id);
  const { validFrom, validTo, ...rest } = input;
  const start = rest.startTime ?? existing.startTime;
  const end = rest.endTime ?? existing.endTime;
  if (end <= start) throw new BadRequestError('The end time must be after the start time');
  const row = await prisma.appointmentAvailability.update({
    where: { id },
    data: {
      ...rest,
      ...(validFrom !== undefined ? { validFrom: validFrom ? toDbDate(validFrom) : null } : {}),
      ...(validTo !== undefined ? { validTo: validTo ? toDbDate(validTo) : null } : {}),
    },
  });
  await audit(ctx, 'APPOINTMENT_AVAILABILITY_UPDATED', 'availability', id, { teacherId: existing.teacherId, ...input });
  return presentRule(row);
}

export async function deleteAvailability(ctx: Ctx, id: string) {
  const r = await ruleOrThrow(ctx, id);
  await prisma.appointmentAvailability.delete({ where: { id } });
  await audit(ctx, 'APPOINTMENT_AVAILABILITY_DELETED', 'availability', id, { teacherId: r.teacherId, dayOfWeek: r.dayOfWeek, startTime: r.startTime, endTime: r.endTime });
  return { deleted: true };
}

// ── Exceptions (days away) ───────────────────────────────────────────────────

export async function listExceptions(ctx: Ctx, q: { teacherId?: string; from?: string; to?: string }) {
  const tid = await resolveTeacherId(ctx, q.teacherId);
  const rows = await prisma.appointmentException.findMany({
    where: {
      institutionId: ctx.institutionId,
      teacherId: tid,
      date: { gte: toDbDate(q.from ?? dateKeyIn(new Date(), 'UTC')), ...(q.to ? { lte: toDbDate(q.to) } : {}) },
    },
    orderBy: { date: 'asc' },
  });
  return rows.map((r) => ({ ...r, date: keyOf(r.date) }));
}

export async function createException(ctx: Ctx, input: CreateExceptionDtoType) {
  const teacherId = await resolveTeacherId(ctx, input.teacherId);
  const last = input.endDate ?? input.date;
  const days: string[] = [];
  for (let d = input.date; d <= last && days.length < 62; d = addDays(d, 1)) days.push(d);
  await prisma.appointmentException.createMany({
    data: days.map((d) => ({ institutionId: ctx.institutionId, teacherId, date: toDbDate(d), reason: input.reason, createdByUserId: ctx.userId })),
    skipDuplicates: true,
  });
  // Bookings already on those days are left alone but reported, so staff can cancel them.
  const affected = await prisma.appointment.count({
    where: { institutionId: ctx.institutionId, teacherId, dateKey: { in: days }, status: { in: ACTIVE } },
  });
  await audit(ctx, 'APPOINTMENT_DAYS_OFF_ADDED', 'exceptions', teacherId, { teacherId, from: input.date, to: last, reason: input.reason });
  return { days: days.length, affectedBookings: affected };
}

export async function deleteException(ctx: Ctx, id: string) {
  const r = await prisma.appointmentException.findFirst({ where: { id, institutionId: ctx.institutionId } });
  if (!r) throw new NotFoundError('Day off not found');
  await resolveTeacherId(ctx, r.teacherId);
  await prisma.appointmentException.delete({ where: { id } });
  await audit(ctx, 'APPOINTMENT_DAY_OFF_REMOVED', 'exceptions', id, { teacherId: r.teacherId, date: keyOf(r.date) });
  return { deleted: true };
}

// ── PTM days ─────────────────────────────────────────────────────────────────

async function assertTeachersInSchool(institutionId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  const n = await prisma.teacher.count({ where: { id: { in: unique }, user: { institutionId } } });
  if (n !== unique.length) throw new NotFoundError('Teacher not found');
  return unique;
}

const presentPtm = <T extends { date: Date; startTime: string; endTime: string; slotMinutes: number; teacherIds: string[] }>(p: T) => ({
  ...p,
  date: keyOf(p.date)!,
  slotsPerTeacher: ptmSlotsPerTeacher(p),
  totalSlots: ptmSlotsPerTeacher(p) * p.teacherIds.length,
});

export async function listPtm(ctx: Ctx) {
  const rows = await prisma.appointmentPtmEvent.findMany({
    where: { institutionId: ctx.institutionId, date: { gte: toDbDate(addDays(dateKeyIn(new Date(), 'UTC'), -30)) } },
    orderBy: { date: 'asc' },
  });
  const counts = rows.length
    ? await prisma.appointment.groupBy({ by: ['ptmEventId'], where: { institutionId: ctx.institutionId, ptmEventId: { in: rows.map((r) => r.id) }, status: { in: ACTIVE } }, _count: { _all: true } })
    : [];
  const byId = new Map(counts.map((c) => [c.ptmEventId, c._count._all]));
  return rows.map((r) => ({ ...presentPtm(r), bookings: byId.get(r.id) ?? 0 }));
}

export async function createPtm(ctx: Ctx, input: CreatePtmDtoType) {
  const teacherIds = await assertTeachersInSchool(ctx.institutionId, input.teacherIds);
  const row = await prisma.appointmentPtmEvent.create({
    data: { ...input, teacherIds, date: toDbDate(input.date), institutionId: ctx.institutionId, createdByUserId: ctx.userId },
  });
  await audit(ctx, 'APPOINTMENT_PTM_CREATED', 'ptm', row.id, input);
  return presentPtm(row);
}

async function ptmOrThrow(ctx: Ctx, id: string) {
  const r = await prisma.appointmentPtmEvent.findFirst({ where: { id, institutionId: ctx.institutionId } });
  if (!r) throw new NotFoundError('PTM day not found');
  return r;
}

export async function updatePtm(ctx: Ctx, id: string, input: UpdatePtmDtoType) {
  const existing = await ptmOrThrow(ctx, id);
  const teacherIds = input.teacherIds ? await assertTeachersInSchool(ctx.institutionId, input.teacherIds) : undefined;
  const start = input.startTime ?? existing.startTime;
  const end = input.endTime ?? existing.endTime;
  if (end <= start) throw new BadRequestError('The end time must be after the start time');
  const { date, ...rest } = input;
  const row = await prisma.appointmentPtmEvent.update({
    where: { id },
    data: { ...rest, ...(teacherIds ? { teacherIds } : {}), ...(date ? { date: toDbDate(date) } : {}) },
  });
  await audit(ctx, 'APPOINTMENT_PTM_UPDATED', 'ptm', id, input);
  return presentPtm(row);
}

export async function deletePtm(ctx: Ctx, id: string) {
  await ptmOrThrow(ctx, id);
  const active = await prisma.appointment.count({ where: { institutionId: ctx.institutionId, ptmEventId: id, status: { in: ACTIVE } } });
  if (active > 0) throw new ConflictError(`Cancel the ${active} booking(s) on this PTM day first`);
  await prisma.appointmentPtmEvent.delete({ where: { id } });
  await audit(ctx, 'APPOINTMENT_PTM_DELETED', 'ptm', id);
  return { deleted: true };
}

// ── Slots ────────────────────────────────────────────────────────────────────

type Db = Prisma.TransactionClient | typeof prisma;

async function computeSlots(
  db: Db,
  institutionId: string,
  teacherIds: string[],
  from: string,
  to: string,
  settings: ResolvedSettings & { timeZone: string },
  opts: { includeFull?: boolean; includePast?: boolean; now?: Date } = {},
): Promise<Slot[]> {
  const fromD = toDbDate(from);
  const toD = toDbDate(to);
  const [rules, ptm, exceptions, holidays, booked] = await Promise.all([
    db.appointmentAvailability.findMany({ where: { institutionId, teacherId: { in: teacherIds }, active: true } }),
    db.appointmentPtmEvent.findMany({ where: { institutionId, active: true, date: { gte: fromD, lte: toD }, teacherIds: { hasSome: teacherIds } } }),
    db.appointmentException.findMany({ where: { institutionId, teacherId: { in: teacherIds }, date: { gte: fromD, lte: toD } }, select: { teacherId: true, date: true } }),
    settings.blockHolidays
      ? db.holiday.findMany({ where: { institutionId, deletedAt: null, date: { gte: fromD, lte: toD } }, select: { date: true } })
      : Promise.resolve([] as { date: Date }[]),
    db.appointment.groupBy({
      by: ['teacherId', 'startAt'],
      where: { institutionId, teacherId: { in: teacherIds }, status: { in: ACTIVE }, dateKey: { gte: from, lte: to } },
      _count: { _all: true },
    }),
  ]);
  const bookedCounts = new Map<string, number>();
  for (const b of booked) bookedCounts.set(slotKey(b.teacherId, b.startAt), b._count._all);
  return generateSlots({
    teacherIds,
    from,
    to,
    rules: rules.map((r): WeeklyRule => ({ ...r, mode: r.mode as ModeName, validFrom: keyOf(r.validFrom), validTo: keyOf(r.validTo) })),
    ptm: ptm.map((p): PtmRule => ({ ...p, mode: p.mode as ModeName, date: keyOf(p.date)! })),
    exceptions: new Set(exceptions.map((e) => `${e.teacherId}:${keyOf(e.date)}`)),
    holidays: new Set(holidays.map((h) => keyOf(h.date)!)),
    blockHolidays: settings.blockHolidays,
    timeZone: settings.timeZone,
    now: opts.now ?? new Date(),
    bookedCounts,
    includeFull: opts.includeFull,
    includePast: opts.includePast,
  });
}

const presentSlot = (s: Slot) => ({
  teacherId: s.teacherId,
  date: s.dateKey,
  startTime: s.startTime,
  endTime: s.endTime,
  startAt: s.startAt.toISOString(),
  endAt: s.endAt.toISOString(),
  capacity: s.capacity,
  booked: s.booked,
  available: s.available,
  mode: s.mode,
  location: s.location,
  meetingUrl: s.meetingUrl,
  source: s.source,
});

export async function listSlots(ctx: Ctx, q: { teacherId: string; studentId?: string; from?: string; to?: string; includeFull?: boolean }) {
  const settings = await getSettings(ctx.institutionId);
  const today = dateKeyIn(new Date(), settings.timeZone);
  let teacherId: string;
  let maxTo = addDays(today, 62);
  if (isFamily(ctx)) {
    assertMayBook(ctx, settings);
    if (!q.studentId) throw new BadRequestError('Choose a child');
    await assertFamilyStudent(ctx, q.studentId);
    await assertTeachesStudent(ctx.institutionId, q.studentId, q.teacherId);
    teacherId = q.teacherId;
    maxTo = addDays(today, settings.bookingWindowDays);
  } else {
    teacherId = await resolveTeacherId(ctx, q.teacherId);
  }
  const from = q.from && q.from > today ? q.from : today;
  let to = q.to ?? addDays(from, 13);
  if (to > maxTo) to = maxTo;
  if (to < from) return { teacherId, from, to, timeZone: settings.timeZone, slots: [] };
  const slots = await computeSlots(prisma, ctx.institutionId, [teacherId], from, to, settings, {
    includeFull: !isFamily(ctx) && q.includeFull,
  });
  return { teacherId, from, to, timeZone: settings.timeZone, slots: slots.map(presentSlot) };
}

// ── Booking (concurrency-safe) ───────────────────────────────────────────────

/**
 * Runs `fn` in a transaction holding advisory locks on every (teacher, day)
 * it touches — taken in sorted order so two reschedules can't deadlock. All
 * capacity and once-per-day checks happen inside, so two parents pressing
 * "Book" at the same moment are serialised and the second sees the first.
 */
async function withDayLocks<T>(keys: string[], fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  const sorted = [...new Set(keys)].sort();
  return prisma.$transaction(
    async (tx) => {
      for (const k of sorted) {
        await tx.$queryRaw`SELECT 1 AS ok FROM pg_advisory_xact_lock(hashtext(${`appt:${k}`}))`;
      }
      return fn(tx);
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
}

interface SlotCheck {
  institutionId: string;
  teacherId: string;
  studentId: string;
  bookedByUserId: string;
  startAt: Date;
  settings: ResolvedSettings & { timeZone: string };
  ignoreAppointmentId?: string;
}

/** Inside the locked transaction: the slot exists, has room, and the family has no other booking that day. */
async function checkSlotLocked(tx: Prisma.TransactionClient, c: SlotCheck): Promise<Slot> {
  const dateKey = dateKeyIn(c.startAt, c.settings.timeZone);
  const slots = await computeSlots(tx, c.institutionId, [c.teacherId], dateKey, dateKey, c.settings, { includeFull: true });
  const slot = slots.find((s) => s.startAt.getTime() === c.startAt.getTime());
  if (!slot) throw new ConflictError('That time is no longer offered. Please pick another slot.');
  const notSelf = c.ignoreAppointmentId ? { id: { not: c.ignoreAppointmentId } } : {};
  const taken = await tx.appointment.count({
    where: { institutionId: c.institutionId, teacherId: c.teacherId, startAt: slot.startAt, status: { in: ACTIVE }, ...notSelf },
  });
  if (taken >= slot.capacity) throw new ConflictError('Sorry, that slot was just taken. Please pick another one.');
  const sameDay = await tx.appointment.count({
    where: {
      institutionId: c.institutionId,
      teacherId: c.teacherId,
      dateKey,
      status: { in: ACTIVE },
      OR: [{ bookedByUserId: c.bookedByUserId }, { studentId: c.studentId }],
      ...notSelf,
    },
  });
  if (sameDay > 0) throw new ConflictError('You already have a booking with this teacher on that day');
  return slot;
}

async function guardianIdFor(ctx: Ctx): Promise<string | null> {
  if (ctx.role !== 'GUARDIAN') return null;
  const g = await prisma.guardian.findFirst({ where: { userId: ctx.userId, institutionId: ctx.institutionId }, select: { id: true } });
  return g?.id ?? null;
}

export async function createBooking(ctx: Ctx, input: CreateBookingDtoType) {
  const settings = await getSettings(ctx.institutionId);
  assertMayBook(ctx, settings);
  await assertFamilyStudent(ctx, input.studentId);
  await assertTeachesStudent(ctx.institutionId, input.studentId, input.teacherId);
  const now = new Date();
  if (!withinBookingWindow(input.startAt, now, settings.bookingWindowDays)) {
    throw new BadRequestError(`Bookings are open for the next ${settings.bookingWindowDays} days only`);
  }
  const dateKey = dateKeyIn(input.startAt, settings.timeZone);
  const guardianId = await guardianIdFor(ctx);

  const appt = await withDayLocks([`${input.teacherId}:${dateKey}`], async (tx) => {
    const slot = await checkSlotLocked(tx, {
      institutionId: ctx.institutionId,
      teacherId: input.teacherId,
      studentId: input.studentId,
      bookedByUserId: ctx.userId,
      startAt: input.startAt,
      settings,
    });
    return tx.appointment.create({
      data: {
        institutionId: ctx.institutionId,
        teacherId: input.teacherId,
        studentId: input.studentId,
        guardianId,
        bookedByUserId: ctx.userId,
        startAt: slot.startAt,
        endAt: slot.endAt,
        dateKey,
        status: settings.autoConfirm ? 'CONFIRMED' : 'PENDING',
        decidedAt: settings.autoConfirm ? now : null,
        availabilityId: slot.source === 'WEEKLY' ? slot.sourceId : null,
        ptmEventId: slot.source === 'PTM' ? slot.sourceId : null,
        mode: slot.mode,
        location: slot.location,
        meetingUrl: slot.meetingUrl,
        reason: input.reason,
        note: input.note,
      },
    });
  });

  await notifyBooked(appt, settings);
  return presentForFamily(appt, settings);
}

// ── Reading bookings ─────────────────────────────────────────────────────────

const bookingInclude = {
  teacher: { select: teacherSelect },
  student: { select: { id: true, firstName: true, lastName: true, studentId: true, avatarUrl: true, class: { select: { name: true } }, section: { select: { name: true } } } },
} as const;
type BookingRow = Prisma.AppointmentGetPayload<{ include: typeof bookingInclude }>;

function presentBase(a: Appointment, tz: string) {
  return {
    id: a.id,
    teacherId: a.teacherId,
    studentId: a.studentId,
    status: a.status,
    startAt: a.startAt.toISOString(),
    endAt: a.endAt.toISOString(),
    date: a.dateKey,
    startTime: hhmmIn(a.startAt, tz),
    endTime: hhmmIn(a.endAt, tz),
    mode: a.mode,
    location: a.location,
    meetingUrl: a.meetingUrl,
    reason: a.reason,
    note: a.note,
    cancelReason: a.cancelReason,
    cancelledAt: a.cancelledAt?.toISOString() ?? null,
    ptmEventId: a.ptmEventId,
    rescheduledFromId: a.rescheduledFromId,
    createdAt: a.createdAt.toISOString(),
  };
}

function presentForFamily(a: Appointment & Partial<Pick<BookingRow, 'teacher' | 'student'>>, s: ResolvedSettings & { timeZone: string }) {
  const active = (ACTIVE as string[]).includes(a.status);
  return {
    ...presentBase(a, s.timeZone),
    teacher: a.teacher ? { id: a.teacher.id, name: teacherName(a.teacher), avatarUrl: a.teacher.user.avatarUrl } : undefined,
    student: a.student ? { id: a.student.id, firstName: a.student.firstName, lastName: a.student.lastName } : undefined,
    canChange: active && canFamilyChange(a.startAt, new Date(), s.cancelCutoffHours),
  };
}

function presentForStaff(a: BookingRow, tz: string, guardians: Map<string, { name: string; phone: string | null }>, bookers: Map<string, string>) {
  return {
    ...presentBase(a, tz),
    staffNote: a.staffNote,
    outcomeAt: a.outcomeAt?.toISOString() ?? null,
    decidedAt: a.decidedAt?.toISOString() ?? null,
    teacher: { id: a.teacher.id, name: teacherName(a.teacher) },
    student: {
      id: a.student.id,
      firstName: a.student.firstName,
      lastName: a.student.lastName,
      studentId: a.student.studentId,
      avatarUrl: a.student.avatarUrl,
      className: a.student.class?.name ?? null,
      sectionName: a.student.section?.name ?? null,
    },
    guardian: a.guardianId ? guardians.get(a.guardianId) ?? null : null,
    bookedBy: bookers.get(a.bookedByUserId) ?? null,
  };
}

async function staffLookups(institutionId: string, rows: BookingRow[]) {
  const gIds = [...new Set(rows.map((r) => r.guardianId).filter((x): x is string => Boolean(x)))];
  const uIds = [...new Set(rows.map((r) => r.bookedByUserId))];
  const [gs, us] = await Promise.all([
    gIds.length ? prisma.guardian.findMany({ where: { institutionId, id: { in: gIds } }, select: { id: true, firstName: true, lastName: true, phone: true } }) : [],
    uIds.length ? prisma.user.findMany({ where: { institutionId, id: { in: uIds } }, select: { id: true, firstName: true, lastName: true } }) : [],
  ]);
  return {
    guardians: new Map(gs.map((g) => [g.id, { name: `${g.firstName} ${g.lastName}`.trim(), phone: g.phone }])),
    bookers: new Map(us.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()])),
  };
}

export async function listBookings(ctx: Ctx, q: { teacherId?: string; from?: string; to?: string; status?: string }) {
  const settings = await getSettings(ctx.institutionId);
  const today = dateKeyIn(new Date(), settings.timeZone);
  const from = q.from ?? today;
  const to = q.to ?? addDays(from, 6);
  let teacherFilter: string | undefined;
  if (isManager(ctx)) {
    teacherFilter = q.teacherId ? (await teacherInSchool(ctx.institutionId, q.teacherId)).id : undefined;
  } else {
    teacherFilter = await resolveTeacherId(ctx, q.teacherId);
  }
  const rows = await prisma.appointment.findMany({
    where: {
      institutionId: ctx.institutionId,
      dateKey: { gte: from, lte: to },
      ...(teacherFilter ? { teacherId: teacherFilter } : {}),
      ...(q.status ? { status: q.status as Appointment['status'] } : {}),
    },
    include: bookingInclude,
    orderBy: [{ startAt: 'asc' }],
    take: 1000,
  });
  const { guardians, bookers } = await staffLookups(ctx.institutionId, rows);
  return { from, to, timeZone: settings.timeZone, bookings: rows.map((r) => presentForStaff(r, settings.timeZone, guardians, bookers)) };
}

export async function myBookings(ctx: Ctx) {
  const settings = await getSettings(ctx.institutionId);
  const ids = await familyStudentIds(ctx);
  if (ids.length === 0) return { timeZone: settings.timeZone, cancelCutoffHours: settings.cancelCutoffHours, upcoming: [], past: [] };
  const rows = await prisma.appointment.findMany({
    where: { institutionId: ctx.institutionId, studentId: { in: ids } },
    include: bookingInclude,
    orderBy: { startAt: 'desc' },
    take: 200,
  });
  const now = Date.now();
  const all = rows.map((r) => presentForFamily(r, settings)); // never staffNote
  return {
    timeZone: settings.timeZone,
    cancelCutoffHours: settings.cancelCutoffHours,
    upcoming: all.filter((a) => new Date(a.endAt).getTime() > now && (ACTIVE as string[]).includes(a.status)).reverse(),
    past: all.filter((a) => !(new Date(a.endAt).getTime() > now && (ACTIVE as string[]).includes(a.status))),
  };
}

/** Student profile → meeting history (staff only). Teachers see private notes only for their own meetings. */
export async function studentHistory(ctx: Ctx, studentId: string) {
  const student = await prisma.student.findFirst({ where: { id: studentId, institutionId: ctx.institutionId }, select: { id: true, sectionId: true } });
  if (!student) throw new NotFoundError('Student not found');
  let ownTeacherId: string | null = null;
  if (!isManager(ctx)) {
    const own = await ownTeacher(ctx);
    if (!own) throw new ForbiddenError('Your account has no teacher profile');
    ownTeacherId = own.id;
    const sections = await teacherSectionIds(ctx.institutionId, ctx.userId);
    const met = await prisma.appointment.count({ where: { institutionId: ctx.institutionId, studentId, teacherId: own.id } });
    if (!(student.sectionId && sections.has(student.sectionId)) && met === 0) throw new NotFoundError('Student not found');
  }
  const settings = await getSettings(ctx.institutionId);
  const rows = await prisma.appointment.findMany({
    where: { institutionId: ctx.institutionId, studentId },
    include: bookingInclude,
    orderBy: { startAt: 'desc' },
    take: 200,
  });
  const { guardians, bookers } = await staffLookups(ctx.institutionId, rows);
  return rows.map((r) => {
    const p = presentForStaff(r, settings.timeZone, guardians, bookers);
    return ownTeacherId && r.teacherId !== ownTeacherId ? { ...p, staffNote: null } : p;
  });
}

// ── Changing bookings ────────────────────────────────────────────────────────

async function bookingOrThrow(ctx: Ctx, id: string): Promise<BookingRow> {
  const a = await prisma.appointment.findFirst({ where: { id, institutionId: ctx.institutionId }, include: bookingInclude });
  if (!a) throw new NotFoundError('Appointment not found');
  if (isManager(ctx)) return a;
  if (isFamily(ctx)) {
    const ids = await familyStudentIds(ctx);
    if (!ids.includes(a.studentId)) throw new NotFoundError('Appointment not found');
    return a;
  }
  const own = await ownTeacher(ctx);
  if (!own || own.id !== a.teacherId) throw new NotFoundError('Appointment not found');
  return a;
}

const isActive = (s: string) => (ACTIVE as string[]).includes(s);

export async function cancelBooking(ctx: Ctx, id: string, reason: string | null) {
  const a = await bookingOrThrow(ctx, id);
  if (!isActive(a.status)) throw new BadRequestError('This appointment is no longer active');
  const settings = await getSettings(ctx.institutionId);
  if (isFamily(ctx) && !canFamilyChange(a.startAt, new Date(), settings.cancelCutoffHours)) {
    throw new BadRequestError(`Appointments can be cancelled up to ${settings.cancelCutoffHours} hours before. Please contact the school.`);
  }
  const res = await prisma.appointment.updateMany({
    where: { id, institutionId: ctx.institutionId, status: { in: ACTIVE } },
    data: { status: 'CANCELLED', cancelledAt: new Date(), cancelledByUserId: ctx.userId, cancelReason: reason },
  });
  if (res.count === 0) throw new ConflictError('This appointment was changed by someone else');
  if (!isFamily(ctx)) await audit(ctx, 'APPOINTMENT_CANCELLED', 'bookings', id, { reason });
  const updated = { ...a, status: 'CANCELLED' as const, cancelReason: reason };
  await notifyCancelled(updated, settings, isFamily(ctx) ? 'family' : 'staff');
  return { id, status: 'CANCELLED' };
}

export async function rescheduleBooking(ctx: Ctx, id: string, startAt: Date) {
  const a = await bookingOrThrow(ctx, id);
  if (!isFamily(ctx) && !isManager(ctx)) throw new ForbiddenError('Teachers can cancel and ask the family to rebook');
  if (!isActive(a.status)) throw new BadRequestError('This appointment is no longer active');
  const settings = await getSettings(ctx.institutionId);
  const now = new Date();
  if (isFamily(ctx)) {
    if (!canFamilyChange(a.startAt, now, settings.cancelCutoffHours)) {
      throw new BadRequestError(`Appointments can be changed up to ${settings.cancelCutoffHours} hours before. Please contact the school.`);
    }
    if (!withinBookingWindow(startAt, now, settings.bookingWindowDays)) {
      throw new BadRequestError(`Bookings are open for the next ${settings.bookingWindowDays} days only`);
    }
  } else if (startAt.getTime() <= now.getTime()) {
    throw new BadRequestError('Pick a time in the future');
  }
  const newKey = dateKeyIn(startAt, settings.timeZone);
  // A manager moving an already-confirmed meeting keeps it confirmed.
  const confirmed = settings.autoConfirm || (isManager(ctx) && a.status === 'CONFIRMED');
  const created = await withDayLocks([`${a.teacherId}:${a.dateKey}`, `${a.teacherId}:${newKey}`], async (tx) => {
    const fresh = await tx.appointment.findFirst({ where: { id, institutionId: ctx.institutionId, status: { in: ACTIVE } } });
    if (!fresh) throw new ConflictError('This appointment was changed by someone else');
    const slot = await checkSlotLocked(tx, {
      institutionId: ctx.institutionId,
      teacherId: a.teacherId,
      studentId: a.studentId,
      bookedByUserId: a.bookedByUserId,
      startAt,
      settings,
      ignoreAppointmentId: id,
    });
    await tx.appointment.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledAt: now, cancelledByUserId: ctx.userId, cancelReason: 'Rescheduled' },
    });
    return tx.appointment.create({
      data: {
        institutionId: ctx.institutionId,
        teacherId: a.teacherId,
        studentId: a.studentId,
        guardianId: a.guardianId,
        bookedByUserId: a.bookedByUserId,
        startAt: slot.startAt,
        endAt: slot.endAt,
        dateKey: newKey,
        status: confirmed ? 'CONFIRMED' : 'PENDING',
        decidedAt: confirmed ? now : null,
        availabilityId: slot.source === 'WEEKLY' ? slot.sourceId : null,
        ptmEventId: slot.source === 'PTM' ? slot.sourceId : null,
        mode: slot.mode,
        location: slot.location,
        meetingUrl: slot.meetingUrl,
        reason: a.reason,
        note: a.note,
        rescheduledFromId: a.id,
      },
    });
  });
  if (!isFamily(ctx)) await audit(ctx, 'APPOINTMENT_RESCHEDULED', 'bookings', created.id, { from: id, startAt: created.startAt.toISOString() });
  await notifyBooked(created, settings);
  return presentForFamily(created, settings);
}

export async function decideBooking(ctx: Ctx, id: string, decision: 'CONFIRM' | 'DECLINE', reason: string | null) {
  if (isFamily(ctx)) throw new ForbiddenError('Only staff can accept or decline');
  const a = await bookingOrThrow(ctx, id);
  if (a.status !== 'PENDING') throw new BadRequestError('Only a waiting request can be accepted or declined');
  const status = decision === 'CONFIRM' ? 'CONFIRMED' : 'DECLINED';
  const res = await prisma.appointment.updateMany({
    where: { id, institutionId: ctx.institutionId, status: 'PENDING' },
    data: { status, decidedAt: new Date(), decidedByUserId: ctx.userId, ...(status === 'DECLINED' ? { cancelReason: reason } : {}) },
  });
  if (res.count === 0) throw new ConflictError('This appointment was changed by someone else');
  await audit(ctx, `APPOINTMENT_${status}`, 'bookings', id, { reason });
  const settings = await getSettings(ctx.institutionId);
  await notifyFamily(status === 'CONFIRMED' ? 'APPOINTMENT_CONFIRMED' : 'APPOINTMENT_DECLINED', { ...a, status, cancelReason: reason }, settings);
  return { id, status };
}

export async function recordOutcome(ctx: Ctx, id: string, outcome: 'ATTENDED' | 'NO_SHOW', staffNote: string | null | undefined) {
  if (isFamily(ctx)) throw new ForbiddenError('Only staff can record the outcome');
  const a = await bookingOrThrow(ctx, id);
  if (!['CONFIRMED', 'PENDING', 'ATTENDED', 'NO_SHOW'].includes(a.status)) throw new BadRequestError('This appointment was cancelled or declined');
  if (a.startAt.getTime() > Date.now()) throw new BadRequestError('You can mark the outcome once the meeting has started');
  await prisma.appointment.update({
    where: { id },
    data: { status: outcome, outcomeAt: new Date(), outcomeByUserId: ctx.userId, ...(staffNote !== undefined ? { staffNote } : {}) },
  });
  await audit(ctx, `APPOINTMENT_${outcome}`, 'bookings', id); // the note itself stays out of the audit log
  return { id, status: outcome };
}

export async function saveNotes(ctx: Ctx, id: string, staffNote: string | null) {
  if (isFamily(ctx)) throw new ForbiddenError('Notes are for staff only');
  await bookingOrThrow(ctx, id);
  await prisma.appointment.update({ where: { id }, data: { staffNote } });
  return { id, saved: true };
}

export async function icsFor(ctx: Ctx, id: string) {
  const a = await bookingOrThrow(ctx, id);
  const inst = await prisma.institution.findUnique({ where: { id: ctx.institutionId }, select: { name: true } });
  const student = `${a.student.firstName} ${a.student.lastName}`.trim();
  const summary = `Parent–teacher meeting: ${student} with ${teacherName(a.teacher)}`;
  const description = [inst?.name, a.reason ? `Reason: ${a.reason}` : null, a.meetingUrl ? `Join: ${a.meetingUrl}` : null].filter(Boolean).join('\n');
  return {
    filename: `appointment-${a.dateKey}.ics`,
    body: buildIcs({
      uid: `${a.id}@peoplenit-sms`,
      startAt: a.startAt,
      endAt: a.endAt,
      summary,
      description,
      location: a.mode === 'ONLINE' ? a.meetingUrl ?? 'Online' : a.location ?? inst?.name ?? null,
      url: a.meetingUrl,
      cancelled: a.status === 'CANCELLED' || a.status === 'DECLINED',
    }),
  };
}

// ── Notifications ────────────────────────────────────────────────────────────

export function channelsFor(s: ResolvedSettings, audience: 'family' | 'staff'): NotificationChannel[] {
  const out: NotificationChannel[] = [];
  if (s.notifyInApp) out.push('IN_APP');
  if (s.notifyEmail) out.push('EMAIL');
  // Staff never get SMS (it would spend school credits on internal alerts).
  if (s.notifySms && audience === 'family') out.push('SMS');
  return out;
}

async function varsFor(a: Appointment, tz: string) {
  const [teacher, student] = await Promise.all([
    prisma.teacher.findUnique({ where: { id: a.teacherId }, select: { userId: true, user: { select: { firstName: true, lastName: true } } } }),
    prisma.student.findUnique({ where: { id: a.studentId }, select: { firstName: true, lastName: true } }),
  ]);
  const place = a.mode === 'ONLINE' ? a.meetingUrl || 'Online' : a.location || '-';
  return {
    teacherUserId: teacher?.userId ?? null,
    vars: {
      studentName: student ? `${student.firstName} ${student.lastName}`.trim() : '',
      teacherName: teacher ? teacherName(teacher) : '',
      date: formatDateEn(a.startAt, tz),
      dateBn: formatDateBn(a.startAt, tz),
      time: formatTimeEn(a.startAt, tz),
      place,
      reason: a.reason || '-',
      cancelReason: a.cancelReason || '-',
      status: a.status === 'PENDING' ? 'waiting for confirmation' : a.status.toLowerCase(),
    },
  };
}

function send(type: NotificationType, institutionId: string, to: (string | null | undefined)[], channels: NotificationChannel[], contextId: string, vars: Record<string, string>, link: string) {
  const recipients = to.filter((x): x is string => Boolean(x));
  if (recipients.length === 0 || channels.length === 0) return;
  notifySafe({ institutionId, type, recipientUserIds: recipients, channels, contextId, vars, data: { link } });
}

async function notifyBooked(a: Appointment, s: ResolvedSettings & { timeZone: string }) {
  const { teacherUserId, vars } = await varsFor(a, s.timeZone);
  send('APPOINTMENT_BOOKED', a.institutionId, [teacherUserId], channelsFor(s, 'staff'), a.id, vars, '/appointments');
  if (a.status === 'CONFIRMED') send('APPOINTMENT_CONFIRMED', a.institutionId, [a.bookedByUserId], channelsFor(s, 'family'), a.id, vars, '/appointments');
}

async function notifyFamily(type: NotificationType, a: Appointment, s: ResolvedSettings & { timeZone: string }) {
  const { vars } = await varsFor(a, s.timeZone);
  send(type, a.institutionId, [a.bookedByUserId], channelsFor(s, 'family'), a.id, vars, '/appointments');
}

async function notifyCancelled(a: Appointment, s: ResolvedSettings & { timeZone: string }, by: 'family' | 'staff') {
  const { teacherUserId, vars } = await varsFor(a, s.timeZone);
  if (by === 'family') send('APPOINTMENT_CANCELLED', a.institutionId, [teacherUserId], channelsFor(s, 'staff'), a.id, vars, '/appointments');
  else send('APPOINTMENT_CANCELLED', a.institutionId, [a.bookedByUserId], channelsFor(s, 'family'), a.id, vars, '/appointments');
}

/** Used by the reminder scan. contextId carries the window so 24h and 1h are separate notifications. */
export async function notifyReminder(a: Appointment, s: ResolvedSettings & { timeZone: string }, kind: '24h' | '1h') {
  const { teacherUserId, vars } = await varsFor(a, s.timeZone);
  const v = { ...vars, when: kind === '24h' ? 'within 24 hours' : 'in one hour', whenBn: kind === '24h' ? '২৪ ঘণ্টার মধ্যে' : 'এক ঘণ্টা পর' };
  send('APPOINTMENT_REMINDER', a.institutionId, [a.bookedByUserId], channelsFor(s, 'family'), `${a.id}:${kind}`, v, '/appointments');
  send('APPOINTMENT_REMINDER', a.institutionId, [teacherUserId], (['IN_APP'] as NotificationChannel[]).filter(() => s.notifyInApp), `${a.id}:${kind}`, v, '/appointments');
}
