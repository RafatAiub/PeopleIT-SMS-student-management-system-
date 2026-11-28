// =============================================================================
// T8 General ledger — pure logic (no database). Money is integer paisa.
//
// Every money row (fee payment, donation, payroll payout, manual expense…) is
// normalised to a LedgerRow: a calendar day in the school's time zone, an
// account, a direction (IN / OUT), a type (INCOME / EXPENSE / TRANSFER) and a
// category key. Reports (balances, cash book, day book, account statement,
// income vs expense) are folds over those rows.
//
// Sign rules:
//  - INCOME + IN   = income (fee payment, donation, other income)
//  - INCOME + OUT  = contra-income (fee reversal, overpayment refund, donation
//                    refund) — reduces income, not an expense
//  - EXPENSE + OUT = expense; TRANSFER = OUT of one account + IN to another
//                    (never counted as income or expense)
// =============================================================================

export type Direction = 'IN' | 'OUT';
export type RowType = 'INCOME' | 'EXPENSE' | 'TRANSFER';
export type LedgerSource =
  | 'FEE_PAYMENT'
  | 'FEE_REVERSAL'
  | 'FEE_REFUND'
  | 'DONATION'
  | 'DONATION_REFUND'
  | 'DONATION_PAYOUT'
  | 'PAYROLL'
  | 'SMS_PURCHASE'
  | 'PURCHASE'
  | 'MANUAL'
  | 'TRANSFER';

/** A source row before an account is chosen. */
export interface SourceRow {
  source: LedgerSource;
  sourceId: string;
  /** Calendar day YYYY-MM-DD in the school's time zone. */
  date: string;
  /** For ordering within a day (ISO). */
  at: string;
  /** Payment method of the source row (null = none recorded). */
  method: string | null;
  /** Explicit account (manual entries). Wins over method routing. */
  accountId?: string | null;
  amount: number; // paisa, > 0
  direction: Direction;
  type: RowType;
  categoryKey: string;
  categoryName?: string | null;
  categoryNameBn?: string | null;
  party: string | null;
  reference: string | null;
  description: string | null;
  branchId: string | null;
  /** Manual LedgerEntry id (editable rows only). */
  entryId?: string | null;
}

export interface LedgerRow extends SourceRow {
  id: string;
  accountId: string;
}

export interface AccountLite {
  id: string;
  name: string;
  nameBn?: string | null;
  methods: string[];
  openingBalance: number; // paisa
  openingDate: string | null; // YYYY-MM-DD
  isActive?: boolean;
}

// ── System categories (rows from other modules) ───────────────────────────

export const SYSTEM_CATEGORIES: Record<string, { type: 'INCOME' | 'EXPENSE' | 'TRANSFER'; en: string; bn: string }> = {
  'sys:fees': { type: 'INCOME', en: 'Student fees', bn: 'শিক্ষার্থী ফি' },
  'sys:donations': { type: 'INCOME', en: 'Donations', bn: 'দান' },
  'sys:fund-payouts': { type: 'EXPENSE', en: 'Donation fund payouts', bn: 'তহবিল বিতরণ' },
  'sys:salaries': { type: 'EXPENSE', en: 'Salaries (payroll)', bn: 'বেতন (পে-রোল)' },
  'sys:sms': { type: 'EXPENSE', en: 'SMS credits', bn: 'এসএমএস ক্রেডিট' },
  'sys:purchases': { type: 'EXPENSE', en: 'Stock purchases', bn: 'মালামাল ক্রয়' },
  'sys:transfer': { type: 'TRANSFER', en: 'Transfer between accounts', bn: 'অ্যাকাউন্ট স্থানান্তর' },
  'sys:uncategorised': { type: 'EXPENSE', en: 'Uncategorised', bn: 'শ্রেণিবিহীন' },
};

export function categoryLabel(row: Pick<SourceRow, 'categoryKey' | 'categoryName' | 'categoryNameBn'>): { en: string; bn: string } {
  const sys = SYSTEM_CATEGORIES[row.categoryKey];
  if (sys) return { en: sys.en, bn: sys.bn };
  return { en: row.categoryName ?? 'Uncategorised', bn: row.categoryNameBn || row.categoryName || 'শ্রেণিবিহীন' };
}

// ── Default setup (seeded on first use) ───────────────────────────────────

