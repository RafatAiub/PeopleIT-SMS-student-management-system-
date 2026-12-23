import { Prisma, type TutorPayout, type TutorSession } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../utils/AppError';
import { isLocked, normaliseMethod } from '../ledger/ledger.logic';
import { ensureSetup as ensureLedgerSetup } from '../ledger/ledger.service';
import { monthRange } from './coaching.logic';
import {
  computePayoutLines,
  linesTotal,
  monthOf,
  payoutTotal,
  sessionMinutes,
  timesOverlap,
  validateAdjustments,
  type Adjustment,
  type PayBatch,
  type PayoutLine,
  type PayoutMethod,
} from './tutorPayouts.logic';
import type {
  AdjustPayoutDtoType,
  CreateSessionDtoType,
  PayPayoutDtoType,
  SessionQueryDtoType,
  UpdateSessionDtoType,
} from './tutorPayouts.dto';

// =============================================================================
// Tutor sessions and payouts (module `tutor_payouts`, needs `coaching`).
// Every query is scoped by ctx.institutionId (from the verified JWT).
//   • Tutors (TEACHER) record and see only their own sessions and their own
//     approved / paid statements.
//   • Staff (ADMIN, MANAGEMENT, ACCOUNTANT) record for any tutor (approved at
//     once), approve / reject, build monthly payouts, adjust, approve, pay.
//   • Money safety: a payout moves DRAFT → APPROVED → PAID only through
//     conditional updates (status in the WHERE), so a double click or two
//     staff at once can never pay twice. Once a tutor's month is APPROVED or
//     PAID, sessions of that tutor in that month are frozen too.
//   • Mark paid writes ONE ledger expense ("Tutor pay") in the same
//     transaction; the ledger's default accounts are seeded first when the
//     school never opened it (money-fixes 11). That entry can't be edited or
//     deleted from the ledger (money-fixes 15).
// =============================================================================

export interface TutorCtx {
  institutionId: string;
  userId: string;
  role: string;
}

const MANAGER_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT']);
const TUTOR_ROLES = ['TEACHER', 'ADMIN', 'MANAGEMENT'] as const;
export const isManager = (ctx: TutorCtx) => MANAGER_ROLES.has(ctx.role);

const LEDGER_CATEGORY = { name: 'Tutor pay', nameBn: 'টিউটর সম্মানী' };
const METHOD_KEYS: Record<PayoutMethod, string[]> = {
  CASH: ['CASH'],
  BKASH: ['BKASH', 'BKASH_PERSONAL', 'BKASH_MERCHANT'],
  NAGAD: ['NAGAD', 'NAGAD_PERSONAL', 'NAGAD_MERCHANT'],
  BANK: ['BANK', 'BANK_TRANSFER', 'CHEQUE'],
};

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const num = (d: Prisma.Decimal | number | null | undefined) => (d == null ? 0 : Number(d));
const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

async function names(ids: string[]): Promise<Map<string, string>> {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return new Map();
  const users = await prisma.user.findMany({ where: { id: { in: list } }, select: { id: true, firstName: true, lastName: true } });
  return new Map(users.map((u) => [u.id, fullName(u)]));
}

async function batchNames(institutionId: string, ids: string[]) {
  const list = [...new Set(ids)];
  if (!list.length) return new Map<string, { name: string; course: string }>();
  const rows = await prisma.coachingBatch.findMany({ where: { institutionId, id: { in: list } }, select: { id: true, name: true, course: true } });
  return new Map(rows.map((b) => [b.id, { name: b.name, course: b.course }]));
}

async function assertTutor(institutionId: string, userId: string) {
  const u = await prisma.user.findFirst({ where: { id: userId, institutionId, role: { in: [...TUTOR_ROLES] } }, select: { id: true } });
  if (!u) throw new NotFoundError('Tutor not found among this school’s staff');
}

/** A tutor's month is frozen once their payout is APPROVED or PAID. */
async function assertMonthOpen(institutionId: string, tutorUserId: string, day: string) {
  const month = monthOf(day);
  const p = await prisma.tutorPayout.findUnique({
    where: { institutionId_tutorUserId_month: { institutionId, tutorUserId, month } },
    select: { status: true },
  });
  if (p && p.status !== 'DRAFT') {
    throw new ValidationError(`This tutor's payout for ${month} is already ${p.status === 'PAID' ? 'paid' : 'approved'}; sessions in that month can't change.`);
  }
}

