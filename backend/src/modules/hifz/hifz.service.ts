import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { currentBranchScope } from '../../config/requestContext';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../utils/AppError';
import { notifySafe } from '../notifications/notifications.service';
import * as guardianRepository from '../guardians/guardian.repository';
import * as studentRepository from '../students/student.repository';
import { toCsv } from '../donations/donations.logic';
import {
  addDays,
  ayahsInParas,
  buildHeatmap,
  buildParaGrid,
  markCurrentPara,
  currentPositionOf,
  dayString,
  entryProblem,
  estimateCompletion,
  memorizedParaNumbers,
  mergeConfig,
  monthRange,
  monthlyRow,
  newAyahsBetween,
  parseDay,
  percentOfParas,
  todayUtc,
  type HifzConfig,
} from './hifz.logic';
import { JUZ_STARTS, SURAHS } from './quran.data';
import type {
  AddStudentsDtoType,
  CreateHalaqaDtoType,
  DailyQueryDtoType,
  EntryInputType,
  HalaqaQueryDtoType,
  MeQueryDtoType,
  MonthlyQueryDtoType,
  SaveDailyDtoType,
  SetParaDtoType,
  UpdateEnrollmentDtoType,
  UpdateHalaqaDtoType,
  UpdateSettingsDtoType,
} from './hifz.dto';

// =============================================================================
// Hifz (T15). Every query is scoped by ctx.institutionId (from the verified
// JWT via setTenant). Routes are gated by requireModule('islamic.hifz') and the
// T6 role grid (feature `hifz`); this layer adds the row-level rules:
//   • TEACHER — only halaqas where they are the teacher (and the students in
//     them). ADMIN / MANAGEMENT / SUPER_ADMIN and any other staff role that an
//     admin granted `hifz` see every halaqa.
//   • Branch-limited staff (T6) — only halaqas of their branches, plus halaqas
//     with no branch.
//   • STUDENT — own record; GUARDIAN — linked children only (/me).
// =============================================================================

export interface HifzCtx {
  institutionId: string;
  userId: string;
  role: string;
}

export const MODULE_KEY = 'islamic.hifz' as const;
const isTeacher = (ctx: HifzCtx) => ctx.role === 'TEACHER';

const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
const num = (v: number | null | undefined) => (v == null ? null : v);

// ── Settings ─────────────────────────────────────────────────────────────────

export async function getSettings(institutionId: string): Promise<HifzConfig> {
  const row = await prisma.hifzSettings.findUnique({ where: { institutionId } });
  return mergeConfig(row?.config);
}

export async function updateSettings(ctx: HifzCtx, input: UpdateSettingsDtoType): Promise<HifzConfig> {
  const current = await getSettings(ctx.institutionId);
  const next = mergeConfig(current, input);
  await prisma.hifzSettings.upsert({
    where: { institutionId: ctx.institutionId },
    create: { institutionId: ctx.institutionId, config: next as unknown as Prisma.InputJsonValue },
    update: { config: next as unknown as Prisma.InputJsonValue },
  });
  return next;
}

// ── Reference data ───────────────────────────────────────────────────────────

export function quranReference() {
  return { surahs: SURAHS, juz: JUZ_STARTS };
}

// ── Access helpers ───────────────────────────────────────────────────────────

/** Extra `where` that limits halaqas to what the actor may see. */
function halaqaScope(ctx: HifzCtx): Prisma.HifzHalaqaWhereInput {
  const and: Prisma.HifzHalaqaWhereInput[] = [];
  if (isTeacher(ctx)) and.push({ teacherId: ctx.userId });
  const branches = currentBranchScope();
  if (branches) and.push({ OR: [{ branchId: null }, { branchId: { in: branches } }] });
  return and.length ? { AND: and } : {};
}

async function halaqaOrThrow(ctx: HifzCtx, id: string) {
  const h = await prisma.hifzHalaqa.findFirst({
    where: { id, institutionId: ctx.institutionId, ...halaqaScope(ctx) },
  });
  if (!h) throw new NotFoundError('Halaqa not found');
  return h;
}

const teacherOut = (t: { id: string; firstName: string; lastName: string } | null) => (t ? { id: t.id, name: fullName(t) } : null);

/**
 * Read/write access to one student's Hifz record: the student must exist in
 * this school (branch-limited staff: in their branches) and, for a teacher, be
 * enrolled in one of their halaqas.
 */
