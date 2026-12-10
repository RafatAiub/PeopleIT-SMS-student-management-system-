// T17 property engine — pure logic (no DB).
jest.mock('../src/config/prisma', () => ({ prisma: {} }));

import {
  PROPERTY_TYPES,
  adaptStoredValue,
  appliesToBranch,
  canEditProperty,
  canViewProperty,
  checkAutoIdFormat,
  checkFormula,
  coerceValue,
  computeFormulas,
  evaluateFormula,
  formatAutoId,
  keyFromLabel,
  normalizeOptions,
  normalizePhone,
  optionsOf,
  parseFormula,
  presentValues,
  safeTypeTargets,
  typeChangeCheck,
  validatePropertyValues,
  type PropertyDef,
} from '../src/modules/custom-fields/properties.logic';
import { ENTITY_KEYS, listAdapters } from '../src/modules/custom-fields/properties.entities';

const def = (type: string, extra: Partial<PropertyDef> = {}): PropertyDef => ({ key: 'f', label: 'Field', type, required: false, ...extra });
const ok = (type: string, raw: unknown, extra: Partial<PropertyDef> = {}) => {
  const r = coerceValue(def(type, extra), raw);
  if (r.error) throw new Error(`${type}(${JSON.stringify(raw)}): ${r.error}`);
  return r.value;
};
const bad = (type: string, raw: unknown, extra: Partial<PropertyDef> = {}) => coerceValue(def(type, extra), raw).error;
const opts = { config: { options: [{ value: 'a', label: 'Apple', labelBn: 'আপেল' }, { value: 'b', label: 'Banana' }] } };
const ID = 'ckxyz1234567890abc';

describe('coercion per type', () => {
  it('lists 20 types', () => expect(PROPERTY_TYPES).toHaveLength(20));

  it('blank is null for every writable type', () => {
    for (const t of PROPERTY_TYPES.filter((x) => x !== 'autoId' && x !== 'formula')) {
      expect(coerceValue(def(t, opts), '').value).toBeNull();
      expect(coerceValue(def(t, opts), null).value).toBeNull();
    }
  });

  it('text / textarea', () => {
    expect(ok('text', '  hello\nworld ')).toBe('hello world');
    expect(ok('text', 42)).toBe('42');
    expect(ok('textarea', 'a\nb')).toBe('a\nb');
    expect(bad('text', 'x'.repeat(1001))).toMatch(/at most 1000/);
    expect(bad('text', 'ab', { validation: { minLength: 3 } })).toMatch(/at least 3/);
    expect(bad('text', 'abc', { validation: { pattern: '[0-9]+' } })).toMatch(/format/);
    expect(ok('text', '123', { validation: { pattern: '[0-9]+' } })).toBe('123');
    expect(bad('text', { a: 1 })).toMatch(/text/);
  });

  it('number / currency / percent', () => {
    expect(ok('number', '1,250.5')).toBe(1250.5);
    expect(bad('number', 'abc')).toMatch(/number/);
    expect(bad('number', 5, { validation: { min: 10 } })).toMatch(/at least 10/);
    expect(bad('number', 50, { validation: { max: 10 } })).toMatch(/at most 10/);
    expect(ok('number', 1.23456, { validation: { decimals: 2 } })).toBe(1.23);
    expect(ok('currency', '99.999')).toBe(100);
    expect(ok('currency', 10.456)).toBe(10.46);
    expect(ok('percent', '45')).toBe(45);
    expect(bad('percent', 101)).toMatch(/0 and 100/);
    expect(bad('percent', -1)).toMatch(/0 and 100/);
  });

  it('phone (Bangladesh-friendly, international allowed)', () => {
    expect(ok('phone', '01712-345678')).toBe('01712345678');
    expect(ok('phone', '+880 1712 345678')).toBe('01712345678');
    expect(ok('phone', '8801712345678')).toBe('01712345678');
    expect(ok('phone', '+44 20 7946 0958')).toBe('+442079460958');
    expect(bad('phone', '0171234')).toMatch(/11-digit/);
    expect(bad('phone', 'call me')).toMatch(/digits/);
    expect(normalizePhone('123').error).toBeTruthy();
  });

  it('email / url', () => {
    expect(ok('email', ' A@B.com ')).toBe('a@b.com');
    expect(bad('email', 'nope')).toMatch(/valid email/);
    expect(ok('url', 'example.com/x')).toBe('https://example.com/x');
    expect(bad('url', 'javascript:alert(1)')).toMatch(/http/);
    expect(bad('url', 'localhost')).toMatch(/valid web address/);
  });

  it('date / datetime', () => {
    expect(ok('date', '2026-02-28T10:00:00Z')).toBe('2026-02-28');
    expect(bad('date', '2026-02-30')).toMatch(/valid date/);
    expect(bad('date', '2026-01-01', { validation: { min: '2026-06-01' } })).toMatch(/on or after/);
    expect(ok('datetime', '2026-01-02T03:04:05+06:00')).toBe('2026-01-01T21:04:05.000Z');
    expect(bad('datetime', 'tomorrow')).toMatch(/valid date and time/);
  });

  it('select / radio / multiselect and options', () => {
    expect(ok('select', 'a', opts)).toBe('a');
    expect(ok('radio', 'Banana', opts)).toBe('b'); // label maps to value
    expect(bad('select', 'z', opts)).toMatch(/one of/);
    expect(ok('multiselect', ['a', 'b', 'a'], opts)).toEqual(['a', 'b']);
    expect(ok('multiselect', 'a,b', opts)).toEqual(['a', 'b']);
    expect(bad('multiselect', ['z'], opts)).toMatch(/not one of/);
    expect(bad('multiselect', ['a', 'b'], { ...opts, validation: { max: 1 } })).toMatch(/at most 1/);
    // Legacy string[] options still work.
    expect(ok('select', 'Red', { options: ['Red', 'Blue'] })).toBe('Red');
    expect(optionsOf({ options: ['Red'] })).toEqual([{ value: 'Red', label: 'Red', labelBn: null }]);
  });

  it('normalizes option lists', () => {
    expect(normalizeOptions([{ label: ' Yes ', labelBn: 'হ্যাঁ' }, 'No']).options).toEqual([
      { value: 'Yes', label: 'Yes', labelBn: 'হ্যাঁ' },
      { value: 'No', label: 'No', labelBn: null },
    ]);
    expect(normalizeOptions([{ label: 'A' }, { label: 'A' }]).error).toMatch(/twice/);
    expect(normalizeOptions([{ label: '' }]).options).toEqual([]);
  });

  it('boolean', () => {
    expect(ok('boolean', true)).toBe(true);
    expect(ok('boolean', 'no')).toBe(false);
    expect(ok('boolean', 'হ্যাঁ')).toBe(true);
    expect(bad('boolean', 'maybe')).toMatch(/yes or no/);
  });

  it('file / image / user / record shapes', () => {
    expect(ok('file', ID)).toEqual([ID]);
    expect(ok('file', [ID, ID])).toEqual([ID]);
    expect(bad('file', ['../etc/passwd'])).toMatch(/invalid file/);
    expect(bad('file', [ID, `${ID}1`, `${ID}2`], { config: { maxFiles: 2 } })).toMatch(/at most 2/);
    expect(ok('image', [ID])).toBe(ID);
    expect(bad('image', [ID, `${ID}1`])).toMatch(/one image/);
    expect(ok('user', ID)).toEqual({ id: ID, label: '' });
    expect(ok('record', { id: ID, label: 'x' })).toEqual({ id: ID, label: '' });
    expect(bad('record', 'x')).toMatch(/record/);
  });

  it('autoId and formula are read-only', () => {
    expect(bad('autoId', 'X-1')).toMatch(/automatically/);
    expect(bad('formula', 3)).toMatch(/automatically/);
  });
});

