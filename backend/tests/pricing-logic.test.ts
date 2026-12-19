// Pure-logic tests for the PeopleNIT price list (slab pricing). No database.

import { DEFAULT_SLABS, priceForStudents, slabFor, validateSlabs } from '../src/modules/platformBilling/priceList.logic';
import { computeInvoiceAmounts, type PricingProfile } from '../src/modules/platformBilling/platformBilling.logic';
import { computeEffectiveSubscriptionState } from '../src/modules/billing/subscriptionLifecycle';

describe('priceForStudents (owner price list 2026-12-19)', () => {
  const cases: Array<[number, number]> = [
    [0, 0],
    [49, 1470],
    [99, 2970],
    [100, 3000],
    [150, 3000],
    [299, 5980],
    [300, 6000],
    [400, 6000],
    [499, 7485],
    [500, 7500],
    [750, 7500],
    [1000, 10000],
    [5000, 50000],
  ];
  it.each(cases)('%i students cost ৳%i a month', (n, total) => {
    expect(priceForStudents(DEFAULT_SLABS, n).total).toBe(total);
  });

  it('a bill never goes down when a school gains a student', () => {
    let prev = priceForStudents(DEFAULT_SLABS, 0).total;
    for (let n = 1; n <= 2000; n++) {
      const cur = priceForStudents(DEFAULT_SLABS, n).total;
      expect(cur).toBeGreaterThanOrEqual(prev);
      prev = cur;
    }
  });

  it('picks the slab by student count', () => {
    expect(slabFor(DEFAULT_SLABS, 99).rate).toBe(30);
    expect(slabFor(DEFAULT_SLABS, 100).rate).toBe(20);
    expect(slabFor(DEFAULT_SLABS, 300).rate).toBe(15);
    expect(slabFor(DEFAULT_SLABS, 1200).rate).toBe(10);
  });
});

describe('validateSlabs', () => {
  it.each([
    ['empty', []],
    ['first slab not 0', [{ minStudents: 50, rate: 30, minimum: 0 }]],
    ['duplicate start', [{ minStudents: 0, rate: 30, minimum: 0 }, { minStudents: 0, rate: 20, minimum: 0 }]],
    ['negative rate', [{ minStudents: 0, rate: -1, minimum: 0 }]],
    ['negative minimum', [{ minStudents: 0, rate: 1, minimum: -5 }]],
    ['not a number', [{ minStudents: 0, rate: 'x', minimum: 0 }]],
    ['not an array', { minStudents: 0 }],
  ])('rejects %s', (_label, input) => {
    expect(() => validateSlabs(input)).toThrow();
  });

  it('rejects an unsorted table', () => {
    expect(() =>
      validateSlabs([
        { minStudents: 0, rate: 30, minimum: 0 },
        { minStudents: 300, rate: 15, minimum: 0 },
        { minStudents: 100, rate: 20, minimum: 0 },
      ]),
    ).toThrow();
  });

  it('returns a clean copy of a valid table', () => {
    const out = validateSlabs(DEFAULT_SLABS);
    expect(out).toEqual(DEFAULT_SLABS);
    expect(out).not.toBe(DEFAULT_SLABS);
  });
});

describe('computeInvoiceAmounts with SLAB pricing', () => {
  const profile: PricingProfile = {
    pricingModel: 'SLAB',
    minimumCharge: 0,
    billingStartMonth: '2027-01',
    firstMonthMode: 'FULL',
    freeMonths: 0,
  };

  it('120 students → ৳3,000 (minimum of the 100–299 plan)', () => {
    const r = computeInvoiceAmounts(profile, '2027-02', 120, DEFAULT_SLABS);
    expect(r.totalPaisa).toBe(300000);
    expect(r.ratePaisa).toBe(2000);
    const min = r.lines.find((l) => l.code === 'MINIMUM');
    expect(min?.amount).toBe(600);
  });

  it('first month free → ৳0', () => {
    const r = computeInvoiceAmounts({ ...profile, freeMonths: 1 }, '2027-01', 120, DEFAULT_SLABS);
    expect(r.totalPaisa).toBe(0);
    expect(r.free).toBe(true);
  });

  it('throws when a SLAB profile has no price list', () => {
    expect(() => computeInvoiceAmounts(profile, '2027-02', 120)).toThrow();
  });
});

describe('free / standard plan subscriptions have no renewal date', () => {
  it('an ACTIVE subscription without a period end shows no "renews in 0 days" banner', () => {
    const r = computeEffectiveSubscriptionState(
      { status: 'ACTIVE', trialEndsAt: null, currentPeriodEnd: null, graceEndsAt: null },
      new Date('2027-01-15T06:00:00Z'),
    );
    expect(r.effectiveStatus).toBe('ACTIVE');
    expect(r.bannerLevel).toBe('none');
  });
});
