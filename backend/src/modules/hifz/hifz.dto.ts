import { z } from 'zod';

// =============================================================================
// Hifz (T15) — request schemas. Every id is re-checked against the caller's
// institution in the service.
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
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Not a real date');
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
const bool = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);

export const IdParamDto = z.object({ id });
export const StudentParamDto = z.object({ studentId: id });
export const StudentParaParamDto = z.object({ studentId: id, para: z.coerce.number().int().min(1).max(30) });

// ── Settings ─────────────────────────────────────────────────────────────────

export const UpdateSettingsDto = z
  .object({
    usesSabqi: z.boolean(),
    usesManzil: z.boolean(),
    defaultDirection: z.enum(['FORWARD', 'BACKWARD']),
    grades: z
      .array(
        z.object({
          key: z.string().trim().regex(/^[A-Z0-9_]{1,30}$/, 'Use capital letters, digits and _'),
          label: z.string().trim().min(1).max(40),
          labelBn: z.string().trim().min(1).max(40),
        }),
      )
      .min(1)
      .max(12)
      .refine((g) => new Set(g.map((x) => x.key)).size === g.length, 'Grade keys must be unique'),
    notifyGuardianOnPara: z.boolean(),
    dailySmsToGuardian: z.boolean(),
  })
  .partial();
export type UpdateSettingsDtoType = z.infer<typeof UpdateSettingsDto>;

// ── Halaqas ──────────────────────────────────────────────────────────────────

export const HalaqaQueryDto = z.object({ active: bool.optional() });
export type HalaqaQueryDtoType = z.infer<typeof HalaqaQueryDto>;

export const CreateHalaqaDto = z.object({
  name: z.string().trim().min(1).max(80),
  nameBn: optText(80),
  teacherId: id.optional().nullable(),
  branchId: id.optional().nullable(),
  scheduleNote: optText(300),
});
export type CreateHalaqaDtoType = z.infer<typeof CreateHalaqaDto>;

export const UpdateHalaqaDto = CreateHalaqaDto.partial().extend({ active: z.boolean().optional() });
export type UpdateHalaqaDtoType = z.infer<typeof UpdateHalaqaDto>;

// ── Enrollments ──────────────────────────────────────────────────────────────

export const AddStudentsDto = z.object({
  studentIds: z.array(id).min(1).max(200),
  startDate: day,
  direction: z.enum(['FORWARD', 'BACKWARD']).optional(),
});
export type AddStudentsDtoType = z.infer<typeof AddStudentsDto>;

export const UpdateEnrollmentDto = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'COMPLETED', 'LEFT']).optional(),
  halaqaId: id.optional(),
  direction: z.enum(['FORWARD', 'BACKWARD']).optional(),
  note: optText(500),
  // Track D: level at admission
  entryParas: z.number().int().min(0).max(30).nullable().optional(),
  nazeraCompleted: z.boolean().nullable().optional(),
  tajweedLevel: z.enum(['BASIC', 'INTERMEDIATE', 'ADVANCED']).nullable().optional(),
});
export type UpdateEnrollmentDtoType = z.infer<typeof UpdateEnrollmentDto>;

// ── Daily ────────────────────────────────────────────────────────────────────

export const DailyQueryDto = z.object({ halaqaId: id, date: day });
export type DailyQueryDtoType = z.infer<typeof DailyQueryDto>;

const ayah = z.coerce.number().int().min(1).max(286);
const surah = z.coerce.number().int().min(1).max(114);

export const EntryInputDto = z.object({
  studentId: id,
  type: z.enum(['SABAQ', 'SABQI', 'MANZIL']),
  status: z.enum(['DONE', 'NOT_READY', 'ABSENT']),
  fromSurah: surah.optional().nullable(),
  fromAyah: ayah.optional().nullable(),
  toSurah: surah.optional().nullable(),
  toAyah: ayah.optional().nullable(),
  para: z.coerce.number().int().min(1).max(30).optional().nullable(),
  pages: z.coerce.number().min(0).max(604).optional().nullable(),
  lines: z.coerce.number().int().min(0).max(1000).optional().nullable(),
  mistakes: z.coerce.number().int().min(0).max(1000).default(0),
  hesitations: z.coerce.number().int().min(0).max(1000).default(0),
  grade: z.string().trim().max(30).optional().nullable(),
  note: optText(500),
});
export type EntryInputType = z.infer<typeof EntryInputDto>;

export const SaveDailyDto = z.object({
  halaqaId: id,
  date: day,
  entries: z.array(EntryInputDto).min(1).max(600),
});
export type SaveDailyDtoType = z.infer<typeof SaveDailyDto>;

// ── Para progress ────────────────────────────────────────────────────────────

export const SetParaDto = z.object({
  status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'MEMORIZED', 'TESTED']),
  testScore: z.coerce.number().int().min(0).max(100).optional().nullable(),
  note: optText(500),
});
export type SetParaDtoType = z.infer<typeof SetParaDto>;

// ── Reports / me ─────────────────────────────────────────────────────────────

export const MonthlyQueryDto = z.object({ halaqaId: id, month });
export type MonthlyQueryDtoType = z.infer<typeof MonthlyQueryDto>;

export const MeQueryDto = z.object({ studentId: id.optional() });
export type MeQueryDtoType = z.infer<typeof MeQueryDto>;
