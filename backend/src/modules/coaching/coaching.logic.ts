// =============================================================================
// Coaching mode — pure rules (no DB, no Express). Unit-tested in
// tests/coaching-logic.test.ts.
// =============================================================================

export const WEEKDAYS = ['SAT', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const FEE_TYPES = ['ONE_TIME', 'INSTALMENTS'] as const;
export type FeeType = (typeof FEE_TYPES)[number];

export const TUTOR_PAY_TYPES = ['NONE', 'PER_STUDENT', 'FIXED'] as const;
export type TutorPayType = (typeof TUTOR_PAY_TYPES)[number];

export interface Instalment {
  label: string;
  amount: number;
  /** YYYY-MM-DD */
  dueDate: string;
}

export interface ScheduledInvoice {
  seq: number;
  label: string;
  amount: number;
  /** YYYY-MM-DD */
  dueDate: string;
}

const paisa = (n: number) => Math.round(n * 100);

/** "YYYY-MM-DD" of a Date in UTC. */
export function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Checks a fee plan. Returns an error message, or null when it is valid:
 * instalment amounts must be positive and add up to the course fee exactly
 * (to the paisa); a one-time plan needs no instalment list.
 */
export function validateFeePlan(feeType: string, feeAmount: number, instalments: Instalment[] | null | undefined): string | null {
  if (feeAmount < 0) return 'Course fee cannot be negative';
  if (feeType === 'ONE_TIME') return null;
  if (feeType !== 'INSTALMENTS') return 'Unknown fee type';
  const list = instalments ?? [];
  if (list.length < 2) return 'An instalment plan needs at least 2 instalments';
  if (list.length > 24) return 'At most 24 instalments';
  if (list.some((i) => !(i.amount > 0))) return 'Every instalment must be more than 0';
  const total = list.reduce((s, i) => s + paisa(i.amount), 0);
  if (total !== paisa(feeAmount)) return `Instalments add up to ${(total / 100).toFixed(2)}, but the course fee is ${feeAmount.toFixed(2)}`;
  for (let k = 1; k < list.length; k++) {
    if (list[k].dueDate < list[k - 1].dueDate) return 'Instalment due dates must be in order';
  }
  return null;
}

/**
 * The invoices an enrolment should produce. One-time fee: one invoice due on
 * the enrolment day. Instalments: one invoice each, due on the planned date,
 * or on the enrolment day when that date has already passed (late joiner).
 * A zero course fee produces nothing.
 */
export function invoiceSchedule(
  batch: { feeType: string; feeAmount: number; instalments: Instalment[] | null | undefined; course: string; name: string },
  enrolledOn: string,
): ScheduledInvoice[] {
  if (!(batch.feeAmount > 0)) return [];
  if (batch.feeType === 'INSTALMENTS' && batch.instalments && batch.instalments.length > 0) {
    return batch.instalments.map((i, idx) => ({
      seq: idx + 1,
      label: `${batch.course} (${batch.name}) — ${i.label}`,
      amount: paisa(i.amount) / 100,
      dueDate: i.dueDate < enrolledOn ? enrolledOn : i.dueDate,
    }));
  }
  return [{ seq: 1, label: `${batch.course} (${batch.name}) — course fee`, amount: paisa(batch.feeAmount) / 100, dueDate: enrolledOn }];
}

/** Seats left (null = unlimited). */
export function seatsLeft(seatLimit: number | null | undefined, activeCount: number): number | null {
  if (seatLimit == null) return null;
  return Math.max(0, seatLimit - activeCount);
}

/** First and last instant (UTC) of a "YYYY-MM" month. */
export function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1) - 1);
  return { start, end };
}

/** Did an enrolment count as active at any time in [start, end]? */
export function activeInRange(e: { enrolledAt: Date; droppedAt: Date | null; status: string }, start: Date, end: Date): boolean {
  if (e.enrolledAt > end) return false;
  if (e.status === 'DROPPED' && e.droppedAt && e.droppedAt < start) return false;
  return true;
}

/** Does the batch run at any time in [start, end]? Open dates count as running. */
export function batchRunsInRange(b: { startDate: Date | null; endDate: Date | null }, start: Date, end: Date): boolean {
  if (b.startDate && b.startDate > end) return false;
  if (b.endDate && b.endDate < start) return false;
  return true;
}

/** One month's tutor pay for a batch. */
export function tutorPayFor(type: string, rate: number, activeStudents: number): number {
  if (type === 'FIXED') return paisa(rate) / 100;
  if (type === 'PER_STUDENT') return (paisa(rate) * activeStudents) / 100;
  return 0;
}
