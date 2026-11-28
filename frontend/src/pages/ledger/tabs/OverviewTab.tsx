import React from 'react';
import { ArrowDownCircle, ArrowUpCircle, Lock, Scale, Wallet } from 'lucide-react';
import { Alert, Button, Card, CardHeader, ErrorState, SkeletonStatGrid, SkeletonText, StatCard, Table, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { useT } from '@/i18n';
import { SOURCE_LABEL, useLedgerSummary, useReport, type IncomeExpense } from '../ledger.api';
import { Money, fmtDay, useBi, useMonthLabel } from '../shared';

/** Last 6 months income vs expense as simple paired bars (no chart lib). */
const TrendBars: React.FC<{ data: IncomeExpense }> = ({ data }) => {
  const t = useT();
  const monthLabel = useMonthLabel();
  const max = Math.max(1, ...data.monthTotals.flatMap((m) => [m.income, m.expense]));
  return (
    <ul className="space-y-3 mt-4" aria-label={t('Income vs expense by month')}>
      {data.monthTotals.map((m) => (
        <li key={m.month} className="grid grid-cols-[4.5rem_1fr] sm:grid-cols-[6rem_1fr_7rem] items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-slate-600 dark:text-slate-300">{monthLabel(m.month)}</span>
          <div className="space-y-1">
            <div className="h-2.5 rounded-full bg-emerald-500/90" style={{ width: `${Math.max(1, (Math.max(0, m.income) / max) * 100)}%` }} title={`${t('Income')}`} />
            <div className="h-2.5 rounded-full bg-rose-500/90" style={{ width: `${Math.max(1, (Math.max(0, m.expense) / max) * 100)}%` }} title={`${t('Expense')}`} />
          </div>
          <span className={`col-start-2 sm:col-start-auto text-right tabular-nums font-semibold ${m.net < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}`}><Money value={m.net} /></span>
        </li>
      ))}
      <li className="flex gap-4 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-500" aria-hidden />{t('Income')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-rose-500" aria-hidden />{t('Expense')}</span>
        <span>{t('Right: net')}</span>
      </li>
    </ul>
  );
};

const OverviewTab: React.FC<{ onOpen: (tab: string) => void }> = ({ onOpen }) => {
  const t = useT();
  const bi = useBi();
  const s = useLedgerSummary();
  const trend = useReport<IncomeExpense>('income-expense', {});

  if (s.isLoading) return <div className="space-y-6"><SkeletonStatGrid count={4} /><SkeletonText lines={6} /></div>;
  if (s.isError || !s.data) return <ErrorState title={t('Could not load the ledger')} onRetry={() => s.refetch()} />;
  const d = s.data;

  return (
    <div className="space-y-6">
      {d.pendingApprovals > 0 && (
        <Alert tone="warning" title={t('{n} expenses waiting for approval', { n: d.pendingApprovals })} action={<Button size="sm" variant="outline" onClick={() => onOpen('expenses')}>{t('Review')}</Button>} />
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label={t('Income this month')} value={<Money value={d.thisMonth.income} />} hint={<>{t('Last month')}: <Money value={d.lastMonth.income} /></>} icon={<ArrowDownCircle className="w-5 h-5" />} tone="success" />
        <StatCard label={t('Expense this month')} value={<Money value={d.thisMonth.expense} />} hint={<>{t('Last month')}: <Money value={d.lastMonth.expense} /></>} icon={<ArrowUpCircle className="w-5 h-5" />} tone="danger" />
        <StatCard label={t('Net this month')} value={<Money value={d.thisMonth.net} />} icon={<Scale className="w-5 h-5" />} tone={d.thisMonth.net < 0 ? 'warning' : 'info'} />
        <StatCard label={t('Total balance (all accounts)')} value={<Money value={d.totalBalance} />} hint={d.lockBeforeDate ? <span className="inline-flex items-center gap-1"><Lock className="w-3 h-3" />{t('Locked before {d}', { d: fmtDay(d.lockBeforeDate) })}</span> : undefined} icon={<Wallet className="w-5 h-5" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader title={t('Account balances')} description={t('Opening balance plus everything received minus everything paid.')} />
          <ul className="divide-y divide-slate-100 dark:divide-white/6 mt-3">
            {d.balances.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="font-medium">{bi(b.name, b.nameBn)}</span>
                <span className={`tabular-nums font-semibold ${b.balance < 0 ? 'text-rose-700 dark:text-rose-300' : ''}`}><Money value={b.balance} /></span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title={t('Income vs expense')} description={t('Last 6 months. Transfers between accounts are not counted.')} actions={<Button size="sm" variant="ghost" onClick={() => onOpen('reports')}>{t('Reports')}</Button>} />
          {trend.isLoading ? <SkeletonText lines={5} /> : trend.data ? <TrendBars data={trend.data} /> : <p className="text-sm text-slate-500 mt-3">{t('Could not load the trend')}</p>}
        </Card>
      </div>

      <Card>
        <CardHeader title={t('Latest money in and out')} description={t('Last 30 days, from every module.')} />
        {d.recent.length === 0 ? (
          <EmptyState compact title={t('Nothing in the last 30 days')} description={t('Fee payments, donations, salaries and expenses appear here automatically.')} />
        ) : (
          <div className="overflow-x-auto mt-3">
            <Table>
              <TableHead><tr>
                <TableHeaderCell>{t('Date')}</TableHeaderCell><TableHeaderCell>{t('Details')}</TableHeaderCell><TableHeaderCell>{t('Account')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('Received')}</TableHeaderCell><TableHeaderCell className="text-right">{t('Paid')}</TableHeaderCell>
              </tr></TableHead>
              <tbody>
                {d.recent.map((r, i) => (
                  <TableRow key={r.id} index={i}>
                    <TableCell className="whitespace-nowrap">{fmtDay(r.date)}</TableCell>
                    <TableCell><span className="font-medium">{t(SOURCE_LABEL[r.source] ?? r.source)}</span><span className="block text-xs text-slate-500">{[bi(r.category.en, r.category.bn), r.party].filter(Boolean).join(' · ')}</span></TableCell>
                    <TableCell>{r.account ? bi(r.account.name, r.account.nameBn) : '—'}</TableCell>
                    <TableCell className="text-right text-emerald-700 dark:text-emerald-300">{r.in ? <Money value={r.in} /> : ''}</TableCell>
                    <TableCell className="text-right text-rose-700 dark:text-rose-300">{r.out ? <Money value={r.out} /> : ''}</TableCell>
                  </TableRow>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default OverviewTab;
