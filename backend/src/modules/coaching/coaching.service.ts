import crypto from 'crypto';
import { Prisma, type CoachingBatch } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { FeeService } from '../fees/fee.service';
import { listStages, logActivity, stageTransitionPatch } from '../crm/crm.stages';
import { stageForStatus } from '../crm/crm.logic';
import {
  activeInRange,
  batchRunsInRange,
  invoiceSchedule,
  monthRange,
  seatsLeft,
  tutorPayFor,
  validateFeePlan,
  ymd,
  type Instalment,
} from './coaching.logic';
import type {
  BatchQueryDtoType,
  CreateBatchDtoType,
  EnquiryEnrolDtoType,
  EnrolDtoType,
  MonthQueryDtoType,
  UpdateBatchDtoType,
} from './coaching.dto';

// =============================================================================
// Coaching mode (gap review B). Every query is scoped by ctx.institutionId
// (from the verified JWT via setTenant). Routes are gated by
// requireModule('coaching') and the T6 grid (feature `coaching`); this layer
// adds the row rules:
//   • TEACHER — sees only batches they teach.
//   • Course fees go through FeeService.createInvoice — the same invoices,
//     payments, TrxID approval and receipts as every other fee. This module
//     only remembers which invoice belongs to which instalment.
// =============================================================================

export interface CoachingCtx {
  institutionId: string;
  userId: string;
  role: string;
}

export const MODULE_KEY = 'coaching' as const;
const TUTOR_ROLES = ['TEACHER', 'ADMIN', 'MANAGEMENT'] as const;
const COURSE_FEE_HEAD = 'Course fee';

const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
const num = (d: Prisma.Decimal | number | null | undefined) => (d == null ? 0 : Number(d));
const toDate = (s: string | null | undefined) => (s ? new Date(`${s}T00:00:00Z`) : null);

function batchScope(ctx: CoachingCtx): Prisma.CoachingBatchWhereInput {
  return ctx.role === 'TEACHER' ? { teacherId: ctx.userId } : {};
}

async function batchOrThrow(ctx: CoachingCtx, id: string, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const b = await db.coachingBatch.findFirst({ where: { id, institutionId: ctx.institutionId, ...batchScope(ctx) } });
  if (!b) throw new NotFoundError('Batch not found');
  return b;
}

async function assertTeacher(institutionId: string, teacherId: string | null | undefined) {
  if (!teacherId) return;
  const u = await prisma.user.findFirst({ where: { id: teacherId, institutionId, role: { in: [...TUTOR_ROLES] } }, select: { id: true } });
  if (!u) throw new NotFoundError('Teacher not found among this school’s staff');
}

async function assertSubject(institutionId: string, subjectId: string | null | undefined) {
  if (!subjectId) return;
  const s = await prisma.subject.findFirst({ where: { id: subjectId, institutionId }, select: { id: true } });
  if (!s) throw new NotFoundError('Subject not found');
}

async function assertFeeCategory(institutionId: string, feeCategoryId: string | null | undefined) {
  if (!feeCategoryId) return;
  const c = await prisma.feeCategory.findFirst({ where: { id: feeCategoryId, institutionId }, select: { id: true } });
  if (!c) throw new NotFoundError('Fee head not found');
}

function parseInstalments(raw: unknown): Instalment[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((i): i is Instalment => !!i && typeof i === 'object' && typeof (i as Instalment).dueDate === 'string')
    .map((i) => ({ label: String(i.label), amount: Number(i.amount), dueDate: i.dueDate }));
}

type BatchRow = CoachingBatch;

async function teacherNames(ids: Array<string | null>) {
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  if (!list.length) return new Map<string, string>();
  const users = await prisma.user.findMany({ where: { id: { in: list } }, select: { id: true, firstName: true, lastName: true } });
  return new Map(users.map((u) => [u.id, fullName(u)]));
}

