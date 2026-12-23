import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Network } from 'lucide-react';
import {
  ErrorState,
  Input,
  PageHeader,
  Select,
  SkeletonRows,
  SkeletonStatGrid,
  StatCard,
  Table,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency, formatDate, formatNumber, useT } from '@/i18n';
import { useGroupDashboard, useMyGroups, type SchoolNumbers } from './schoolGroups.api';

// =============================================================================
// Group dashboard (/school-groups). Numbers only: per school and in total.
// Shows schools that accepted the group's invitation; nothing else. No links
// into schools (a user belongs to one school).
// =============================================================================

const pct = (v: number | null) => (v === null ? '—' : `${formatNumber(v)}%`);

const GroupDashboardPage: React.FC = () => {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const mine = useMyGroups();
  const groups = mine.data ?? [];
  const groupId = groups.find((g) => g.id === params.get('group'))?.id ?? groups[0]?.id ?? null;
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const dash = useGroupDashboard(groupId, { from, to });

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  const d = dash.data;
  const cols: { key: keyof SchoolNumbers; label: string; fmt: (n: SchoolNumbers) => string; numeric?: boolean }[] = [
    { key: 'students', label: t('Students'), fmt: (n) => formatNumber(n.students) },
    { key: 'staff', label: t('Staff'), fmt: (n) => formatNumber(n.staff) },
    { key: 'attendanceTodayPct', label: t('Attendance today'), fmt: (n) => pct(n.attendanceTodayPct) },
    { key: 'collected', label: t('Collected'), fmt: (n) => formatCurrency(n.collected) },
    { key: 'outstanding', label: t('Outstanding'), fmt: (n) => formatCurrency(n.outstanding) },
    { key: 'overdue', label: t('Overdue'), fmt: (n) => formatCurrency(n.overdue) },
    { key: 'admissions', label: t('Admissions'), fmt: (n) => formatNumber(n.admissions) },
  ];

  return (
    <div className="space-y-5 max-w-6xl">
      <PageHeader
        title={t('Group dashboard')}
        description={t('Summary numbers from the schools that agreed to share them with your group. Counts and totals only, no student or staff records.')}
      />

      {mine.isLoading ? (
        <SkeletonRows rows={3} />
      ) : mine.isError ? (
        <ErrorState onRetry={() => mine.refetch()} />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<Network className="w-6 h-6" />}
          title={t('You are not in a school group')}
          description={t('The PeopleNIT team adds group members. Ask them if your trust or chain needs one.')}
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
            {groups.length > 1 && (
              <Select
                label={t('Group')}
                value={groupId ?? ''}
                onChange={(e) => set('group', e.target.value)}
                options={groups.map((g) => ({ value: g.id, label: g.name }))}
                containerClassName="sm:w-64"
              />
            )}
            <Input label={t('From')} type="date" value={from} onChange={(e) => set('from', e.target.value)} containerClassName="sm:w-44" />
            <Input label={t('To')} type="date" value={to} onChange={(e) => set('to', e.target.value)} containerClassName="sm:w-44" />
            {d && (
              <p className="text-sm text-slate-500 dark:text-slate-400 sm:pb-2.5">
                {t('Money collected and admissions: {from} to {to}', { from: formatDate(d.range.from), to: formatDate(d.range.to) })}
              </p>
            )}
          </div>

          {dash.isLoading ? (
            <SkeletonStatGrid />
          ) : dash.isError ? (
            <ErrorState onRetry={() => dash.refetch()} />
          ) : d ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard label={t('Students')} value={formatNumber(d.totals.students)} hint={t('{n} schools', { n: formatNumber(d.schools.length) })} />
                <StatCard label={t('Attendance today')} value={pct(d.totals.attendanceTodayPct)} />
                <StatCard label={t('Collected')} value={formatCurrency(d.totals.collected)} />
                <StatCard label={t('Overdue')} value={formatCurrency(d.totals.overdue)} tone="danger" />
              </div>

              {d.schools.length === 0 ? (
                <EmptyState
                  title={t('No school is sharing yet')}
                  description={t('A school appears here once its admin accepts the invitation in Settings.')}
                />
              ) : (
                <Table>
                  <TableHead>
                    <TableHeaderCell>{t('School')}</TableHeaderCell>
                    {cols.map((c) => (
                      <TableHeaderCell key={c.key} className="text-right">{c.label}</TableHeaderCell>
                    ))}
                  </TableHead>
                  <tbody>
                    {d.schools.map((s, i) => (
                      <TableRow key={s.institutionId} index={i}>
                        <TableCell className="font-medium text-slate-900 dark:text-white">{s.name}</TableCell>
                        {cols.map((c) => (
                          <TableCell key={c.key} className="text-right tabular-nums">{c.fmt(s)}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                    <tr className="border-t-2 border-slate-200 dark:border-white/10 font-semibold">
                      <TableCell>{t('Total')}</TableCell>
                      {cols.map((c) => (
                        <TableCell key={c.key} className="text-right tabular-nums">{c.fmt(d.totals)}</TableCell>
                      ))}
                    </tr>
                  </tbody>
                </Table>
              )}
            </>
          ) : null}
        </>
      )}
    </div>
  );
};

export default GroupDashboardPage;