async function assertStaffStudentAccess(ctx: HifzCtx, studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, institutionId: ctx.institutionId },
    select: { id: true, firstName: true, lastName: true, rollNumber: true, avatarUrl: true },
  });
  if (!student) throw new NotFoundError('Student not found');
  if (isTeacher(ctx)) {
    const enrolled = await prisma.hifzEnrollment.count({
      where: { institutionId: ctx.institutionId, studentId, halaqa: { teacherId: ctx.userId } },
    });
    if (enrolled === 0) throw new NotFoundError('Student not found');
  }
  return student;
}

async function assertCanReadSelf(ctx: HifzCtx, studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, institutionId: ctx.institutionId },
    select: { id: true, firstName: true, lastName: true, rollNumber: true, avatarUrl: true, userId: true },
  });
  if (!student) throw new NotFoundError('Student not found');
  if (ctx.role === 'STUDENT' && student.userId === ctx.userId) return student;
  if (ctx.role === 'GUARDIAN') {
    const linked = await guardianRepository.findLinkedStudentIdsByUserId(ctx.institutionId, ctx.userId);
    if (linked.includes(studentId)) return student;
  }
  throw new NotFoundError('Student not found');
}

async function validTeacher(institutionId: string, teacherId: string) {
  const u = await prisma.user.findFirst({
    where: { id: teacherId, institutionId, role: { in: ['TEACHER', 'ADMIN', 'MANAGEMENT'] } },
    select: { id: true },
  });
  if (!u) throw new NotFoundError('Teacher not found');
}

async function validBranch(ctx: HifzCtx, branchId: string) {
  const b = await prisma.branch.findFirst({ where: { id: branchId, institutionId: ctx.institutionId }, select: { id: true } });
  if (!b) throw new NotFoundError('Branch not found');
  const scope = currentBranchScope();
  if (scope && !scope.includes(branchId)) throw new ForbiddenError('That branch is outside the branches you are allowed to work with.');
}

// ── Halaqas ──────────────────────────────────────────────────────────────────

const halaqaInclude = {
  teacher: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.HifzHalaqaInclude;

type HalaqaRow = Prisma.HifzHalaqaGetPayload<{ include: typeof halaqaInclude }>;

const halaqaOut = (h: HalaqaRow, studentCount = 0) => ({
  id: h.id,
  name: h.name,
  nameBn: h.nameBn,
  teacherId: h.teacherId,
  branchId: h.branchId,
  scheduleNote: h.scheduleNote,
  active: h.active,
  createdAt: h.createdAt,
  updatedAt: h.updatedAt,
  teacher: teacherOut(h.teacher),
  studentCount,
});

export async function listHalaqas(ctx: HifzCtx, q: HalaqaQueryDtoType) {
  const rows = await prisma.hifzHalaqa.findMany({
    where: { institutionId: ctx.institutionId, ...halaqaScope(ctx), ...(q.active == null ? {} : { active: q.active }) },
    include: halaqaInclude,
    orderBy: [{ active: 'desc' }, { name: 'asc' }],
    take: 500,
  });
  const counts = await prisma.hifzEnrollment.groupBy({
    by: ['halaqaId'],
    where: { institutionId: ctx.institutionId, halaqaId: { in: rows.map((r) => r.id) }, status: 'ACTIVE' },
    _count: { _all: true },
  });
  const countBy = new Map(counts.map((c) => [c.halaqaId, c._count._all]));
  return rows.map((r) => halaqaOut(r, countBy.get(r.id) ?? 0));
}

export async function createHalaqa(ctx: HifzCtx, input: CreateHalaqaDtoType) {
  // A teacher's own halaqa is always theirs (otherwise they could not see it).
  const teacherId = isTeacher(ctx) ? ctx.userId : (input.teacherId ?? null);
  if (isTeacher(ctx) && input.teacherId && input.teacherId !== ctx.userId) {
    throw new ForbiddenError('Teachers can only create halaqas for themselves');
  }
  if (teacherId && !isTeacher(ctx)) await validTeacher(ctx.institutionId, teacherId);
  if (input.branchId) await validBranch(ctx, input.branchId);
  const h = await prisma.hifzHalaqa.create({
    data: {
      institutionId: ctx.institutionId,
      name: input.name,
      nameBn: input.nameBn ?? null,
      teacherId,
      branchId: input.branchId ?? null,
      scheduleNote: input.scheduleNote ?? null,
    },
    include: halaqaInclude,
  });
  return halaqaOut(h, 0);
}

export async function updateHalaqa(ctx: HifzCtx, id: string, input: UpdateHalaqaDtoType) {
  const h = await halaqaOrThrow(ctx, id);
  if (input.teacherId !== undefined) {
    if (isTeacher(ctx) && input.teacherId !== ctx.userId) throw new ForbiddenError('Only an admin can change the teacher of a halaqa');
    if (input.teacherId) await validTeacher(ctx.institutionId, input.teacherId);
  }
  if (input.branchId) await validBranch(ctx, input.branchId);
  const data: Prisma.HifzHalaqaUncheckedUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.nameBn !== undefined) data.nameBn = input.nameBn;
  if (input.teacherId !== undefined) data.teacherId = input.teacherId;
  if (input.branchId !== undefined) data.branchId = input.branchId;
  if (input.scheduleNote !== undefined) data.scheduleNote = input.scheduleNote;
  if (input.active !== undefined) data.active = input.active;
  const updated = await prisma.hifzHalaqa.update({ where: { id: h.id }, data, include: halaqaInclude });
  const studentCount = await prisma.hifzEnrollment.count({ where: { institutionId: ctx.institutionId, halaqaId: id, status: 'ACTIVE' } });
  return halaqaOut(updated, studentCount);
}

