import { render, CONTENT_TYPES, fileNameFor, type ExportFormat, type ReportDoc } from '../fee-dues/export';
import { institutionTz } from '../fee-dues/dues.sql';
import { SYSTEM_CATEGORIES, fromPaisa, type LedgerRow } from './ledger.logic';
import * as svc from './ledger.service';
import type { ReportKey } from './ledger.dto';

// =============================================================================
// T8 ledger exports — Day book, Cash book, Account statement, Income vs
// expense as xlsx / csv / pdf. Reuses the P4 renderer (fee-dues/export.ts):
// shared letterhead + the bundled Bangla font for PDF, a BOM for CSV.
// Labels follow ?lang=bn|en.
// =============================================================================

type Lang = 'en' | 'bn';

const L: Record<string, { en: string; bn: string }> = {
  date: { en: 'Date', bn: 'তারিখ' },
  account: { en: 'Account', bn: 'অ্যাকাউন্ট' },
  category: { en: 'Category', bn: 'খাত' },
  party: { en: 'Paid by / to', bn: 'প্রদানকারী / প্রাপক' },
  reference: { en: 'Reference', bn: 'রেফারেন্স' },
  details: { en: 'Details', bn: 'বিবরণ' },
  in: { en: 'Received', bn: 'জমা' },
  out: { en: 'Paid', bn: 'খরচ' },
  balance: { en: 'Balance', bn: 'স্থিতি' },
  total: { en: 'Total', bn: 'মোট' },
  opening: { en: 'Opening balance', bn: 'প্রারম্ভিক জের' },
  closing: { en: 'Closing balance', bn: 'সমাপনী জের' },
  receipts: { en: 'Receipts', bn: 'প্রাপ্তি' },
  payments: { en: 'Payments', bn: 'প্রদান' },
  from: { en: 'From', bn: 'হতে' },
  to: { en: 'To', bn: 'পর্যন্ত' },
  allAccounts: { en: 'All accounts', bn: 'সব অ্যাকাউন্ট' },
  income: { en: 'Income', bn: 'আয়' },
  expense: { en: 'Expense', bn: 'ব্যয়' },
  net: { en: 'Net (income − expense)', bn: 'নিট (আয় − ব্যয়)' },
  source: { en: 'Source', bn: 'উৎস' },
};
const t = (k: string, lang: Lang) => L[k]?.[lang] ?? k;

const SOURCE_LABEL: Record<string, { en: string; bn: string }> = {
  FEE_PAYMENT: { en: 'Fee payment', bn: 'ফি আদায়' },
  FEE_REVERSAL: { en: 'Fee reversal', bn: 'ফি রিভার্সাল' },
  FEE_REFUND: { en: 'Fee refund', bn: 'ফি ফেরত' },
  DONATION: { en: 'Donation', bn: 'দান' },
  DONATION_REFUND: { en: 'Donation refund', bn: 'দান ফেরত' },
  DONATION_PAYOUT: { en: 'Fund payout', bn: 'তহবিল বিতরণ' },
  PAYROLL: { en: 'Salary', bn: 'বেতন' },
  SMS_PURCHASE: { en: 'SMS credits', bn: 'এসএমএস ক্রেডিট' },
  PURCHASE: { en: 'Stock purchase', bn: 'মালামাল ক্রয়' },
  MANUAL: { en: 'Manual entry', bn: 'ম্যানুয়াল এন্ট্রি' },
  TRANSFER: { en: 'Transfer', bn: 'স্থানান্তর' },
  OPENING: { en: 'Opening balance', bn: 'প্রারম্ভিক জের' },
};

const bi = (v: { en: string; bn: string } | undefined, lang: Lang) => (v ? v[lang] : '');
const accLabel = (a: { name: string; nameBn?: string | null } | null | undefined, lang: Lang) => (a ? (lang === 'bn' && a.nameBn ? a.nameBn : a.name) : '');

function catLabel(r: Pick<LedgerRow, 'categoryKey' | 'categoryName' | 'categoryNameBn'>, lang: Lang) {
  const sys = SYSTEM_CATEGORIES[r.categoryKey];
  if (sys) return sys[lang];
  return lang === 'bn' ? r.categoryNameBn || r.categoryName || '' : r.categoryName || '';
}

