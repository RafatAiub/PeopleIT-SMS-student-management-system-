/**
 * Pure-logic tests for lib/properties.ts (T17 property engine). Self-running:
 *
 *   npx esbuild src/lib/__tests__/properties-logic.test.ts --bundle --platform=node \
 *     --outfile=<tmp>/props-tests.cjs && node <tmp>/props-tests.cjs
 */
import assert from 'node:assert/strict';
import {
  allowedTypeChanges,
  checkFormula,
  formatPropertyValue,
  formProperties,
  initialValues,
  parseFormula,
  previewAutoId,
  previewFormula,
  propertyCell,
  propertyColumns,
  propertyExport,
  toPayload,
  validateForm,
  type PropertyDefinition,
  type PropertyGroup,
  type PropertyType,
} from '../properties';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
  } catch (e) {
    console.error(`FAIL: ${name}`);
    console.error(e);
    process.exit(1);
  }
}

let n = 0;
function def(key: string, type: PropertyType, extra: Partial<PropertyDefinition> = {}): PropertyDefinition {
  n += 1;
  return {
    id: `d${n}`,
    entity: 'STUDENT',
    key,
    label: key.toUpperCase(),
    labelBn: null,
    type,
    options: [],
    required: false,
    sortOrder: n * 10,
    groupId: null,
    description: null,
    placeholder: null,
    helpText: null,
    defaultValue: null,
    isUnique: false,
    isSystem: false,
    archivedAt: null,
    visibility: 'ALL_STAFF',
    viewRoles: null,
    editRoles: null,
    branchIds: null,
    showOnCreate: true,
    showOnEdit: true,
    showInTable: false,
    validation: null,
    config: null,
    usage: 0,
    canView: true,
    canEdit: true,
    createdAt: '',
    updatedAt: '',
    ...extra,
  };
}

const OPTS = [
  { value: 'a', label: 'Apple', labelBn: 'আপেল' },
  { value: 'b', label: 'Banana', labelBn: null },
];

// ── formatting ──────────────────────────────────────────────────────────────

test('formats every type as plain text', () => {
  assert.equal(formatPropertyValue(def('t', 'text'), 'Hi'), 'Hi');
  assert.equal(formatPropertyValue(def('t', 'textarea'), 'a\nb'), 'a\nb');
  assert.equal(formatPropertyValue(def('n', 'number'), 5), '5');
  assert.equal(formatPropertyValue(def('n', 'number'), 5, { formatNumber: (x) => `#${x}` }), '#5');
  assert.equal(formatPropertyValue(def('c', 'currency'), 12.5), '12.50');
  assert.equal(formatPropertyValue(def('c', 'currency'), 12.5, { formatMoney: (x) => `৳${x}` }), '৳12.5');
  assert.equal(formatPropertyValue(def('p', 'percent'), 40), '40%');
  assert.equal(formatPropertyValue(def('ph', 'phone'), '01712345678'), '01712345678');
  assert.equal(formatPropertyValue(def('e', 'email'), 'a@b.co'), 'a@b.co');
  assert.equal(formatPropertyValue(def('u', 'url'), 'https://x.org/'), 'https://x.org/');
  assert.equal(formatPropertyValue(def('d', 'date'), '2026-01-02'), '2026-01-02');
  assert.equal(formatPropertyValue(def('d', 'date'), '2026-01-02', { formatDate: () => '02/01/2026' }), '02/01/2026');
  assert.equal(formatPropertyValue(def('dt', 'datetime'), '2026-01-02T03:04:00.000Z'), '2026-01-02 03:04');
  assert.equal(formatPropertyValue(def('s', 'select', { options: OPTS }), 'a'), 'Apple');
  assert.equal(formatPropertyValue(def('s', 'select', { options: OPTS }), 'a', { lang: 'bn' }), 'আপেল');
  assert.equal(formatPropertyValue(def('s', 'select', { options: OPTS }), 'b', { lang: 'bn' }), 'Banana');
  assert.equal(formatPropertyValue(def('r', 'radio', { options: OPTS }), 'zzz'), 'zzz');
  assert.equal(formatPropertyValue(def('m', 'multiselect', { options: OPTS }), ['a', 'b']), 'Apple, Banana');
  assert.equal(formatPropertyValue(def('b', 'boolean'), true), 'Yes');
  assert.equal(formatPropertyValue(def('b', 'boolean'), false, { no: 'না' }), 'না');
  assert.equal(formatPropertyValue(def('f', 'file'), ['x', 'y']), '2 files');
  assert.equal(formatPropertyValue(def('f', 'file'), ['x']), '1 file');
  assert.equal(formatPropertyValue(def('i', 'image'), 'x'), '1 image');
  assert.equal(formatPropertyValue(def('us', 'user'), { id: 'u1', label: 'Rahim' }), 'Rahim');
  assert.equal(formatPropertyValue(def('rec', 'record'), { id: 'r1', label: '' }), 'r1');
  assert.equal(formatPropertyValue(def('a', 'autoId'), 'STU-0001'), 'STU-0001');
  assert.equal(formatPropertyValue(def('fo', 'formula'), 3.5), '3.5');
  assert.equal(formatPropertyValue(def('fo', 'formula'), null), '');
  assert.equal(formatPropertyValue(def('t', 'text'), null), '');
  assert.equal(formatPropertyValue(def('t', 'text'), ''), '');
});

