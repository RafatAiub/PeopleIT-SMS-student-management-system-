import { Prisma } from '@prisma/client';
import QRCode from 'qrcode';
import { prisma } from '../../config/prisma';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/AppError';
import { resolveLogoBuffer } from '../../utils/pdfHeader';
import { checkFeature, type FeatureCheck, type StudentRestriction } from '../fee-dues/restriction.service';
import { renderAdmitCardsPdf, renderSeatPlanPdf, type AdmitCardData, type SeatPlanPdfRoom } from './admitCard.pdf';
import { assignSeats, roomCapacity, rollRanges, seatLabel, compareRoll, positionOfSeatNo, type SeatStudent } from './seatPlan.logic';
import { localDigits, type CardLang } from './admitCard.labels';
import { admitVerifyUrl, parseAdmitToken, signAdmitToken, verifyAdmitToken } from './admitCard.token';
import { getQrSecret } from '../qr-checkin/qr.token';
import { WITH_TRASHED } from '../../config/softDelete';
import type { AdmitCardPdfQuery, GeneratePlanInput, MoveSeatInput, RoomInput } from './admitCard.dto';

// =============================================================================
// Admit cards + seat plans (gap review F). Every query is scoped by
// institutionId (classes through their branch). Branch-limited staff are
// narrowed further by the T6 Prisma branch middleware on Student reads.
//
// Fee restriction: when the school blocks admit cards for unpaid fees
// (FeeDuesSettings.blockAdmitCard, or a manual block), those students are
// left out of the printed PDF and listed with the reason; asking only for
// blocked students answers 403 FEE_RESTRICTED (see the controller).
// =============================================================================

// ── Rooms ────────────────────────────────────────────────────────────────

const roomSelect = { id: true, name: true, building: true, rows: true, benchesPerRow: true, seatsPerBench: true, isActive: true, sortOrder: true } as const;

export async function listRooms(institutionId: string) {
  const rooms = await prisma.examRoom.findMany({ where: { institutionId }, select: roomSelect, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  return rooms.map((r) => ({ ...r, capacity: roomCapacity(r) }));
}

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

export async function createRoom(institutionId: string, input: RoomInput) {
  try {
    const r = await prisma.examRoom.create({ data: { ...input, institutionId }, select: roomSelect });
    return { ...r, capacity: roomCapacity(r) };
  } catch (e) {
    if (isUniqueViolation(e)) throw new ConflictError(`A room named "${input.name}" already exists`);
    throw e;
  }
}

async function roomOrThrow(institutionId: string, id: string) {
  const room = await prisma.examRoom.findFirst({ where: { id, institutionId }, select: { id: true, name: true } });
  if (!room) throw new NotFoundError('Room not found');
  return room;
}

export async function updateRoom(institutionId: string, id: string, input: RoomInput) {
  await roomOrThrow(institutionId, id);
  const used = await prisma.seatAssignment.findMany({ where: { institutionId, roomId: id }, select: { seatNo: true }, orderBy: { seatNo: 'desc' }, take: 1 });
  if (used.length && used[0].seatNo > roomCapacity(input)) {
    throw new ConflictError('A saved seat plan uses more seats in this room than the new size allows. Regenerate the seat plan first.');
  }
  try {
    const r = await prisma.examRoom.update({ where: { id }, data: input, select: roomSelect });
    return { ...r, capacity: roomCapacity(r) };
  } catch (e) {
    if (isUniqueViolation(e)) throw new ConflictError(`A room named "${input.name}" already exists`);
    throw e;
  }
}

export async function deleteRoom(institutionId: string, id: string) {
  await roomOrThrow(institutionId, id);
  const use = await prisma.seatAssignment.findFirst({ where: { institutionId, roomId: id }, select: { seatPlan: { select: { exam: { select: { name: true } } } } } });
  if (use) throw new ConflictError(`This room is used in the seat plan of "${use.seatPlan.exam.name}". Regenerate or delete that plan first.`);
  await prisma.examRoom.delete({ where: { id } });
}

// ── Exam + students ──────────────────────────────────────────────────────

async function examOrThrow(institutionId: string, examId: string) {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, institutionId },
    select: { id: true, name: true, academicYear: { select: { label: true } }, classes: { select: { classId: true } } },
  });
  if (!exam) throw new NotFoundError('Exam not found');
  return exam;
}