function batchOut(b: BatchRow, activeCount: number, names: Map<string, string>) {
  return {
    id: b.id,
    name: b.name,
    course: b.course,
    subjectId: b.subjectId,
    teacher: b.teacherId ? { id: b.teacherId, name: names.get(b.teacherId) ?? '' } : null,
    days: b.days,
    startTime: b.startTime,
    endTime: b.endTime,
    startDate: b.startDate ? ymd(b.startDate) : null,
    endDate: b.endDate ? ymd(b.endDate) : null,
    seatLimit: b.seatLimit,
    activeCount,
    seatsLeft: seatsLeft(b.seatLimit, activeCount),
    feeAmount: num(b.feeAmount),
    feeType: b.feeType,
    instalments: parseInstalments(b.instalments),
    feeCategoryId: b.feeCategoryId,
    tutorPayType: b.tutorPayType,
    tutorPayRate: num(b.tutorPayRate),
    smsReminders: b.smsReminders,
    isActive: b.isActive,
    createdAt: b.createdAt,
  };
}

async function activeCounts(institutionId: string, batchIds: string[]) {
  if (!batchIds.length) return new Map<string, number>();
  const rows = await prisma.coachingEnrolment.groupBy({
    by: ['batchId'],
    where: { institutionId, batchId: { in: batchIds }, status: 'ACTIVE' },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.batchId, r._count._all]));
}

// ── Batches ──────────────────────────────────────────────────────────────────

export async function listBatches(ctx: CoachingCtx, q: BatchQueryDtoType) {
  const where: Prisma.CoachingBatchWhereInput = { institutionId: ctx.institutionId, ...batchScope(ctx) };
  if (q.status !== 'all') where.isActive = q.status !== 'archived';
  if (q.search) {
    where.OR = [{ name: { contains: q.search, mode: 'insensitive' } }, { course: { contains: q.search, mode: 'insensitive' } }];
  }
  const rows = await prisma.coachingBatch.findMany({ where, orderBy: [{ isActive: 'desc' }, { name: 'asc' }] });
  const [counts, names] = await Promise.all([activeCounts(ctx.institutionId, rows.map((r) => r.id)), teacherNames(rows.map((r) => r.teacherId))]);
  return rows.map((b) => batchOut(b, counts.get(b.id) ?? 0, names));
}

function checkPlan(feeType: string, feeAmount: number, instalments: Instalment[] | null | undefined) {
  const err = validateFeePlan(feeType, feeAmount, instalments);
  if (err) throw new ValidationError(err);
}

function checkDates(startDate: string | null | undefined, endDate: string | null | undefined) {
  if (startDate && endDate && endDate < startDate) throw new ValidationError('End date is before the start date');
}

