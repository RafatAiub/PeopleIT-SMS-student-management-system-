// =============================================================================
// T8 ledger — pure logic (no database): routing to accounts, balances with
// opening balances, transfers, statement/cash book, income vs expense with
// contra rows, lock rule, time-zone days.
// =============================================================================
import {
  assignAccounts, balancesAt, cashBook, incomeVsExpense, isLocked, localDay, monthsBetween, normaliseMethod, resolveAccountId,
  statement, toPaisa, type AccountLite, type SourceRow,
} from '../src/modules/ledger/ledger.logic';

const acc = (id: string, methods: string[], openingBalance = 0, openingDate: string | null = null): AccountLite => ({ id, name: id, methods, openingBalance, openingDate });

let n = 0;
const row = (p: Partial<SourceRow> & Pick<SourceRow, 'date' | 'amount' | 'direction' | 'type'>): SourceRow => ({
  source: 'MANUAL',
  sourceId: `r${++n}`,
  at: `${p.date}T06:00:00.000Z`,
  method: null,
  categoryKey: 'sys:fees',
  party: null,
  reference: null,
  description: null,
  branchId: null,
  ...p,
});

describe('T8 ledger logic', () => {
  const accounts = [acc('cash', ['CASH'], 100_000, '2026-03-01'), acc('bank', ['BANK', 'BANK_TRANSFER']), acc('bkash', ['BKASH'])];

  test('toPaisa / normaliseMethod', () => {
    expect(toPaisa('1234.56')).toBe(123456);
    expect(toPaisa(0.1 + 0.2)).toBe(30);
    expect(toPaisa(BigInt(500))).toBe(500);
    expect(normaliseMethod('bKash personal')).toBe('BKASH_PERSONAL');
    expect(normaliseMethod('  ')).toBeNull();
  });

  test('routes rows by method; unknown and missing methods go to the default account', () => {
    const map = new Map([['CASH', 'cash'], ['BANK', 'bank'], ['BKASH', 'bkash']]);
    const r = (method: string | null, accountId?: string) => resolveAccountId(row({ date: '2026-03-02', amount: 1, direction: 'IN', type: 'INCOME', method, accountId }), map, 'cash');
    expect(r('bank')).toBe('bank');
    expect(r('BKASH_MERCHANT')).toBe('bkash'); // suffix stripped
    expect(r('SSLCOMMERZ')).toBe('cash'); // not routed → default
    expect(r(null)).toBe('cash');
    expect(r('CASH', 'bank')).toBe('bank'); // explicit account wins
  });

  test('balances honour opening date and opening balance; transfers move money between accounts', () => {
    const rows = assignAccounts(
      [
        row({ date: '2026-02-20', amount: 9_999, direction: 'IN', type: 'INCOME', method: 'CASH' }), // before cash opening date → ignored for cash
        row({ date: '2026-03-02', amount: 50_000, direction: 'IN', type: 'INCOME', method: 'CASH' }),
        row({ date: '2026-03-03', amount: 20_000, direction: 'OUT', type: 'EXPENSE', method: 'CASH' }),
        row({ source: 'TRANSFER', sourceId: 't1', date: '2026-03-04', amount: 30_000, direction: 'OUT', type: 'TRANSFER', accountId: 'cash' }),
        row({ source: 'TRANSFER', sourceId: 't1', date: '2026-03-04', amount: 30_000, direction: 'IN', type: 'TRANSFER', accountId: 'bank' }),
      ],
      accounts,
      'cash',
    );
    const at = balancesAt(rows, accounts, { asOf: '2026-03-31' });
    expect(at.get('cash')).toBe(100_000 + 50_000 - 20_000 - 30_000);
    expect(at.get('bank')).toBe(30_000);
    // Before the opening date the opening balance is not there yet.
    expect(balancesAt(rows, accounts, { before: '2026-03-01' }).get('cash')).toBe(0);
    expect(balancesAt(rows, accounts, { before: '2026-03-03' }).get('cash')).toBe(150_000);
    // Transfer rows get distinct ids.
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  });

  test('statement and cash book: opening line inside the range, running balance, daily closing', () => {
    const rows = assignAccounts(
      [
        row({ date: '2026-03-02', amount: 50_000, direction: 'IN', type: 'INCOME', method: 'CASH' }),
        row({ date: '2026-03-02', amount: 5_000, direction: 'OUT', type: 'EXPENSE', method: 'CASH' }),
        row({ date: '2026-03-05', amount: 10_000, direction: 'OUT', type: 'EXPENSE', method: 'CASH' }),
      ],
      accounts,
      'cash',
    );
    const cash = [accounts[0]];
    const st = statement(rows, cash, '2026-02-15', '2026-03-31');
    expect(st.opening).toBe(0);
    expect(st.lines[0]).toMatchObject({ source: 'OPENING', in: 100_000, balance: 100_000 });
    expect(st.lines.map((l) => l.balance)).toEqual([100_000, 150_000, 145_000, 135_000]);
    expect(st.closing).toBe(135_000);

    const cb = cashBook(rows, cash, '2026-03-03', '2026-03-31');
    expect(cb.opening).toBe(145_000);
    expect(cb.days).toHaveLength(1);
    expect(cb.days[0]).toMatchObject({ date: '2026-03-05', opening: 145_000, receipts: 0, payments: 10_000, closing: 135_000 });
    expect(cb.closing).toBe(135_000);
  });

  test('income vs expense: contra rows reduce income, transfers are ignored, months bucketed', () => {
    const rows = assignAccounts(
      [
        row({ source: 'FEE_PAYMENT', date: '2026-01-10', amount: 100_000, direction: 'IN', type: 'INCOME', categoryKey: 'sys:fees' }),
        row({ source: 'FEE_REVERSAL', date: '2026-02-01', amount: 30_000, direction: 'OUT', type: 'INCOME', categoryKey: 'sys:fees' }),
        row({ source: 'PAYROLL', date: '2026-02-03', amount: 40_000, direction: 'OUT', type: 'EXPENSE', categoryKey: 'sys:salaries' }),
        row({ source: 'MANUAL', date: '2026-02-04', amount: 5_000, direction: 'OUT', type: 'EXPENSE', categoryKey: 'cat1', categoryName: 'Rent', categoryNameBn: 'ভাড়া' }),
        row({ source: 'TRANSFER', date: '2026-02-05', amount: 99_000, direction: 'OUT', type: 'TRANSFER', categoryKey: 'sys:transfer', accountId: 'cash' }),
      ],
      accounts,
      'cash',
    );
    const r = incomeVsExpense(rows, '2026-01-01', '2026-02-28');
    expect(r.months).toEqual(['2026-01', '2026-02']);
    expect(r.income).toHaveLength(1);
    expect(r.income[0]).toMatchObject({ key: 'sys:fees', total: 70_000, months: { '2026-01': 100_000, '2026-02': -30_000 } });
    expect(r.expense.map((c) => [c.key, c.total])).toEqual([['sys:salaries', 40_000], ['cat1', 5_000]]);
    expect(r.expense[1].nameBn).toBe('ভাড়া');
    expect(r.monthTotals).toEqual([
      { month: '2026-01', income: 100_000, expense: 0, net: 100_000 },
      { month: '2026-02', income: -30_000, expense: 45_000, net: -75_000 },
    ]);
    expect(r.net).toBe(25_000);
  });

  test('lock rule, local day, months', () => {
    expect(isLocked('2026-03-10', '2026-04-01', false)).toBe(true);
    expect(isLocked('2026-03-10', '2026-04-01', true)).toBe(false);
    expect(isLocked('2026-04-01', '2026-04-01', false)).toBe(false);
    expect(isLocked('2026-03-10', null, false)).toBe(false);
    expect(localDay(new Date('2026-03-31T19:00:00Z'), 'Asia/Dhaka')).toBe('2026-04-01');
    expect(localDay(new Date('2026-03-31T17:00:00Z'), 'Asia/Dhaka')).toBe('2026-03-31');
    expect(monthsBetween('2025-11-15', '2026-02-01')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
});
