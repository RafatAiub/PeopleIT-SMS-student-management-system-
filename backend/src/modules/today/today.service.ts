import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { studentBranchSql } from '../../config/branchScope';
import { logger } from '../../utils/logger';
import { getAccess, type Access } from '../permissions/permissions.access';
import { hasRight, isBeyondDefault, isElevatable } from '../permissions/permissions.catalog';
import { duesCte, getWidget } from '../fee-dues/dues.service';
import { institutionTz } from '../fee-dues/dues.sql';
import { fromPaisa, toPaisa } from '../fee-dues/dues.logic';
import { getRegister } from '../staff-attendance/staff-attendance.service';
import { listEnquiries } from '../enquiries/enquiries.service';
import { EnquiryQueryDto } from '../enquiries/enquiries.dto';
import { taskSummary } from '../crm/crm.service';
import { listAllLeaveRequests } from '../leave/leave.service';
import { LeaveRequestQueryDto } from '../leave/leave.dto';
import { listStudents } from '../students/student.service';
import { StudentQueryDto } from '../students/student.dto';
import { listPending } from '../users/registration-approval.service';

// =============================================================================
// Principal "Today" screen — every counter in ONE request (GET /today/summary).
//
// Each section mirrors the route the screen used to call on its own: the same
// role list and T6 right decide whether the caller gets it (null otherwise),
// and the same service / SQL computes it, so a number here always matches
// the page it links to. A section that throws is reported in `failed` and the
// rest still come back. Every query is scoped by institutionId; raw SQL adds
// the caller's branch scope (studentBranchSql) and trash filters itself.
//
// Not here on purpose: the AI cards (risk scoring, absence streaks). They
// score every student in memory and would make the cheap counters wait; the
// screen keeps fetching them on their own.
// =============================================================================

const { SUPER_ADMIN, ADMIN, ACCOUNTANT, MANAGEMENT, TEACHER, LIBRARIAN, TRANSPORT_OFFICER } = UserRole;

export interface TodayCtx {
  institutionId: string;
  userId: string;
  role: string;
  access?: Access;
}

export interface TrxRow {
  id: string;
  studentName: string;
  studentCode: string | null;
  familyName: string | null;
  amount: number;
  provider: string;
  trxId: string;
  paidAt: Date;
  submittedAt: Date;
}

export interface TodaySummary {
  /** School-local YYYY-MM-DD the counters are for. */
  date: string;
  collectedToday: { amount: number; payments: number } | null;
  monthFees: { collectedThisMonth: number; billedThisMonth: number; collectedForThisMonth: number } | null;
  studentsOverdue: { students: number; amount: number } | null;
  familiesOverdue: { families: number; amount: number } | null;
  trxPending: { count: number; latest: TrxRow[] } | null;
  attendance: { present: number; absent: number; late: number; halfDay: number; totalMarked: number; percentPresent: number } | null;
  staffAttendance: { absent: number; unmarked: number; total: number } | null;
  enquiries: { uncontacted: number } | null;
  tasks: { open: number; today: number; overdue: number } | null;
  leavePending: number | null;
  discountRequestsPending: number | null;
  onlineRegistrationsPending: number | null;
  accountSignupsPending: number | null;
  /** Sections the caller may see but that could not be computed. */
  failed: string[];
}

/** How many newest TrxID submissions the card lists. */
export const TRX_LATEST = 3;

type Right = readonly [feature: string, action: string];

/**
 * Same rule as rights() + requireRole() on the source route: the T6 grid must
 * grant the right (governed staff roles only), then the role must be listed —
 * or the right was granted beyond the role's default and ADMIN is listed.
 */
export function mayUse(access: Access | null, role: string, roles: readonly UserRole[], right?: Right): boolean {
  let elevated = false;
  if (right && access?.governed) {
    const [feature, action] = right;
    if (!hasRight(access.rights, feature, action)) return false;
    if (isBeyondDefault(role, feature, action)) {
      if (!isElevatable(feature)) return false;
      elevated = true;
    }
  }
  return roles.includes(role as UserRole) || (elevated && roles.includes(ADMIN));
}