describe('validatePropertyValues', () => {
  const defs: PropertyDef[] = [
    { key: 'name', label: 'Name', type: 'text', required: true },
    { key: 'age', label: 'Age', type: 'number', required: false, defaultValue: 7 },
    { key: 'secret', label: 'Secret', type: 'text', required: false, visibility: 'ADMIN_ONLY' },
    { key: 'old', label: 'Old', type: 'text', required: true, archivedAt: new Date() },
    { key: 'code', label: 'Code', type: 'autoId', required: false },
  ];

  it('merges over stored values, keeps unknown/archived keys, drops unknown submitted keys', () => {
    const r = validatePropertyValues(defs, { name: 'Ana', bogus: 1, old: 'x' }, { existing: { old: 'kept', gone: 5 } });
    expect(r.issues).toEqual([]);
    expect(r.values).toEqual({ old: 'kept', gone: 5, name: 'Ana' });
    expect(r.changes).toEqual([{ key: 'name', oldValue: null, newValue: 'Ana' }]);
  });

  it('applies defaults on create and enforces required', () => {
    const r = validatePropertyValues(defs, {}, { isCreate: true, enforceRequired: true });
    expect(r.values.age).toBe(7);
    expect(r.issues).toEqual([{ field: 'customFields.name', message: 'Name is required' }]);
  });

  it('partial mode only checks required on sent keys', () => {
    expect(validatePropertyValues(defs, { age: 3 }, { enforceRequired: true, requireOnlySent: true }).issues).toEqual([]);
    expect(validatePropertyValues(defs, { name: '' }, { enforceRequired: true, requireOnlySent: true }).issues).toHaveLength(1);
  });

  it('refuses changes to properties the caller cannot edit, allows resubmitting the same value', () => {
    const canEdit = (d: PropertyDef) => canEditProperty(d, 'TEACHER');
    expect(validatePropertyValues(defs, { secret: 'new' }, { existing: { secret: 'old' }, canEdit }).issues[0].message).toMatch(/can't change Secret/);
    const same = validatePropertyValues(defs, { secret: 'old', name: 'A' }, { existing: { secret: 'old' }, canEdit });
    expect(same.issues).toEqual([]);
    expect(same.values.secret).toBe('old');
  });

  it('removes a cleared value and records it as a change', () => {
    const r = validatePropertyValues(defs, { age: '' }, { existing: { age: 4 } });
    expect(r.values).toEqual({});
    expect(r.changes).toEqual([{ key: 'age', oldValue: 4, newValue: null }]);
  });

  it('keeps an association label when the same id is resubmitted', () => {
    const d: PropertyDef[] = [{ key: 'mentor', label: 'Mentor', type: 'user', required: false }];
    const r = validatePropertyValues(d, { mentor: ID }, { existing: { mentor: { id: ID, label: 'Rahim' } } });
    expect(r.values.mentor).toEqual({ id: ID, label: 'Rahim' });
    expect(r.changes).toEqual([]);
  });

  it('skips properties that do not apply to the branch', () => {
    const d: PropertyDef[] = [{ key: 'bus', label: 'Bus', type: 'text', required: true, branchIds: ['b1'] }];
    const applies = (x: PropertyDef) => appliesToBranch(x, 'b2', null);
    expect(validatePropertyValues(d, { bus: 'x' }, { enforceRequired: true, applies }).values).toEqual({});
  });
});

describe('view / edit rules', () => {
  it('ALL_STAFF, ROLES, ADMIN_ONLY', () => {
    expect(canViewProperty({ visibility: 'ALL_STAFF' }, 'TEACHER')).toBe(true);
    expect(canViewProperty({ visibility: 'ALL_STAFF' }, 'STUDENT')).toBe(false);
    expect(canViewProperty({ visibility: 'ALL_STAFF', viewRoles: ['STUDENT'] }, 'STUDENT')).toBe(true);
    expect(canViewProperty({ visibility: 'ROLES', viewRoles: ['ACCOUNTANT'] }, 'TEACHER')).toBe(false);
    expect(canViewProperty({ visibility: 'ROLES', viewRoles: ['ACCOUNTANT'] }, 'ACCOUNTANT')).toBe(true);
    expect(canViewProperty({ visibility: 'ADMIN_ONLY' }, 'MANAGEMENT')).toBe(false);
    expect(canViewProperty({ visibility: 'ADMIN_ONLY' }, 'ADMIN')).toBe(true);
  });
  it('edit roles, students never edit, read-only types never edit', () => {
    expect(canEditProperty({ type: 'text', editRoles: ['ACCOUNTANT'] }, 'TEACHER')).toBe(false);
    expect(canEditProperty({ type: 'text', editRoles: ['ACCOUNTANT'] }, 'ACCOUNTANT')).toBe(true);
    expect(canEditProperty({ type: 'text', viewRoles: ['STUDENT'] }, 'STUDENT')).toBe(false);
    expect(canEditProperty({ type: 'autoId' }, 'ADMIN')).toBe(false);
  });
  it('branch limits', () => {
    expect(appliesToBranch({ branchIds: null }, 'x', null)).toBe(true);
    expect(appliesToBranch({ branchIds: ['a'] }, 'a', null)).toBe(true);
    expect(appliesToBranch({ branchIds: ['a'] }, 'b', null)).toBe(false);
    expect(appliesToBranch({ branchIds: ['a'] }, null, ['b'])).toBe(false);
    expect(appliesToBranch({ branchIds: ['a'] }, null, null)).toBe(true);
  });
});

describe('safe type changes', () => {
  it('allows anything while unused', () => {
    expect(typeChangeCheck('boolean', 'file', 0).ok).toBe(true);
  });
  it('allows safe changes with values', () => {
    for (const [from, to] of [['text', 'textarea'], ['number', 'currency'], ['number', 'percent'], ['select', 'radio'], ['radio', 'multiselect'], ['date', 'datetime'], ['image', 'file']]) {
      expect(typeChangeCheck(from, to, 3).ok).toBe(true);
    }
  });
  it('refuses unsafe changes with a clear message', () => {
    const r = typeChangeCheck('text', 'number', 2);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/2 record\(s\).*Create a new property/);
    expect(typeChangeCheck('multiselect', 'select', 1).ok).toBe(false);
    expect(typeChangeCheck('number', 'autoId', 1).ok).toBe(false);
    expect(typeChangeCheck('text', 'nonsense', 0).ok).toBe(false);
    expect(safeTypeTargets('number')).toContain('currency');
  });
  it('adapts stored values to the new type on read', () => {
    expect(adaptStoredValue('text', 5)).toBe('5');
    expect(adaptStoredValue('multiselect', 'a')).toEqual(['a']);
    expect(adaptStoredValue('datetime', '2026-01-01')).toBe('2026-01-01T00:00:00.000Z');
    expect(adaptStoredValue('file', ID)).toEqual([ID]);
  });
});