export async function deleteHalaqa(ctx: HifzCtx, id: string) {
  const h = await halaqaOrThrow(ctx, id);
  const entries = await prisma.hifzEntry.count({ where: { institutionId: ctx.institutionId, halaqaId: h.id } });
  if (entries > 0) throw new ConflictError('This halaqa has lesson records - archive it (inactive) instead of deleting it');
  await prisma.$transaction([
    prisma.hifzEnrollment.deleteMany({ where: { institutionId: ctx.institutionId, halaqaId: h.id } }),
    prisma.hifzHalaqa.deleteMany({ where: { id: h.id, institutionId: ctx.institutionId } }),
  ]);
  return { id: h.id };
}

// ── Enrollments ──────────────────────────────────────────────────────────────

const studentLite = (s: { id: string; firstName: string; lastName: string; rollNumber: string | null; avatarUrl: string | null }) => ({
  id: s.id,
  name: fullName(s),
  rollNo: s.rollNumber ?? undefined,
  photo: s.avatarUrl ?? undefined,
});

const enrollmentOut = (e: {
  id: string;
  halaqaId: string;
  studentId: string;
  startDate: Date;
  direction: string;
  status: string;
  completedAt: Date | null;
  note: string | null;
  entryParas?: number | null;
  nazeraCompleted?: boolean | null;
  tajweedLevel?: string | null;
}) => ({
  id: e.id,
  halaqaId: e.halaqaId,
  studentId: e.studentId,
  startDate: dayString(e.startDate),
  direction: e.direction,
  status: e.status,
  completedAt: e.completedAt,
  note: e.note,
  // Track D: level at admission
  entryParas: e.entryParas ?? null,
  nazeraCompleted: e.nazeraCompleted ?? null,
  tajweedLevel: e.tajweedLevel ?? null,
});