export const DEFAULT_ACCOUNTS: Array<{ name: string; nameBn: string; type: 'CASH' | 'BANK' | 'MOBILE_WALLET' | 'ONLINE'; provider?: string; methods: string[] }> = [
  { name: 'Cash', nameBn: 'নগদ', type: 'CASH', methods: ['CASH'] },
  { name: 'Bank', nameBn: 'ব্যাংক', type: 'BANK', methods: ['BANK', 'BANK_TRANSFER', 'CHEQUE'] },
  { name: 'bKash', nameBn: 'বিকাশ', type: 'MOBILE_WALLET', provider: 'BKASH', methods: ['BKASH', 'BKASH_PERSONAL', 'BKASH_MERCHANT'] },
  { name: 'Nagad', nameBn: 'নগদ (মোবাইল)', type: 'MOBILE_WALLET', provider: 'NAGAD', methods: ['NAGAD', 'NAGAD_PERSONAL', 'NAGAD_MERCHANT'] },
  { name: 'Online gateway', nameBn: 'অনলাইন গেটওয়ে', type: 'ONLINE', methods: ['SSLCOMMERZ', 'GATEWAY', 'ONLINE', 'CARD'] },
];

export const DEFAULT_CATEGORIES: Array<{ type: 'INCOME' | 'EXPENSE'; name: string; nameBn: string }> = [
  { type: 'INCOME', name: 'Admission form sale', nameBn: 'ভর্তি ফরম বিক্রি' },
  { type: 'INCOME', name: 'Book & stationery sale', nameBn: 'বই ও খাতা বিক্রি' },
  { type: 'INCOME', name: 'Government grant', nameBn: 'সরকারি অনুদান' },
  { type: 'INCOME', name: 'Hall / room rent', nameBn: 'হল / কক্ষ ভাড়া' },
  { type: 'INCOME', name: 'Other income', nameBn: 'অন্যান্য আয়' },
  { type: 'EXPENSE', name: 'Rent', nameBn: 'ভাড়া' },
  { type: 'EXPENSE', name: 'Electricity', nameBn: 'বিদ্যুৎ বিল' },
  { type: 'EXPENSE', name: 'Water & gas', nameBn: 'পানি ও গ্যাস বিল' },
  { type: 'EXPENSE', name: 'Internet & phone', nameBn: 'ইন্টারনেট ও ফোন' },
  { type: 'EXPENSE', name: 'Stationery & printing', nameBn: 'স্টেশনারি ও ছাপা' },
  { type: 'EXPENSE', name: 'Repairs & maintenance', nameBn: 'মেরামত ও রক্ষণাবেক্ষণ' },
  { type: 'EXPENSE', name: 'Transport & fuel', nameBn: 'যাতায়াত ও জ্বালানি' },
  { type: 'EXPENSE', name: 'Events & programmes', nameBn: 'অনুষ্ঠান' },
  { type: 'EXPENSE', name: 'Food & entertainment', nameBn: 'আপ্যায়ন' },
  { type: 'EXPENSE', name: 'Salary & wages (manual)', nameBn: 'বেতন ও মজুরি (হাতে)' },
  { type: 'EXPENSE', name: 'Bank charges', nameBn: 'ব্যাংক চার্জ' },
  { type: 'EXPENSE', name: 'Taxes & fees', nameBn: 'কর ও ফি' },
  { type: 'EXPENSE', name: 'Other expense', nameBn: 'অন্যান্য ব্যয়' },
];

// ── Helpers ───────────────────────────────────────────────────────────────

export function toPaisa(v: unknown): number {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'bigint') return Number(v);
  const n = typeof v === 'number' ? v : Number(String(v));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export const fromPaisa = (p: number): number => Math.round(p) / 100;

