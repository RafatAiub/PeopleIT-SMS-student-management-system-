/**
 * Pure-logic tests for the front-end price maths (lib/pricing.ts), the mirror
 * of backend priceList.logic.ts. Self-running, no test runner. Run:
 *
 *   npx esbuild src/lib/__tests__/pricing.test.ts --bundle --platform=node \
 *     --alias:@=./src --outfile=<tmp>/pricing-tests.cjs && node <tmp>/pricing-tests.cjs
 *
 * Exits non-zero on any failure.
 */
import { priceForStudents, slabRange, taka, whatsappDigits, type PriceSlab } from '../pricing';

const SLABS: PriceSlab[] = [
  { minStudents: 0, rate: 30, minimum: 0 },
  { minStudents: 100, rate: 20, minimum: 3000 },
  { minStudents: 300, rate: 15, minimum: 6000 },
  { minStudents: 500, rate: 10, minimum: 7500 },
];

let passed = 0;
const failures: string[] = [];
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else failures.push(`✗ ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}

// Same table as backend tests/pricing-logic.test.ts
for (const [n, want] of [[0, 0], [49, 1470], [99, 2970], [100, 3000], [150, 3000], [299, 5980], [300, 6000], [420, 6300], [499, 7485], [500, 7500], [800, 8000], [1000, 10000]] as const) {
  eq(`price for ${n}`, priceForStudents(SLABS, n).total, want);
}
eq('negative counts as 0', priceForStudents(SLABS, -5).total, 0);
eq('no table', priceForStudents([], 10).total, 0);
eq('range first', slabRange(SLABS, 0), { from: 0, to: 99 });
eq('range middle', slabRange(SLABS, 1), { from: 100, to: 299 });
eq('range last', slabRange(SLABS, 3), { from: 500, to: null });
eq('wa local', whatsappDigits('01711-000000'), '8801711000000');
eq('wa intl', whatsappDigits('+880 1711 000000'), '8801711000000');
eq('wa empty', whatsappDigits(''), null);
eq('taka', taka(10000), '৳10,000');

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`\n${failures.length} failed, ${passed} passed`);
  process.exit(1);
}
console.log(`✓ ${passed} pricing UI logic tests passed`);