export async function listHalaqaStudents(ctx: HifzCtx, halaqaId: string) {
  const halaqa = await halaqaOrThrow(ctx, halaqaId);
  const rows = await prisma.hifzEnrollment.findMany({
    where: { institutionId: ctx.institutionId, halaqaId: halaqa.id },
    include: {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          rollNumber: true,
          avatarUrl: true,
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
    take: 1000,
  });
  const paras = await prisma.hifzParaProgress.findMany({
    where: { institutionId: ctx.institutionId, studentId: { in: rows.map((r) => r.studentId) }, status: { in: ['MEMORIZED', 'TESTED'] } },
    select: { studentId: true, para: true },
  });
  const parasBy = new Map<string, number[]>();
  for (const p of paras) parasBy.set(p.studentId, [...(parasBy.get(p.studentId) ?? []), p.para]);
  return rows
    .map((e) => {
      const done = parasBy.get(e.studentId) ?? [];
      return {
        ...enrollmentOut(e),
        student: {
          ...studentLite(e.student),
          className: e.student.class?.name,
          sectionName: e.student.section?.name,
        },
        memorizedParas: done.length,
        percent: percentOfParas(done),
      };
    })
    .sort((a, b) => (a.student.rollNo ?? '').localeCompare(b.student.rollNo ?? '', undefined, { numeric: true }) || a.student.name.localeCompare(b.student.name));
}

export async function addStudents(ctx: HifzCtx, halaqaId: string, input: AddStudentsDtoType) {
  const halaqa = await halaqaOrThrow(ctx, halaqaId);
  if (!halaqa.active) throw new BadRequestError('This halaqa is archived');
  const ids = [...new Set(input.studentIds)];
  const students = await prisma.student.findMany({
    where: { institutionId: ctx.institutionId, id: { in: ids } },
    select: { id: true, firstName: true, lastName: true },
  });
  if (students.length !== ids.length) throw new NotFoundError('Student not found');

  // One active enrollment per student.
  const elsewhere = await prisma.hifzEnrollment.findMany({
    where: { institutionId: ctx.institutionId, studentId: { in: ids }, status: 'ACTIVE', halaqaId: { not: halaqa.id } },
    include: { halaqa: { select: { name: true } } },
  });
  if (elsewhere.length) {
    const nameOf = new Map(students.map((s) => [s.id, fullName(s)]));
    throw new ConflictError(`Already in another active halaqa: ${elsewhere.map((e) => `${nameOf.get(e.studentId)} (${e.halaqa.name})`).join(', ')}`);
  }

  const config = await getSettings(ctx.institutionId);
  const startDate = parseDay(input.startDate);
  const direction = input.direction ?? config.defaultDirection;
  const existing = await prisma.hifzEnrollment.findMany({ where: { institutionId: ctx.institutionId, halaqaId: halaqa.id, studentId: { in: ids } } });
  const existingBy = new Map(existing.map((e) => [e.studentId, e]));

  const out = await prisma.$transaction(async (tx) => {
    const result = [];
    for (const studentId of ids) {
      const prev = existingBy.get(studentId);
      if (prev && prev.status === 'ACTIVE') {
        result.push(prev); // idempotent
      } else if (prev) {
        result.push(await tx.hifzEnrollment.update({ where: { id: prev.id }, data: { status: 'ACTIVE', completedAt: null, startDate, direction } }));
      } else {
        result.push(await tx.hifzEnrollment.create({ data: { institutionId: ctx.institutionId, halaqaId: halaqa.id, studentId, startDate, direction } }));
      }
    }
    return result;
  });
  return out.map(enrollmentOut);
}

async function enrollmentOrThrow(ctx: HifzCtx, id: string) {
  const e = await prisma.hifzEnrollment.findFirst({
    where: { id, institutionId: ctx.institutionId, halaqa: { ...halaqaScope(ctx) } },
  });
  if (!e) throw new NotFoundError('Enrollment not found');
  return e;
}

export async function updateEnrollment(ctx: HifzCtx, id: string, input: UpdateEnrollmentDtoType) {
  const e = await enrollmentOrThrow(ctx, id);
  const data: Prisma.HifzEnrollmentUncheckedUpdateInput = {};

  const nextStatus = input.status ?? e.status;
  const nextHalaqaId = input.halaqaId ?? e.halaqaId;

  if (input.halaqaId && input.halaqaId !== e.halaqaId) {
    const target = await halaqaOrThrow(ctx, input.halaqaId);
    if (!target.active) throw new BadRequestError('That halaqa is archived');
    const dupe = await prisma.hifzEnrollment.findFirst({ where: { halaqaId: target.id, studentId: e.studentId }, select: { id: true } });
    if (dupe) throw new ConflictError('The student already has a record in that halaqa');
    data.halaqaId = target.id;
  }
  if (nextStatus === 'ACTIVE' && (e.status !== 'ACTIVE' || nextHalaqaId !== e.halaqaId)) {
    const other = await prisma.hifzEnrollment.findFirst({
      where: { institutionId: ctx.institutionId, studentId: e.studentId, status: 'ACTIVE', id: { not: e.id } },
      select: { id: true },
    });
    if (other) throw new ConflictError('The student is already active in another halaqa');
  }
  if (input.status) {
    data.status = input.status;
    data.completedAt = input.status === 'COMPLETED' ? (e.completedAt ?? new Date()) : null;
  }
  if (input.direction) data.direction = input.direction;
  if (input.note !== undefined) data.note = input.note;
  // Track D: level at admission
  if (input.entryParas !== undefined) data.entryParas = input.entryParas;
  if (input.nazeraCompleted !== undefined) data.nazeraCompleted = input.nazeraCompleted;
  if (input.tajweedLevel !== undefined) data.tajweedLevel = input.tajweedLevel;
  const updated = await prisma.hifzEnrollment.update({ where: { id: e.id }, data });
  return enrollmentOut(updated);
}

export async function deleteEnrollment(ctx: HifzCtx, id: string) {
  const e = await enrollmentOrThrow(ctx, id);
  const entries = await prisma.hifzEntry.count({ where: { institutionId: ctx.institutionId, studentId: e.studentId, halaqaId: e.halaqaId } });
  if (entries > 0) throw new ConflictError('This student has lesson records in the halaqa - set the status to Left instead of removing');
  await prisma.hifzEnrollment.deleteMany({ where: { id: e.id, institutionId: ctx.institutionId } });
  return { id: e.id };
}

// ── Entries (daily) ──────────────────────────────────────────────────────────

const entryInclude = { recordedBy: { select: { id: true, firstName: true, lastName: true } } } satisfies Prisma.HifzEntryInclude;
type EntryRow = Prisma.HifzEntryGetPayload<{ include: typeof entryInclude }>;

const entryOut = (e: EntryRow) => ({
  id: e.id,
  studentId: e.studentId,
  halaqaId: e.halaqaId,
  date: dayString(e.date),
  type: e.type,
  status: e.status,
  fromSurah: num(e.fromSurah),
  fromAyah: num(e.fromAyah),
  toSurah: num(e.toSurah),
  toAyah: num(e.toAyah),
  para: num(e.para),
  pages: num(e.pages),
  lines: num(e.lines),
  mistakes: e.mistakes,
  hesitations: e.hesitations,
  grade: e.grade,
  note: e.note,
  recordedBy: { id: e.recordedBy.id, name: fullName(e.recordedBy) },
});

export async function getDaily(ctx: HifzCtx, q: DailyQueryDtoType) {
  const halaqa = await prisma.hifzHalaqa.findFirst({
    where: { id: q.halaqaId, institutionId: ctx.institutionId, ...halaqaScope(ctx) },
    include: halaqaInclude,
  });
  if (!halaqa) throw new NotFoundError('Halaqa not found');
  const date = parseDay(q.date);
  const enrollments = await prisma.hifzEnrollment.findMany({
    where: { institutionId: ctx.institutionId, halaqaId: halaqa.id, status: 'ACTIVE' },
    include: { student: { select: { id: true, firstName: true, lastName: true, rollNumber: true, avatarUrl: true } } },
    take: 1000,
  });
  const studentIds = enrollments.map((e) => e.studentId);
  const [entries, previous] = await Promise.all([
    prisma.hifzEntry.findMany({ where: { institutionId: ctx.institutionId, studentId: { in: studentIds }, date }, include: entryInclude }),
    prisma.hifzEntry.findMany({
      where: { institutionId: ctx.institutionId, studentId: { in: studentIds }, type: 'SABAQ', date: { lt: date }, toSurah: { not: null } },
      include: entryInclude,
      orderBy: [{ studentId: 'asc' }, { date: 'desc' }],
      distinct: ['studentId'],
    }),
  ]);
  const todayBy = new Map<string, Record<string, ReturnType<typeof entryOut>>>();
  for (const e of entries) {
    const m = todayBy.get(e.studentId) ?? {};
    m[e.type] = entryOut(e);
    todayBy.set(e.studentId, m);
  }
  const lastBy = new Map(previous.map((e) => [e.studentId, entryOut(e)]));
  const rows = enrollments
    .map((e) => ({
      enrollmentId: e.id,
      student: studentLite(e.student),
      entries: todayBy.get(e.studentId) ?? {},
      ...(lastBy.has(e.studentId) ? { lastSabaq: lastBy.get(e.studentId) } : {}),
    }))
    .sort((a, b) => (a.student.rollNo ?? '').localeCompare(b.student.rollNo ?? '', undefined, { numeric: true }) || a.student.name.localeCompare(b.student.name));
  return {
    date: q.date,
    halaqa: { id: halaqa.id, name: halaqa.name, nameBn: halaqa.nameBn, teacher: teacherOut(halaqa.teacher) },
    rows,
  };
}

export async function saveDaily(ctx: HifzCtx, input: SaveDailyDtoType) {
  const halaqa = await halaqaOrThrow(ctx, input.halaqaId);
  if (!halaqa.active) throw new BadRequestError('This halaqa is archived');
  const config = await getSettings(ctx.institutionId);
  const date = parseDay(input.date);

  // Last write wins for a repeated (student, type).
  const byKey = new Map<string, EntryInputType>();
  for (const e of input.entries) byKey.set(`${e.studentId}:${e.type}`, e);
  const entries = [...byKey.values()];

  const studentIds = [...new Set(entries.map((e) => e.studentId))];
  const enrolled = await prisma.hifzEnrollment.findMany({
    where: { institutionId: ctx.institutionId, halaqaId: halaqa.id, status: 'ACTIVE', studentId: { in: studentIds } },
    select: { studentId: true, student: { select: { firstName: true, lastName: true } } },
  });
  if (enrolled.length !== studentIds.length) throw new ValidationError('Every student must be enrolled in this halaqa');
  const nameOf = new Map(enrolled.map((e) => [e.studentId, fullName(e.student)]));

  const gradeKeys = new Set(config.grades.map((g) => g.key));
  for (const e of entries) {
    const who = `${nameOf.get(e.studentId)} (${e.type})`;
    if (e.type === 'SABQI' && !config.usesSabqi) throw new ValidationError('Sabqi is switched off in Hifz settings');
    if (e.type === 'MANZIL' && !config.usesManzil) throw new ValidationError('Manzil is switched off in Hifz settings');
    if (e.grade && !gradeKeys.has(e.grade)) throw new ValidationError(`${who}: unknown grade ${e.grade}`);
    const problem = entryProblem(e);
    if (problem) throw new ValidationError(`${who}: ${problem}`);
  }

  const ids = await prisma.$transaction(
    entries.map((e) => {
      const data = {
        halaqaId: halaqa.id,
        status: e.status,
        fromSurah: e.fromSurah ?? null,
        fromAyah: e.fromAyah ?? null,
        toSurah: e.toSurah ?? null,
        toAyah: e.toAyah ?? null,
        para: e.para ?? null,
        pages: e.pages ?? null,
        lines: e.lines ?? null,
        mistakes: e.mistakes,
        hesitations: e.hesitations,
        grade: e.grade ?? null,
        note: e.note ?? null,
        recordedById: ctx.userId,
      };
      return prisma.hifzEntry.upsert({
        where: { studentId_date_type: { studentId: e.studentId, date, type: e.type } },
        create: { institutionId: ctx.institutionId, studentId: e.studentId, date, type: e.type, ...data },
        update: data,
        select: { id: true },
      });
    }),
  );
  const saved = await prisma.hifzEntry.findMany({
    where: { institutionId: ctx.institutionId, id: { in: ids.map((i) => i.id) } },
    include: entryInclude,
  });
  return { saved: saved.length, entries: saved.map(entryOut) };
}

export async function deleteEntry(ctx: HifzCtx, id: string) {
  const e = await prisma.hifzEntry.findFirst({
    where: {
      id,
      institutionId: ctx.institutionId,
      ...(isTeacher(ctx) || currentBranchScope() ? { halaqa: { ...halaqaScope(ctx) } } : {}),
    },
    select: { id: true },
  });
  if (!e) throw new NotFoundError('Entry not found');
  await prisma.hifzEntry.deleteMany({ where: { id: e.id, institutionId: ctx.institutionId } });
}

// ── Progress ─────────────────────────────────────────────────────────────────

async function buildProgress(institutionId: string, student: { id: string; firstName: string; lastName: string; rollNumber: string | null; avatarUrl: string | null }) {
  const today = todayUtc();
  const [paraRows, enrollments, latestSabaq, last30, heatSabaq, recent] = await Promise.all([
    prisma.hifzParaProgress.findMany({ where: { institutionId, studentId: student.id } }),
    prisma.hifzEnrollment.findMany({
      where: { institutionId, studentId: student.id },
      include: { halaqa: { include: halaqaInclude } },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.hifzEntry.findMany({
      where: { institutionId, studentId: student.id, type: 'SABAQ', status: 'DONE', toSurah: { not: null } },
      orderBy: { date: 'desc' },
      take: 1,
    }),
    prisma.hifzEntry.findMany({
      where: { institutionId, studentId: student.id, type: 'SABAQ', status: 'DONE', date: { gte: addDays(today, -29), lte: today } },
    }),
    prisma.hifzEntry.findMany({
      where: { institutionId, studentId: student.id, type: 'SABAQ', date: { gte: addDays(today, -119), lte: today } },
    }),
    prisma.hifzEntry.findMany({
      where: { institutionId, studentId: student.id },
      include: entryInclude,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 20,
    }),
  ]);

  const currentPosition = currentPositionOf(latestSabaq);
  const grid = markCurrentPara(
    buildParaGrid(
      paraRows.map((r) => ({ para: r.para, status: r.status, completedAt: r.completedAt, testScore: r.testScore })),
    ),
    currentPosition?.para,
  );
  const memorized = memorizedParaNumbers(grid);
  const ayahsLast30Days = newAyahsBetween(last30, addDays(today, -29), today);
  const lessonDaysLast30 = new Set(last30.map((e) => e.date.toISOString().slice(0, 10))).size;
  const chosen = enrollments.find((e) => e.status === 'ACTIVE') ?? enrollments[0] ?? null;

  return {
    student: studentLite(student),
    enrollment: chosen
      ? {
          ...enrollmentOut(chosen),
          halaqa: { id: chosen.halaqa.id, name: chosen.halaqa.name, teacher: teacherOut(chosen.halaqa.teacher) ?? undefined },
        }
      : null,
    paras: grid,
    memorizedParas: memorized.length,
    percent: percentOfParas(memorized),
    currentPosition,
    ayahsLast30Days,
    estimatedCompletion: estimateCompletion(ayahsInParas(memorized), ayahsLast30Days, today, lessonDaysLast30),
    heatmap: buildHeatmap(heatSabaq, today, 120),
    recent: recent.map(entryOut),
  };
}

export async function studentProgress(ctx: HifzCtx, studentId: string) {
  const student = await assertStaffStudentAccess(ctx, studentId);
  return buildProgress(ctx.institutionId, student);
}

const PARA_DONE = new Set(['MEMORIZED', 'TESTED']);

export async function setPara(ctx: HifzCtx, studentId: string, para: number, input: SetParaDtoType) {
  const student = await assertStaffStudentAccess(ctx, studentId);
  const prev = await prisma.hifzParaProgress.findUnique({ where: { studentId_para: { studentId, para } } });
  if (input.status === 'NOT_STARTED') {
    // Undo a mistaken tap: drop the row. No notification.
    await prisma.hifzParaProgress.deleteMany({ where: { institutionId: ctx.institutionId, studentId, para } });
    return { id: null, studentId, para, status: 'NOT_STARTED' as const, completedAt: null, testScore: null, testedAt: null, note: null };
  }
  const now = new Date();
  const finished = PARA_DONE.has(input.status);
  const data = {
    status: input.status,
    completedAt: finished ? (prev?.completedAt ?? now) : null,
    testScore: input.status === 'TESTED' ? (input.testScore ?? null) : null,
    testedById: input.status === 'TESTED' ? ctx.userId : null,
    testedAt: input.status === 'TESTED' ? now : null,
    note: input.note ?? null,
  };
  const row = await prisma.hifzParaProgress.upsert({
    where: { studentId_para: { studentId, para } },
    create: { institutionId: ctx.institutionId, studentId, para, ...data },
    update: data,
  });

  if (finished && !(prev && PARA_DONE.has(prev.status))) await notifyParaCompleted(ctx.institutionId, student, para, input.status);

  return {
    id: row.id,
    studentId: row.studentId,
    para: row.para,
    status: row.status,
    completedAt: row.completedAt,
    testScore: num(row.testScore),
    testedAt: row.testedAt,
    note: row.note,
  };
}

async function notifyParaCompleted(
  institutionId: string,
  student: { id: string; firstName: string; lastName: string },
  para: number,
  status: string,
) {
  const config = await getSettings(institutionId);
  if (!config.notifyGuardianOnPara) return;
  const [row, inst] = await Promise.all([
    prisma.student.findFirst({
      where: { id: student.id, institutionId },
      select: { userId: true, guardians: { select: { guardian: { select: { userId: true } } } } },
    }),
    prisma.institution.findUnique({ where: { id: institutionId }, select: { name: true } }),
  ]);
  const to = [row?.userId, ...(row?.guardians.map((g) => g.guardian.userId) ?? [])].filter((x): x is string => Boolean(x));
  if (to.length === 0) return;
  notifySafe({
    institutionId,
    type: 'HIFZ_PARA_COMPLETED',
    recipientUserIds: [...new Set(to)],
    // Once per child and para, however often the status is toggled.
    contextId: `${student.id}:${para}`,
    data: { link: '/hifz/mine', studentId: student.id, para },
    vars: {
      studentName: fullName(student),
      para: String(para),
      status: status === 'TESTED' ? 'tested' : 'memorised',
      statusBn: status === 'TESTED' ? 'পরীক্ষা সম্পন্ন' : 'হিফজ সম্পন্ন',
      institutionName: inst?.name ?? '',
    },
  });
}

// ── /me ──────────────────────────────────────────────────────────────────────

export async function myProgress(ctx: HifzCtx, q: MeQueryDtoType) {
  let studentId = q.studentId;
  if (ctx.role === 'STUDENT') {
    const own = await studentRepository.findByUserId(ctx.institutionId, ctx.userId);
    if (!own) throw new NotFoundError('Student not found');
    if (studentId && studentId !== own.id) throw new NotFoundError('Student not found');
    studentId = own.id;
  } else if (ctx.role === 'GUARDIAN') {
    const linked = await guardianRepository.findLinkedStudentIdsByUserId(ctx.institutionId, ctx.userId);
    if (!studentId) {
      if (linked.length === 0) throw new NotFoundError('Student not found');
      // B106: open on a child who is actually enrolled in Hifz, not just the first link.
      const enrolled = await prisma.hifzEnrollment.findFirst({
        where: { institutionId: ctx.institutionId, studentId: { in: linked } },
        select: { studentId: true },
      });
      studentId = enrolled?.studentId ?? linked[0];
    }
  } else {
    throw new ForbiddenError('This page is for students and guardians');
  }
  const student = await assertCanReadSelf(ctx, studentId);
  return buildProgress(ctx.institutionId, student);
}

// ── Monthly report ───────────────────────────────────────────────────────────

export async function monthlyReport(ctx: HifzCtx, q: MonthlyQueryDtoType) {
  const halaqa = await halaqaOrThrow(ctx, q.halaqaId);
  const { start, end } = monthRange(q.month);
  const lastDay = addDays(end, -1);
  const [config, enrollments] = await Promise.all([
    getSettings(ctx.institutionId),
    prisma.hifzEnrollment.findMany({
      where: { institutionId: ctx.institutionId, halaqaId: halaqa.id },
      include: { student: { select: { id: true, firstName: true, lastName: true, rollNumber: true, avatarUrl: true } } },
      take: 1000,
    }),
  ]);
  const studentIds = enrollments.map((e) => e.studentId);
  const [entries, completed] = await Promise.all([
    prisma.hifzEntry.findMany({
      where: { institutionId: ctx.institutionId, halaqaId: halaqa.id, studentId: { in: studentIds }, date: { gte: start, lte: lastDay } },
    }),
    prisma.hifzParaProgress.groupBy({
      by: ['studentId'],
      where: { institutionId: ctx.institutionId, studentId: { in: studentIds }, status: { in: ['MEMORIZED', 'TESTED'] }, completedAt: { gte: start, lt: end } },
      _count: { _all: true },
    }),
  ]);
  const completedBy = new Map(completed.map((c) => [c.studentId, c._count._all]));
  const gradeKeys = config.grades.map((g) => g.key);
  const rows = enrollments
    .map((e) => {
      const mine = entries.filter((x) => x.studentId === e.studentId);
      return { enrollment: e, mine };
    })
    .filter(({ enrollment, mine }) => enrollment.status !== 'LEFT' || mine.length > 0)
    .map(({ enrollment, mine }) => ({
      student: studentLite(enrollment.student),
      ...monthlyRow(mine, completedBy.get(enrollment.studentId) ?? 0, gradeKeys),
    }))
    .sort((a, b) => (a.student.rollNo ?? '').localeCompare(b.student.rollNo ?? '', undefined, { numeric: true }) || a.student.name.localeCompare(b.student.name));
  return { month: q.month, rows };
}

export async function monthlyCsv(ctx: HifzCtx, q: MonthlyQueryDtoType): Promise<string> {
  const [report, config] = await Promise.all([monthlyReport(ctx, q), getSettings(ctx.institutionId)]);
  const header = [
    'Roll',
    'Student',
    'Days present',
    'Days absent',
    'Sabaq days',
    'New ayahs',
    'Paras completed',
    'Avg mistakes',
    ...config.grades.map((g) => g.label),
  ];
  return toCsv(
    header,
    report.rows.map((r) => [
      r.student.rollNo ?? '',
      r.student.name,
      r.daysPresent,
      r.daysAbsent,
      r.sabaqDays,
      r.newAyahs,
      r.parasCompleted,
      r.avgMistakes,
      ...config.grades.map((g) => r.grades[g.key] ?? 0),
    ]),
  );
}