describe('auto ID', () => {
  const at = new Date(Date.UTC(2026, 4, 9));
  it('formats', () => {
    expect(formatAutoId('STU-{YYYY}-{0000}', 7, at)).toBe('STU-2026-0007');
    expect(formatAutoId('{YY}{MM}{DD}/{000}', 12, at)).toBe('260509/012');
    expect(formatAutoId('{00}', 123, at)).toBe('123');
    expect(formatAutoId('bad format', 5, at)).toBe('0005'); // falls back to the default
  });
  it('checks formats', () => {
    expect(checkAutoIdFormat('STU-{YYYY}-{0000}')).toBeNull();
    expect(checkAutoIdFormat('STU')).toMatch(/number part/);
    expect(checkAutoIdFormat('{0}{00}')).toMatch(/exactly one/);
    expect(checkAutoIdFormat('A B {000}')).toMatch(/only use/);
  });
});

describe('formula parser (no eval)', () => {
  it('evaluates arithmetic with precedence, brackets and unary minus', () => {
    expect(evaluateFormula(parseFormula('1 + 2 * 3'), {})).toBe(7);
    expect(evaluateFormula(parseFormula('(1 + 2) * 3'), {})).toBe(9);
    expect(evaluateFormula(parseFormula('-a + 10 / 4'), { a: 1 })).toBe(1.5);
    expect(evaluateFormula(parseFormula('a / b'), { a: 1, b: 0 })).toBeNull();
    expect(evaluateFormula(parseFormula('a + 1'), {})).toBeNull();
    expect(evaluateFormula(parseFormula('a + 1'), { a: '5' })).toBeNull(); // only numbers count
  });
  it('rejects anything that is not arithmetic', () => {
    for (const src of ['alert(1)', 'a; b', 'a.constructor', 'process.exit()', 'a ** 2', '`x`', "'s'", 'a[0]', '1 +', '(1', '1)', 'A + 1', '', 'x'.repeat(501), 'a = 1', '{}']) {
      expect(() => evaluateFormula(parseFormula(src), {})).toThrow();
    }
    expect(() => parseFormula('('.repeat(60) + '1' + ')'.repeat(60))).toThrow(/deeply/);
  });
  it('checks references against numeric properties', () => {
    expect(checkFormula('fee - discount', ['fee', 'discount'])).toBeNull();
    expect(checkFormula('fee - name', ['fee'])).toMatch(/name/);
    expect(checkFormula('fee +', ['fee'])).toMatch(/ends too early/);
  });
  it('computes formulas and presents values', () => {
    const defs: PropertyDef[] = [
      { key: 'fee', label: 'Fee', type: 'currency', required: false },
      { key: 'disc', label: 'Discount', type: 'percent', required: false },
      { key: 'net', label: 'Net', type: 'formula', required: false, config: { expression: 'fee - fee * disc / 100' } },
      { key: 'hidden', label: 'Hidden', type: 'text', required: false, visibility: 'ADMIN_ONLY' },
    ];
    expect(computeFormulas(defs, { fee: 1000, disc: 12.5 })).toEqual({ net: 875 });
    const shown = presentValues(defs, { fee: 1000, disc: 10, hidden: 'x', removed: 1 }, (d) => canViewProperty(d, 'TEACHER'));
    expect(shown).toEqual({ fee: 1000, disc: 10, net: 900 });
  });
});

describe('keys and objects', () => {
  it('derives keys from labels', () => {
    expect(keyFromLabel('Birth Reg. No')).toBe('birth_reg_no');
    expect(keyFromLabel('2nd phone')).toBe('field_2nd_phone');
    expect(keyFromLabel('জন্ম')).toBe('field');
  });
  it('object registry: unique keys, every adapter scoped', () => {
    expect(new Set(ENTITY_KEYS).size).toBe(ENTITY_KEYS.length);
    for (const a of listAdapters()) {
      expect(a.institutionColumn).toMatch(/"(institutionId|id)"$/);
      expect(JSON.stringify(a.where('inst1', 'id1'))).toContain('inst1');
    }
    expect(ENTITY_KEYS).toEqual(expect.arrayContaining(['STUDENT', 'GUARDIAN', 'ENQUIRY', 'TEACHER', 'STAFF', 'INVOICE', 'COURSE']));
  });
});
