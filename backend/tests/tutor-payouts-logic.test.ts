import {
  computePayoutLines,
  payoutTotal,
  sessionMinutes,
  timesOverlap,
  validateAdjustments,
  type PayBatch,
  type PaySession,
} from '../src/modules/coaching/tutorPayouts.logic';

// =============================================================================
// Tutor payouts — pure pay maths (no DB). Every amount path: each pay type,
// month boundaries, who gets paid (batch tutor vs. the tutor who ran the
// session), rounding to the paisa, adjustments and totals.
// =============================================================================

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const T1 = 'tutor-1';
const T2 = 'tutor-2'; // substitute

function batch(over: Partial<PayBatch>): PayBatch {
  return {
    id: 'b1',
    name: 'A',
    course: 'Physics',
    teacherId: T1,
    tutorPayType: 'FIXED',
    tutorPayRate: 0,
    startDate: null,
    endDate: null,
    enrolments: [],
    ...over,
  };
}
const sess = (over: Partial<PaySession>): PaySession => ({ batchId: 'b1', tutorUserId: T1, date: '2027-01-10', minutes: 60, status: 'APPROVED', ...over });

describe('tutor payouts — pay maths', () => {
  it('FIXED pays the batch tutor the rate once a month', () => {
    const out = computePayoutLines([batch({ tutorPayType: 'FIXED', tutorPayRate: 8000 })], [], '2027-01');
    expect(out.get(T1)).toEqual([{ batchId: 'b1', label: 'Physics (A)', payType: 'FIXED', qty: 1, rate: 8000, amount: 8000 }]);
  });

  it('FIXED does not pay for a month the batch does not run', () => {
    const out = computePayoutLines([batch({ tutorPayType: 'FIXED', tutorPayRate: 8000, startDate: d('2027-02-01') })], [], '2027-01');
    expect(out.get(T1)).toBeUndefined();
  });

  it('PER_STUDENT = rate × students active at any time in the month (existing rule)', () => {
    const enrolments = [
      { enrolledAt: d('2026-12-01'), droppedAt: null, status: 'ACTIVE' }, // counted
      { enrolledAt: d('2027-01-31'), droppedAt: null, status: 'ACTIVE' }, // joined last day → counted
      { enrolledAt: d('2027-02-01'), droppedAt: null, status: 'ACTIVE' }, // joined next month → not
      { enrolledAt: d('2026-10-01'), droppedAt: d('2026-12-31'), status: 'DROPPED' }, // dropped before → not
      { enrolledAt: d('2026-10-01'), droppedAt: d('2027-01-15'), status: 'DROPPED' }, // dropped mid-month → counted
    ];
    const out = computePayoutLines([batch({ tutorPayType: 'PER_STUDENT', tutorPayRate: 333.33, enrolments })], [], '2027-01');
    expect(out.get(T1)).toEqual([{ batchId: 'b1', label: 'Physics (A)', payType: 'PER_STUDENT', qty: 3, rate: 333.33, amount: 999.99 }]);
  });

  it('PER_STUDENT with no students gives no line', () => {
    const out = computePayoutLines([batch({ tutorPayType: 'PER_STUDENT', tutorPayRate: 500 })], [], '2027-01');
    expect(out.size).toBe(0);
  });

  it('PER_SESSION = rate × approved sessions the tutor ran', () => {
    const sessions = [
      sess({}),
      sess({ date: '2027-01-12' }),
      sess({ date: '2027-01-13', status: 'SUBMITTED' }), // not approved
      sess({ date: '2027-01-14', status: 'REJECTED' }), // rejected
    ];
    const out = computePayoutLines([batch({ tutorPayType: 'PER_SESSION', tutorPayRate: 450.5 })], sessions, '2027-01');
    expect(out.get(T1)).toEqual([{ batchId: 'b1', label: 'Physics (A)', payType: 'PER_SESSION', qty: 2, rate: 450.5, amount: 901 }]);
  });

  it('a session on the last day of the month counts; the next month’s first day does not', () => {
    const sessions = [sess({ date: '2027-01-31' }), sess({ date: '2027-02-01' }), sess({ date: '2026-12-31' })];
    const out = computePayoutLines([batch({ tutorPayType: 'PER_SESSION', tutorPayRate: 100 })], sessions, '2027-01');
    expect(out.get(T1)?.[0]).toMatchObject({ qty: 1, amount: 100 });
    const feb = computePayoutLines([batch({ tutorPayType: 'PER_SESSION', tutorPayRate: 100 })], sessions, '2027-02');
    expect(feb.get(T1)?.[0]).toMatchObject({ qty: 1, amount: 100 });
  });

  it('PER_HOUR = rate × approved minutes / 60, rounded to the paisa', () => {
    // 50 + 45 + 40 = 135 minutes = 2.25 h; 2.25 × 333 = 749.25
    const sessions = [sess({ minutes: 50 }), sess({ date: '2027-01-11', minutes: 45 }), sess({ date: '2027-01-12', minutes: 40 })];
    const out = computePayoutLines([batch({ tutorPayType: 'PER_HOUR', tutorPayRate: 333 })], sessions, '2027-01');
    expect(out.get(T1)).toEqual([{ batchId: 'b1', label: 'Physics (A)', payType: 'PER_HOUR', qty: 2.25, rate: 333, amount: 749.25 }]);
    // 7 minutes at 100/h = 11.666… → 11.67
    const odd = computePayoutLines([batch({ tutorPayType: 'PER_HOUR', tutorPayRate: 100 })], [sess({ minutes: 7 })], '2027-01');
    expect(odd.get(T1)?.[0]).toMatchObject({ qty: 0.12, amount: 11.67 });
  });

  it('a substitute’s session pays the substitute, not the batch tutor', () => {
    const sessions = [sess({}), sess({ date: '2027-01-11', tutorUserId: T2 })];
    const out = computePayoutLines([batch({ tutorPayType: 'PER_SESSION', tutorPayRate: 500 })], sessions, '2027-01');
    expect(out.get(T1)?.[0]).toMatchObject({ qty: 1, amount: 500 });
    expect(out.get(T2)?.[0]).toMatchObject({ qty: 1, amount: 500 });
  });

  it('FIXED / PER_STUDENT stay with the batch tutor even when a substitute ran sessions', () => {
    const out = computePayoutLines([batch({ tutorPayType: 'FIXED', tutorPayRate: 5000 })], [sess({ tutorUserId: T2 })], '2027-01');
    expect(out.get(T1)?.[0].amount).toBe(5000);
    expect(out.get(T2)).toBeUndefined();
  });

  it('NONE pays nothing; sessions of unknown batches are ignored', () => {
    const out = computePayoutLines([batch({ tutorPayType: 'NONE', tutorPayRate: 999 })], [sess({}), sess({ batchId: 'gone' })], '2027-01');
    expect(out.size).toBe(0);
  });

  it('one tutor across several batches gets one line per batch', () => {
    const out = computePayoutLines(
      [batch({ id: 'b1', tutorPayType: 'FIXED', tutorPayRate: 1000 }), batch({ id: 'b2', name: 'B', tutorPayType: 'PER_SESSION', tutorPayRate: 200 })],
      [sess({ batchId: 'b2' }), sess({ batchId: 'b2', date: '2027-01-20' })],
      '2027-01',
    );
    expect(out.get(T1)?.map((l) => [l.batchId, l.amount])).toEqual([
      ['b1', 1000],
      ['b2', 400],
    ]);
  });

  it('totals add lines and adjustments in paisa (no float drift)', () => {
    const lines = [{ amount: 0.1 }, { amount: 0.2 }, { amount: 1000.35 }];
    expect(payoutTotal(lines, [{ amount: -0.3 }, { amount: 50.05 }])).toBe(1050.4);
    expect(payoutTotal([], [])).toBe(0);
  });
});