function dayKey(tz: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

// ── Sections that have no reusable service ─────────────────────────────────

/** Fees collected on `day`: same rows as the cash-book report (COMPLETED payments, school-local paidAt date). */
async function collectedOn(institutionId: string, tz: string, day: string) {
  const rows = await prisma.$queryRaw<Array<{ amount: unknown; n: bigint }>>`
    SELECT SUM(p.amount) AS amount, COUNT(*) AS n
    FROM "Payment" p
    JOIN "Invoice" i ON i.id = p."invoiceId"
    JOIN "Student" st ON st.id = i."studentId"
    WHERE i."institutionId" = ${institutionId} AND p.status = 'COMPLETED'
      AND ((p."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz})::date = ${day}::date
      AND ${studentBranchSql('st')}`;
  return { amount: fromPaisa(toPaisa(rows[0]?.amount)), payments: Number(rows[0]?.n ?? 0) };
}

/**
 * Students and families with past-due fees. "Overdue" is the dues module's own
 * definition (duesCte: not cancelled, not trashed, dueAmount > 0, dueDate ≤ now,
 * active students in the caller's branches) — the defaulters list counts the
 * same students. A family counts when any of its students is in that set;
 * trashed families are left out. A student is in at most one family, so the
 * family amount is never double-counted.
 */
export async function overdueCounts(institutionId: string, tz: string) {
  const rows = await prisma.$queryRaw<Array<{ students: number; student_amount: unknown; families: number; family_amount: unknown }>>`
    WITH ${await duesCte(institutionId, {}, tz)}
    SELECT
      (SELECT COUNT(*) FROM d)::int AS students,
      (SELECT SUM(amount_due) FROM d) AS student_amount,
      COUNT(DISTINCT f.id)::int AS families,
      SUM(d.amount_due) AS family_amount
    FROM d
    JOIN "FamilyStudent" fs ON fs."studentId" = d.sid AND fs."institutionId" = ${institutionId}
    JOIN "Family" f ON f.id = fs."familyId" AND f."institutionId" = ${institutionId} AND f."deletedAt" IS NULL`;
  const r = rows[0];
  return {
    students: { students: Number(r?.students ?? 0), amount: fromPaisa(toPaisa(r?.student_amount)) },
    families: { families: Number(r?.families ?? 0), amount: fromPaisa(toPaisa(r?.family_amount)) },
  };
}

/** Parent TrxID submissions waiting for a reviewer: the same count as the Fees → TrxIDs tab, plus the newest few. */
async function pendingTrx(institutionId: string) {
  const where = { institutionId, status: 'PENDING' as const };
  const [count, rows] = await Promise.all([
    prisma.studentFeeSubmission.count({ where }),
    prisma.studentFeeSubmission.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: TRX_LATEST,
      select: {
        id: true, provider: true, trxId: true, amount: true, paidAt: true, createdAt: true, studentId: true,
        invoice: { select: { student: { select: { firstName: true, lastName: true, studentId: true } } } },
      },
    }),
  ]);
  const families = rows.length
    ? await prisma.familyStudent.findMany({
        where: { institutionId, studentId: { in: rows.map((r) => r.studentId) }, family: { institutionId, deletedAt: null } },
        select: { studentId: true, family: { select: { name: true } } },
      })
    : [];
  const familyOf = new Map(families.map((f) => [f.studentId, f.family.name]));
  const latest: TrxRow[] = rows.map((r) => {
    const s = r.invoice?.student;
    return {
      id: r.id,
      studentName: s ? `${s.firstName} ${s.lastName}`.trim() : '',
      studentCode: s?.studentId ?? null,
      familyName: familyOf.get(r.studentId) ?? null,
      amount: Number(r.amount),
      provider: r.provider,
      trxId: r.trxId,
      paidAt: r.paidAt,
      submittedAt: r.createdAt,
    };
  });
  return { count, latest };
}

/** Today's student attendance, computed exactly like /reports/admin-overview so both screens agree. */
async function attendanceToday(institutionId: string) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const groups = await prisma.attendance.groupBy({
    by: ['status'],
    where: { institutionId, date: { gte: start, lte: end } },
    _count: { _all: true },
  });
  const c = { present: 0, absent: 0, late: 0, halfDay: 0 };
  for (const g of groups) {
    const n = g._count._all;
    if (g.status === 'PRESENT') c.present += n;
    else if (g.status === 'ABSENT') c.absent += n;
    else if (g.status === 'LATE') c.late += n;
    else if (g.status === 'HALF_DAY') c.halfDay += n;
  }
  const totalMarked = c.present + c.absent + c.late + c.halfDay;
  return { ...c, totalMarked, percentPresent: totalMarked > 0 ? Math.round(((c.present + c.late) / totalMarked) * 100) : 0 };
}

// ── The summary ────────────────────────────────────────────────────────────