const studentSelect = {
  id: true,
  studentId: true,
  firstName: true,
  lastName: true,
  rollNumber: true,
  avatarUrl: true,
  classId: true,
  sectionId: true,
  class: { select: { id: true, name: true, level: true } },
  section: { select: { id: true, name: true } },
} as const;
type StudentRow = Prisma.StudentGetPayload<{ select: typeof studentSelect }>;

async function examStudents(
  institutionId: string,
  exam: Awaited<ReturnType<typeof examOrThrow>>,
  f: { classId?: string; sectionId?: string; classIds?: string[]; studentIds?: string[] },
): Promise<StudentRow[]> {
  const examClassIds = exam.classes.map((c) => c.classId);
  const wanted = f.classIds ?? (f.classId ? [f.classId] : undefined);
  if (wanted && examClassIds.length && wanted.some((c) => !examClassIds.includes(c))) {
    throw new BadRequestError(`A chosen class is not part of exam "${exam.name}"`);
  }
  const classFilter = wanted ?? (examClassIds.length ? examClassIds : undefined);
  const where: Prisma.StudentWhereInput = {
    institutionId,
    deletedAt: null,
    status: 'ACTIVE',
    classId: classFilter ? { in: classFilter } : { not: null },
    class: { branch: { institutionId } },
  };
  if (f.sectionId) where.sectionId = f.sectionId;
  if (f.studentIds) where.id = { in: f.studentIds };
  const rows = await prisma.student.findMany({ where, select: studentSelect });
  return rows.sort(
    (a, b) =>
      (a.class?.level ?? 0) - (b.class?.level ?? 0) ||
      (a.class?.name ?? '').localeCompare(b.class?.name ?? '') ||
      (a.section?.name ?? '').localeCompare(b.section?.name ?? '') ||
      compareRoll({ roll: a.rollNumber, name: fullName(a) }, { roll: b.rollNumber, name: fullName(b) }),
  );
}

const fullName = (s: { firstName: string; lastName: string }) => `${s.firstName} ${s.lastName}`.trim();

export function restrictionReason(r: StudentRestriction): string {
  if (r.source === 'MANUAL_BLOCK') return 'Blocked by the school office for unpaid fees';
  const parts: string[] = [];
  if (r.monthsDue > 0) parts.push(`${r.monthsDue} month${r.monthsDue === 1 ? '' : 's'}`);
  if (r.amountDue > 0) parts.push(`Tk ${r.amountDue}`);
  return `Fees due${parts.length ? `: ${parts.join(', ')}` : ''}`;
}

async function admitCardBlocks(institutionId: string, ids: string[]): Promise<{ check: FeatureCheck; byId: Map<string, string> }> {
  const check = await checkFeature(institutionId, ids, 'ADMIT_CARD');
  return { check, byId: new Map(check.students.map((s) => [s.studentId, restrictionReason(s)])) };
}

async function seatsFor(institutionId: string, examId: string, lang: CardLang = 'en') {
  const plan = await prisma.seatPlan.findFirst({
    where: { examId, institutionId },
    select: { seats: { select: { studentId: true, row: true, bench: true, seat: true, seatNo: true, room: { select: { name: true } } } } },
  });
  const word = lang === 'bn' ? 'আসন' : 'seat';
  return new Map((plan?.seats ?? []).map((s) => [s.studentId, `${s.room.name}, ${word} ${localDigits(String(s.seatNo), lang)} (${seatLabel(s)})`]));
}

