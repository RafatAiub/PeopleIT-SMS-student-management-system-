import { z } from 'zod';
import { isDateKey, isHhmm, hhmmToMinutes } from './appointments.logic';

// =============================================================================
// T9 appointments — request schemas. Every id is re-checked against
// req.tenantId in the service.
// =============================================================================

const id = z.string().trim().min(1).max(64);
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));
const dateKey = z.string().trim().refine(isDateKey, 'Use a date like 2026-12-05');
const hhmm = z.string().trim().refine(isHhmm, 'Use a time like 09:30');
const mode = z.enum(['IN_PERSON', 'ONLINE']);
const url = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https:\/\/[^\s]+$/i.test(v), 'Meeting link must start with https://');

export const IdParamDto = z.object({ id });
export const StudentParamDto = z.object({ studentId: id });

// ── Settings ─────────────────────────────────────────────────────────────────

export const UpdateSettingsDto = z
  .object({
    autoConfirm: z.boolean(),
    cancelCutoffHours: z.coerce.number().int().min(0).max(168),
    bookingWindowDays: z.coerce.number().int().min(1).max(180),
    allowGuardians: z.boolean(),
    allowStudents: z.boolean(),
    blockHolidays: z.boolean(),
    remindersEnabled: z.boolean(),
    notifyInApp: z.boolean(),
    notifyEmail: z.boolean(),
    notifySms: z.boolean(),
  })
  .partial();
export type UpdateSettingsDtoType = z.infer<typeof UpdateSettingsDto>;

// ── Availability ─────────────────────────────────────────────────────────────

const timeRange = <T extends { startTime?: string; endTime?: string; slotMinutes?: number }>(v: T) =>
  !v.startTime || !v.endTime || hhmmToMinutes(v.endTime) - hhmmToMinutes(v.startTime) >= (v.slotMinutes ?? 5);

const availabilityBase = z.object({
  teacherId: id.optional(), // staff: defaults to self; admin: any teacher
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: hhmm,
  endTime: hhmm,
  slotMinutes: z.coerce.number().int().min(5).max(240).default(15),
  capacity: z.coerce.number().int().min(1).max(20).default(1),
  mode: mode.default('IN_PERSON'),
  location: optText(200),
  meetingUrl: url,
  validFrom: dateKey.optional().nullable(),
  validTo: dateKey.optional().nullable(),
  active: z.boolean().default(true),
});
export const CreateAvailabilityDto = availabilityBase.refine(timeRange, {
  message: 'The end time must be after the start time, with room for at least one slot',
  path: ['endTime'],
});
export const UpdateAvailabilityDto = availabilityBase.omit({ teacherId: true }).partial().refine(timeRange, {
  message: 'The end time must be after the start time, with room for at least one slot',
  path: ['endTime'],
});
export type CreateAvailabilityDtoType = z.infer<typeof CreateAvailabilityDto>;
export type UpdateAvailabilityDtoType = z.infer<typeof UpdateAvailabilityDto>;

export const TeacherQueryDto = z.object({ teacherId: id.optional() });

// ── Exceptions ───────────────────────────────────────────────────────────────

export const CreateExceptionDto = z
  .object({
    teacherId: id.optional(),
    date: dateKey,
    endDate: dateKey.optional(),
    reason: optText(200),
  })
  .refine((v) => !v.endDate || v.endDate >= v.date, { message: 'The last day must be on or after the first', path: ['endDate'] });
export type CreateExceptionDtoType = z.infer<typeof CreateExceptionDto>;

export const ExceptionQueryDto = z.object({ teacherId: id.optional(), from: dateKey.optional(), to: dateKey.optional() });

// ── PTM day ──────────────────────────────────────────────────────────────────

const ptmBase = z.object({
  title: z.string().trim().min(1).max(120),
  date: dateKey,
  startTime: hhmm,
  endTime: hhmm,
  slotMinutes: z.coerce.number().int().min(5).max(120).default(10),
  capacity: z.coerce.number().int().min(1).max(20).default(1),
  mode: mode.default('IN_PERSON'),
  location: optText(200),
  meetingUrl: url,
  teacherIds: z.array(id).min(1).max(500),
  active: z.boolean().default(true),
});
export const CreatePtmDto = ptmBase.refine(timeRange, {
  message: 'The end time must be after the start time, with room for at least one slot',
  path: ['endTime'],
});
export const UpdatePtmDto = ptmBase.partial().refine(timeRange, {
  message: 'The end time must be after the start time, with room for at least one slot',
  path: ['endTime'],
});
export type CreatePtmDtoType = z.infer<typeof CreatePtmDto>;
export type UpdatePtmDtoType = z.infer<typeof UpdatePtmDto>;

// ── Slots + bookings ─────────────────────────────────────────────────────────

export const SlotQueryDto = z
  .object({
    teacherId: id,
    studentId: id.optional(), // guardians/students: which child
    from: dateKey.optional(),
    to: dateKey.optional(),
    includeFull: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
  })
  .refine((v) => !v.from || !v.to || v.to >= v.from, { message: 'Invalid date range', path: ['to'] });

export const CreateBookingDto = z.object({
  studentId: id,
  teacherId: id,
  startAt: z.coerce.date(),
  reason: optText(200),
  note: optText(1000),
});
export type CreateBookingDtoType = z.infer<typeof CreateBookingDto>;

export const RescheduleDto = z.object({ startAt: z.coerce.date() });
export const CancelDto = z.object({ reason: optText(300) });
export const DecisionDto = z.object({ decision: z.enum(['CONFIRM', 'DECLINE']), reason: optText(300) });
// staffNote absent = keep the existing note (unlike optText, undefined stays undefined).
export const OutcomeDto = z.object({
  outcome: z.enum(['ATTENDED', 'NO_SHOW']),
  staffNote: z
    .string()
    .trim()
    .max(4000)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v || null)),
});
export const NotesDto = z.object({ staffNote: optText(4000) });

export const BookingQueryDto = z.object({
  teacherId: id.optional(),
  from: dateKey.optional(),
  to: dateKey.optional(),
  status: z.enum(['PENDING', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'ATTENDED', 'NO_SHOW']).optional(),
});