/** "bKash personal" / "Bank Transfer" → BKASH_PERSONAL / BANK_TRANSFER */
export function normaliseMethod(m: string | null | undefined): string | null {
  if (!m) return null;
  const s = m.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return s || null;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (s: unknown): s is string => typeof s === 'string' && DAY_RE.test(s);

/** Calendar day of an instant in a time zone (YYYY-MM-DD). */
export function localDay(at: Date, tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
    const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return `${g('year')}-${g('month')}-${g('day')}`;
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/** A @db.Date value (UTC midnight) → YYYY-MM-DD, no zone shift. */
export function dbDay(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  const x = typeof d === 'string' ? new Date(d) : d;
  return Number.isNaN(x.getTime()) ? null : x.toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const monthOf = (day: string): string => day.slice(0, 7);

export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.slice(0, 7).split('-').map(Number);
  const [ty, tm] = to.slice(0, 7).split('-').map(Number);
  while ((y < ty || (y === ty && m <= tm)) && out.length < 240) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** method → account id map; a method claimed twice keeps the first account. */
export function methodMap(accounts: AccountLite[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const a of accounts) {
    for (const m of a.methods) {
      const k = normaliseMethod(m);
      if (k && !map.has(k)) map.set(k, a.id);
    }
  }
  return map;
}

export function resolveAccountId(row: SourceRow, map: Map<string, string>, defaultAccountId: string): string {
  if (row.accountId) return row.accountId;
  const k = normaliseMethod(row.method);
  if (k && map.has(k)) return map.get(k)!;
  // Strip _PERSONAL / _MERCHANT suffixes: BKASH_MERCHANT → BKASH.
  const base = k?.replace(/_(PERSONAL|MERCHANT)$/, '');
  if (base && map.has(base)) return map.get(base)!;
  return defaultAccountId;
}

export function assignAccounts(rows: SourceRow[], accounts: AccountLite[], defaultAccountId: string): LedgerRow[] {
  const map = methodMap(accounts);
  return rows.map((r) => ({
    ...r,
    id: `${r.source}:${r.sourceId}${r.source === 'TRANSFER' ? `:${r.direction}` : ''}`,
    accountId: resolveAccountId(r, map, defaultAccountId),
  }));
}

export function sortRows<T extends Pick<SourceRow, 'date' | 'at' | 'direction'> & { id: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.at < b.at ? -1 : a.at > b.at ? 1 : a.direction !== b.direction ? (a.direction === 'IN' ? -1 : 1) : a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
}

export const signed = (r: Pick<SourceRow, 'direction' | 'amount'>): number => (r.direction === 'IN' ? r.amount : -r.amount);

/** Does this row count towards the account's balance (on/after its opening date)? */
export function countsForBalance(r: Pick<LedgerRow, 'date'>, acc: Pick<AccountLite, 'openingDate'>): boolean {
  return !acc.openingDate || r.date >= acc.openingDate;
}

/**
 * Balance of each account at the END of `asOf` (inclusive), or of the day
 * before `before` when that is given instead. Opening balance applies from
 * its opening date (null = always).
 */
export function balancesAt(rows: LedgerRow[], accounts: AccountLite[], opts: { asOf?: string; before?: string }): Map<string, number> {
  const out = new Map<string, number>();
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const included = (day: string) => (opts.asOf ? day <= opts.asOf : opts.before ? day < opts.before : true);
  for (const a of accounts) out.set(a.id, a.openingDate && !included(a.openingDate) ? 0 : a.openingBalance);
  for (const r of rows) {
    const acc = accById.get(r.accountId);
    if (!acc || !included(r.date) || !countsForBalance(r, acc)) continue;
    out.set(acc.id, (out.get(acc.id) ?? 0) + signed(r));
  }
  return out;
}

export interface StatementLine {
  id: string;
  date: string;
  source: LedgerSource | 'OPENING';
  type: RowType | 'OPENING';
  accountId: string;
  categoryKey: string;
  category: { en: string; bn: string };
  party: string | null;
  reference: string | null;
  description: string | null;
  in: number; // paisa
  out: number; // paisa
  balance: number; // running, paisa
  entryId: string | null;
}

function lineOf(r: LedgerRow, balance: number): StatementLine {
  return {
    id: r.id,
    date: r.date,
    source: r.source,
    type: r.type,
    accountId: r.accountId,
    categoryKey: r.categoryKey,
    category: categoryLabel(r),
    party: r.party,
    reference: r.reference,
    description: r.description,
    in: r.direction === 'IN' ? r.amount : 0,
    out: r.direction === 'OUT' ? r.amount : 0,
    balance,
    entryId: r.entryId ?? null,
  };
}

/** Rows that move the balance of the chosen accounts within [from, to]. */
function rowsInRange(rows: LedgerRow[], accounts: AccountLite[], from: string, to: string): LedgerRow[] {
  const accById = new Map(accounts.map((a) => [a.id, a]));
  return sortRows(
    rows.filter((r) => {
      const acc = accById.get(r.accountId);
      return acc && r.date >= from && r.date <= to && countsForBalance(r, acc);
    }),
  );
}

/** Opening balances that START inside the range show as an "Opening balance" line. */
function openingLinesInRange(accounts: AccountLite[], from: string, to: string): Array<{ date: string; accountId: string; amount: number }> {
  return accounts.filter((a) => a.openingDate && a.openingDate >= from && a.openingDate <= to && a.openingBalance !== 0).map((a) => ({ date: a.openingDate!, accountId: a.id, amount: a.openingBalance }));
}

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Account statement (one or more accounts merged) with a running balance. */
export function statement(rows: LedgerRow[], accounts: AccountLite[], from: string, to: string) {
  const openingMap = balancesAt(rows, accounts, { before: from });
  const opening = sum([...openingMap.values()]);
  const inRange = rowsInRange(rows, accounts, from, to);
  const openLines = openingLinesInRange(accounts, from, to);
  let bal = opening;
  const lines: StatementLine[] = [];
  let oi = 0;
  const sortedOpen = [...openLines].sort((a, b) => (a.date < b.date ? -1 : 1));
  const flushOpenings = (upTo: string) => {
    while (oi < sortedOpen.length && sortedOpen[oi].date <= upTo) {
      const o = sortedOpen[oi++];
      bal += o.amount;
      const cat = { en: 'Opening balance', bn: 'প্রারম্ভিক জের' };
      lines.push({ id: `OPENING:${o.accountId}`, date: o.date, source: 'OPENING', type: 'OPENING', accountId: o.accountId, categoryKey: 'opening', category: cat, party: null, reference: null, description: null, in: o.amount > 0 ? o.amount : 0, out: o.amount < 0 ? -o.amount : 0, balance: bal, entryId: null });
    }
  };
  for (const r of inRange) {
    flushOpenings(r.date);
    bal += signed(r);
    lines.push(lineOf(r, bal));
  }
  flushOpenings(to);
  const totalIn = sum(lines.map((l) => l.in));
  const totalOut = sum(lines.map((l) => l.out));
  return { opening, lines, totalIn, totalOut, closing: bal };
}

/** Cash book: per day opening, receipts, payments, closing. */
export function cashBook(rows: LedgerRow[], accounts: AccountLite[], from: string, to: string) {
  const st = statement(rows, accounts, from, to);
  const byDay = new Map<string, StatementLine[]>();
  for (const l of st.lines) {
    if (!byDay.has(l.date)) byDay.set(l.date, []);
    byDay.get(l.date)!.push(l);
  }
  let bal = st.opening;
  const days = [...byDay.keys()].sort().map((date) => {
    const lines = byDay.get(date)!;
    const opening = bal;
    const receipts = sum(lines.map((l) => l.in));
    const payments = sum(lines.map((l) => l.out));
    bal = opening + receipts - payments;
    return { date, opening, receipts, payments, closing: bal, lines };
  });
  return { opening: st.opening, days, totalIn: st.totalIn, totalOut: st.totalOut, closing: st.closing };
}

/** Income vs expense per month and category (transfers excluded). */
export function incomeVsExpense(rows: LedgerRow[], from: string, to: string) {
  const months = monthsBetween(from, to);
  type Cat = { key: string; name: string; nameBn: string; months: Record<string, number>; total: number };
  const income = new Map<string, Cat>();
  const expense = new Map<string, Cat>();
  for (const r of rows) {
    if (r.type === 'TRANSFER' || r.date < from || r.date > to) continue;
    const bucket = r.type === 'INCOME' ? income : expense;
    // Income: IN adds, OUT (reversal/refund) subtracts. Expense: OUT adds.
    const amt = r.type === 'INCOME' ? signed(r) : -signed(r);
    const label = categoryLabel(r);
    if (!bucket.has(r.categoryKey)) bucket.set(r.categoryKey, { key: r.categoryKey, name: label.en, nameBn: label.bn, months: Object.fromEntries(months.map((m) => [m, 0])), total: 0 });
    const c = bucket.get(r.categoryKey)!;
    const m = monthOf(r.date);
    c.months[m] = (c.months[m] ?? 0) + amt;
    c.total += amt;
  }
  const sortCats = (m: Map<string, Cat>) => [...m.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const inc = sortCats(income);
  const exp = sortCats(expense);
  const monthTotals = months.map((m) => {
    const i = sum(inc.map((c) => c.months[m] ?? 0));
    const e = sum(exp.map((c) => c.months[m] ?? 0));
    return { month: m, income: i, expense: e, net: i - e };
  });
  const totalIncome = sum(inc.map((c) => c.total));
  const totalExpense = sum(exp.map((c) => c.total));
  return { months, income: inc, expense: exp, monthTotals, totalIncome, totalExpense, net: totalIncome - totalExpense };
}

export interface RowFilter {
  from?: string;
  to?: string;
  accountId?: string;
  categoryKey?: string;
  type?: RowType;
  source?: LedgerSource;
  branchId?: string;
  search?: string;
}

export function filterRows(rows: LedgerRow[], f: RowFilter): LedgerRow[] {
  const q = f.search?.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!f.from || r.date >= f.from) &&
      (!f.to || r.date <= f.to) &&
      (!f.accountId || r.accountId === f.accountId) &&
      (!f.categoryKey || r.categoryKey === f.categoryKey) &&
      (!f.type || r.type === f.type) &&
      (!f.source || r.source === f.source) &&
      (!f.branchId || r.branchId === f.branchId) &&
      (!q || [r.party, r.reference, r.description, r.categoryName].some((x) => x && x.toLowerCase().includes(q))),
  );
}

/** Lock rule: non-admins can't touch entries dated before the lock day. */
export function isLocked(day: string, lockBeforeDate: string | null, isAdmin: boolean): boolean {
  return !isAdmin && !!lockBeforeDate && day < lockBeforeDate;
}
