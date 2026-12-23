import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { withoutBranchScope } from '../../config/requestContext';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/AppError';
import { institutionClock } from '../reports/analytics.scope';
import { addDays, fromDateKey, rangeInstants, resolveRange, toDateKey } from '../reports/analytics.logic';
import {
  STAFF_ROLES,
  attendancePct,
  canBeMember,
  canInvite,
  nextStatus,
  requiredStatus,
  round2,
  sumTotals,
  type SchoolAction,
  type SchoolNumbers,
  type SchoolStatus,
} from './schoolGroups.logic';
import type { DashboardQueryDtoType } from './schoolGroups.dto';

// =============================================================================
// school-groups (spec 2026-12-23 §8 + decisions 1 and 4).
//
// NUMBERS ONLY. A group member sees, per ACCEPTED school and in total: active
// students, active staff, today's attendance %, money collected in the range,
// outstanding and overdue dues, admissions in the range. Never a record, a
// name of a person or a record id.
//
// Every cross-school read goes through assertGroupMember() and then reads
// only schools whose SchoolGroupInstitution row for THIS group is ACCEPTED;
// each aggregate is filtered by that school's institutionId. A school that
// was only invited, declined, left or was removed is never read.
//
// School-side actions (accept/decline/leave) always use the caller's own
// institution from the token (req.tenantId), never an id from the request.
// =============================================================================

// ── Super admin ─────────────────────────────────────────────────────────────

const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();

async function findGroup(id: string) {
  const g = await prisma.schoolGroup.findUnique({ where: { id } });
  if (!g) throw new NotFoundError('Group not found');
  return g;
}

export async function listGroups() {
  const groups = await prisma.schoolGroup.findMany({
    orderBy: { name: 'asc' },
    include: { schools: { select: { status: true } }, _count: { select: { members: true } } },
  });
  return groups.map((g) => {
    const byStatus: Record<SchoolStatus, number> = { INVITED: 0, ACCEPTED: 0, DECLINED: 0, LEFT: 0 };
    for (const s of g.schools) byStatus[s.status] += 1;
    return { id: g.id, name: g.name, createdAt: g.createdAt, schools: byStatus, members: g._count.members };
  });
}

export async function getGroup(id: string) {
  const g = await prisma.schoolGroup.findUnique({
    where: { id },
    include: {
      schools: { include: { institution: { select: { id: true, name: true } } }, orderBy: { invitedAt: 'asc' } },
      members: {
        include: { user: { select: { id: true, firstName: true, lastName: true, email: true, role: true, institution: { select: { name: true } } } } },
        orderBy: { addedAt: 'asc' },
      },
    },
  });
  if (!g) throw new NotFoundError('Group not found');
  return {
    id: g.id,
    name: g.name,
    createdAt: g.createdAt,
    schools: g.schools.map((s) => ({
      institutionId: s.institutionId,
      name: s.institution.name,
      status: s.status,
      invitedAt: s.invitedAt,
      respondedAt: s.respondedAt,
    })),
    members: g.members.map((m) => ({
      userId: m.userId,
      name: fullName(m.user),
      email: m.user.email,
      role: m.user.role,
      school: m.user.institution?.name ?? null,
      addedAt: m.addedAt,
    })),
  };
}

export async function createGroup(actorId: string, name: string) {
  const g = await prisma.schoolGroup.create({ data: { name, createdById: actorId } });
  return { id: g.id, name: g.name };
}

export async function renameGroup(id: string, name: string) {
  await findGroup(id);
  const g = await prisma.schoolGroup.update({ where: { id }, data: { name } });
  return { id: g.id, name: g.name };
}

export async function deleteGroup(id: string) {
  const { count } = await prisma.schoolGroup.deleteMany({ where: { id } });
  if (!count) throw new NotFoundError('Group not found');
  return { id };
}

/** Invites a school (INVITED). Nothing is shared until its admin accepts. */
export async function inviteSchool(groupId: string, institutionId: string) {
  await findGroup(groupId);
  const inst = await prisma.institution.findUnique({ where: { id: institutionId }, select: { id: true, name: true } });
  if (!inst) throw new NotFoundError('School not found');
  const existing = await prisma.schoolGroupInstitution.findUnique({ where: { groupId_institutionId: { groupId, institutionId } } });
  if (!canInvite(existing?.status ?? null)) {
    throw new ConflictError(existing?.status === 'ACCEPTED' ? 'This school is already in the group' : 'This school is already invited');
  }
  const data = { status: 'INVITED' as const, invitedAt: new Date(), respondedAt: null, respondedById: null };
  const row = existing
    ? // Guarded: only re-open a DECLINED/LEFT row (a racing accept is not overwritten).
      await prisma.schoolGroupInstitution
        .updateMany({ where: { id: existing.id, status: { in: ['DECLINED', 'LEFT'] } }, data })
        .then(async ({ count }) => {
          if (!count) throw new ConflictError('This school is already invited');
          return prisma.schoolGroupInstitution.findUniqueOrThrow({ where: { id: existing.id } });
        })
    : await prisma.schoolGroupInstitution.create({ data: { groupId, institutionId, ...data } }).catch((e: unknown) => {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictError('This school is already invited');
        throw e;
      });
  return { institutionId, name: inst.name, status: row.status, invitedAt: row.invitedAt };
}