function subjectName(s: { name: string; nameBn: string | null }, lang: CardLang): string {
  if (lang === 'en' || !s.nameBn) return s.name;
  return lang === 'bn' ? s.nameBn : `${s.name} / ${s.nameBn}`;
}

/** Students an admit card can be printed for, with any fee block and seat. */
export async function listCandidates(institutionId: string, examId: string, q: { classId?: string; sectionId?: string }) {
  const exam = await examOrThrow(institutionId, examId);
  const students = await examStudents(institutionId, exam, q);
  const [{ byId }, seats] = await Promise.all([admitCardBlocks(institutionId, students.map((s) => s.id)), seatsFor(institutionId, examId)]);
  return students.map((s) => ({
    id: s.id,
    studentCode: s.studentId,
    name: fullName(s),
    roll: s.rollNumber,
    className: s.class?.name ?? null,
    sectionName: s.section?.name ?? null,
    hasPhoto: !!s.avatarUrl,
    seat: seats.get(s.id) ?? null,
    blocked: byId.has(s.id),
    blockedReason: byId.get(s.id) ?? null,
  }));
}

async function photoBuffer(url: string | null): Promise<Buffer | null> {
  if (!url) return null;
  if (!url.startsWith('data:') && !/^https?:\/\//.test(url)) return null;
  return resolveLogoBuffer(url);
}

/**
 * QR = verify link (2026-12-21): `${FRONTEND_URL}/verify/admit/<token>`, the
 * token signed for this school (admitCard.token.ts). Low error correction and
 * a 240 px render keep the modules as large as possible at the printed size.
 */
async function admitQr(institutionId: string, studentId: string, examId: string): Promise<Buffer | null> {
  try {
    const url = admitVerifyUrl(signAdmitToken(institutionId, studentId, examId, getQrSecret()));
    return await QRCode.toBuffer(url, { type: 'png', margin: 0, width: 240, errorCorrectionLevel: 'L' });
  } catch {
    return null;
  }
}

export type AdmitVerifyStatus = 'VALID' | 'EXAM_DELETED' | 'STUDENT_INACTIVE';
export interface AdmitVerifyInfo {
  status: AdmitVerifyStatus;
  institution: { name: string; logoUrl: string | null };
  student: { name: string; photoUrl: string | null; className: string | null; sectionName: string | null; roll: string | null };
  exam: { name: string; startDate: Date; endDate: Date } | null;
}

/**
 * Public check behind the admit card QR. The student is looked up by id
 * (trashed rows included), then the signature is checked with THAT student's
 * institutionId; the exam is read only inside the same institution. Returns
 * only what an invigilator needs — no phone, guardian, fees or ids.
 */
export async function verifyAdmitCard(token: string): Promise<AdmitVerifyInfo> {
  const notFound = () => new NotFoundError('This admit card could not be verified');
  const parsed = parseAdmitToken(token);
  if (!parsed) throw notFound();
  const student = await prisma.student.findUnique({
    where: { id: parsed.studentId, ...WITH_TRASHED },
    select: {
      institutionId: true,
      firstName: true,
      lastName: true,
      rollNumber: true,
      avatarUrl: true,
      status: true,
      deletedAt: true,
      class: { select: { name: true } },
      section: { select: { name: true } },
      institution: { select: { name: true, logoUrl: true } },
    },
  });
  if (!student || !verifyAdmitToken(token, student.institutionId, getQrSecret())) throw notFound();
  const exam = await prisma.exam.findFirst({
    where: { id: parsed.examId, institutionId: student.institutionId },
    select: { name: true, startDate: true, endDate: true },
  });
  const inactive = student.deletedAt !== null || student.status !== 'ACTIVE';
  return {
    status: !exam ? 'EXAM_DELETED' : inactive ? 'STUDENT_INACTIVE' : 'VALID',
    institution: { name: student.institution.name, logoUrl: student.institution.logoUrl },
    student: {
      name: fullName(student),
      photoUrl: student.avatarUrl,
      className: student.class?.name ?? null,
      sectionName: student.section?.name ?? null,
      roll: student.rollNumber,
    },
    exam: exam ? { name: exam.name, startDate: exam.startDate, endDate: exam.endDate } : null,
  };
}

export interface AdmitCardPdfResult {
  pdf: Buffer | null;
  printed: number;
  skipped: Array<{ id: string; name: string; reason: string }>;
  /** Set when every requested student is blocked (controller → 403). */
  blockedCheck: FeatureCheck | null;
}

export async function admitCardsPdf(institutionId: string, examId: string, q: AdmitCardPdfQuery): Promise<AdmitCardPdfResult> {
  const exam = await examOrThrow(institutionId, examId);
  const students = await examStudents(institutionId, exam, q);
  if (!students.length) throw new BadRequestError('No students found for this exam and selection');
  const { check, byId } = await admitCardBlocks(institutionId, students.map((s) => s.id));
  const printable = students.filter((s) => !byId.has(s.id));
  const skipped = students.filter((s) => byId.has(s.id)).map((s) => ({ id: s.id, name: fullName(s), reason: byId.get(s.id)! }));
  if (!printable.length) return { pdf: null, printed: 0, skipped, blockedCheck: check };

  const classIds = [...new Set(printable.map((s) => s.classId!).filter(Boolean))];
  const [institution, timetable, seats] = await Promise.all([
    prisma.institution.findUnique({ where: { id: institutionId }, select: { name: true, logoUrl: true, address: true, phone: true, email: true } }),
    prisma.examTimetable.findMany({
      where: { institutionId, examId, classId: { in: classIds } },
      select: { classId: true, date: true, startTime: true, endTime: true, subject: { select: { name: true, nameBn: true } } },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    }),
    seatsFor(institutionId, examId, q.lang),
  ]);

  const cards: AdmitCardData[] = [];
  // Photos one at a time: remote photos have a 4 s timeout each; data URLs are instant.
  for (const s of printable) {
    cards.push({
      name: fullName(s),
      studentCode: s.studentId,
      roll: s.rollNumber,
      className: s.class?.name ?? null,
      sectionName: s.section?.name ?? null,
      photo: await photoBuffer(s.avatarUrl),
      seat: seats.get(s.id) ?? null,
      qr: await admitQr(institutionId, s.id, exam.id),
      routine: timetable
        .filter((t) => t.classId === s.classId)
        .map((t) => ({ date: t.date, startTime: t.startTime, endTime: t.endTime, subject: subjectName(t.subject, q.lang) })),
    });
  }
  const pdf = await renderAdmitCardsPdf({
    institution: institution ?? { name: 'Institution' },
    examName: exam.name,
    sessionLabel: exam.academicYear?.label ?? null,
    perPage: q.perPage,
    lang: q.lang,
    cards,
  });
  return { pdf, printed: cards.length, skipped, blockedCheck: null };
}

// ── Seat plan ────────────────────────────────────────────────────────────

export async function generatePlan(institutionId: string, userId: string, examId: string, input: GeneratePlanInput) {
  const exam = await examOrThrow(institutionId, examId);
  const rooms = input.roomIds?.length
    ? await prisma.examRoom.findMany({ where: { institutionId, id: { in: input.roomIds } } })
    : await prisma.examRoom.findMany({ where: { institutionId, isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  if (input.roomIds?.length) {
    if (rooms.length !== new Set(input.roomIds).size) throw new BadRequestError('Some rooms are invalid or belong to another institution');
    rooms.sort((a, b) => input.roomIds!.indexOf(a.id) - input.roomIds!.indexOf(b.id));
  }
  if (!rooms.length) throw new BadRequestError('Add at least one exam room first');

  const students = await examStudents(institutionId, exam, { classIds: input.classIds?.length ? input.classIds : undefined });
  if (!students.length) throw new BadRequestError('No students to seat for this exam');

  const seatStudents: SeatStudent[] = students.map((s) => ({
    id: s.id,
    classKey: `${s.classId}:${s.sectionId ?? ''}`,
    mixKey: s.classId!,
    classOrder: s.class?.level ?? 0,
    roll: s.rollNumber,
    name: `${s.class?.name ?? ''} ${s.section?.name ?? ''} ${fullName(s)}`,
  }));
  const result = assignSeats(rooms, seatStudents, { mixClasses: input.mixClasses });
  if (result.unseated.length) {
    throw new BadRequestError(
      `The rooms hold ${result.capacity} seats but ${students.length} students sit this exam. Add rooms or seats for ${result.unseated.length} more students.`,
    );
  }

  await prisma.$transaction(async (tx) => {
    const plan = await tx.seatPlan.upsert({
      where: { examId },
      create: { institutionId, examId, mixClasses: input.mixClasses, generatedByUserId: userId },
      update: { mixClasses: input.mixClasses, generatedByUserId: userId },
      select: { id: true },
    });
    await tx.seatAssignment.deleteMany({ where: { seatPlanId: plan.id } });
    await tx.seatAssignment.createMany({
      data: result.assignments.map((a) => ({ institutionId, seatPlanId: plan.id, roomId: a.roomId, studentId: a.studentId, row: a.row, bench: a.bench, seat: a.seat, seatNo: a.seatNo })),
    });
  });
  const plan = await getPlan(institutionId, examId);
  return { ...plan, sameClassBenches: result.sameClassBenches };
}

export async function getPlan(institutionId: string, examId: string) {
  const exam = await examOrThrow(institutionId, examId);
  const plan = await prisma.seatPlan.findFirst({
    where: { examId, institutionId },
    select: {
      id: true,
      mixClasses: true,
      updatedAt: true,
      seats: {
        select: {
          row: true,
          bench: true,
          seat: true,
          seatNo: true,
          room: { select: roomSelect },
          student: { select: studentSelect },
        },
        orderBy: [{ seatNo: 'asc' }],
      },
    },
  });
  if (!plan) return { exam: { id: exam.id, name: exam.name }, plan: null, rooms: [], total: 0 };

  const rooms = new Map<string, { room: (typeof plan.seats)[number]['room']; seats: typeof plan.seats }>();
  for (const s of plan.seats) {
    const e = rooms.get(s.room.id) ?? { room: s.room, seats: [] };
    e.seats.push(s);
    rooms.set(s.room.id, e);
  }
  const out = [...rooms.values()]
    .sort((a, b) => a.room.sortOrder - b.room.sortOrder || a.room.name.localeCompare(b.room.name))
    .map(({ room, seats }) => {
      const groups = new Map<string, { className: string; sectionName: string | null; rolls: Array<string | null> }>();
      for (const s of seats) {
        const k = `${s.student.classId}:${s.student.sectionId ?? ''}`;
        const g = groups.get(k) ?? { className: s.student.class?.name ?? '-', sectionName: s.student.section?.name ?? null, rolls: [] };
        g.rolls.push(s.student.rollNumber);
        groups.set(k, g);
      }
      return {
        id: room.id,
        name: room.name,
        building: room.building,
        rows: room.rows,
        benchesPerRow: room.benchesPerRow,
        seatsPerBench: room.seatsPerBench,
        capacity: roomCapacity(room),
        seats: seats.map((s) => ({
          seatNo: s.seatNo,
          row: s.row,
          bench: s.bench,
          seat: s.seat,
          label: seatLabel(s),
          student: {
            id: s.student.id,
            studentCode: s.student.studentId,
            name: fullName(s.student),
            roll: s.student.rollNumber,
            className: s.student.class?.name ?? null,
            sectionName: s.student.section?.name ?? null,
          },
        })),
        summary: [...groups.values()].map((g) => ({ className: g.className, sectionName: g.sectionName, count: g.rolls.length, rolls: rollRanges(g.rolls) })),
      };
    });
  return { exam: { id: exam.id, name: exam.name }, plan: { id: plan.id, mixClasses: plan.mixClasses, updatedAt: plan.updatedAt }, rooms: out, total: plan.seats.length };
}

/**
 * Manual change after generating: put a student on a seat of any of the
 * school's rooms. If someone already sits there, the two swap seats.
 */
export async function moveSeat(institutionId: string, examId: string, input: MoveSeatInput) {
  await examOrThrow(institutionId, examId);
  const plan = await prisma.seatPlan.findFirst({ where: { examId, institutionId }, select: { id: true } });
  if (!plan) throw new NotFoundError('No seat plan for this exam yet');
  const [mine, room] = await Promise.all([
    prisma.seatAssignment.findFirst({ where: { seatPlanId: plan.id, institutionId, studentId: input.studentId } }),
    prisma.examRoom.findFirst({ where: { id: input.roomId, institutionId } }),
  ]);
  if (!mine) throw new NotFoundError('This student is not in the seat plan');
  if (!room) throw new NotFoundError('Room not found');
  const pos = positionOfSeatNo(room, input.seatNo);
  if (!pos) throw new BadRequestError(`${room.name} has seats 1 to ${roomCapacity(room)}`);
  if (mine.roomId === room.id && mine.seatNo === input.seatNo) return getPlan(institutionId, examId);

  await prisma.$transaction(async (tx) => {
    const other = await tx.seatAssignment.findFirst({ where: { seatPlanId: plan.id, roomId: room.id, seatNo: input.seatNo } });
    // Park the moving student on seat 0 first, so the unique (plan, room, seatNo) never clashes mid-swap.
    await tx.seatAssignment.update({ where: { id: mine.id }, data: { seatNo: 0 } });
    if (other) {
      await tx.seatAssignment.update({ where: { id: other.id }, data: { roomId: mine.roomId, seatNo: mine.seatNo, row: mine.row, bench: mine.bench, seat: mine.seat } });
    }
    await tx.seatAssignment.update({ where: { id: mine.id }, data: { roomId: room.id, seatNo: input.seatNo, ...pos } });
    await tx.seatPlan.update({ where: { id: plan.id }, data: { updatedAt: new Date() } });
  });
  return getPlan(institutionId, examId);
}

export async function deletePlan(institutionId: string, examId: string) {
  await examOrThrow(institutionId, examId);
  await prisma.seatPlan.deleteMany({ where: { examId, institutionId } });
}

export async function seatPlanPdf(institutionId: string, examId: string, q: { type: 'list' | 'door'; roomId?: string }) {
  const data = await getPlan(institutionId, examId);
  if (!data.plan) throw new NotFoundError('No seat plan for this exam yet');
  const institution = await prisma.institution.findUnique({ where: { id: institutionId }, select: { name: true, logoUrl: true, address: true, phone: true, email: true } });
  const rooms: SeatPlanPdfRoom[] = data.rooms
    .filter((r) => !q.roomId || r.id === q.roomId)
    .map((r) => ({
      name: r.name,
      building: r.building,
      capacity: r.capacity,
      summary: r.summary,
      seats: r.seats.map((s) => ({ seatNo: s.seatNo, label: s.label, roll: s.student.roll, name: s.student.name, className: s.student.className, sectionName: s.student.sectionName, studentCode: s.student.studentCode })),
    }));
  if (q.roomId && !rooms.length) throw new NotFoundError('Room not found in this seat plan');
  return renderSeatPlanPdf({ institution: institution ?? { name: 'Institution' }, examName: data.exam.name, type: q.type, rooms });
}