async function assertNoOverlap(institutionId: string, tutorUserId: string, day: string, start: string, end: string, exceptId?: string) {
  const same = await prisma.tutorSession.findMany({
    where: { institutionId, tutorUserId, date: toDate(day), status: { not: 'REJECTED' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { startTime: true, endTime: true },
  });
  if (same.some((s) => timesOverlap(start, end, s.startTime, s.endTime))) {
    throw new ConflictError('This tutor already has a session at that time on that day');
  }
}

// ── Sessions ────────────────────────────────────────────────────────────────

async function sessionsOut(institutionId: string, rows: TutorSession[]) {
  const [tutors, batches] = await Promise.all([names(rows.map((r) => r.tutorUserId)), batchNames(institutionId, rows.map((r) => r.batchId))]);
  return rows.map((s) => ({
    id: s.id,
    batchId: s.batchId,
    batchName: batches.get(s.batchId)?.name ?? '',
    course: batches.get(s.batchId)?.course ?? '',
    tutorUserId: s.tutorUserId,
    tutorName: tutors.get(s.tutorUserId) ?? '',
    date: ymd(s.date),
    startTime: s.startTime,
    endTime: s.endTime,
    minutes: s.minutes,
    topic: s.topic,
    note: s.note,
    status: s.status,
    rejectReason: s.rejectReason,
    reviewedAt: s.reviewedAt,
    createdAt: s.createdAt,
  }));
}

const oneSession = async (institutionId: string, s: TutorSession) => (await sessionsOut(institutionId, [s]))[0];

async function findSession(ctx: TutorCtx, id: string) {
  const s = await prisma.tutorSession.findFirst({ where: { id, institutionId: ctx.institutionId, ...(isManager(ctx) ? {} : { tutorUserId: ctx.userId }) } });
  if (!s) throw new NotFoundError('Session not found');
  return s;
}

export async function listSessions(ctx: TutorCtx, q: SessionQueryDtoType) {
  const where: Prisma.TutorSessionWhereInput = { institutionId: ctx.institutionId };
  if (q.month) {
    const { start, end } = monthRange(q.month);
    where.date = { gte: start, lte: end };
  }
  if (q.batchId) where.batchId = q.batchId;
  if (q.status) where.status = q.status;
  if (!isManager(ctx)) where.tutorUserId = ctx.userId;
  else if (q.tutorUserId) where.tutorUserId = q.tutorUserId;
  const rows = await prisma.tutorSession.findMany({ where, orderBy: [{ date: 'desc' }, { startTime: 'desc' }], take: 1000 });
  return sessionsOut(ctx.institutionId, rows);
}

export async function createSession(ctx: TutorCtx, b: CreateSessionDtoType) {
  const batch = await prisma.coachingBatch.findFirst({ where: { id: b.batchId, institutionId: ctx.institutionId }, select: { id: true, teacherId: true } });
  if (!batch) throw new NotFoundError('Batch not found');
  const minutes = sessionMinutes(b.startTime, b.endTime);
  if (minutes == null) throw new ValidationError('End time must be after start time');

  let tutorUserId: string;
  if (isManager(ctx)) {
    tutorUserId = b.tutorUserId || batch.teacherId || '';
    if (!tutorUserId) throw new ValidationError('Pick the tutor who ran this session');
    await assertTutor(ctx.institutionId, tutorUserId);
  } else {
    if (b.tutorUserId && b.tutorUserId !== ctx.userId) throw new ForbiddenError('You can only record your own sessions');
    tutorUserId = ctx.userId;
  }
  await assertMonthOpen(ctx.institutionId, tutorUserId, b.date);
  await assertNoOverlap(ctx.institutionId, tutorUserId, b.date, b.startTime, b.endTime);

  const manager = isManager(ctx);
  try {
    const s = await prisma.tutorSession.create({
      data: {
        institutionId: ctx.institutionId,
        batchId: batch.id,
        tutorUserId,
        date: toDate(b.date),
        startTime: b.startTime,
        endTime: b.endTime,
        minutes,
        topic: b.topic ?? null,
        note: b.note ?? null,
        // Staff entries need no second look; a tutor's own entry waits for staff.
        status: manager ? 'APPROVED' : 'SUBMITTED',
        ...(manager ? { reviewedById: ctx.userId, reviewedAt: new Date() } : {}),
        createdById: ctx.userId,
      },
    });
    return oneSession(ctx.institutionId, s);
  } catch (e) {
    if (isUnique(e)) throw new ConflictError('This tutor already has a session at that time on that day');
    throw e;
  }
}

export async function updateSession(ctx: TutorCtx, id: string, b: UpdateSessionDtoType) {
  const s = await findSession(ctx, id);
  const manager = isManager(ctx);
  if (!manager && s.status === 'APPROVED') throw new ValidationError('An approved session can only be changed by the office');
  const date = b.date ?? ymd(s.date);
  const startTime = b.startTime ?? s.startTime;
  const endTime = b.endTime ?? s.endTime;
  const minutes = sessionMinutes(startTime, endTime);
  if (minutes == null) throw new ValidationError('End time must be after start time');
  await assertMonthOpen(ctx.institutionId, s.tutorUserId, ymd(s.date));
  if (date !== ymd(s.date)) await assertMonthOpen(ctx.institutionId, s.tutorUserId, date);
  await assertNoOverlap(ctx.institutionId, s.tutorUserId, date, startTime, endTime, s.id);

  const data: Prisma.TutorSessionUpdateManyMutationInput = { date: toDate(date), startTime, endTime, minutes };
  if (b.topic !== undefined) data.topic = b.topic;
  if (b.note !== undefined) data.note = b.note;
  // A tutor fixing a rejected entry sends it back for review.
  if (!manager && s.status === 'REJECTED') Object.assign(data, { status: 'SUBMITTED', rejectReason: null, reviewedById: null, reviewedAt: null });
  try {
    // Status in the WHERE: a concurrent approval can't be overwritten by a tutor's edit.
    const r = await prisma.tutorSession.updateMany({ where: { id: s.id, institutionId: ctx.institutionId, status: s.status }, data });
    if (r.count !== 1) throw new ConflictError('The session changed meanwhile; reload and try again');
  } catch (e) {
    if (isUnique(e)) throw new ConflictError('This tutor already has a session at that time on that day');
    throw e;
  }
  return oneSession(ctx.institutionId, await prisma.tutorSession.findUniqueOrThrow({ where: { id: s.id } }));
}

export async function deleteSession(ctx: TutorCtx, id: string) {
  const s = await findSession(ctx, id);
  if (!isManager(ctx) && s.status === 'APPROVED') throw new ValidationError('An approved session can only be removed by the office');
  await assertMonthOpen(ctx.institutionId, s.tutorUserId, ymd(s.date));
  await prisma.tutorSession.deleteMany({ where: { id: s.id, institutionId: ctx.institutionId, status: s.status } });
  return { id: s.id };
}

export async function reviewSession(ctx: TutorCtx, id: string, decision: 'APPROVED' | 'REJECTED', reason?: string) {
  const s = await findSession(ctx, id);
  if (s.status === decision) return oneSession(ctx.institutionId, s);
  await assertMonthOpen(ctx.institutionId, s.tutorUserId, ymd(s.date));
  if (decision === 'APPROVED') await assertNoOverlap(ctx.institutionId, s.tutorUserId, ymd(s.date), s.startTime, s.endTime, s.id);
  const r = await prisma.tutorSession.updateMany({
    where: { id: s.id, institutionId: ctx.institutionId, status: s.status },
    data: { status: decision, reviewedById: ctx.userId, reviewedAt: new Date(), rejectReason: decision === 'REJECTED' ? reason ?? null : null },
  });
  if (r.count !== 1) throw new ConflictError('The session changed meanwhile; reload and try again');
  return oneSession(ctx.institutionId, await prisma.tutorSession.findUniqueOrThrow({ where: { id: s.id } }));
}

// ── Payouts ─────────────────────────────────────────────────────────────────

const linesOf = (p: Pick<TutorPayout, 'lines'>) => (Array.isArray(p.lines) ? (p.lines as unknown as PayoutLine[]) : []);
const adjustmentsOf = (p: Pick<TutorPayout, 'adjustments'>) => (Array.isArray(p.adjustments) ? (p.adjustments as unknown as Adjustment[]) : []);

async function payoutsOut(rows: TutorPayout[]) {
  const tutors = await names(rows.map((r) => r.tutorUserId));
  return rows.map((p) => ({
    id: p.id,
    tutorUserId: p.tutorUserId,
    tutorName: tutors.get(p.tutorUserId) ?? '',
    month: p.month,
    lines: linesOf(p),
    adjustments: adjustmentsOf(p),
    linesTotal: linesTotal(linesOf(p)),
    total: num(p.total),
    status: p.status,
    generatedAt: p.generatedAt,
    approvedAt: p.approvedAt,
    paidAt: p.paidAt ? ymd(p.paidAt) : null,
    method: p.method,
    reference: p.reference,
    ledgerEntryId: p.ledgerEntryId,
  }));
}

const onePayout = async (p: TutorPayout) => (await payoutsOut([p]))[0];

async function findPayout(ctx: TutorCtx, id: string) {
  const p = await prisma.tutorPayout.findFirst({ where: { id, institutionId: ctx.institutionId } });
  if (!p) throw new NotFoundError('Payout not found');
  return p;
}

/** Lines for every tutor for a month, from the batch rules and approved sessions. */
async function monthLines(institutionId: string, month: string) {
  const { start, end } = monthRange(month);
  const [batches, sessions] = await Promise.all([
    prisma.coachingBatch.findMany({
      where: { institutionId, tutorPayType: { not: 'NONE' } },
      include: { enrolments: { select: { enrolledAt: true, droppedAt: true, status: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.tutorSession.findMany({
      where: { institutionId, status: 'APPROVED', date: { gte: start, lte: end } },
      select: { batchId: true, tutorUserId: true, date: true, minutes: true, status: true },
    }),
  ]);
  const payBatches: PayBatch[] = batches.map((b) => ({
    id: b.id,
    name: b.name,
    course: b.course,
    teacherId: b.teacherId,
    tutorPayType: b.tutorPayType,
    tutorPayRate: num(b.tutorPayRate),
    startDate: b.startDate,
    endDate: b.endDate,
    enrolments: b.enrolments,
  }));
  return computePayoutLines(
    payBatches,
    sessions.map((s) => ({ batchId: s.batchId, tutorUserId: s.tutorUserId, date: ymd(s.date), minutes: s.minutes, status: s.status })),
    month,
  );
}

const json = (v: unknown) => v as Prisma.InputJsonValue;

export async function listPayouts(ctx: TutorCtx, month: string) {
  const { start, end } = monthRange(month);
  const [rows, pendingSessions] = await Promise.all([
    prisma.tutorPayout.findMany({ where: { institutionId: ctx.institutionId, month }, orderBy: { createdAt: 'asc' } }),
    prisma.tutorSession.count({ where: { institutionId: ctx.institutionId, status: 'SUBMITTED', date: { gte: start, lte: end } } }),
  ]);
  const payouts = (await payoutsOut(rows)).sort((x, y) => x.tutorName.localeCompare(y.tutorName));
  const sum = (s?: string) => payouts.filter((p) => !s || p.status === s).reduce((t, p) => Math.round((t + p.total) * 100) / 100, 0);
  return { month, payouts, pendingSessions, totals: { all: sum(), draft: sum('DRAFT'), approved: sum('APPROVED'), paid: sum('PAID') } };
}

/**
 * Builds or refreshes the DRAFT payout of every tutor for a month. APPROVED
 * and PAID payouts are never touched (counted as `locked`). Adjustments on a
 * draft are kept. Safe to run twice or at the same time: the unique
 * (institution, tutor, month) key holds one row, refreshes only hit DRAFTs.
 */
export async function generatePayouts(ctx: TutorCtx, month: string) {
  const byTutor = await monthLines(ctx.institutionId, month);
  const existing = await prisma.tutorPayout.findMany({ where: { institutionId: ctx.institutionId, month } });
  const exMap = new Map(existing.map((p) => [p.tutorUserId, p]));
  const tutors = new Set([...byTutor.keys(), ...existing.map((p) => p.tutorUserId)]);
  const out = { month, created: 0, refreshed: 0, removed: 0, locked: 0 };

  for (const tutorUserId of tutors) {
    const lines = byTutor.get(tutorUserId) ?? [];
    let ex = exMap.get(tutorUserId);
    if (ex && ex.status !== 'DRAFT') {
      out.locked += 1;
      continue;
    }
    if (!ex) {
      if (!lines.length) continue;
      try {
        await prisma.tutorPayout.create({
          data: { institutionId: ctx.institutionId, tutorUserId, month, lines: json(lines), adjustments: json([]), total: new Prisma.Decimal(payoutTotal(lines, [])) },
        });
        out.created += 1;
        continue;
      } catch (e) {
        if (!isUnique(e)) throw e;
        // Someone else created it a moment ago: refresh theirs instead.
        ex = (await prisma.tutorPayout.findUnique({ where: { institutionId_tutorUserId_month: { institutionId: ctx.institutionId, tutorUserId, month } } })) ?? undefined;
        if (!ex || ex.status !== 'DRAFT') {
          out.locked += ex ? 1 : 0;
          continue;
        }
      }
    }
    const adjustments = adjustmentsOf(ex);
    if (!lines.length && !adjustments.length) {
      const r = await prisma.tutorPayout.deleteMany({ where: { id: ex.id, institutionId: ctx.institutionId, status: 'DRAFT' } });
      out.removed += r.count;
      continue;
    }
    const r = await prisma.tutorPayout.updateMany({
      where: { id: ex.id, institutionId: ctx.institutionId, status: 'DRAFT' },
      data: { lines: json(lines), total: new Prisma.Decimal(payoutTotal(lines, adjustments)), generatedAt: new Date() },
    });
    if (r.count) out.refreshed += 1;
    else out.locked += 1;
  }
  return out;
}

/** Rebuilds one DRAFT payout's lines (422 when it is approved or paid). */
export async function regeneratePayout(ctx: TutorCtx, id: string) {
  const p = await findPayout(ctx, id);
  if (p.status !== 'DRAFT') throw new ValidationError('Only a draft payout can be rebuilt; this one is already ' + p.status.toLowerCase());
  const lines = (await monthLines(ctx.institutionId, p.month)).get(p.tutorUserId) ?? [];
  const r = await prisma.tutorPayout.updateMany({
    where: { id: p.id, institutionId: ctx.institutionId, status: 'DRAFT' },
    data: { lines: json(lines), total: new Prisma.Decimal(payoutTotal(lines, adjustmentsOf(p))), generatedAt: new Date() },
  });
  if (r.count !== 1) throw new ValidationError('Only a draft payout can be rebuilt');
  return onePayout(await prisma.tutorPayout.findUniqueOrThrow({ where: { id: p.id } }));
}

export async function adjustPayout(ctx: TutorCtx, id: string, b: AdjustPayoutDtoType) {
  const p = await findPayout(ctx, id);
  if (p.status !== 'DRAFT') throw new ValidationError('Only a draft payout can be adjusted');
  const adjustments: Adjustment[] = b.adjustments.map((a) => ({ label: a.label.trim(), amount: a.amount, reason: a.reason.trim() }));
  const lines = linesOf(p);
  const err = validateAdjustments(adjustments, linesTotal(lines));
  if (err) throw new ValidationError(err);
  const r = await prisma.tutorPayout.updateMany({
    where: { id: p.id, institutionId: ctx.institutionId, status: 'DRAFT' },
    data: { adjustments: json(adjustments), total: new Prisma.Decimal(payoutTotal(lines, adjustments)) },
  });
  if (r.count !== 1) throw new ValidationError('Only a draft payout can be adjusted');
  return onePayout(await prisma.tutorPayout.findUniqueOrThrow({ where: { id: p.id } }));
}

export async function approvePayout(ctx: TutorCtx, id: string) {
  const p = await findPayout(ctx, id);
  if (p.status !== 'DRAFT') throw new ValidationError(`This payout is already ${p.status.toLowerCase()}`);
  if (num(p.total) < 0) throw new ValidationError('The total is below zero; fix the adjustments first');
  // money-fixes 10: the draft must still match the approved sessions. A
  // session approved after Generate would otherwise never be paid. We refuse
  // rather than silently re-price: the approver confirms the number they saw.
  const fresh = payoutTotal((await monthLines(ctx.institutionId, p.month)).get(p.tutorUserId) ?? [], adjustmentsOf(p));
  if (Math.round(fresh * 100) !== Math.round(num(p.total) * 100)) {
    throw new ConflictError(`This payout is out of date (sessions changed since it was built: now ${fresh.toFixed(2)}). Rebuild it, check it, then approve`);
  }
  const r = await prisma.tutorPayout.updateMany({
    // Total in the WHERE too: a rebuild/adjust between our check and here wins.
    where: { id: p.id, institutionId: ctx.institutionId, status: 'DRAFT', total: p.total },
    data: { status: 'APPROVED', approvedById: ctx.userId, approvedAt: new Date() },
  });
  if (r.count !== 1) throw new ValidationError('This payout is no longer a draft');
  return onePayout(await prisma.tutorPayout.findUniqueOrThrow({ where: { id: p.id } }));
}

/** Back to DRAFT (a mistake spotted before paying). Paid payouts stay paid. */
export async function unapprovePayout(ctx: TutorCtx, id: string) {
  const p = await findPayout(ctx, id);
  if (p.status !== 'APPROVED') throw new ValidationError(p.status === 'PAID' ? 'A paid payout cannot be reopened' : 'This payout is not approved');
  const r = await prisma.tutorPayout.updateMany({
    where: { id: p.id, institutionId: ctx.institutionId, status: 'APPROVED' },
    data: { status: 'DRAFT', approvedById: null, approvedAt: null },
  });
  if (r.count !== 1) throw new ValidationError('This payout is no longer approved');
  return onePayout(await prisma.tutorPayout.findUniqueOrThrow({ where: { id: p.id } }));
}

async function ensureLedgerCategory(institutionId: string): Promise<string> {
  const where = { institutionId_type_name: { institutionId, type: 'EXPENSE' as const, name: LEDGER_CATEGORY.name } };
  const found = await prisma.ledgerCategory.findUnique({ where, select: { id: true } });
  if (found) return found.id;
  try {
    const c = await prisma.ledgerCategory.create({ data: { institutionId, type: 'EXPENSE', name: LEDGER_CATEGORY.name, nameBn: LEDGER_CATEGORY.nameBn, sortOrder: 100 } });
    return c.id;
  } catch (e) {
    if (!isUnique(e)) throw e;
    return (await prisma.ledgerCategory.findUniqueOrThrow({ where, select: { id: true } })).id;
  }
}

/** The ledger account money paid by `method` comes out of (method map → default → cash → first). */
function pickAccount(
  accounts: { id: string; type: string; methods: string[]; isActive: boolean }[],
  defaultAccountId: string | null | undefined,
  method: PayoutMethod,
): string {
  const active = accounts.filter((a) => a.isActive);
  const keys = new Set(METHOD_KEYS[method]);
  const byMethod = active.find((a) => a.methods.some((m) => keys.has(normaliseMethod(m) ?? '')));
  if (byMethod) return byMethod.id;
  if (defaultAccountId && accounts.some((a) => a.id === defaultAccountId)) return defaultAccountId;
  return (active.find((a) => a.type === 'CASH') ?? active[0] ?? accounts[0]).id;
}

/**
 * APPROVED → PAID, exactly once. The status claim (conditional update) and
 * the ledger expense are one transaction: a second click waits on the row,
 * finds it PAID and gets 409; a failed ledger write rolls the claim back.
 */
export async function payPayout(ctx: TutorCtx, id: string, b: PayPayoutDtoType) {
  const p = await findPayout(ctx, id);
  if (p.status === 'PAID') throw new ConflictError('This payout is already paid');
  if (p.status !== 'APPROVED') throw new ValidationError('Approve the payout before marking it paid');

  const total = num(p.total);
  // money-fixes 11: a school that never opened the ledger still gets the
  // expense — the default accounts/categories are seeded first (the same
  // seeding the ledger does on first open), then the entry is posted.
  if (total > 0) await ensureLedgerSetup(ctx.institutionId);
  const hasLedger = total > 0 && (await prisma.ledgerAccount.count({ where: { institutionId: ctx.institutionId } })) > 0;
  const categoryId = hasLedger ? await ensureLedgerCategory(ctx.institutionId) : null;

  const paid = await prisma.$transaction(async (tx) => {
    const claim = await tx.tutorPayout.updateMany({
      where: { id: p.id, institutionId: ctx.institutionId, status: 'APPROVED' },
      data: { status: 'PAID', paidAt: toDate(b.paidAt), method: b.method, reference: b.reference ?? null, paidById: ctx.userId },
    });
    if (claim.count !== 1) throw new ConflictError('This payout is already paid');
    if (!hasLedger) return tx.tutorPayout.findUniqueOrThrow({ where: { id: p.id } });

    const [accounts, settings] = await Promise.all([
      tx.ledgerAccount.findMany({ where: { institutionId: ctx.institutionId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      tx.ledgerSettings.findUnique({ where: { institutionId: ctx.institutionId } }),
    ]);
    const admin = ctx.role === 'ADMIN' || ctx.role === 'SUPER_ADMIN';
    const lock = settings?.lockBeforeDate ? ymd(settings.lockBeforeDate) : null;
    if (isLocked(b.paidAt, lock, admin)) throw new ValidationError(`The ledger is locked before ${lock}; pick a later payment date or ask an admin`);
    const pending = !!settings?.requireExpenseApproval && !admin;
    const tutor = (await names([p.tutorUserId])).get(p.tutorUserId) ?? '';
    const entry = await tx.ledgerEntry.create({
      data: {
        institutionId: ctx.institutionId,
        kind: 'EXPENSE',
        status: pending ? 'PENDING' : 'APPROVED',
        date: toDate(b.paidAt),
        amount: new Prisma.Decimal(total),
        accountId: pickAccount(accounts, settings?.defaultAccountId, b.method),
        categoryId,
        party: tutor || null,
        reference: b.reference ?? null,
        note: `Tutor pay ${p.month} (payout ${p.id})`,
        createdById: ctx.userId,
        ...(pending ? {} : { approvedById: ctx.userId, approvedAt: new Date() }),
      },
    });
    return tx.tutorPayout.update({ where: { id: p.id }, data: { ledgerEntryId: entry.id } });
  });
  return onePayout(paid);
}

async function schoolName(institutionId: string) {
  const i = await prisma.institution.findUnique({ where: { id: institutionId }, select: { name: true } });
  return i?.name ?? '';
}

/** One payout: staff see any of the school's; a tutor only their own approved / paid one. */
export async function getPayout(ctx: TutorCtx, id: string) {
  const p = await prisma.tutorPayout.findFirst({
    where: { id, institutionId: ctx.institutionId, ...(isManager(ctx) ? {} : { tutorUserId: ctx.userId, status: { in: ['APPROVED', 'PAID'] } }) },
  });
  if (!p) throw new NotFoundError('Payout not found');
  const [out, school] = await Promise.all([onePayout(p), schoolName(ctx.institutionId)]);
  return { ...out, school };
}

/** The signed-in tutor's own statements (approved / paid) and their sessions for a month. */
export async function mine(ctx: TutorCtx, month: string) {
  const { start, end } = monthRange(month);
  const [rows, sessions, school] = await Promise.all([
    prisma.tutorPayout.findMany({
      where: { institutionId: ctx.institutionId, tutorUserId: ctx.userId, status: { in: ['APPROVED', 'PAID'] } },
      orderBy: { month: 'desc' },
      take: 24,
    }),
    prisma.tutorSession.findMany({
      where: { institutionId: ctx.institutionId, tutorUserId: ctx.userId, date: { gte: start, lte: end } },
      orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
    }),
    schoolName(ctx.institutionId),
  ]);
  return { month, school, payouts: await payoutsOut(rows), sessions: await sessionsOut(ctx.institutionId, sessions) };
}

/** Batches to record sessions against, and (staff only) the tutors to pick from. */
export async function options(ctx: TutorCtx) {
  const batches = await prisma.coachingBatch.findMany({
    where: { institutionId: ctx.institutionId, isActive: true },
    select: { id: true, name: true, course: true, teacherId: true, tutorPayType: true, tutorPayRate: true, startTime: true, endTime: true },
    orderBy: { name: 'asc' },
  });
  const tutors = isManager(ctx)
    ? await prisma.user.findMany({
        where: { institutionId: ctx.institutionId, role: { in: [...TUTOR_ROLES] }, isActive: true },
        select: { id: true, firstName: true, lastName: true, role: true },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      })
    : [];
  return {
    batches: batches.map((b) => ({ ...b, tutorPayRate: num(b.tutorPayRate) })),
    tutors: tutors.map((u) => ({ id: u.id, name: fullName(u), role: u.role })),
    canManage: isManager(ctx),
  };
}
