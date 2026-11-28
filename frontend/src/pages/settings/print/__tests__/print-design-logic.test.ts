/**
 * Pure-logic tests for the P3 print designer (pages/settings/print/printDesign.logic.ts).
 *
 * Self-running — no test runner. Type-checked with the app (`npx tsc --noEmit -p .`). Run:
 *
 *   npx esbuild src/pages/settings/print/__tests__/print-design-logic.test.ts --bundle --platform=node \
 *     --outfile=<tmp>/print-tests.cjs && node <tmp>/print-tests.cjs
 *
 * Exits non-zero on the first failure.
 */
import {
  bulkPrintBody,
  contrastOnWhite,
  exportQuery,
  FIELD_OPTIONS,
  normaliseSettings,
  setIn,
  settingsChanged,
  signatureImageError,
  type TemplateSettings,
} from '../printDesign.logic';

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

const base: TemplateSettings = {
  version: 1,
  language: 'bilingual',
  banglaDigits: false,
  paper: 'A5',
  fontSize: 10,
  accentColor: '#1e3a8a',
  title: '',
  header: { showLogo: true, showName: true, showNameBn: true, showAddress: true, showPhone: true, showEmail: false, showEiin: true, customLines: [] },
  fields: {
    studentPhoto: false, studentId: true, roll: true, classSection: true, guardianName: false, month: true, dueDate: true, items: true,
    discounts: true, previousDues: false, paymentMethod: true, collector: true, amountInWords: true, paymentHistory: false, notes: true,
  },
  signatures: [{ label: 'Received by', image: null }],
  footerNote: '',
  watermark: 'AUTO',
  copyLabels: { office: 'Office copy', student: 'Student copy' },
};

test('setIn is immutable and handles nested arrays', () => {
  const next = setIn(base, ['header', 'showLogo'], false);
  eq(next.header.showLogo, false);
  eq(base.header.showLogo, true);
  if (next.fields !== base.fields) throw new Error('untouched branches should be shared');
  const sig = setIn(base, ['signatures', 0, 'label'], 'Accountant');
  eq(sig.signatures[0].label, 'Accountant');
  eq(base.signatures[0].label, 'Received by');
  const added = setIn(base, ['header', 'customLines', 0], 'Estd. 1985');
  eq(added.header.customLines, ['Estd. 1985']);
});

test('settingsChanged ignores key order, sees real changes', () => {
  const reordered = JSON.parse(JSON.stringify({ ...base, paper: base.paper, version: base.version })) as TemplateSettings;
  eq(settingsChanged(base, reordered), false);
  eq(settingsChanged(base, setIn(base, ['fields', 'roll'], false)), true);
});

test('normaliseSettings: Bangla digits only with Bangla, font size clamped, limits', () => {
  eq(normaliseSettings({ ...base, banglaDigits: true }).banglaDigits, false);
  eq(normaliseSettings({ ...base, language: 'bn', banglaDigits: true }).banglaDigits, true);
  eq(normaliseSettings({ ...base, fontSize: 30 }).fontSize, 14);
  eq(normaliseSettings({ ...base, fontSize: 3 }).fontSize, 7);
  eq(normaliseSettings({ ...base, fontSize: 9.3 }).fontSize, 9.5);
  eq(normaliseSettings({ ...base, signatures: [1, 2, 3, 4].map(() => ({ label: 'x' })) }).signatures.length, 3);
  eq(normaliseSettings({ ...base, header: { ...base.header, customLines: ['a', 'b', 'c', 'd', 'e'] } }).header.customLines.length, 4);
});

test('exportQuery drops empty filters', () => {
  eq(exportQuery('csv', { status: 'UNPAID', search: '  ', period: '2026-10' }), 'format=csv&status=UNPAID&period=2026-10');
  eq(exportQuery('xlsx', {}), 'format=xlsx');
});

test('bulkPrintBody: selected ids win over filters, capped at 500', () => {
  eq(bulkPrintBody(['a', 'b'], { status: 'UNPAID' }, 2), { invoiceIds: ['a', 'b'], perPage: 2 });
  eq(bulkPrintBody([], { status: 'UNPAID', search: '' }, 1), { perPage: 1, status: 'UNPAID' });
  const many = Array.from({ length: 600 }, (_, i) => String(i));
  eq((bulkPrintBody(many, {}, 1).invoiceIds as string[]).length, 500);
});

test('signature images: PNG/JPEG only, size limit', () => {
  eq(signatureImageError('data:image/png;base64,AAAA'), null);
  eq(signatureImageError('data:image/jpeg;base64,AAAA'), null);
  eq(signatureImageError('data:image/svg+xml;base64,AAAA'), 'Use a PNG or JPEG image');
  eq(signatureImageError(`data:image/png;base64,${'A'.repeat(300_000)}`), 'Image is too large (max 200 KB)');
});

test('contrast and field list', () => {
  if (contrastOnWhite('#1e3a8a') < 4.5) throw new Error('navy should pass');
  if (contrastOnWhite('#f57722') >= 4.5) throw new Error('brand orange is below AA on white');
  eq(contrastOnWhite('nope'), 1);
  eq(FIELD_OPTIONS.filter((f) => f.only === 'RECEIPT').map((f) => f.key), ['collector']);
});

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`\n${failures.length} failed, ${passed} passed`);
  process.exit(1);
}
console.log(`print-design-logic: ${passed} passed`);
