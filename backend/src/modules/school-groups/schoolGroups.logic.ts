// =============================================================================
// school-groups — pure rules (no database).
//
// A school's place in a group moves only like this:
//   INVITED  --accept-->  ACCEPTED  --leave-->  LEFT
//   INVITED  --decline--> DECLINED
// A super admin may invite again after DECLINED/LEFT (back to INVITED); the
// school must accept again. Only ACCEPTED schools are ever read.
// =============================================================================

export type SchoolStatus = 'INVITED' | 'ACCEPTED' | 'DECLINED' | 'LEFT';
export type SchoolAction = 'accept' | 'decline' | 'leave';

const TRANSITIONS: Record<SchoolAction, { from: SchoolStatus; to: SchoolStatus }> = {
  accept: { from: 'INVITED', to: 'ACCEPTED' },
  decline: { from: 'INVITED', to: 'DECLINED' },
  leave: { from: 'ACCEPTED', to: 'LEFT' },
};

/** The new status, or null when the action is not allowed from `current`. */
export function nextStatus(current: SchoolStatus, action: SchoolAction): SchoolStatus | null {
  const t = TRANSITIONS[action];
  return current === t.from ? t.to : null;
}

/** The status a school must be in for `action` (used in the guarded update). */
export function requiredStatus(action: SchoolAction): SchoolStatus {
  return TRANSITIONS[action].from;
}

/** Whether a super admin invite (re)opens the school's place in the group. */
export function canInvite(current: SchoolStatus | null): boolean {
  return current === null || current === 'DECLINED' || current === 'LEFT';
}

/** Roles that may be group members: staff only, never students or parents. */
export const MEMBER_ROLES = ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'] as const;
export function canBeMember(role: string): boolean {
  return (MEMBER_ROLES as readonly string[]).includes(role);
}

/** Staff roles counted as "staff" in the summary. */
export const STAFF_ROLES = MEMBER_ROLES;

/** The numbers shown for one school. Counts and money totals only. */
export interface SchoolNumbers {
  students: number;
  staff: number;
  /** Present (incl. late) / marked today, 0–100; null when nothing was marked. */
  attendanceTodayPct: number | null;
  collected: number;
  outstanding: number;
  overdue: number;
  admissions: number;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function attendancePct(present: number, marked: number): number | null {
  if (marked <= 0) return null;
  return Math.round((present / marked) * 100);
}

/**
 * Totals across schools. Attendance is weighted by marks, so a school with
 * more marks counts more; null when no school marked anything today.
 */
export function sumTotals(
  rows: Array<SchoolNumbers & { attendancePresent: number; attendanceMarked: number }>,
): SchoolNumbers {
  let present = 0;
  let marked = 0;
  const t = { students: 0, staff: 0, collected: 0, outstanding: 0, overdue: 0, admissions: 0 };
  for (const r of rows) {
    t.students += r.students;
    t.staff += r.staff;
    t.collected += r.collected;
    t.outstanding += r.outstanding;
    t.overdue += r.overdue;
    t.admissions += r.admissions;
    present += r.attendancePresent;
    marked += r.attendanceMarked;
  }
  return {
    ...t,
    collected: round2(t.collected),
    outstanding: round2(t.outstanding),
    overdue: round2(t.overdue),
    attendanceTodayPct: attendancePct(present, marked),
  };
}