export async function createBatch(ctx: CoachingCtx, input: CreateBatchDtoType) {
  checkPlan(input.feeType, input.feeAmount, input.instalments);
  checkDates(input.startDate, input.endDate);
  await assertTeacher(ctx.institutionId, input.teacherId);
  await assertSubject(ctx.institutionId, input.subjectId);
  await assertFeeCategory(ctx.institutionId, input.feeCategoryId);
  const created = await prisma.coachingBatch.create({
    data: {
      institutionId: ctx.institutionId,
      name: input.name,
      course: input.course,
      subjectId: input.subjectId,
      teacherId: input.teacherId,
      days: input.days,
      startTime: input.startTime ?? null,
      endTime: input.endTime ?? null,
      startDate: toDate(input.startDate),
      endDate: toDate(input.endDate),
      seatLimit: input.seatLimit ?? null,
      feeAmount: input.feeAmount,
      feeType: input.feeType,
      instalments: input.feeType === 'INSTALMENTS' ? (input.instalments as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
      feeCategoryId: input.feeCategoryId,
      tutorPayType: input.tutorPayType,
      tutorPayRate: input.tutorPayRate,
      smsReminders: input.smsReminders,
      isActive: input.isActive,
    },
  });
  return batchOut(created, 0, await teacherNames([created.teacherId]));
}

export async function updateBatch(ctx: CoachingCtx, id: string, input: UpdateBatchDtoType) {
  const cur = await batchOrThrow(ctx, id);
  const feeType = input.feeType ?? cur.feeType;
  const feeAmount = input.feeAmount ?? num(cur.feeAmount);
  const instalments = input.instalments !== undefined ? input.instalments : parseInstalments(cur.instalments);
  checkPlan(feeType, feeAmount, instalments);
  checkDates(
    input.startDate !== undefined ? input.startDate : cur.startDate ? ymd(cur.startDate) : null,
    input.endDate !== undefined ? input.endDate : cur.endDate ? ymd(cur.endDate) : null,
  );
  if (input.teacherId !== undefined) await assertTeacher(ctx.institutionId, input.teacherId);
  if (input.subjectId !== undefined) await assertSubject(ctx.institutionId, input.subjectId);
  if (input.feeCategoryId !== undefined) await assertFeeCategory(ctx.institutionId, input.feeCategoryId);
  if (input.seatLimit != null) {
    const active = await prisma.coachingEnrolment.count({ where: { institutionId: ctx.institutionId, batchId: id, status: 'ACTIVE' } });
    if (input.seatLimit < active) throw new ValidationError(`${active} students are already enrolled; the seat limit cannot be lower`);
  }
  const data: Prisma.CoachingBatchUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.course !== undefined) data.course = input.course;
  if (input.subjectId !== undefined) data.subjectId = input.subjectId;
  if (input.teacherId !== undefined) data.teacherId = input.teacherId;
  if (input.days !== undefined) data.days = input.days;
  if (input.startTime !== undefined) data.startTime = input.startTime;
  if (input.endTime !== undefined) data.endTime = input.endTime;
  if (input.startDate !== undefined) data.startDate = toDate(input.startDate);
  if (input.endDate !== undefined) data.endDate = toDate(input.endDate);
  if (input.seatLimit !== undefined) data.seatLimit = input.seatLimit;
  if (input.feeAmount !== undefined) data.feeAmount = input.feeAmount;
  if (input.feeType !== undefined || input.instalments !== undefined) {
    data.feeType = feeType;
    data.instalments = feeType === 'INSTALMENTS' ? (instalments as unknown as Prisma.InputJsonValue) : Prisma.JsonNull;
  }
  if (input.feeCategoryId !== undefined) data.feeCategoryId = input.feeCategoryId;
  if (input.tutorPayType !== undefined) data.tutorPayType = input.tutorPayType;
  if (input.tutorPayRate !== undefined) data.tutorPayRate = input.tutorPayRate;
  if (input.smsReminders !== undefined) data.smsReminders = input.smsReminders;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  // updateMany keeps the tenant filter in the write itself.
  await prisma.coachingBatch.updateMany({ where: { id, institutionId: ctx.institutionId }, data: data as Prisma.CoachingBatchUpdateManyMutationInput });
  return getBatch(ctx, id);
}

export async function deleteBatch(ctx: CoachingCtx, id: string) {
  await batchOrThrow(ctx, id);
  const used = await prisma.coachingEnrolment.count({ where: { institutionId: ctx.institutionId, batchId: id } });
  if (used > 0) throw new ConflictError('This batch has enrolments. Archive it instead of deleting it.');
  await prisma.coachingBatch.deleteMany({ where: { id, institutionId: ctx.institutionId } });
  return { id };
}

