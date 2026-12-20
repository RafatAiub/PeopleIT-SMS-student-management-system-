import { z } from 'zod';

export const BulkSubmitAttendanceDto = z.object({
  date: z.string().transform((val) => {
    const d = new Date(val);
    return isNaN(d.getTime()) ? new Date() : d;
  }),
  records: z.array(
    z.object({
      studentId: z.string().min(1, 'Student ID is required'),
      status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'HALF_DAY']),
      notes: z.string().optional().nullable(),
    })
  ),
  // Parent loop: false = in-app absence alert only; the register page then
  // asks before texting parents. Omitted = old behaviour (in-app + SMS), so
  // offline replays and older clients are unchanged.
  absenceSms: z.boolean().optional(),
});

/** Parent loop: one register (class + section + day). */
export const AbsenceAlertDto = z.object({
  className: z.string().min(1),
  sectionName: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'date must be YYYY-MM-DD'),
});
export type AbsenceAlertDtoType = z.infer<typeof AbsenceAlertDto>;

export const AttendanceQueryDto = z.object({
  page: z.string().optional().transform((val) => (val ? parseInt(val, 10) : 1)),
  pageSize: z.string().optional().transform((val) => (val ? parseInt(val, 10) : 20)),
  date: z.string().optional().transform((val) => (val ? new Date(val) : undefined)),
  startDate: z.string().optional().transform((val) => (val ? new Date(val) : undefined)),
  endDate: z.string().optional().transform((val) => (val ? new Date(val) : undefined)),
  studentId: z.string().optional(),
  status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'HALF_DAY']).optional(),
  classId: z.string().optional(),
  sectionId: z.string().optional(),
});

export const AssignTeacherDto = z.object({
  teacherId: z.string().min(1, 'Teacher ID is required'),
  sectionId: z.string().min(1, 'Section ID is required'),
});

export const AttendanceSheetQueryDto = z.object({
  className: z.string().min(1, 'Class name is required'),
  sectionName: z.string().min(1, 'Section name is required'),
  date: z.string().transform((val) => {
    const d = new Date(val);
    return isNaN(d.getTime()) ? new Date() : d;
  }),
});

export const WeeklyAttendanceSheetQueryDto = z.object({
  className: z.string().min(1, 'Class name is required'),
  sectionName: z.string().min(1, 'Section name is required'),
  startDate: z.string().transform((val) => {
    const d = new Date(val);
    return isNaN(d.getTime()) ? new Date() : d;
  }),
  endDate: z.string().transform((val) => {
    const d = new Date(val);
    return isNaN(d.getTime()) ? new Date() : d;
  }),
});

export const AttendanceSummaryQueryDto = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month must be YYYY-MM'),
  className: z.string().min(1, 'Class name is required'),
  sectionName: z.string().min(1, 'Section name is required'),
});

export type AttendanceSummaryQueryDtoType = z.infer<typeof AttendanceSummaryQueryDto>;
export type BulkSubmitAttendanceDtoType = z.infer<typeof BulkSubmitAttendanceDto>;
export type AttendanceQueryDtoType = z.infer<typeof AttendanceQueryDto>;
export type AssignTeacherDtoType = z.infer<typeof AssignTeacherDto>;
export type AttendanceSheetQueryDtoType = z.infer<typeof AttendanceSheetQueryDto>;
export type WeeklyAttendanceSheetQueryDtoType = z.infer<typeof WeeklyAttendanceSheetQueryDto>;
