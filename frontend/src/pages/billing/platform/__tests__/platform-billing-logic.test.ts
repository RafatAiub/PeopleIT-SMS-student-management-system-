/**
 * Pure-logic tests for the P1 platform billing UI (pages/billing/platform/platformBilling.logic.ts).
 *
 * Self-running — no test runner. Type-checked with the app (`npx tsc --noEmit -p .`). Run:
 *
 *   npx esbuild src/pages/billing/platform/__tests__/platform-billing-logic.test.ts --bundle --platform=node \
 *     --alias:@=./src --outfile=<tmp>/p1-tests.cjs && node <tmp>/p1-tests.cjs
 *
 * Exits non-zero on the first failure.
 */
import type { PlatformStatus } from '@/api/platformBilling.api';
import {
  bannerKind,
  computationText,
  currentPeriod,
  dayKey,
  isDismissedToday,
  isDismissible,
  lineTotals,
  periodLabel,
  previewMonthly,
  shouldShowDisabledScreen,
  sumTaka,
  trialDaysLeft,
  usesPlatformBillingPage,
} from '../platformBilling.logic';

let passed = 0;
const failures: string[] = [];
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
  } catch (e) {
    failures.push(`✗ ${name}\n    ${(e as Error).message}`);
  }
}
function eq(a: unknown, b: unknown) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

const base: PlatformStatus = {
  hasProfile: true,
  accessLevel: 'ACTIVE',
  reason: null,
  source: 'NONE',
  isAdmin: true,
  summary: { unpaidCount: 1, totalDue: 3000, overdueCount: 0, maxDaysOverdue: null, current: null },
};

test('banner: none without a profile, due/overdue for admins, restricted for everyone', () => {
  eq(bannerKind({ ...base, hasProfile: false }), 'none');
  eq(bannerKind(base), 'due');
  eq(bannerKind({ ...base, summary: { ...base.summary!, overdueCount: 1 } }), 'overdue');
  eq(bannerKind({ ...base, isAdmin: false, summary: null }), 'none');
  eq(bannerKind({ ...base, isAdmin: false, summary: null, accessLevel: 'RESTRICTED', reason: 'PLATFORM_BILLING' }), 'restricted');
  eq(bannerKind({ ...base, accessLevel: 'DISABLED' }), 'none');
  eq(bannerKind({ ...base, summary: { ...base.summary!, unpaidCount: 0 } }), 'none');
});

test('only the soft banner is dismissible, per day', () => {
  eq(isDismissible('due'), true);
  eq(isDismissible('overdue'), false);
  const d = new Date(2026, 10, 3, 10);
  eq(dayKey(d), '2026-11-03');
  eq(isDismissedToday('2026-11-03', d), true);
  eq(isDismissedToday('2026-11-02', d), false);
});

test('disabled screen applies to every school role except on billing paths', () => {
  eq(shouldShowDisabledScreen('DISABLED', 'TEACHER', '/students'), true);
  eq(shouldShowDisabledScreen('DISABLED', 'ADMIN', '/billing'), false);
  eq(shouldShowDisabledScreen('DISABLED', 'ADMIN', '/billing/demo-checkout'), false);
  eq(shouldShowDisabledScreen('DISABLED', 'GUARDIAN', '/account-disabled'), false);
  eq(shouldShowDisabledScreen('DISABLED', 'SUPER_ADMIN', '/students'), false);
  eq(shouldShowDisabledScreen('RESTRICTED', 'ADMIN', '/students'), false);
});

test('money helpers are paisa-safe', () => {
  eq(sumTaka([0.1, 0.2]), 0.3);
  eq(lineTotals([{ quantity: 120, unitPrice: 30 }, { quantity: 1, unitPrice: -100.5 }]), { subtotal: 3600, discount: 100.5, total: 3499.5 });
  eq(previewMonthly({ pricingModel: 'PER_STUDENT', flatAmount: null, perStudentRate: 30, minimumCharge: 500, discountType: null, discountValue: null }, 10), 500);
  eq(previewMonthly({ pricingModel: 'FLAT', flatAmount: 3000, perStudentRate: null, minimumCharge: 0, discountType: 'PERCENT', discountValue: 10 }, 0), 2700);
  // Pricing 2026-12-19: SLAB reads the price list (150 → ৳3,000 minimum; 420 → ৳6,300; 10% off → ৳5,670).
  const SLABS = [{ minStudents: 0, rate: 30, minimum: 0 }, { minStudents: 100, rate: 20, minimum: 3000 }, { minStudents: 300, rate: 15, minimum: 6000 }, { minStudents: 500, rate: 10, minimum: 7500 }];
  const slab = { pricingModel: 'SLAB', flatAmount: null, perStudentRate: null, minimumCharge: 0, discountType: null, discountValue: null };
  eq(previewMonthly(slab, 150, SLABS), 3000);
  eq(previewMonthly(slab, 420, SLABS), 6300);
  eq(previewMonthly({ ...slab, discountType: 'PERCENT', discountValue: 10 }, 420, SLABS), 5670);
  eq(previewMonthly(slab, 0, SLABS), 0);
});

test('labels', () => {
  eq(periodLabel('2026-11'), 'November 2026');
  eq(currentPeriod(new Date('2026-10-31T19:00:00Z')), '2026-11');
  eq(computationText({ pricingModel: 'PER_STUDENT', studentCount: 120, rate: 30, total: 3600 }, (n) => `৳${n}`), '120 × ৳30');
});

test('trial days left (Dhaka calendar)', () => {
  const at = (iso: string) => new Date(iso);
  eq(trialDaysLeft('2027-01-19', at('2026-12-20T04:00:00Z')), 30); // 20 Dec, 10:00 Dhaka
  eq(trialDaysLeft('2027-01-19', at('2026-12-20T19:00:00Z')), 29); // 21 Dec, 01:00 Dhaka
  eq(trialDaysLeft('2027-01-19', at('2027-01-18T10:00:00Z')), 1);
  eq(trialDaysLeft('2027-01-19', at('2027-01-19T10:00:00Z')), 0);
  eq(trialDaysLeft(null, at('2027-01-19T10:00:00Z')), null);
});

test('which billing page a school sees', () => {
  const plan = (slug: string | null) => ({ slug, trialUsed: false, trialEndsAt: null, unpaidInvoiceId: null, unpaidAmount: null, firstBillEstimate: null });
  eq(usesPlatformBillingPage({ ...base, hasProfile: true }), true);
  eq(usesPlatformBillingPage({ ...base, hasProfile: false, plan: plan('free') }), true); // new self-serve school
  eq(usesPlatformBillingPage({ ...base, hasProfile: false, plan: plan('legacy') }), false); // old subscription school
  eq(usesPlatformBillingPage({ ...base, hasProfile: false }), false);
  eq(usesPlatformBillingPage(undefined), false);
});

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`\n${failures.length} failed, ${passed} passed`);
  process.exit(1);
}
console.log(`✓ ${passed} platform billing UI logic tests passed`);
