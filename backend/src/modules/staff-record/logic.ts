// =============================================================================
// Track E — staff/teacher record page: pure helpers (no prisma, no Express).
// Unit-tested in tests/track-e-record-pages.test.ts.
// =============================================================================

import { addStaffStatus, emptyStaffCounts, isoDay, staffAttendancePercentage, type StaffCounts } from '../staff-attendance/staff-attendance.logic';
import { hasRight, type Rights } from '../permissions/permissions.catalog';

/** Roles that never have a staff record. */
export const NON_STAFF_ROLES = new Set(['STUDENT', 'GUARDIAN', 'SUPER_ADMIN']);

// ── Who may see what ─────────────────────────────────────────────────────────

export interface RecordViewer {
  userId: string;
  role: string;
  /** T6: true when the role grid applies to this role (built-in staff roles + custom roles). */
  governed: boolean;
  rights: Rights | undefined;
}

export interface RecordAccess {
  /** May open this record at all. */
  allowed: boolean;
  isSelf: boolean;
  /** Admin, or staff `view` right: may open other people's records. */
  canViewOthers: boolean;
  canEdit: boolean;
  canSeePayroll: boolean;
  canSeeNid: boolean;
  canSeeBank: boolean;
}

const isAdmin = (role: string) => role === 'ADMIN' || role === 'SUPER_ADMIN';

/**
 * Access rules for GET /staff-record/:userId.
 *   - STUDENT / GUARDIAN: never.
 *   - Own record: always (any staff role), with own NID and bank shown.
 *   - Someone else's: ADMIN / SUPER_ADMIN, or a role granted `staff` view
 *     (ACCOUNTANT by default). Teachers have no `staff` view → refused.
 *   - Payroll: ADMIN / SUPER_ADMIN or `staff` approve (the right that pays
 *     salaries), never just because it is your own record.
 */
export function recordAccess(viewer: RecordViewer, targetUserId: string): RecordAccess {
  const isSelf = viewer.userId === targetUserId;
  const none: RecordAccess = { allowed: false, isSelf, canViewOthers: false, canEdit: false, canSeePayroll: false, canSeeNid: false, canSeeBank: false };
  if (viewer.role === 'STUDENT' || viewer.role === 'GUARDIAN') return none;
  const admin = isAdmin(viewer.role);
  const right = (action: string) => admin || (viewer.governed && hasRight(viewer.rights, 'staff', action));
  const canViewOthers = right('view');
  if (!isSelf && !canViewOthers) return none;
  return {
    allowed: true,
    isSelf,
    canViewOthers,
    canEdit: right('edit'),
    canSeePayroll: right('approve'),
    canSeeNid: isSelf || right('edit'),
    canSeeBank: isSelf || right('approve'),
  };
}

// ── Attendance ───────────────────────────────────────────────────────────────

/** First day of `now`'s month (UTC) and the first day of the next month. */
export function monthRange(now: Date): { start: Date; end: Date; month: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end, month: isoDay(start).slice(0, 7) };
}

export interface AttendanceSummary extends StaffCounts {
  month: string;
  percentage: number | null;
  days: { date: string; status: string; checkIn: string | null; checkOut: string | null; note: string | null }[];
}

export interface AttendanceRow {
  date: Date;
  status: string;
  checkIn?: Date | null;
  checkOut?: Date | null;
  note?: string | null;
}

/** Counts per status + percentage for one month; days newest first. */
export function summarizeAttendance(month: string, rows: AttendanceRow[]): AttendanceSummary {
  const counts = emptyStaffCounts();
  for (const r of rows) addStaffStatus(counts, r.status);
  const days = [...rows]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .map((r) => ({
      date: isoDay(r.date),
      status: r.status,
      checkIn: r.checkIn ? r.checkIn.toISOString() : null,
      checkOut: r.checkOut ? r.checkOut.toISOString() : null,
      note: r.note ?? null,
    }));
  return { month, ...counts, percentage: staffAttendancePercentage(counts), days };
}

// ── Leave ────────────────────────────────────────────────────────────────────

export interface LeaveTypeRow {
  id: string;
  name: string;
  annualEntitlementDays: number | null;
  isActive?: boolean;
}

export interface LeaveUseRow {
  leaveTypeId: string | null;
  status: string;
  startDate: Date;
  endDate: Date;
  totalDays: number;
}

export interface LeaveBalance {
  leaveTypeId: string;
  name: string;
  entitlement: number;
  used: number;
  pending: number;
  remaining: number;
}

const DAY_MS = 86_400_000;

/** Days of [start, end] (inclusive, date-only) that fall in `year`. */
export function daysInYear(start: Date, end: Date, year: number): number {
  const from = Math.max(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()), Date.UTC(year, 0, 1));
  const to = Math.min(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()), Date.UTC(year, 11, 31));
  return to < from ? 0 : Math.round((to - from) / DAY_MS) + 1;
}

/**
 * Balance per active leave type that has an annual entitlement (Track D).
 * used = APPROVED days in `year`; pending = PENDING days in `year`;
 * remaining = entitlement − used (can go below 0 when over-approved).
 * A request entirely inside the year counts its stored totalDays (which may
 * skip weekends/holidays); one crossing the year boundary counts calendar
 * days inside the year. Carry-forward from last year is not added (gap).
 */
export function leaveBalances(types: LeaveTypeRow[], requests: LeaveUseRow[], year: number): LeaveBalance[] {
  const out: LeaveBalance[] = [];
  for (const type of types) {
    if (type.annualEntitlementDays == null || type.isActive === false) continue;
    let used = 0;
    let pending = 0;
    for (const r of requests) {
      if (r.leaveTypeId !== type.id) continue;
      const inside = daysInYear(r.startDate, r.endDate, year);
      if (inside === 0) continue;
      const whole = r.startDate.getUTCFullYear() === year && r.endDate.getUTCFullYear() === year;
      const days = whole ? r.totalDays : inside;
      if (r.status === 'APPROVED') used += days;
      else if (r.status === 'PENDING') pending += days;
    }
    out.push({ leaveTypeId: type.id, name: type.name, entitlement: type.annualEntitlementDays, used, pending, remaining: type.annualEntitlementDays - used });
  }
  return out;
}

// ── Teaching load (timetable) ────────────────────────────────────────────────

export interface SlotRow {
  subject: string;
  className: string;
  sectionName: string;
}

export interface TeachingSubject {
  subject: string;
  className: string;
  sectionName: string;
  periodsPerWeek: number;
}

/** One row per subject × class × section with its weekly period count. */
export function groupTeachingSlots(slots: SlotRow[]): TeachingSubject[] {
  const map = new Map<string, TeachingSubject>();
  for (const s of slots) {
    const key = `${s.subject}\u0000${s.className}\u0000${s.sectionName}`;
    const row = map.get(key);
    if (row) row.periodsPerWeek++;
    else map.set(key, { subject: s.subject, className: s.className, sectionName: s.sectionName, periodsPerWeek: 1 });
  }
  return [...map.values()].sort(
    (a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }) || a.sectionName.localeCompare(b.sectionName) || a.subject.localeCompare(b.subject),
  );
}