export async function getSummary(ctx: TodayCtx, now = new Date()): Promise<TodaySummary> {
  const { institutionId, userId, role } = ctx;
  const access = ctx.access ?? (await getAccess(userId, institutionId, role));
  const can = (roles: readonly UserRole[], right?: Right) => mayUse(access, role, roles, right);
  const { tz } = await institutionTz(institutionId);
  const date = dayKey(tz, now);
  const failed: string[] = [];

  async function section<T>(name: string, allowed: boolean, fn: () => Promise<T>): Promise<T | null> {
    if (!allowed) return null;
    try {
      return await fn();
    } catch (err) {
      failed.push(name);
      logger.warn('Today summary section failed', { section: name, institutionId, error: err instanceof Error ? err.message : String(err) });
      return null;
    }
  }

  // Role lists copied from the source routes (see each module's *.routes.ts).
  const DUES_READ = [SUPER_ADMIN, ADMIN, ACCOUNTANT, MANAGEMENT]; // fee-dues READ
  const FEE_STAFF = [SUPER_ADMIN, ADMIN, ACCOUNTANT]; // fees/manual STAFF, fees/discount-requests STAFF
  const REPORTS = [SUPER_ADMIN, ADMIN, ACCOUNTANT, MANAGEMENT]; // reports/admin-overview
  const MANAGERS = [SUPER_ADMIN, ADMIN]; // staff-attendance, enquiries, users/pending-registrations
  const ASSIGNEES = [SUPER_ADMIN, ADMIN, TEACHER, MANAGEMENT, ACCOUNTANT, LIBRARIAN, TRANSPORT_OFFICER]; // crm tasks
  const STUDENT_READ = [SUPER_ADMIN, ADMIN, TEACHER, ACCOUNTANT, LIBRARIAN]; // students list

  const canDues = can(DUES_READ, ['feeDues', 'view']);
  // One dues query feeds both the students and the families figure.
  let overdue: ReturnType<typeof overdueCounts> | null = null;
  const overdueOnce = () => (overdue ??= overdueCounts(institutionId, tz));

  const [
    collectedToday, monthFees, studentsOverdue, familiesOverdue, trxPending, attendance, staffAttendance,
    enquiries, tasks, leavePending, discountRequestsPending, onlineRegistrationsPending, accountSignupsPending,
  ] = await Promise.all([
    // The cash book is a fee report: feeDues → export.
    section('collectedToday', can(DUES_READ, ['feeDues', 'export']), () => collectedOn(institutionId, tz, date)),
    section('monthFees', canDues, async () => {
      const w = await getWidget(institutionId, now);
      return { collectedThisMonth: w.collectedThisMonth, billedThisMonth: w.billedThisMonth, collectedForThisMonth: w.collectedForThisMonth };
    }),
    section('studentsOverdue', canDues, async () => (await overdueOnce()).students),
    section('familiesOverdue', canDues, async () => (await overdueOnce()).families),
    // Only people who can approve a TrxID see the queue (fees → approve, like POST /fees/manual/submissions/:id/approve).
    section('trxPending', can(FEE_STAFF, ['fees', 'approve']), () => pendingTrx(institutionId)),
    section('attendance', can(REPORTS, ['reports', 'view']), () => attendanceToday(institutionId)),
    section('staffAttendance', can(MANAGERS), async () => {
      const r = await getRegister(institutionId, date);
      return { absent: r.counts.absent, unmarked: r.unmarked, total: r.staff.length };
    }),
    section('enquiries', can(MANAGERS, ['admissions', 'view']), async () => {
      const r = await listEnquiries(institutionId, EnquiryQueryDto.parse({ status: 'NEW', page: 1, pageSize: 1 }));
      return { uncontacted: r.total };
    }),
    section('tasks', can(ASSIGNEES), () => taskSummary({ institutionId, userId, role })),
    section('leavePending', can([ADMIN]), async () =>
      (await listAllLeaveRequests(institutionId, LeaveRequestQueryDto.parse({ status: 'PENDING', page: 1, pageSize: 1 }))).total),
    section('discountRequestsPending', can(FEE_STAFF, ['feeAdjustments', 'view']), () =>
      prisma.feeDiscountRequest.count({ where: { institutionId, status: 'PENDING' } })),
    section('onlineRegistrationsPending', can(STUDENT_READ, ['students', 'view']), async () =>
      (await listStudents(institutionId, StudentQueryDto.parse({ status: 'PENDING', page: 1, pageSize: 1 }))).total),
    section('accountSignupsPending', can(MANAGERS, ['staff', 'view']), async () => (await listPending(institutionId)).length),
  ]);

  return {
    date, collectedToday, monthFees, studentsOverdue, familiesOverdue, trxPending, attendance, staffAttendance,
    enquiries, tasks, leavePending, discountRequestsPending, onlineRegistrationsPending, accountSignupsPending,
    failed: failed.sort(),
  };
}
