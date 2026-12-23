import {
  buildOrderBy,
  buildSelect,
  buildWhere,
  finalizeRows,
  flattenRow,
  groupRows,
  toBuilderCsv,
  validateConfig,
  visibleColumns,
  type Viewer,
} from '../src/modules/reports/builder/builder.logic';
import { SOURCES } from '../src/modules/reports/builder/sources';
import { systemDefault } from '../src/modules/permissions/permissions.catalog';

// =============================================================================
// Report builder — pure logic: whitelist validation, permission per source
// and per column, Prisma query shapes (tenancy always present), group-by
// maths, row cap and CSV injection guard. No DB.
// =============================================================================

const ADMIN: Viewer = { role: 'ADMIN', governed: false };
const ACCOUNTANT: Viewer = { role: 'ACCOUNTANT', governed: true, rights: systemDefault('ACCOUNTANT') };
const status = (fn: () => unknown): number | null => {
  try {
    fn();
    return null;
  } catch (e) {
    return (e as { statusCode?: number }).statusCode ?? -1;
  }
};

describe('validateConfig — whitelist', () => {
  it('accepts a whitelisted config and resolves the columns', () => {
    const v = validateConfig({ source: 'students', columns: ['student_id', 'class'] }, ADMIN);
    expect(v.source).toBe('students');
    expect(v.columns).toEqual(['student_id', 'class']);
    expect(v.columnDefs.class.path).toBe('class.name');
  });

  it('rejects an unknown source and an unknown column with 422', () => {
    expect(status(() => validateConfig({ source: 'users_raw', columns: ['id'] }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'students', columns: ['passwordHash'] }, ADMIN))).toBe(422);
    // A raw Prisma field name or path is not a column key.
    expect(status(() => validateConfig({ source: 'students', columns: ['firstName'] }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'students', columns: ['user.passwordHash'] }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'students', columns: ['__proto__'] }, ADMIN))).toBe(422);
  });

  it('rejects unknown columns in filters, sort and group-by', () => {
    expect(status(() => validateConfig({ source: 'students', columns: ['student_id'], filters: [{ column: 'nope', op: 'eq', value: 'x' }] }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'students', columns: ['student_id'], sort: { column: 'nope', dir: 'asc' } }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'students', columns: ['student_id'], groupBy: { column: 'nope', agg: 'count' } }, ADMIN))).toBe(422);
  });

  it('rejects `contains` on a number column, and other wrong ops/values', () => {
    expect(status(() => validateConfig({ source: 'invoices', columns: ['invoice_no'], filters: [{ column: 'total', op: 'contains', value: '5' }] }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'invoices', columns: ['invoice_no'], filters: [{ column: 'status', op: 'eq', value: 'HACKED' }] }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'invoices', columns: ['invoice_no'], filters: [{ column: 'due_date', op: 'between', value: ['not-a-date', null] }] }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'invoices', columns: ['invoice_no'], filters: [{ column: 'total', op: 'between', value: [null, null] }] }, ADMIN))).toBe(422);
    // A required number column can never be empty in the database.
    expect(status(() => validateConfig({ source: 'invoices', columns: ['invoice_no'], filters: [{ column: 'total', op: 'empty' }] }, ADMIN))).toBe(422);
    // sum needs a number column
    expect(status(() => validateConfig({ source: 'invoices', columns: ['class'], groupBy: { column: 'class', agg: 'sum', aggColumn: 'invoice_no' } }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'invoices', columns: ['class'], groupBy: { column: 'class', agg: 'sum' } }, ADMIN))).toBe(422);
  });

  it('rejects a bad shape (no columns, too many) with 422', () => {
    expect(status(() => validateConfig({ source: 'students', columns: [] }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'students', columns: Array(31).fill('student_id') }, ADMIN))).toBe(422);
    expect(status(() => validateConfig({ source: 'students', columns: ['student_id', 'student_id'] }, ADMIN))).toBe(422);
  });
});

