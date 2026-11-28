import React from 'react';
import toast from 'react-hot-toast';
import { Download } from 'lucide-react';
import { Button, Card, ErrorState, Input, Select, SkeletonText, Table, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { useLocale, useT } from '@/i18n';
import {
  SOURCE_LABEL, apiErrorMessage, downloadReport, useLedgerOptions, useReport, type CashBook, type DayBook, type ExportFormat, type IncomeExpense,
  type ReportFilters, type ReportKey, type Statement, type StatementLine,
} from '../ledger.api';
import { Money, fmtDay, monthStart, todayDay, useBi, useMonthLabel } from '../shared';

const REPORTS: Array<{ key: ReportKey; label: string; hint: string }> = [
  { key: 'cash-book', label: 'Cash book', hint: 'Day by day: opening, received, paid and closing balance.' },
  { key: 'income-expense', label: 'Income vs expense', hint: 'Monthly totals by category. Transfers are not counted.' },
  { key: 'day-book', label: 'Day book', hint: 'Every money movement in date order, from all modules.' },
  { key: 'account-statement', label: 'Account statement', hint: 'One account with a running balance.' },
];

const Amount: React.FC<{ v: number; tone?: 'in' | 'out' }> = ({ v, tone }) =>
  v ? <Money value={v} className={`tabular-nums ${tone === 'in' ? 'text-emerald-700 dark:text-emerald-300' : tone === 'out' ? 'text-rose-700 dark:text-rose-300' : ''}`} /> : <span className="text-slate-300 dark:text-slate-600">—</span>;

const LineDetails: React.FC<{ l: StatementLine }> = ({ l }) => {
  const t = useT();
  const bi = useBi();
  return (
    <>
      <span className="font-medium">{t(SOURCE_LABEL[l.source] ?? l.source)}</span>
      <span className="block text-xs text-slate-500">{[bi(l.category.en, l.category.bn), l.party, l.reference].filter(Boolean).join(' · ')}</span>
    </>
  );
};

const Totals: React.FC<{ items: Array<{ label: string; value: number; strong?: boolean }> }> = ({ items }) => (
  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
    {items.map((x) => (
      <div key={x.label} className="rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2">
        <dt className="text-xs text-slate-500 dark:text-slate-400">{x.label}</dt>
        <dd className={`tabular-nums ${x.strong ? 'text-lg font-bold' : 'font-semibold'}`}><Money value={x.value} /></dd>
      </div>
    ))}
  </dl>
);

const CashBookView: React.FC<{ filters: ReportFilters }> = ({ filters }) => {
  const t = useT();
  const q = useReport<CashBook>('cash-book', filters);
  if (q.isLoading) return <SkeletonText lines={8} />;
  if (q.isError || !q.data) return <ErrorState title={t('Could not load the report')} message={apiErrorMessage(q.error, '')} onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <div className="space-y-4">
      <Totals items={[{ label: t('Opening balance'), value: d.opening }, { label: t('Received'), value: d.totalIn }, { label: t('Paid'), value: d.totalOut }, { label: t('Closing balance'), value: d.closing, strong: true }]} />
      {d.days.length === 0 ? <EmptyState compact title={t('No money moved in this period')} /> : d.days.map((day) => (
        <Card key={day.date} className="p-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 dark:bg-white/4 text-sm">
            <span className="font-semibold">{fmtDay(day.date)}</span>
            <span className="text-slate-600 dark:text-slate-300 tabular-nums">{t('Opening')} <Money value={day.opening} /> · {t('Closing')} <Money value={day.closing} className="font-semibold tabular-nums" /></span>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHead><tr>
                <TableHeaderCell>{t('Details')}</TableHeaderCell><TableHeaderCell>{t('Account')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('Received')}</TableHeaderCell><TableHeaderCell className="text-right">{t('Paid')}</TableHeaderCell><TableHeaderCell className="text-right">{t('Balance')}</TableHeaderCell>
              </tr></TableHead>
              <tbody>
                {day.lines.map((l, i) => (
                  <TableRow key={`${l.id}-${i}`} index={i}>
                    <TableCell><LineDetails l={l} /></TableCell>
                    <TableCell>{l.account ?? '—'}</TableCell>
                    <TableCell className="text-right"><Amount v={l.in} tone="in" /></TableCell>
                    <TableCell className="text-right"><Amount v={l.out} tone="out" /></TableCell>
                    <TableCell className="text-right font-medium"><Money value={l.balance} /></TableCell>
                  </TableRow>
                ))}
              </tbody>
            </Table>
          </div>
        </Card>
      ))}
    </div>
  );
};

