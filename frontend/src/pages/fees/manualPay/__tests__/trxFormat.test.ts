/**
 * Pure-logic tests for the TrxID format check (pages/fees/manualPay/trxFormat.ts).
 * Same table and cases as backend/tests/trx-receipt.test.ts.
 *
 * Self-running, no test runner. Type-checked with the app (`npx tsc --noEmit -p .`). Run:
 *
 *   npx esbuild src/pages/fees/manualPay/__tests__/trxFormat.test.ts --bundle --platform=node \
 *     --outfile=<tmp>/trx-format-tests.cjs && node <tmp>/trx-format-tests.cjs
 *
 * Exits non-zero on the first failure.
 */
import { checkTrxId, receiptFileProblem, RECEIPT_MAX_BYTES } from '../trxFormat';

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
  const x = JSON.stringify(a);
  const y = JSON.stringify(b);
  if (x !== y) throw new Error(`expected ${y}, got ${x}`);
}

test('bKash: strips spaces/dashes and upper-cases', () => {
  const r = checkTrxId('BKASH', '9jk7 a1b2-c3');
  eq(r.normalized, '9JK7A1B2C3');
  eq(r.ok, true);
});

test('bKash: too short is flagged with a hint', () => {
  const r = checkTrxId('BKASH', '12345');
  eq(r.ok, false);
  eq(r.expected.length > 0, true);
});

test('bKash: no digit is flagged', () => {
  eq(checkTrxId('BKASH', 'ABCDEFGHIJ').ok, false);
});

test('Nagad: 8 letters/digits', () => {
  eq(checkTrxId('NAGAD', '71A2B3C4').ok, true);
  eq(checkTrxId('NAGAD', '71A2B3C45').ok, false);
});

test('Rocket: 10 digits', () => {
  eq(checkTrxId('ROCKET', '1234567890').ok, true);
  eq(checkTrxId('ROCKET', '12345ABCDE').ok, false);
});

test('receipt file: images and PDF up to 5 MB', () => {
  eq(receiptFileProblem({ name: 'a.png', type: 'image/png', size: 1000 }), null);
  eq(receiptFileProblem({ name: 'a.PDF', type: 'application/pdf', size: 1000 }), null);
  eq(receiptFileProblem({ name: 'a.jpg', type: '', size: 1000 }), null);
  eq(receiptFileProblem({ name: 'a.docx', type: 'application/msword', size: 1000 }), 'type');
  eq(receiptFileProblem({ name: 'a.pdf', type: 'application/pdf', size: RECEIPT_MAX_BYTES + 1 }), 'size');
  // Big photos are compressed in the browser first; the server still caps at 5 MB.
  eq(receiptFileProblem({ name: 'a.png', type: 'image/png', size: RECEIPT_MAX_BYTES * 3 }), null);
});

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`\n${failures.length} failed, ${passed} passed`);
  (globalThis as { process?: { exit(code: number): void } }).process?.exit(1);
} else {
  console.log(`trx-format: ${passed} tests passed`);
}
