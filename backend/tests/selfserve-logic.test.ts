// Self-serve trial: pure date rules (trial end, first bill due date).
import { trialEndDate, firstBillDueDate, dhakaMidnight, TRIAL_DAYS, FIRST_BILL_GRACE_DAYS } from '../src/modules/platformBilling/platformBilling.logic';

const dhaka = (y: number, m: number, d: number, h = 0) => new Date(Date.UTC(y, m - 1, d, h - 6));

describe('trialEndDate', () => {
  it('is Dhaka midnight 30 days after today', () => {
    expect(TRIAL_DAYS).toBe(30);
    expect(trialEndDate(dhaka(2026, 12, 20, 10)).toISOString()).toBe(dhakaMidnight(2027, 1, 19).toISOString());
  });
  it('late at night still counts from the Dhaka day', () => {
    expect(trialEndDate(dhaka(2026, 12, 20, 23)).toISOString()).toBe(dhakaMidnight(2027, 1, 19).toISOString());
  });
});

describe('firstBillDueDate', () => {
  const start = dhakaMidnight(2027, 1, 19);
  it('first bill: 7 days after the trial ends', () => {
    expect(FIRST_BILL_GRACE_DAYS).toBe(7);
    expect(firstBillDueDate('2027-01', 10, start, dhaka(2027, 1, 19, 1)).toISOString()).toBe(dhakaMidnight(2027, 1, 26).toISOString());
  });
  it('later months: the normal due day', () => {
    expect(firstBillDueDate('2027-02', 10, start, dhaka(2027, 2, 1, 1)).toISOString()).toBe(dhakaMidnight(2027, 2, 10).toISOString());
  });
  it('no trial: the normal due day', () => {
    expect(firstBillDueDate('2027-01', 10, null, dhaka(2027, 1, 1, 1)).toISOString()).toBe(dhakaMidnight(2027, 1, 10).toISOString());
  });
  it('trial ending on the 2nd: the 10th is later than 9th, so the 10th', () => {
    const s = dhakaMidnight(2027, 3, 2);
    expect(firstBillDueDate('2027-03', 10, s, dhaka(2027, 3, 2, 1)).toISOString()).toBe(dhakaMidnight(2027, 3, 10).toISOString());
  });
});