export async function getBatch(ctx: CoachingCtx, id: string) {
  const b = await batchOrThrow(ctx, id);
  const enrolments = await prisma.coachingEnrolment.findMany({
    where: { institutionId: ctx.institutionId, batchId: id },
    include: { invoices: { orderBy: { seq: 'asc' } } },
    orderBy: [{ status: 'asc' }, { enrolledAt: 'asc' }],
  });
  const students = await prisma.student.findMany({
    where: { institutionId: ctx.institutionId, id: { in: enrolments.map((e) => e.studentId) } },
    select: { id: true, studentId: true, firstName: true, lastName: true, phone: true },
  });
  const sMap = new Map(students.map((s) => [s.id, s]));
  const invIds = enrolments.flatMap((e) => e.invoices.map((i) => i.invoiceId));
  const invoices = invIds.length
    ? await prisma.invoice.findMany({
        where: { institutionId: ctx.institutionId, id: { in: invIds } },
        select: { id: true, invoiceNo: true, status: true, paidAmount: true, dueAmount: true, totalAmount: true },
      })
    : [];
  const iMap = new Map(invoices.map((i) => [i.id, i]));
  const active = enrolments.filter((e) => e.status === 'ACTIVE').length;
  const names = await teacherNames([b.teacherId]);
  return {
    ...batchOut(b, active, names),
    roster: enrolments.map((e) => {
      const s = sMap.get(e.studentId);
      return {
        enrolmentId: e.id,
        studentId: e.studentId,
        studentCode: s?.studentId ?? null,
        name: s ? fullName(s) : '',
        phone: s?.phone ?? null,
        status: e.status,
        enrolledAt: e.enrolledAt,
        droppedAt: e.droppedAt,
        invoices: e.invoices.map((l) => {
          const inv = iMap.get(l.invoiceId);
          return {
            seq: l.seq,
            invoiceId: l.invoiceId,
            invoiceNo: inv?.invoiceNo ?? null,
            amount: num(l.amount),
            dueDate: ymd(l.dueDate),
            status: inv?.status ?? 'DELETED',
            paidAmount: num(inv?.paidAmount),
          };
        }),
      };
    }),
  };
}

// ── Enrolment ────────────────────────────────────────────────────────────────

/**
 * Enrols a student. Seat limit and duplicates are checked inside one
 * transaction with the batch row locked, so two desks cannot over-fill the
 * last seat. A dropped student coming back reuses their row (and so never
 * gets billed twice for instalments already invoiced).
 */