// ── columns / export ────────────────────────────────────────────────────────

test('columns: only active, viewable, showInTable properties in property order', () => {
  const defs = [
    def('late', 'text', { showInTable: true, sortOrder: 50 }),
    def('early', 'number', { showInTable: true, sortOrder: 5, labelBn: 'আগে' }),
    def('hidden', 'text', { showInTable: false }),
    def('gone', 'text', { showInTable: true, archivedAt: '2026-01-01' }),
    def('secret', 'text', { showInTable: true, canView: false }),
  ];
  const cols = propertyColumns(defs);
  assert.deepEqual(cols.map((c) => c.id), ['cf:early', 'cf:late']);
  assert.equal(cols[0].header, 'EARLY');
  assert.equal(propertyColumns(defs, 'bn')[0].header, 'আগে');
  assert.deepEqual(propertyColumns(undefined), []);
});

test('cells and CSV export read row.customFields', () => {
  const cols = propertyColumns([
    def('fee', 'currency', { showInTable: true }),
    def('hobby', 'multiselect', { showInTable: true, options: OPTS }),
  ]);
  const row = { customFields: { fee: 100, hobby: ['b'] } };
  assert.equal(propertyCell(cols[0], row), '100.00');
  assert.equal(propertyCell(cols[1], row), 'Banana');
  assert.equal(propertyCell(cols[0], { customFields: null }), '');
  assert.equal(propertyCell(cols[0], { customFields: ['x'] }), '');
  assert.equal(propertyCell(cols[0], null), '');
  const exp = propertyExport(cols);
  assert.deepEqual(exp.headers, ['FEE', 'HOBBY']);
  assert.deepEqual(exp.row(row), ['100.00', 'Banana']);
  assert.deepEqual(exp.row({}), ['', '']);
});

// ── formula ─────────────────────────────────────────────────────────────────

test('formula parser: arithmetic, precedence, brackets, unary minus', () => {
  assert.equal(previewFormula('1 + 2 * 3', {}), 7);
  assert.equal(previewFormula('(1 + 2) * 3', {}), 9);
  assert.equal(previewFormula('-a + 10', { a: 4 }), 6);
  assert.equal(previewFormula('total / count', { total: 10, count: 4 }), 2.5);
  assert.equal(previewFormula('a / 3', { a: 1 }, 3), 0.333);
  assert.equal(previewFormula('a / b', { a: 1, b: 0 }), null); // division by zero
  assert.equal(previewFormula('a + b', { a: 1 }), null); // missing value
  assert.equal(previewFormula('a + b', { a: 1, b: '2' }), null); // not a number
  assert.equal(previewFormula(undefined, {}), null);
});

test('formula parser rejects anything that is not arithmetic', () => {
  for (const bad of ['alert(1)', 'a;b', 'constructor', 'a.b', 'a = 1', '"x"', 'a ** 2', '1 +', '(1 + 2', '1 2', 'process.exit()', 'A + 1', '[1]', '`x`', '']) {
    let threw = false;
    try {
      const tree = parseFormula(bad);
      // "constructor" parses as a key reference; it must never resolve to anything.
      if (bad === 'constructor') {
        assert.equal(previewFormula(bad, {}), null);
        threw = true;
      } else void tree;
    } catch {
      threw = true;
    }
    assert.ok(threw, `should reject: ${bad}`);
  }
  assert.equal(checkFormula('a + b', ['a', 'b']), null);
  assert.match(checkFormula('a + c', ['a']) ?? '', /c/);
  assert.match(checkFormula('alert(1)', ['a']) ?? '', /./);
});