export async function removeSchool(groupId: string, institutionId: string) {
  const { count } = await prisma.schoolGroupInstitution.deleteMany({ where: { groupId, institutionId } });
  if (!count) throw new NotFoundError('This school is not in the group');
  return { institutionId };
}

/** Adds an existing, active staff user (found by email) as a group member. */
export async function addMember(groupId: string, email: string) {
  await findGroup(groupId);
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, isActive: true, status: 'ACTIVE' },
    select: { id: true, firstName: true, lastName: true, email: true, role: true, institution: { select: { name: true } } },
  });
  if (!user) throw new NotFoundError('No active account with this email');
  if (!canBeMember(user.role)) throw new ValidationError('Only school staff can be group members (not students, parents or super admins)');
  try {
    await prisma.schoolGroupMember.create({ data: { groupId, userId: user.id } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictError('Already a member');
    throw e;
  }
  return { userId: user.id, name: fullName(user), email: user.email, role: user.role, school: user.institution?.name ?? null };
}

export async function removeMember(groupId: string, userId: string) {
  const { count } = await prisma.schoolGroupMember.deleteMany({ where: { groupId, userId } });
  if (!count) throw new NotFoundError('Not a member of this group');
  return { userId };
}

// ── School side (the caller's own institution only) ─────────────────────────

/** Open invitations and current memberships of the caller's school, with who will see the numbers. */
export async function listInvitations(institutionId: string) {
  const rows = await prisma.schoolGroupInstitution.findMany({
    where: { institutionId, status: { in: ['INVITED', 'ACCEPTED'] } },
    orderBy: { invitedAt: 'desc' },
    include: {
      group: {
        select: {
          id: true,
          name: true,
          members: { select: { user: { select: { firstName: true, lastName: true, institution: { select: { name: true } } } } } },
          _count: { select: { schools: { where: { status: 'ACCEPTED' } } } },
        },
      },
    },
  });
  // Names of the people who will see the numbers (informed consent); no ids, emails or phones.
  return rows.map((r) => ({
    groupId: r.group.id,
    name: r.group.name,
    status: r.status,
    invitedAt: r.invitedAt,
    respondedAt: r.respondedAt,
    acceptedSchools: r.group._count.schools,
    members: r.group.members.map((m) => ({ name: fullName(m.user), school: m.user.institution?.name ?? null })),
  }));
}

/**
 * Accept / decline / leave for the caller's own school. The update is guarded
 * by the required current status, so two clicks cannot both succeed.
 * No row for (group, this school) → 404; wrong state → 409.
 */
export async function respond(institutionId: string, userId: string, groupId: string, action: SchoolAction) {
  const to = nextStatus(requiredStatus(action), action)!;
  const { count } = await prisma.schoolGroupInstitution.updateMany({
    where: { groupId, institutionId, status: requiredStatus(action) },
    data: { status: to, respondedAt: new Date(), respondedById: userId },
  });
  if (!count) {
    const row = await prisma.schoolGroupInstitution.findUnique({ where: { groupId_institutionId: { groupId, institutionId } }, select: { status: true } });
    if (!row) throw new NotFoundError('Invitation not found');
    throw new ConflictError(`This school's status in the group is ${row.status.toLowerCase()}`);
  }
  return { groupId, status: to };
}

// ── Members ─────────────────────────────────────────────────────────────────

export interface GroupViewer {
  userId: string;
  role: string;
}

/**
 * The only gate for cross-school reads. A super admin may read any group;
 * anyone else must be an ACTIVE user with a membership row in this group.
 * Everything else (no group, not a member, deactivated) is the same 404.
 */
export async function assertGroupMember(viewer: GroupViewer, groupId: string) {
  if (viewer.role === 'SUPER_ADMIN') return findGroup(groupId);
  const m = await prisma.schoolGroupMember.findFirst({
    where: { groupId, userId: viewer.userId, user: { isActive: true, status: 'ACTIVE' } },
    select: { group: true },
  });
  if (!m) throw new NotFoundError('Group not found');
  return m.group;
}

export async function listMine(viewer: GroupViewer) {
  const rows = await prisma.schoolGroupMember.findMany({
    where: { userId: viewer.userId, user: { isActive: true, status: 'ACTIVE' } },
    include: { group: { select: { id: true, name: true, _count: { select: { schools: { where: { status: 'ACCEPTED' } } } } } } },
    orderBy: { addedAt: 'asc' },
  });
  return rows.map((r) => ({ id: r.group.id, name: r.group.name, schools: r.group._count.schools }));
}

const OUTSTANDING = ['UNPAID', 'PARTIAL', 'OVERDUE'];
const PER_BATCH = 5; // schools read at once (keeps the DB pool free for others)

/** The summary numbers of ONE school. Every query is filtered by this institutionId. */
async function schoolNumbers(institutionId: string, q: DashboardQueryDtoType, now: Date) {
  const clock = await institutionClock(institutionId, now);
  const range = resolveRange({ from: q.from, to: q.to, preset: q.from || q.to ? null : 'thisMonth' }, clock.todayKey);
  const instants = rangeInstants(range, clock.offset);
  const today = { gte: fromDateKey(clock.todayKey), lt: fromDateKey(addDays(clock.todayKey, 1)) };

  const [students, staff, attendance, collected, outstanding, overdue, admissions] = await Promise.all([
    prisma.student.count({ where: { institutionId, status: 'ACTIVE' } }),
    prisma.user.count({ where: { institutionId, isActive: true, role: { in: [...STAFF_ROLES] } } }),
    prisma.attendance.groupBy({ by: ['status'], where: { institutionId, date: today }, _count: { _all: true } }),
    prisma.payment.aggregate({ where: { status: 'COMPLETED', paidAt: instants, invoice: { institutionId } }, _sum: { amount: true } }),
    prisma.invoice.aggregate({ where: { institutionId, status: { in: OUTSTANDING }, dueAmount: { gt: 0 } }, _sum: { dueAmount: true } }),
    prisma.invoice.aggregate({
      where: {
        institutionId,
        dueAmount: { gt: 0 },
        OR: [{ status: 'OVERDUE' }, { status: { in: ['UNPAID', 'PARTIAL'] }, dueDate: { lt: now } }],
      },
      _sum: { dueAmount: true },
    }),
    prisma.student.count({ where: { institutionId, admissionDate: instants } }),
  ]);

  let present = 0;
  let marked = 0;
  for (const a of attendance) {
    marked += a._count._all;
    if (a.status === 'PRESENT' || a.status === 'LATE') present += a._count._all;
  }
  const numbers: SchoolNumbers = {
    students,
    staff,
    attendanceTodayPct: attendancePct(present, marked),
    collected: round2(Number(collected._sum.amount ?? 0)),
    outstanding: round2(Number(outstanding._sum.dueAmount ?? 0)),
    overdue: round2(Number(overdue._sum.dueAmount ?? 0)),
    admissions,
  };
  return { numbers, present, marked, range };
}

export async function getDashboard(viewer: GroupViewer, groupId: string, q: DashboardQueryDtoType, now = new Date()) {
  const group = await assertGroupMember(viewer, groupId);

  // Reject an over-long range up front (the same rule every school applies).
  // Each school then resolves the range on its own local calendar.
  let shownRange: { from: string; to: string };
  try {
    shownRange = resolveRange({ from: q.from, to: q.to, preset: q.from || q.to ? null : 'thisMonth' }, toDateKey(now));
  } catch (e) {
    throw new ValidationError((e as Error).message);
  }

  const accepted = await prisma.schoolGroupInstitution.findMany({
    where: { groupId: group.id, status: 'ACCEPTED' },
    select: { institutionId: true, institution: { select: { name: true } } },
    orderBy: { institution: { name: 'asc' } },
  });

  // Group reads are never limited by the viewer's own branch scope (that
  // scope belongs to their own school, not to the schools of the group).
  const rows = await withoutBranchScope(async () => {
    const out: Array<SchoolNumbers & { institutionId: string; name: string; attendancePresent: number; attendanceMarked: number }> = [];
    for (let i = 0; i < accepted.length; i += PER_BATCH) {
      const batch = await Promise.all(
        accepted.slice(i, i + PER_BATCH).map(async (s) => {
          const r = await schoolNumbers(s.institutionId, q, now);
          return { institutionId: s.institutionId, name: s.institution.name, ...r.numbers, attendancePresent: r.present, attendanceMarked: r.marked };
        }),
      );
      out.push(...batch);
    }
    return out;
  });

  return {
    group: { id: group.id, name: group.name },
    range: { from: shownRange.from, to: shownRange.to },
    schools: rows.map((r) => ({
      institutionId: r.institutionId,
      name: r.name,
      students: r.students,
      staff: r.staff,
      attendanceTodayPct: r.attendanceTodayPct,
      collected: r.collected,
      outstanding: r.outstanding,
      overdue: r.overdue,
      admissions: r.admissions,
    })),
    totals: sumTotals(rows),
  };
}