export async function buildDoc(ctx: svc.LedgerCtx, key: ReportKey, q: Record<string, any>): Promise<ReportDoc> {
  const lang: Lang = q.lang === 'bn' ? 'bn' : 'en';
  const generatedAt = new Date().toISOString();
  const opts = await svc.filterOptions(ctx);
  const accName = (id?: string | null) => accLabel(opts.accounts.find((a) => a.id === id), lang);
  const filtersOf = (from: string, to: string, extra: Array<{ label: string; value: string }> = []) => [
    { label: t('from', lang), value: from },
    { label: t('to', lang), value: to },
    ...extra,
  ];

  if (key === 'day-book') {
    const r = await svc.dayBook(ctx, { ...q, page: 1, pageSize: 1 });
    const rows = r.allItems.map((x) => ({
      date: x.date,
      source: bi(SOURCE_LABEL[x.source], lang),
      account: accName(x.accountId),
      category: catLabel(x, lang),
      party: x.party ?? '',
      reference: x.reference ?? '',
      details: x.description ?? '',
      in: x.direction === 'IN' ? fromPaisa(x.amount) : null,
      out: x.direction === 'OUT' ? fromPaisa(x.amount) : null,
    }));
    return {
      key: 'ledger-day-book',
      title: lang === 'bn' ? 'দৈনিক খাতা (ডে বুক)' : 'Day book',
      filters: filtersOf(r.from, r.to, q.accountId ? [{ label: t('account', lang), value: accName(q.accountId) }] : []),
      tables: [
        {
          columns: [
            { key: 'date', label: t('date', lang), type: 'date', width: 0.8 },
            { key: 'source', label: t('source', lang) },
            { key: 'account', label: t('account', lang), width: 0.8 },
            { key: 'category', label: t('category', lang) },
            { key: 'party', label: t('party', lang) },
            { key: 'reference', label: t('reference', lang), width: 0.9 },
            { key: 'in', label: t('in', lang), type: 'money' },
            { key: 'out', label: t('out', lang), type: 'money' },
          ],
          rows,
          totals: { date: t('total', lang), in: r.totalIn, out: r.totalOut },
        },
      ],
      generatedAt,
    };
  }

  if (key === 'cash-book') {
    const r = await svc.cashBookReport(ctx, q);
    const rows: Array<Record<string, unknown>> = [];
    rows.push({ date: r.from, details: t('opening', lang), balance: r.opening });
    for (const d of r.days) {
      for (const l of d.lines) {
        rows.push({
          date: l.date,
          details: [bi(SOURCE_LABEL[l.source], lang), l.category[lang], l.party].filter(Boolean).join(' · '),
          reference: l.reference ?? '',
          account: accName(l.accountId),
          in: l.in || null,
          out: l.out || null,
          balance: l.balance,
        });
      }
    }
    const daily = r.days.map((d) => ({ date: d.date, opening: d.opening, receipts: d.receipts, payments: d.payments, closing: d.closing }));
    return {
      key: 'ledger-cash-book',
      title: lang === 'bn' ? 'ক্যাশ বুক' : 'Cash book',
      filters: filtersOf(r.from, r.to, [{ label: t('account', lang), value: q.accountId ? accName(q.accountId) : t('allAccounts', lang) }]),
      tables: [
        {
          title: lang === 'bn' ? 'দৈনিক সারাংশ' : 'Daily summary',
          columns: [
            { key: 'date', label: t('date', lang), type: 'date' },
            { key: 'opening', label: t('opening', lang), type: 'money' },
            { key: 'receipts', label: t('receipts', lang), type: 'money' },
            { key: 'payments', label: t('payments', lang), type: 'money' },
            { key: 'closing', label: t('closing', lang), type: 'money' },
          ],
          rows: daily,
          totals: { date: t('total', lang), opening: r.opening, receipts: r.totalIn, payments: r.totalOut, closing: r.closing },
        },
        {
          title: lang === 'bn' ? 'লেনদেন' : 'Entries',
          columns: [
            { key: 'date', label: t('date', lang), type: 'date', width: 0.8 },
            { key: 'details', label: t('details', lang), width: 2 },
            { key: 'reference', label: t('reference', lang), width: 0.9 },
            { key: 'account', label: t('account', lang), width: 0.8 },
            { key: 'in', label: t('in', lang), type: 'money' },
            { key: 'out', label: t('out', lang), type: 'money' },
            { key: 'balance', label: t('balance', lang), type: 'money' },
          ],
          rows,
          totals: { date: t('closing', lang), in: r.totalIn, out: r.totalOut, balance: r.closing },
        },
      ],
      generatedAt,
    };
  }

  if (key === 'account-statement') {
    const r = await svc.accountStatementReport(ctx, q);
    const rows: Array<Record<string, unknown>> = [{ date: r.from, details: t('opening', lang), balance: r.opening }];
    for (const l of r.lines) {
      rows.push({
        date: l.date,
        details: [bi(SOURCE_LABEL[l.source], lang), l.category[lang], l.party, l.description].filter(Boolean).join(' · '),
        reference: l.reference ?? '',
        in: l.in || null,
        out: l.out || null,
        balance: l.balance,
      });
    }
    return {
      key: 'ledger-account-statement',
      title: `${lang === 'bn' ? 'অ্যাকাউন্ট স্টেটমেন্ট' : 'Account statement'} — ${accLabel(r.account, lang)}`,
      filters: filtersOf(r.from, r.to),
      tables: [
        {
          columns: [
            { key: 'date', label: t('date', lang), type: 'date', width: 0.8 },
            { key: 'details', label: t('details', lang), width: 2.2 },
            { key: 'reference', label: t('reference', lang) },
            { key: 'in', label: t('in', lang), type: 'money' },
            { key: 'out', label: t('out', lang), type: 'money' },
            { key: 'balance', label: t('balance', lang), type: 'money' },
          ],
          rows,
          totals: { date: t('closing', lang), in: r.totalIn, out: r.totalOut, balance: r.closing },
        },
      ],
      generatedAt,
    };
  }

  // income-expense
  const r = await svc.incomeExpenseReport(ctx, q);
  const monthCols = r.months.map((m) => ({ key: m, label: m, type: 'money' as const, width: 0.8 }));
  const catRows = (cats: typeof r.income) => cats.map((c) => ({ category: lang === 'bn' ? c.nameBn : c.name, ...c.months, total: c.total }));
  const totalsFor = (field: 'income' | 'expense' | 'net', label: string) => ({ category: label, ...Object.fromEntries(r.monthTotals.map((m) => [m.month, m[field]])), total: field === 'income' ? r.totalIncome : field === 'expense' ? r.totalExpense : r.net });
  const cols = [{ key: 'category', label: t('category', lang), width: 1.6 }, ...monthCols, { key: 'total', label: t('total', lang), type: 'money' as const }];
  return {
    key: 'ledger-income-expense',
    title: lang === 'bn' ? 'আয় বনাম ব্যয়' : 'Income vs expense',
    filters: filtersOf(r.from, r.to, q.accountId ? [{ label: t('account', lang), value: accName(q.accountId) }] : []),
    tables: [
      { title: t('income', lang), columns: cols, rows: catRows(r.income), totals: totalsFor('income', t('total', lang)) },
      { title: t('expense', lang), columns: cols, rows: catRows(r.expense), totals: totalsFor('expense', t('total', lang)) },
      { title: t('net', lang), columns: cols, rows: [totalsFor('income', t('income', lang)), totalsFor('expense', t('expense', lang))], totals: totalsFor('net', t('net', lang)) },
    ],
    notes: [lang === 'bn' ? 'অ্যাকাউন্টের মধ্যে স্থানান্তর আয় বা ব্যয় হিসেবে গণ্য হয় না।' : 'Transfers between accounts are not income or expense.'],
    generatedAt,
  };
}

export async function exportReport(ctx: svc.LedgerCtx, key: ReportKey, q: Record<string, any>, format: ExportFormat) {
  const doc = await buildDoc(ctx, key, q);
  const inst = await institutionTz(ctx.institutionId);
  const buf = await render(doc, format, { name: inst.name, logoUrl: inst.logoUrl, address: inst.address, phone: inst.phone, email: inst.email });
  return { buf, contentType: CONTENT_TYPES[format], fileName: fileNameFor(doc, format) };
}
