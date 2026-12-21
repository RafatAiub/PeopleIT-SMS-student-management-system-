import { z } from 'zod';
import { ADMIT_TOKEN_RE } from './admitCard.token';

const id = z.string().min(1, 'Invalid ID');
const optId = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined));

export const IdParamDto = z.object({ id });
export const ExamParamDto = z.object({ examId: id });

export const RoomDto = z.object({
  name: z.string().trim().min(1, 'Room name is required').max(60),
  building: z.string().trim().max(80).optional().nullable().transform((v) => (v ? v : null)),
  rows: z.coerce.number().int().min(1).max(50),
  benchesPerRow: z.coerce.number().int().min(1).max(20),
  seatsPerBench: z.coerce.number().int().min(1).max(6),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});
export type RoomInput = z.infer<typeof RoomDto>;

export const StudentsQueryDto = z.object({
  classId: optId,
  sectionId: optId,
});

export const AdmitCardPdfQueryDto = z.object({
  classId: optId,
  sectionId: optId,
  /** Comma-separated Student.id list (chosen students). */
  studentIds: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 2000) : undefined)),
  perPage: z
    .enum(['2', '4'])
    .optional()
    .transform((v) => (v === '4' ? 4 : 2) as 2 | 4),
  /** Card language: English, Bangla or both (default). */
  lang: z.enum(['en', 'bn', 'both']).default('both'),
});
export type AdmitCardPdfQuery = z.infer<typeof AdmitCardPdfQueryDto>;

export const GeneratePlanDto = z.object({
  /** Rooms in the order to fill; omitted → every active room. */
  roomIds: z.array(id).max(200).optional(),
  /** Classes to seat; omitted → every class of the exam. */
  classIds: z.array(id).max(200).optional(),
  mixClasses: z.boolean().default(false),
});
export type GeneratePlanInput = z.infer<typeof GeneratePlanDto>;

/** Manual change: put a student on a seat; if someone sits there they swap. */
export const MoveSeatDto = z.object({
  studentId: id,
  roomId: id,
  seatNo: z.coerce.number().int().min(1).max(10000),
});
export type MoveSeatInput = z.infer<typeof MoveSeatDto>;

export const SeatPlanPdfQueryDto = z.object({
  type: z.enum(['list', 'door']).default('list'),
  roomId: optId,
});

// Public verify link (admit card QR): shape only; the service checks the signature.
export const VerifyTokenParamDto = z.object({ token: z.string().regex(ADMIT_TOKEN_RE, 'Invalid admit card link') });