const StatementView: React.FC<{ filters: ReportFilters }> = ({ filters }) => {
  const t = useT();
  const q = useReport<Statement>('account-statement', filters, Boolean(filters.accountId));
  if (!filters.accountId) return <EmptyState compact title={t('Choose an account')} description={t('Pick the account above to see its statement.')} />;
  if (q.isLoading) return <SkeletonText lines={8} />;
  if (q.isError || !q.data) return <ErrorState title={t('Could not load the report')} onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <div className="space-y-4">
      <Totals items={[{ label: t('Opening balance'), value: d.opening }, { label: t('Received'), value: d.totalIn }, { label: t('Paid'), value: d.totalOut }, { label: t('Closing balance'), value: d.closing, strong: true }]} />
      {d.lines.length === 0 ? <EmptyState compact title={t('No money moved in this period')} /> : (
        <div className="overflow-x-auto">
          <Table>
            <TableHead><tr>
              <TableHeaderCell>{t('Date')}</TableHeaderCell><TableHeaderCell>{t('Details')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('Received')}</TableHeaderCell><TableHeaderCell className="text-right">{t('Paid')}</TableHeaderCell><TableHeaderCell className="text-right">{t('Balance')}</TableHeaderCell>
            </tr></TableHead>
            <tbody>
              {d.lines.map((l, i) => (
                <TableRow key={`${l.id}-${i}`} index={i}>
                  <TableCell className="whitespace-nowrap">{fmtDay(l.date)}</TableCell>
                  <TableCell><LineDetails l={l} /></TableCell>
                  <TableCell className="text-right"><Amount v={l.in} tone="in" /></TableCell>
                  <TableCell className="text-right"><Amount v={l.out} tone="out" /></TableCell>
                  <TableCell className="text-right font-medium"><Money value={l.balance} /></TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </div>
  );
};

const DayBookView: React.FC<{ filters: ReportFilters }> = ({ filters }) => {
  const t = useT();
  const bi = useBi();
  const [page, setPage] = React.useState(1);
  React.useEffect(() => setPage(1), [filters]);
  const q = useReport<DayBook>('day-book', { ...filters, page, pageSize: 50 });
  if (q.isLoading) return <SkeletonText lines={8} />;
  if (q.isError || !q.data) return <ErrorState title={t('Could not load the report')} onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <div className="space-y-4">
      <Totals items={[{ label: t('Received'), value: d.totalIn }, { label: t('Paid'), value: d.totalOut }, { label: t('Net'), value: d.net, strong: true }]} />
      {d.items.length === 0 ? <EmptyState compact title={t('No money moved in this period')} /> : (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHead><tr>
                <TableHeaderCell>{t('Date')}</TableHeaderCell><TableHeaderCell>{t('Details')}</TableHeaderCell><TableHeaderCell>{t('Account')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('Received')}</TableHeaderCell><TableHeaderCell className="text-right">{t('Paid')}</TableHeaderCell>
              </tr></TableHead>
              <tbody>
                {d.items.map((r, i) => (
                  <TableRow key={r.id} index={i}>
                    <TableCell className="whitespace-nowrap">{fmtDay(r.date)}</TableCell>
                    <TableCell><span className="font-medium">{t(SOURCE_LABEL[r.source] ?? r.source)}</span><span className="block text-xs text-slate-500">{[bi(r.category.en, r.category.bn), r.party, r.reference].filter(Boolean).join(' · ')}</span></TableCell>
                    <TableCell>{r.account ? bi(r.account.name, r.account.nameBn) : '—'}</TableCell>
                    <TableCell className="text-right"><Amount v={r.in} tone="in" /></TableCell>
                    <TableCell className="text-right"><Amount v={r.out} tone="out" /></TableCell>
                  </TableRow>
                ))}
              </tbody>
            </Table>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-600 dark:text-slate-300">{t('{n} entries', { n: d.total })}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t('Previous')}</Button>
              <Button size="sm" variant="secondary" disabled={page * 50 >= d.total} onClick={() => setPage((p) => p + 1)}>{t('Next')}</Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const IncomeExpenseView: React.FC<{ filters: ReportFilters }> = ({ filters }) => {
  const t = useT();
  const bi = useBi();
  const monthLabel = useMonthLabel();
  const q = useReport<IncomeExpense>('income-expense', filters);
  if (q.isLoading) return <SkeletonText lines={8} />;
  if (q.isError || !q.data) return <ErrorState title={t('Could not load the report')} onRetry={() => q.refetch()} />;
  const d = q.data;
  const section = (title: string, cats: IncomeExpense['income'], field: 'income' | 'expense') => (
    <>
      <TableRow index={0}><TableCell className="font-bold bg-slate-50 dark:bg-white/4" colSpan={d.months.length + 2}>{title}</TableCell></TableRow>
      {cats.length === 0 ? (
        <TableRow index={1}><TableCell colSpan={d.months.length + 2} className="text-slate-500">{t('None')}</TableCell></TableRow>
      ) : cats.map((c, i) => (
        <TableRow key={c.key} index={i}>
          <TableCell className="pl-6">{bi(c.name, c.nameBn)}</TableCell>
          {d.months.map((m) => <TableCell key={m} className="text-right"><Amount v={c.months[m] ?? 0} /></TableCell>)}
          <TableCell className="text-right font-semibold"><Money value={c.total} /></TableCell>
        </TableRow>
      ))}
      <TableRow index={0}>
        <TableCell className="font-semibold">{t('Total')} {title.toLowerCase()}</TableCell>
        {d.monthTotals.map((m) => <TableCell key={m.month} className="text-right font-semibold"><Money value={m[field]} /></TableCell>)}
        <TableCell className="text-right font-bold"><Money value={field === 'income' ? d.totalIncome : d.totalExpense} /></TableCell>
      </TableRow>
    </>
  );
  return (
    <div className="space-y-4">
      <Totals items={[{ label: t('Income'), value: d.totalIncome }, { label: t('Expense'), value: d.totalExpense }, { label: t('Net (income − expense)'), value: d.net, strong: true }]} />
      <div className="overflow-x-auto">
        <Table>
          <TableHead><tr>
            <TableHeaderCell>{t('Category')}</TableHeaderCell>
            {d.months.map((m) => <TableHeaderCell key={m} className="text-right whitespace-nowrap">{monthLabel(m)}</TableHeaderCell>)}
            <TableHeaderCell className="text-right">{t('Total')}</TableHeaderCell>
          </tr></TableHead>
          <tbody>
            {section(t('Income'), d.income, 'income')}
            {section(t('Expense'), d.expense, 'expense')}
            <TableRow index={0}>
              <TableCell className="font-bold">{t('Net')}</TableCell>
              {d.monthTotals.map((m) => <TableCell key={m.month} className={`text-right font-bold ${m.net < 0 ? 'text-rose-700 dark:text-rose-300' : ''}`}><Money value={m.net} /></TableCell>)}
              <TableCell className={`text-right font-bold ${d.net < 0 ? 'text-rose-700 dark:text-rose-300' : ''}`}><Money value={d.net} /></TableCell>
            </TableRow>
          </tbody>
        </Table>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('Fee reversals, overpayment refunds and donation refunds reduce income in the month they happen.')}</p>
    </div>
  );
};

const ReportsTab: React.FC = () => {
  const t = useT();
  const bi = useBi();
  const { lang } = useLocale();
  const opts = useLedgerOptions();
  const [key, setKey] = React.useState<ReportKey>('cash-book');
  const today = todayDay();
  const [f, setF] = React.useState<ReportFilters>({ from: monthStart(today), to: today, accountId: '', categoryKey: '', type: '', branchId: '' });
  const [busy, setBusy] = React.useState<ExportFormat | null>(null);
  const set = (p: Partial<ReportFilters>) => setF((x) => ({ ...x, ...p }));

  const accounts = opts.data?.accounts ?? [];
  const cashId = accounts.find((a) => a.type === 'CASH')?.id ?? '';
  // Cash book defaults to the cash account; the statement needs one.
  const filters: ReportFilters = React.useMemo(() => {
    const accountId = f.accountId || (key === 'cash-book' || key === 'account-statement' ? cashId : '');
    const base = { from: f.from, to: f.to, accountId };
    if (key === 'day-book') return { ...base, categoryKey: f.categoryKey, type: f.type, branchId: f.branchId, search: f.search };
    if (key === 'income-expense') return { ...base, branchId: f.branchId };
    return base;
  }, [f, key, cashId]);

  const exportAs = async (format: ExportFormat) => {
    setBusy(format);
    try {
      await downloadReport(key, filters, format, lang === 'bn' ? 'bn' : 'en');
    } catch (err) {
      toast.error(apiErrorMessage(err, t('Could not export the report')));
    } finally {
      setBusy(null);
    }
  };

  const branches = opts.data?.branches ?? [];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2" role="tablist" aria-label={t('Report')}>
        {REPORTS.map((r) => (
          <button key={r.key} type="button" role="tab" aria-selected={key === r.key} onClick={() => setKey(r.key)}
            className={`text-left rounded-lg border px-3 py-2.5 transition-colors ${key === r.key ? 'border-primary-600 bg-primary-50 dark:bg-primary-500/10' : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/4'}`}>
            <span className={`block text-sm font-semibold ${key === r.key ? 'text-primary-800 dark:text-primary-300' : ''}`}>{t(r.label)}</span>
            <span className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t(r.hint)}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Input type="date" label={t('From')} value={f.from} onChange={(e) => set({ from: e.target.value })} containerClassName="w-40" />
        <Input type="date" label={t('To')} value={f.to} onChange={(e) => set({ to: e.target.value })} containerClassName="w-40" />
        <Select label={t('Account')} value={filters.accountId ?? ''} onChange={(e) => set({ accountId: e.target.value })} containerClassName="w-full sm:w-48"
          options={[...(key === 'account-statement' ? [] : [{ value: '', label: t('All accounts') }]), ...accounts.map((a) => ({ value: a.id, label: bi(a.name, a.nameBn) }))]} />
        {key === 'day-book' && (
          <>
            <Select label={t('Type')} value={f.type ?? ''} onChange={(e) => set({ type: e.target.value as ReportFilters['type'] })} containerClassName="w-36"
              options={[{ value: '', label: t('All') }, { value: 'INCOME', label: t('Income') }, { value: 'EXPENSE', label: t('Expense') }, { value: 'TRANSFER', label: t('Transfer') }]} />
            <Select label={t('Category')} value={f.categoryKey ?? ''} onChange={(e) => set({ categoryKey: e.target.value })} containerClassName="w-full sm:w-52"
              options={[{ value: '', label: t('All categories') }, ...(opts.data?.categories ?? []).map((c) => ({ value: c.key, label: bi(c.name, c.nameBn) }))]} />
            <Input label={t('Search')} value={f.search ?? ''} onChange={(e) => set({ search: e.target.value })} containerClassName="w-full sm:w-44" />
          </>
        )}
        {(key === 'day-book' || key === 'income-expense') && branches.length > 1 && (
          <Select label={t('Branch')} value={f.branchId ?? ''} onChange={(e) => set({ branchId: e.target.value })} containerClassName="w-full sm:w-40"
            options={[{ value: '', label: t('All branches') }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
        )}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {(['xlsx', 'pdf', 'csv'] as ExportFormat[]).map((fmt) => (
            <Button key={fmt} size="sm" variant="secondary" leftIcon={<Download className="w-4 h-4" />} isLoading={busy === fmt} disabled={key === 'account-statement' && !filters.accountId} onClick={() => exportAs(fmt)}>
              {fmt === 'xlsx' ? t('Excel') : fmt.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
      {key === 'income-expense' && <p className="text-xs text-slate-500 dark:text-slate-400">{t('Tip: leave the dates wide (e.g. a whole year) to compare months.')}</p>}

      {key === 'cash-book' && <CashBookView filters={filters} />}
      {key === 'account-statement' && <StatementView filters={filters} />}
      {key === 'day-book' && <DayBookView filters={filters} />}
      {key === 'income-expense' && <IncomeExpenseView filters={filters} />}
    </div>
  );
};

export default ReportsTab;
