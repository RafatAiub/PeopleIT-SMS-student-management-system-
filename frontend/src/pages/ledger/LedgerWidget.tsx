import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpenCheck } from 'lucide-react';
import { Card, CardHeader, SkeletonText } from '@/components/ui';
import { useT } from '@/i18n';
import { useLedgerSummary } from './ledger.api';
import { Money } from './shared';

/** Admin / accountant dashboard: this month's income vs expense (T8 ledger). */
const LedgerWidget: React.FC = () => {
  const t = useT();
  const q = useLedgerSummary();
  const d = q.data;
  const max = d ? Math.max(1, d.thisMonth.income, d.thisMonth.expense) : 1;
  return (
    <Card>
      <CardHeader
        icon={<BookOpenCheck className="w-5 h-5" />}
        title={t('Income vs expense this month')}
        actions={<Link to="/ledger" className="text-sm font-semibold text-primary-700 dark:text-primary-400 hover:underline">{t('Open')}</Link>}
      />
      {q.isLoading ? <SkeletonText lines={3} /> : !d ? (
        <p className="text-sm text-slate-500 mt-3">{t('Could not load the ledger')}</p>
      ) : (
        <div className="mt-3 space-y-3">
          {[
            { label: t('Income'), value: d.thisMonth.income, bar: 'bg-emerald-500' },
            { label: t('Expense'), value: d.thisMonth.expense, bar: 'bg-rose-500' },
          ].map((x) => (
            <div key={x.label}>
              <div className="flex justify-between text-sm"><span className="text-slate-600 dark:text-slate-300">{x.label}</span><Money value={x.value} className="font-semibold tabular-nums" /></div>
              <div className="h-2 mt-1 rounded-full bg-slate-100 dark:bg-white/8 overflow-hidden"><div className={`h-full rounded-full ${x.bar}`} style={{ width: `${(Math.max(0, x.value) / max) * 100}%` }} /></div>
            </div>
          ))}
          <dl className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">{t('Net')}</dt>
              <dd className={`text-lg font-bold ${d.thisMonth.net < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}`}><Money value={d.thisMonth.net} /></dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">{t('Total balance')}</dt>
              <dd className="text-lg font-bold"><Money value={d.totalBalance} /></dd>
            </div>
          </dl>
          {d.pendingApprovals > 0 && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{t('{n} expenses waiting for approval', { n: d.pendingApprovals })}</p>}
        </div>
      )}
    </Card>
  );
};

export default LedgerWidget;
