/**
 * Pure-logic tests for P2b Settings → Fees (pages/fees/studentFees/feeSettings.logic.ts).
 *
 * Self-running — no test runner. Type-checked with the app (`npx tsc --noEmit -p .`). Run:
 *
 *   npx esbuild src/pages/fees/studentFees/__tests__/feeSettings-logic.test.ts --bundle --platform=node \
 *     --outfile=<tmp>/p2b-fees-tests.cjs && node <tmp>/p2b-fees-tests.cjs
 *
 * Exits non-zero on the first failure.
 */
import {
  DEFAULT_GUARDIAN_TEMPLATES,
  apiErrorCode,
  discountCap,
  renderGuardianTemplate,
  sampleVars,
  takaText,
  unknownGuardianPlaceholders,
} from '../feeSettings.logic';
import { countSmsSegments } from '../../../communication/campaigns/smsSegments';

let passed = 0;
const failures: string[] = [];
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
  } catch (e) {
    failures.push(`${name}: ${(e as Error).message}`);
  }
}
function eq(a: unknown, b: unknown) {
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(`expected ${sb}, got ${sa}`);
}

test('discount cap: none / fixed / percent floored', () => {
  eq(discountCap('NONE', 50, 1000), null);
  eq(discountCap('FIXED', 200, 1000), 200);
  eq(discountCap('PERCENT', 10, 333.33), 33.33);
  eq(discountCap('PERCENT', 10, 1000), 100);
});

test('template rendering keeps unknown placeholders', () => {
  eq(renderGuardianTemplate('{student} owes {amount} {x}', { student: 'Ayesha', amount: '1,300' }), 'Ayesha owes 1,300 {x}');
  eq(unknownGuardianPlaceholders('{student} {receiptNo}', 'INVOICE'), ['{receiptNo}']);
  eq(unknownGuardianPlaceholders('{student} {receiptNo} {due}', 'PAYMENT'), []);
});

test('defaults render fully; EN is one GSM SMS, BN is Unicode', () => {
  const en = renderGuardianTemplate(DEFAULT_GUARDIAN_TEMPLATES.INVOICE.EN, sampleVars('EN', 'Green Valley School'));
  eq(/\{\w+\}/.test(en), false);
  eq(countSmsSegments(en).segments, 1);
  const bn = renderGuardianTemplate(DEFAULT_GUARDIAN_TEMPLATES.PAYMENT.BN, sampleVars('BN', 'Green Valley School'));
  eq(/\{\w+\}/.test(bn), false);
  eq(countSmsSegments(bn).encoding, 'UNICODE');
});

test('taka text', () => {
  eq(takaText(1300), '1,300');
  eq(takaText(99.5), '99.50');
});

test('api error code from a 422 body', () => {
  eq(apiErrorCode({ response: { data: { errors: { code: 'DISCOUNT_APPROVAL_REQUIRED' } } } }), 'DISCOUNT_APPROVAL_REQUIRED');
  eq(apiErrorCode(new Error('x')), null);
});

if (failures.length) {
  console.error(`FAIL ${failures.length}:\n${failures.join('\n')}`);
  process.exit(1);
}
console.log(`PASS ${passed} P2b fee-settings logic tests`);