test('auto ID preview', () => {
  const at = new Date(2026, 4, 9);
  assert.equal(previewAutoId('STU-{YYYY}-{0000}', 7, at), 'STU-2026-0007');
  assert.equal(previewAutoId('{YY}{MM}{DD}-{00}', 3, at), '260509-03');
  assert.equal(previewAutoId(undefined, 12, at), '0012');
});

// ── forms ───────────────────────────────────────────────────────────────────

test('formProperties: group order, property order, ungrouped last, mode filters', () => {
  const groups: PropertyGroup[] = [
    { id: 'g2', entity: 'STUDENT', name: 'Second', nameBn: null, sortOrder: 20, isSystem: false },
    { id: 'g1', entity: 'STUDENT', name: 'First', nameBn: null, sortOrder: 10, isSystem: false },
    { id: 'g3', entity: 'STUDENT', name: 'Empty', nameBn: null, sortOrder: 30, isSystem: false },
  ];
  const defs = [
    def('x', 'text', { groupId: 'g2', sortOrder: 2 }),
    def('y', 'text', { groupId: 'g1', sortOrder: 9 }),
    def('z', 'text', { groupId: 'g1', sortOrder: 1 }),
    def('free', 'text', { groupId: null }),
    def('orphan', 'text', { groupId: 'deleted-group' }),
    def('editOnly', 'text', { showOnCreate: false }),
    def('calc', 'formula'),
    def('arch', 'text', { archivedAt: '2026-01-01' }),
    def('nope', 'text', { canView: false }),
  ];
  const create = formProperties(defs, groups, 'create');
  assert.deepEqual(create.map((s) => s.group?.id ?? null), ['g1', 'g2', null]);
  assert.deepEqual(create[0].properties.map((d) => d.key), ['z', 'y']);
  assert.deepEqual(create[2].properties.map((d) => d.key), ['free', 'orphan']);
  const edit = formProperties(defs, groups, 'edit');
  assert.deepEqual(edit[2].properties.map((d) => d.key), ['free', 'orphan', 'editOnly', 'calc']);
});

test('validateForm and toPayload', () => {
  const defs = [
    def('name', 'text', { required: true }),
    def('age', 'number'),
    def('pct', 'percent'),
    def('mail', 'email'),
    def('locked', 'text', { canEdit: false, required: true }),
    def('auto', 'autoId'),
    def('hide', 'text', { showOnEdit: false, required: true }),
  ];
  const errs = validateForm(defs, { name: ' ', age: 'abc', pct: 120, mail: 'bad' }, 'edit');
  assert.deepEqual(Object.keys(errs).sort(), ['age', 'mail', 'name', 'pct']);
  assert.deepEqual(validateForm(defs, { name: 'A', age: '5', pct: 50, mail: 'a@b.co' }, 'edit'), {});

  const payload = toPayload(defs, { name: 'A', age: '1,200', pct: '', mail: 'a@b.co', locked: 'x', auto: 'X-1', hide: 'h', other: 1 }, 'edit');
  assert.deepEqual(payload, { name: 'A', age: 1200, pct: null, mail: 'a@b.co' });
  // create: blanks are left out instead of sent as null
  assert.deepEqual(toPayload(defs, { name: 'A', pct: '' }, 'create'), { name: 'A' });
});

test('initialValues fills defaults only for new records', () => {
  const defs = [def('a', 'text', { defaultValue: 'x' }), def('b', 'boolean', { defaultValue: false }), def('c', 'text')];
  assert.deepEqual(initialValues(defs), { a: 'x', b: false });
  assert.deepEqual(initialValues(defs, { c: 'kept' }), { c: 'kept' });
});

test('allowed type changes: anything while unused, safe list once used', () => {
  assert.equal(allowedTypeChanges('text', 0).length, 20);
  assert.deepEqual(allowedTypeChanges('text', 3), ['text', 'textarea']);
  assert.ok(allowedTypeChanges('number', 1).includes('currency'));
  assert.ok(allowedTypeChanges('select', 1).includes('radio'));
  assert.ok(!allowedTypeChanges('multiselect', 1).includes('select'));
  assert.deepEqual(allowedTypeChanges('formula', 2), ['formula']);
});

console.log(`properties-logic: ${passed} tests passed`);
