/**
 * Pure-logic tests for the principal "Today" screen (pages/today/today.logic.ts).
 *
 * Self-running — no test runner. Run:
 *
 *   npx esbuild src/pages/today/__tests__/today-logic.test.ts --bundle --platform=node \
 *     --outfile=<tmp>/today-tests.cjs && node <tmp>/today-tests.cjs
 *
 * Exits non-zero on the first failure.
 */
import assert from 'node:assert/strict';
import {
  THRESHOLDS, cashBookTotals, collectionPercent, countFrom, dayKeyIn, hourIn, levelFor, periodForHour, sumKnown, worstLevel,
} from '../today.logic';

let passed = 0;
function test(name: string, fn: () => void) {
  try { fn(); passed += 1; } catch (e) { console.error(`FAIL: ${name}`); console.error(e); process.exit(1); }
}

test('levelFor: zero/unknown is clear', () => {
  assert.equal(levelFor(0, THRESHOLDS.absent), 'clear');
  assert.equal(levelFor(null, THRESHOLDS.absent), 'clear');
  assert.equal(levelFor(undefined, THRESHOLDS.absent), 'clear');
  assert.equal(levelFor(NaN, THRESHOLDS.absent), 'clear');
});
test('levelFor: grades by threshold', () => {
  assert.equal(levelFor(1, THRESHOLDS.absent), 'info');
  assert.equal(levelFor(5, THRESHOLDS.absent), 'warning');
  assert.equal(levelFor(19, THRESHOLDS.absent), 'warning');
  assert.equal(levelFor(20, THRESHOLDS.absent), 'critical');
  assert.equal(levelFor(1, THRESHOLDS.staffAbsent), 'warning');
});
test('worstLevel picks the loudest', () => {
  assert.equal(worstLevel([]), 'clear');
  assert.equal(worstLevel(['clear', 'info']), 'info');
  assert.equal(worstLevel(['warning', 'critical', 'info']), 'critical');
});
test('periodForHour', () => {
  assert.equal(periodForHour(6), 'morning');
  assert.equal(periodForHour(12), 'afternoon');
  assert.equal(periodForHour(16), 'afternoon');
  assert.equal(periodForHour(17), 'evening');
  assert.equal(periodForHour(23), 'evening');
});
test('dayKeyIn / hourIn use the school time zone', () => {
  // 2026-11-29 20:30 UTC is already 30 Nov, 02:30 in Dhaka (UTC+6).
  const d = new Date('2026-11-29T20:30:00Z');
  assert.equal(dayKeyIn('Asia/Dhaka', d), '2026-11-30');
  assert.equal(dayKeyIn('UTC', d), '2026-11-29');
  assert.equal(hourIn('Asia/Dhaka', d), 2);
  assert.equal(hourIn('UTC', d), 20);
});
test('countFrom handles every list shape', () => {
  assert.equal(countFrom({ data: [1, 2, 3], meta: { total: 42 } }), 42);
  assert.equal(countFrom({ data: [1, 2], total: 9 }), 9);
  assert.equal(countFrom({ data: [1, 2] }), 2);
  assert.equal(countFrom([1]), 1);
  assert.equal(countFrom(null), null);
  assert.equal(countFrom({}), null);
});
test('cashBookTotals reads the first table', () => {
  assert.deepEqual(cashBookTotals({ tables: [{ rows: [{}, {}], totals: { date: 'Total', amount: 1500.5 } }] }), { amount: 1500.5, payments: 2 });
  assert.deepEqual(cashBookTotals({ tables: [{ rows: [], totals: null }] }), { amount: 0, payments: 0 });
  assert.deepEqual(cashBookTotals(null), { amount: 0, payments: 0 });
});
test('collectionPercent', () => {
  assert.equal(collectionPercent(50, 200), 25);
  assert.equal(collectionPercent(300, 200), 100);
  assert.equal(collectionPercent(0, 0), null);
});
test('sumKnown ignores unknowns', () => {
  assert.equal(sumKnown([1, null, 2, undefined]), 3);
  assert.equal(sumKnown([null, undefined]), null);
});

console.log(`today-logic: ${passed} tests passed`);