describe('validateConfig — permissions', () => {
  it('403 when the caller lacks the source view right (before any column check)', () => {
    const noStudents: Viewer = { role: 'ACCOUNTANT', governed: true, rights: { fees: ['view'] } };
    expect(status(() => validateConfig({ source: 'students', columns: ['student_id'] }, noStudents))).toBe(403);
    expect(status(() => validateConfig({ source: 'students', columns: ['not_a_column'] }, noStudents))).toBe(403);
    expect(status(() => validateConfig({ source: 'invoices', columns: ['invoice_no'] }, noStudents))).toBeNull();
  });

  it('students and guardians never get a source', () => {
    expect(status(() => validateConfig({ source: 'students', columns: ['student_id'] }, { role: 'STUDENT', governed: false }))).toBe(403);
    expect(status(() => validateConfig({ source: 'invoices', columns: ['invoice_no'] }, { role: 'GUARDIAN', governed: false }))).toBe(403);
  });

  it('hides a column the caller may not see (salary needs staff.approve)', () => {
    expect(Object.keys(visibleColumns('staff', ACCOUNTANT))).not.toContain('base_salary');
    expect(Object.keys(visibleColumns('staff', ADMIN))).toContain('base_salary');
    expect(status(() => validateConfig({ source: 'staff', columns: ['first_name', 'base_salary'] }, ACCOUNTANT))).toBe(422);
    expect(status(() => validateConfig({ source: 'staff', columns: ['first_name'], filters: [{ column: 'base_salary', op: 'between', value: [1, null] }] }, ACCOUNTANT))).toBe(422);
    expect(status(() => validateConfig({ source: 'staff', columns: ['first_name', 'base_salary'] }, ADMIN))).toBeNull();
  });

  it('custom property columns are whitelisted per school', () => {
    const custom = { 'cf.hostel': { label: 'Hostel', labelBn: 'হোস্টেল', type: 'text' as const, path: 'customFields', jsonKey: 'hostel', sortable: false } };
    const v = validateConfig({ source: 'students', columns: ['student_id', 'cf.hostel'], filters: [{ column: 'cf.hostel', op: 'eq', value: 'North' }] }, ADMIN, custom);
    expect(v.columns).toEqual(['student_id', 'cf.hostel']);
    expect(status(() => validateConfig({ source: 'students', columns: ['cf.other'] }, ADMIN, custom))).toBe(422);
    expect(status(() => validateConfig({ source: 'students', columns: ['student_id'], sort: { column: 'cf.hostel', dir: 'asc' } }, ADMIN, custom))).toBe(422);
    expect(status(() => validateConfig({ source: 'students', columns: ['student_id'], filters: [{ column: 'cf.hostel', op: 'empty' }] }, ADMIN, custom))).toBe(422);
  });
});

describe('Prisma query shapes', () => {
  it('always pins the school first, then the filters', () => {
    const v = validateConfig(
      {
        source: 'invoices',
        columns: ['invoice_no', 'class'],
        filters: [
          { column: 'class', op: 'contains', value: 'Seven' },
          { column: 'status', op: 'in', value: ['UNPAID', 'OVERDUE'] },
          { column: 'due_date', op: 'between', value: ['2026-01-01', '2026-01-31'] },
          { column: 'roll', op: 'empty' },
        ],
      },
      ADMIN,
    );
    const where = buildWhere(v, 'inst-1') as { AND: unknown[] };
    expect(where.AND[0]).toEqual({ institutionId: 'inst-1', deletedAt: null });
    expect(where.AND[1]).toEqual({ student: { class: { name: { contains: 'Seven', mode: 'insensitive' } } } });
    expect(where.AND[2]).toEqual({ status: { in: ['UNPAID', 'OVERDUE'] } });
    expect(where.AND[3]).toEqual({ dueDate: { gte: new Date('2026-01-01T00:00:00.000Z'), lt: new Date('2026-02-01T00:00:00.000Z') } });
    expect(where.AND[4]).toEqual({ OR: [{ student: { rollNumber: null } }, { student: { rollNumber: '' } }] });
  });

  it('payments are scoped through their invoice', () => {
    const v = validateConfig({ source: 'payments', columns: ['amount'] }, ADMIN);
    expect((buildWhere(v, 'inst-1') as { AND: unknown[] }).AND[0]).toEqual({ invoice: { institutionId: 'inst-1' } });
  });

  it('is empty on an optional relation also matches a missing relation; not_empty negates', () => {
    const v = validateConfig({ source: 'students', columns: ['student_id'], filters: [{ column: 'class', op: 'not_empty' }] }, ADMIN);
    const where = buildWhere(v, 'i') as { AND: unknown[] };
    expect(where.AND[1]).toEqual({ NOT: { OR: [{ class: { name: '' } }, { class: { is: null } }] } });
  });

  it('builds a nested select and order from whitelisted paths only', () => {
    const v = validateConfig({ source: 'payments', columns: ['amount', 'class', 'invoice_no'], sort: { column: 'class', dir: 'desc' } }, ADMIN);
    expect(buildSelect(v)).toEqual({
      id: true,
      amount: true,
      invoice: { select: { invoiceNo: true, student: { select: { class: { select: { name: true } } } } } },
    });
    expect(buildOrderBy(v)).toEqual([{ invoice: { student: { class: { name: 'desc' } } } }, { id: 'asc' }]);
  });

  it('flattens rows: decimals to numbers, dates to YYYY-MM-DD, JSON keys, lists joined', () => {
    const custom = { 'cf.tags': { label: 'Tags', labelBn: 'ট্যাগ', type: 'text' as const, path: 'customFields', jsonKey: 'tags', sortable: false } };
    const v = validateConfig({ source: 'students', columns: ['student_id', 'class', 'date_of_birth', 'cf.tags'] }, ADMIN, custom);
    const row = flattenRow(v, { studentId: 'S1', class: null, dateOfBirth: new Date('2015-03-04T00:00:00Z'), customFields: { tags: ['a', 'b'] } });
    expect(row).toEqual({ student_id: 'S1', class: null, date_of_birth: '2015-03-04', 'cf.tags': 'a, b' });
    const inv = validateConfig({ source: 'invoices', columns: ['total'] }, ADMIN);
    expect(flattenRow(inv, { totalAmount: { toString: () => '1250.50' } })).toEqual({ total: 1250.5 });
  });
});