describe('tutor payouts — validation helpers', () => {
  it('session minutes from HH:MM; end must be after start', () => {
    expect(sessionMinutes('16:00', '17:30')).toBe(90);
    expect(sessionMinutes('09:05', '09:50')).toBe(45);
    expect(sessionMinutes('17:00', '16:00')).toBeNull();
    expect(sessionMinutes('17:00', '17:00')).toBeNull();
    expect(sessionMinutes('25:00', '26:00')).toBeNull();
    expect(sessionMinutes('9:00', '10:00')).toBeNull();
  });

  it('overlap check for the same tutor on the same day', () => {
    expect(timesOverlap('16:00', '17:00', '16:30', '18:00')).toBe(true);
    expect(timesOverlap('16:00', '17:00', '17:00', '18:00')).toBe(false); // back to back is fine
    expect(timesOverlap('16:00', '17:00', '15:00', '16:00')).toBe(false);
    expect(timesOverlap('16:00', '17:00', '15:00', '19:00')).toBe(true);
  });

  it('adjustments need a reason, a non-zero amount, and cannot push the total below zero', () => {
    expect(validateAdjustments([{ label: 'Bonus', amount: 500, reason: 'Exam week' }], 1000)).toBeNull();
    expect(validateAdjustments([{ label: 'Advance', amount: -1000, reason: 'Paid early' }], 1000)).toBeNull();
    expect(validateAdjustments([{ label: 'Advance', amount: -1000.01, reason: 'Paid early' }], 1000)).toMatch(/below zero/);
    expect(validateAdjustments([{ label: 'Bonus', amount: 0, reason: 'x' }], 1000)).toMatch(/not be 0/);
    expect(validateAdjustments([{ label: 'Bonus', amount: 10, reason: '  ' }], 1000)).toMatch(/reason/);
    expect(validateAdjustments([{ label: 'Bonus', amount: 0.004, reason: 'x' }], 1000)).toMatch(/not be 0/); // under half a paisa
  });
});
