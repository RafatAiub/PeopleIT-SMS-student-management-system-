import {
  activeInRange,
  batchRunsInRange,
  invoiceSchedule,
  monthRange,
  seatsLeft,
  tutorPayFor,
  validateFeePlan,
} from '../src/modules/coaching/coaching.logic';

// Coaching mode — pure rules. No DB.
//   npx jest --runInBand tests/coaching-logic.test.ts

describe('coaching logic', () => {
  const plan = [
    { label: '1st', amount: 1000, dueDate: '2027-01-05' },
    { label: '2nd', amount: 1000, dueDate: '2027-02-05' },
    { label: '3rd', amount: 1000.5, dueDate: '2027-03-05' },
  ];

  it('validates instalment plans: sum must equal the fee to the paisa', () => {
    expect(validateFeePlan('ONE_TIME', 3000, null)).toBeNull();
    expect(validateFeePlan('INSTALMENTS', 3000.5, plan)).toBeNull();
    expect(validateFeePlan('INSTALMENTS', 3000, plan)).toMatch(/add up/);
    expect(validateFeePlan('INSTALMENTS', 1000, [plan[0]])).toMatch(/at least 2/);
    expect(validateFeePlan('INSTALMENTS', 1000, [{ ...plan[0], amount: 0 }, { ...plan[1] }])).toMatch(/more than 0/);
    expect(validateFeePlan('INSTALMENTS', 2000, [plan[1], plan[0]])).toMatch(/order/);
    expect(validateFeePlan('MONTHLY', 2000, null)).toMatch(/Unknown/);
    expect(validateFeePlan('ONE_TIME', -1, null)).toMatch(/negative/);
  });

  it('one-time fee: one invoice due on the enrolment day', () => {
    const s = invoiceSchedule({ feeType: 'ONE_TIME', feeAmount: 4500, instalments: null, course: 'Physics', name: 'HSC-A' }, '2027-01-10');
    expect(s).toEqual([{ seq: 1, label: 'Physics (HSC-A) — course fee', amount: 4500, dueDate: '2027-01-10' }]);
  });

  it('instalments: one invoice each; past due dates move to the enrolment day', () => {
    const s = invoiceSchedule({ feeType: 'INSTALMENTS', feeAmount: 3000.5, instalments: plan, course: 'Math', name: 'B1' }, '2027-01-20');
    expect(s.map((x) => [x.seq, x.amount, x.dueDate])).toEqual([
      [1, 1000, '2027-01-20'],
      [2, 1000, '2027-02-05'],
      [3, 1000.5, '2027-03-05'],
    ]);
    expect(s.reduce((n, x) => n + x.amount, 0)).toBeCloseTo(3000.5, 2);
  });

  it('zero fee produces no invoices', () => {
    expect(invoiceSchedule({ feeType: 'ONE_TIME', feeAmount: 0, instalments: null, course: 'X', name: 'Y' }, '2027-01-01')).toEqual([]);
  });

  it('seats left', () => {
    expect(seatsLeft(null, 50)).toBeNull();
    expect(seatsLeft(10, 3)).toBe(7);
    expect(seatsLeft(2, 5)).toBe(0);
  });

  it('month range and activity windows', () => {
    const { start, end } = monthRange('2027-02');
    expect(start.toISOString()).toBe('2027-02-01T00:00:00.000Z');
    expect(end.toISOString()).toBe('2027-02-28T23:59:59.999Z');
    expect(activeInRange({ enrolledAt: new Date('2027-01-10'), droppedAt: null, status: 'ACTIVE' }, start, end)).toBe(true);
    expect(activeInRange({ enrolledAt: new Date('2027-03-01'), droppedAt: null, status: 'ACTIVE' }, start, end)).toBe(false);
    expect(activeInRange({ enrolledAt: new Date('2027-01-10'), droppedAt: new Date('2027-01-31'), status: 'DROPPED' }, start, end)).toBe(false);
    expect(activeInRange({ enrolledAt: new Date('2027-01-10'), droppedAt: new Date('2027-02-10'), status: 'DROPPED' }, start, end)).toBe(true);
    expect(batchRunsInRange({ startDate: null, endDate: null }, start, end)).toBe(true);
    expect(batchRunsInRange({ startDate: new Date('2027-03-01'), endDate: null }, start, end)).toBe(false);
    expect(batchRunsInRange({ startDate: null, endDate: new Date('2027-01-31') }, start, end)).toBe(false);
  });

  it('tutor pay per batch', () => {
    expect(tutorPayFor('FIXED', 5000, 0)).toBe(5000);
    expect(tutorPayFor('PER_STUDENT', 150.5, 4)).toBe(602);
    expect(tutorPayFor('NONE', 999, 9)).toBe(0);
  });
});
