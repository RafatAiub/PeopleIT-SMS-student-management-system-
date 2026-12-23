// =============================================================================
// Tutor sessions and payouts — pure pay maths (no DB, no Express).
// Unit-tested in tests/tutor-payouts-logic.test.ts. All money is worked in
// paisa (integers) and returned in taka with 2 decimals.
//
// Who is paid (spec decision 6, 2026-12-23):
//   FIXED / PER_STUDENT  → the batch tutor (batch.teacherId), as in the
//                          existing coaching tutor-pay report.
//   PER_SESSION / PER_HOUR → the tutor who RAN each approved session
//                          (session.tutorUserId), so a substitute is paid.
// =============================================================================

import { activeInRange, batchRunsInRange, monthRange } from './coaching.logic';

export const PAYOUT_METHODS = ['CASH', 'BKASH', 'NAGAD', 'BANK'] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

export type LinePayType = 'FIXED' | 'PER_STUDENT' | 'PER_SESSION' | 'PER_HOUR';

export interface PayBatch {
  id: string;
  name: string;
  course: string;
  teacherId: string | null;
  tutorPayType: string;
  tutorPayRate: number;
  startDate: Date | null;
  endDate: Date | null;
  enrolments: { enrolledAt: Date; droppedAt: Date | null; status: string }[];
}

export interface PaySession {
  batchId: string;
  tutorUserId: string;
  /** YYYY-MM-DD */
  date: string;
  minutes: number;
  status: string;
}

export interface PayoutLine {
  batchId: string | null;
  label: string;
  payType: LinePayType;
  /** FIXED 1 · PER_STUDENT students · PER_SESSION sessions · PER_HOUR hours (2 dp) */
  qty: number;
  rate: number;
  amount: number;
}

export interface Adjustment {
  label: string;
  /** Negative = deduction. */
  amount: number;
  reason: string;
}

const paisa = (n: number) => Math.round(n * 100);
const taka = (p: number) => Math.round(p) / 100;

/** "YYYY-MM" of a "YYYY-MM-DD". */
export const monthOf = (day: string) => day.slice(0, 7);

/**
 * Pay lines per tutor for one month. Sessions outside the month, not
 * APPROVED, or of a batch not in the list are ignored. Lines with nothing to
 * pay are left out.
 */
export function computePayoutLines(batches: PayBatch[], sessions: PaySession[], month: string): Map<string, PayoutLine[]> {
  const { start, end } = monthRange(month);
  const out = new Map<string, PayoutLine[]>();
  const push = (tutor: string, line: PayoutLine) => {
    const list = out.get(tutor) ?? [];
    list.push(line);
    out.set(tutor, list);
  };

  // Approved sessions in the month: batch → tutor → { count, minutes }.
  const ran = new Map<string, Map<string, { count: number; minutes: number }>>();
  for (const s of sessions) {
    if (s.status !== 'APPROVED' || monthOf(s.date) !== month) continue;
    const byTutor = ran.get(s.batchId) ?? new Map<string, { count: number; minutes: number }>();
    const cur = byTutor.get(s.tutorUserId) ?? { count: 0, minutes: 0 };
    cur.count += 1;
    cur.minutes += Math.max(0, Math.round(s.minutes));
    byTutor.set(s.tutorUserId, cur);
    ran.set(s.batchId, byTutor);
  }

  for (const b of batches) {
    const label = `${b.course} (${b.name})`;
    const rateP = paisa(b.tutorPayRate);
    const rate = taka(rateP);
    switch (b.tutorPayType) {
      case 'FIXED': {
        if (!b.teacherId || !batchRunsInRange(b, start, end) || rateP <= 0) break;
        push(b.teacherId, { batchId: b.id, label, payType: 'FIXED', qty: 1, rate, amount: rate });
        break;
      }
      case 'PER_STUDENT': {
        if (!b.teacherId || !batchRunsInRange(b, start, end)) break;
        const students = b.enrolments.filter((e) => activeInRange(e, start, end)).length;
        if (!students) break;
        push(b.teacherId, { batchId: b.id, label, payType: 'PER_STUDENT', qty: students, rate, amount: taka(rateP * students) });
        break;
      }
      case 'PER_SESSION': {
        for (const [tutor, r] of ran.get(b.id) ?? []) {
          if (!r.count) continue;
          push(tutor, { batchId: b.id, label, payType: 'PER_SESSION', qty: r.count, rate, amount: taka(rateP * r.count) });
        }
        break;
      }
      case 'PER_HOUR': {
        for (const [tutor, r] of ran.get(b.id) ?? []) {
          if (!r.minutes) continue;
          push(tutor, { batchId: b.id, label, payType: 'PER_HOUR', qty: Math.round((r.minutes / 60) * 100) / 100, rate, amount: taka((rateP * r.minutes) / 60) });
        }
        break;
      }
      default:
        break;
    }
  }
  return out;
}

/** Sum of line amounts, in taka (paisa-exact). */
export function linesTotal(lines: { amount: number }[]): number {
  return taka(lines.reduce((s, l) => s + paisa(l.amount), 0));
}

/** Lines + adjustments, in taka (paisa-exact). */
export function payoutTotal(lines: { amount: number }[], adjustments: { amount: number }[]): number {
  return taka(lines.reduce((s, l) => s + paisa(l.amount), 0) + adjustments.reduce((s, a) => s + paisa(a.amount), 0));
}

/** An error message, or null when the adjustments are acceptable. */
export function validateAdjustments(adjustments: Adjustment[], linesSum: number): string | null {
  for (const a of adjustments) {
    if (!a.label || !a.label.trim()) return 'Give every adjustment a name';
    if (!a.reason || !a.reason.trim()) return `Give a reason for "${a.label.trim()}"`;
    if (!Number.isFinite(a.amount) || paisa(a.amount) === 0) return `The amount of "${a.label.trim()}" must not be 0`;
  }
  if (payoutTotal([{ amount: linesSum }], adjustments) < 0) return 'Adjustments cannot take the total below zero';
  return null;
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const toMin = (t: string): number | null => {
  const m = HHMM.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Minutes between two "HH:MM" times on the same day; null when invalid or end ≤ start. */
export function sessionMinutes(start: string, end: string): number | null {
  const a = toMin(start);
  const b = toMin(end);
  if (a == null || b == null || b <= a) return null;
  return b - a;
}

/** Do two same-day time ranges overlap? Back-to-back (10–11, 11–12) does not. */
export function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const [as, ae, bs, be] = [toMin(aStart), toMin(aEnd), toMin(bStart), toMin(bEnd)];
  if (as == null || ae == null || bs == null || be == null) return false;
  return as < be && bs < ae;
}