describe('group-by maths and row cap', () => {
  const rows = [
    { class: 'Six', due: 100 },
    { class: 'Six', due: 250.5 },
    { class: 'Seven', due: 300 },
    { class: null, due: 50 },
    { class: 'Seven', due: null },
  ];

  it('count / sum / avg per group, biggest first, blanks grouped together', () => {
    expect(groupRows(rows, { column: 'class', agg: 'count' })).toEqual([
      { class: 'Six', value: 2 },
      { class: 'Seven', value: 2 },
      { class: null, value: 1 },
    ]);
    expect(groupRows(rows, { column: 'class', agg: 'sum', aggColumn: 'due' })).toEqual([
      { class: 'Six', value: 350.5 },
      { class: 'Seven', value: 300 },
      { class: null, value: 50 },
    ]);
    expect(groupRows(rows, { column: 'class', agg: 'avg', aggColumn: 'due' })).toEqual([
      { class: 'Seven', value: 300 },
      { class: 'Six', value: 175.25 },
      { class: null, value: 50 },
    ]);
  });

  it('caps rows and flags truncated', () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ n: i }));
    expect(finalizeRows(many, 5, 3)).toEqual({ rows: many.slice(0, 3), total: 5, truncated: true });
    expect(finalizeRows(many, 5, 5)).toEqual({ rows: many, total: 5, truncated: false });
  });
});

describe('CSV export', () => {
  it('prefixes formula-like text with an apostrophe and quotes delimiters', () => {
    const csv = toBuilderCsv(
      [
        { key: 'a', label: 'Name' },
        { key: 'b', label: 'Amount' },
      ],
      [
        { a: '=HYPERLINK("http://x")', b: -5 },
        { a: '+880 17', b: 10 },
        { a: '-cmd', b: null },
        { a: '@SUM(A1)', b: 1 },
        { a: 'Rahim, Karim', b: 2 },
      ],
    );
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('Name,Amount');
    expect(lines[1]).toBe('"\'=HYPERLINK(""http://x"")",-5');
    expect(lines[2]).toBe("'+880 17,10");
    expect(lines[3]).toBe("'-cmd,");
    expect(lines[4]).toBe("'@SUM(A1),1");
    expect(lines[5]).toBe('"Rahim, Karim",2');
  });
});

describe('sources whitelist', () => {
  it('has the seven sources, each with a permission and a tenancy scope', () => {
    expect(Object.keys(SOURCES)).toEqual(['students', 'staff', 'invoices', 'payments', 'attendance', 'exam_results', 'enquiries']);
    for (const s of Object.values(SOURCES)) {
      expect(s.permission).toBeTruthy();
      expect(JSON.stringify(s.scope('X'))).toContain('"institutionId":"X"');
    }
  });
});