async function enrolCore(
  ctx: CoachingCtx,
  batchId: string,
  studentId: string,
  opts: { enquiryId?: string | null; generateInvoices: boolean },
) {
  const batch = await batchOrThrow(ctx, batchId);
  if (!batch.isActive) throw new ConflictError('This batch is archived');
  const student = await prisma.student.findFirst({ where: { id: studentId, institutionId: ctx.institutionId }, select: { id: true } });
  if (!student) throw new NotFoundError('Student not found');

  const enrolment = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "CoachingBatch" WHERE id = ${batchId} AND "institutionId" = ${ctx.institutionId} FOR UPDATE`;
    const existing = await tx.coachingEnrolment.findUnique({ where: { batchId_studentId: { batchId, studentId } } });
    if (existing && existing.status === 'ACTIVE') throw new ConflictError('This student is already in this batch');
    if (batch.seatLimit != null) {
      const active = await tx.coachingEnrolment.count({ where: { institutionId: ctx.institutionId, batchId, status: 'ACTIVE' } });
      if (active >= batch.seatLimit) throw new ConflictError('This batch is full');
    }
    if (existing) {
      return tx.coachingEnrolment.update({
        where: { id: existing.id },
        data: { status: 'ACTIVE', droppedAt: null, enrolledAt: new Date(), enquiryId: opts.enquiryId ?? existing.enquiryId },
      });
    }
    return tx.coachingEnrolment.create({
      data: { institutionId: ctx.institutionId, batchId, studentId, enquiryId: opts.enquiryId ?? null, createdById: ctx.userId },
    });
  });

  const created = opts.generateInvoices ? await generateInvoicesFor(ctx, enrolment.id) : [];
  return { enrolment, invoices: created };
}

export function enrol(ctx: CoachingCtx, batchId: string, input: EnrolDtoType) {
  return enrolCore(ctx, batchId, input.studentId, { generateInvoices: input.generateInvoices });
}

export async function drop(ctx: CoachingCtx, enrolmentId: string) {
  const e = await enrolmentOrThrow(ctx, enrolmentId);
  if (e.status === 'DROPPED') return e;
  await prisma.coachingEnrolment.updateMany({
    where: { id: e.id, institutionId: ctx.institutionId },
    data: { status: 'DROPPED', droppedAt: new Date() },
  });
  return prisma.coachingEnrolment.findFirstOrThrow({ where: { id: e.id, institutionId: ctx.institutionId } });
}

async function enrolmentOrThrow(ctx: CoachingCtx, id: string) {
  const e = await prisma.coachingEnrolment.findFirst({ where: { id, institutionId: ctx.institutionId, batch: batchScope(ctx) } });
  if (!e) throw new NotFoundError('Enrolment not found');
  return e;
}

/** The school's "Course fee" head (the coaching quick-start template makes one), created on first use. */
async function courseFeeHead(institutionId: string): Promise<string> {
  const found = await prisma.feeCategory.findFirst({ where: { institutionId, name: { equals: COURSE_FEE_HEAD, mode: 'insensitive' } }, select: { id: true } });
  if (found) return found.id;
  const created = await prisma.feeCategory.create({
    data: { institutionId, name: COURSE_FEE_HEAD, nameBn: 'কোর্স ফি', amount: 0, frequency: 'ONE_TIME', feeHeadType: 'TUITION' },
    select: { id: true },
  });
  return created.id;
}

/**
 * Creates the fee invoices an enrolment is due and has not had yet (one per
 * instalment; one-time = one). Idempotent: a (enrolment, seq) pair is billed
 * once; a retry after a failure fills only the gaps.
 */
export async function generateInvoicesFor(ctx: CoachingCtx, enrolmentId: string) {
  const e = await prisma.coachingEnrolment.findFirst({
    where: { id: enrolmentId, institutionId: ctx.institutionId },
    include: { batch: true, invoices: { select: { seq: true } } },
  });
  if (!e) throw new NotFoundError('Enrolment not found');
  if (e.status !== 'ACTIVE') throw new ConflictError('This student has left the batch');
  const b = e.batch;
  const schedule = invoiceSchedule(
    { feeType: b.feeType, feeAmount: num(b.feeAmount), instalments: parseInstalments(b.instalments), course: b.course, name: b.name },
    ymd(e.enrolledAt),
  );
  const done = new Set(e.invoices.map((i) => i.seq));
  const todo = schedule.filter((s) => !done.has(s.seq));
  if (!todo.length) return [];
  const feeCategoryId = b.feeCategoryId ?? (await courseFeeHead(ctx.institutionId));
  const out: { seq: number; invoiceId: string; invoiceNo: string; amount: number; dueDate: string }[] = [];
  for (const s of todo) {
    // Same path as an invoice made on the Fees page: tenant checks,
    // concessions, invoice number, due reminder and guardian notice.
    const inv = await FeeService.createInvoice(ctx.institutionId, {
      studentId: e.studentId,
      dueDate: s.dueDate,
      notes: `Coaching: ${b.name}`,
      items: [{ feeCategoryId, description: s.label, amount: s.amount, discount: 0 }],
    });
    if (!inv) continue;
    try {
      await prisma.coachingEnrolmentInvoice.create({
        data: { institutionId: ctx.institutionId, enrolmentId: e.id, seq: s.seq, invoiceId: inv.id, amount: s.amount, dueDate: toDate(s.dueDate)! },
      });
    } catch (err) {
      // A parallel run billed this instalment first: withdraw our duplicate.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        await prisma.invoice.updateMany({ where: { id: inv.id, institutionId: ctx.institutionId }, data: { status: 'CANCELLED' } });
        logger.warn('Coaching: duplicate instalment invoice cancelled', { enrolmentId, seq: s.seq, invoiceId: inv.id });
        continue;
      }
      throw err;
    }
    out.push({ seq: s.seq, invoiceId: inv.id, invoiceNo: inv.invoiceNo, amount: s.amount, dueDate: s.dueDate });
  }
  return out;
}

export async function generateInvoices(ctx: CoachingCtx, enrolmentId: string) {
  await enrolmentOrThrow(ctx, enrolmentId);
  return { created: await generateInvoicesFor(ctx, enrolmentId) };
}

// ── CRM: enquiry → student → batch ──────────────────────────────────────────

function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1] };
}

async function nextStudentCode(tx: Prisma.TransactionClient, institutionId: string): Promise<string> {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 5; attempt++) {
    const total = await tx.student.count({ where: { institutionId } });
    const candidate = `${year}-${String(total + 1 + attempt).padStart(4, '0')}`;
    const exists = await tx.student.findFirst({ where: { institutionId, studentId: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  return `${year}-${crypto.randomBytes(4).toString('hex')}`;
}

/**
 * "Enrol into batch" from an admission enquiry. First time: creates an ACTIVE
 * student (and the guardian from the enquiry), links the enquiry to it and
 * moves it to the ENROLLED stage. Later calls reuse that student, so one lead
 * can join several batches.
 */
export async function enrolFromEnquiry(ctx: CoachingCtx, enquiryId: string, input: EnquiryEnrolDtoType) {
  const enquiry = await prisma.admissionEnquiry.findFirst({ where: { id: enquiryId, institutionId: ctx.institutionId } });
  if (!enquiry) throw new NotFoundError('Enquiry not found');
  const batch = await batchOrThrow(ctx, input.batchId);
  if (!batch.isActive) throw new ConflictError('This batch is archived');

  let studentId = enquiry.convertedStudentId;
  if (studentId) {
    const s = await prisma.student.findFirst({ where: { id: studentId, institutionId: ctx.institutionId }, select: { id: true } });
    if (!s) studentId = null;
  }
  if (!studentId) {
    // Fail before creating anyone when the batch is already full.
    if (batch.seatLimit != null) {
      const active = await prisma.coachingEnrolment.count({ where: { institutionId: ctx.institutionId, batchId: batch.id, status: 'ACTIVE' } });
      if (active >= batch.seatLimit) throw new ConflictError('This batch is full');
    }
    const name = splitName(enquiry.studentName);
    const firstName = input.firstName ?? name.firstName;
    const lastName = input.lastName ?? name.lastName;
    const stages = await listStages(ctx.institutionId);
    const enrolledStage = stageForStatus(stages, 'ENROLLED', enquiry.stageId) ?? null;
    studentId = await prisma.$transaction(async (tx) => {
      const code = await nextStudentCode(tx, ctx.institutionId);
      const guardian = enquiry.guardianName
        ? await tx.guardian.create({
            data: {
              institutionId: ctx.institutionId,
              ...splitName(enquiry.guardianName),
              phone: enquiry.phone,
              email: enquiry.email ?? null,
              relationship: 'GUARDIAN',
            },
            select: { id: true },
          })
        : null;
      const created = await tx.student.create({
        data: {
          institutionId: ctx.institutionId,
          studentId: code,
          firstName,
          lastName,
          phone: guardian ? undefined : enquiry.phone,
          status: 'ACTIVE',
          ...(guardian ? { guardians: { create: { guardianId: guardian.id, isPrimary: true, relationship: 'GUARDIAN' } } } : {}),
        },
        select: { id: true, studentId: true },
      });
      const linked = await tx.admissionEnquiry.updateMany({
        where: { id: enquiry.id, institutionId: ctx.institutionId, convertedStudentId: null },
        data: {
          convertedStudentId: created.id,
          status: 'ENROLLED',
          ...(enrolledStage ? stageTransitionPatch(enquiry, enrolledStage) : {}),
        },
      });
      if (linked.count === 0) throw new ConflictError('This enquiry was converted by someone else just now. Try again.');
      await logActivity(tx, {
        institutionId: ctx.institutionId,
        enquiryId: enquiry.id,
        type: 'CONVERTED',
        body: `Enrolled as student ${created.studentId} into batch ${batch.name}`,
        metadata: { studentId: created.id, reference: created.studentId, batchId: batch.id },
        actor: { userId: ctx.userId },
      });
      return created.id;
    });
  }

  const result = await enrolCore(ctx, batch.id, studentId, { enquiryId: enquiry.id, generateInvoices: input.generateInvoices });
  return { studentId, ...result };
}

// ── Pickers ──────────────────────────────────────────────────────────────────

export async function options(ctx: CoachingCtx) {
  const [teachers, feeHeads, subjects] = await Promise.all([
    prisma.user.findMany({
      where: { institutionId: ctx.institutionId, isActive: true, role: { in: [...TUTOR_ROLES] } },
      select: { id: true, firstName: true, lastName: true, role: true },
      orderBy: [{ firstName: 'asc' }],
    }),
    prisma.feeCategory.findMany({ where: { institutionId: ctx.institutionId, isActive: true }, select: { id: true, name: true, nameBn: true }, orderBy: { name: 'asc' } }),
    prisma.subject.findMany({ where: { institutionId: ctx.institutionId }, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 500 }),
  ]);
  return {
    teachers: teachers.map((t) => ({ id: t.id, name: fullName(t), role: t.role })),
    feeHeads,
    subjects,
  };
}

export async function searchStudents(ctx: CoachingCtx, search: string | undefined) {
  const where: Prisma.StudentWhereInput = { institutionId: ctx.institutionId, status: { not: 'PENDING' } };
  if (search) {
    where.OR = [
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName: { contains: search, mode: 'insensitive' } },
      { studentId: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search } },
    ];
  }
  const rows = await prisma.student.findMany({
    where,
    select: { id: true, studentId: true, firstName: true, lastName: true, phone: true },
    orderBy: [{ firstName: 'asc' }],
    take: 20,
  });
  return rows.map((s) => ({ id: s.id, studentCode: s.studentId, name: fullName(s), phone: s.phone }));
}

// ── Tutor pay ────────────────────────────────────────────────────────────────

/**
 * Monthly tutor pay, per teacher and batch. PER_STUDENT counts every student
 * who was enrolled at any time in the month (joined on or before its last
 * day, not dropped before its first day). Report only: payroll is unchanged.
 */
export async function tutorPay(ctx: CoachingCtx, q: MonthQueryDtoType) {
  const { start, end } = monthRange(q.month);
  const batches = await prisma.coachingBatch.findMany({
    where: { institutionId: ctx.institutionId, teacherId: { not: null }, tutorPayType: { not: 'NONE' } },
    include: { enrolments: { select: { enrolledAt: true, droppedAt: true, status: true } } },
    orderBy: { name: 'asc' },
  });
  const names = await teacherNames(batches.map((b) => b.teacherId));
  const byTeacher = new Map<string, { teacherId: string; teacherName: string; batches: unknown[]; total: number }>();
  let grand = 0;
  for (const b of batches) {
    if (!batchRunsInRange(b, start, end)) continue;
    const activeStudents = b.enrolments.filter((e) => activeInRange(e, start, end)).length;
    const amount = tutorPayFor(b.tutorPayType, num(b.tutorPayRate), activeStudents);
    const tid = b.teacherId as string;
    const row = byTeacher.get(tid) ?? { teacherId: tid, teacherName: names.get(tid) ?? '', batches: [], total: 0 };
    row.batches.push({ batchId: b.id, name: b.name, course: b.course, payType: b.tutorPayType, rate: num(b.tutorPayRate), activeStudents, amount });
    row.total = Math.round((row.total + amount) * 100) / 100;
    grand = Math.round((grand + amount) * 100) / 100;
    byTeacher.set(tid, row);
  }
  return { month: q.month, rows: [...byTeacher.values()].sort((x, y) => x.teacherName.localeCompare(y.teacherName)), total: grand };
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1"); // no spreadsheet formulas
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function tutorPayCsv(ctx: CoachingCtx, q: MonthQueryDtoType) {
  const r = await tutorPay(ctx, q);
  const lines = [['Teacher', 'Batch', 'Course', 'Pay type', 'Rate', 'Students', 'Amount'].join(',')];
  for (const t of r.rows) {
    for (const b of t.batches as Array<Record<string, unknown>>) {
      lines.push([t.teacherName, b.name, b.course, b.payType, b.rate, b.activeStudents, b.amount].map(csvCell).join(','));
    }
  }
  lines.push(['Total', '', '', '', '', '', r.total].map(csvCell).join(','));
  return lines.join('\n');
}
