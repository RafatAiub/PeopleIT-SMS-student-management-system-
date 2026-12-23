import React from 'react';
import toast from 'react-hot-toast';
import { Download, Wallet } from 'lucide-react';
import { Button, Card, ErrorState, Input, PageHeader, SkeletonRows, Table, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency, formatNumber, useT } from '@/i18n';
import { useCan } from '@/hooks/usePermissions';
import { apiMessage, downloadTutorPayCsv, useTutorPay } from './coaching.api';

// =============================================================================
// Coaching → Tutor pay (/coaching/tutor-pay): what each tutor earns this month
// from their batches. Report only — pay it through HR & Payroll as usual.
// =============================================================================

const thisMonth = () => new Date().toISOString().slice(0, 7);

const TutorPayPage: React.FC = () => {
  const t = useT();
  const [month, setMonth] = React.useState(thisMonth);
  const report = useTutorPay(month);
  const canExport = useCan('coaching', 'export');
  const [busy, setBusy] = React.useState(false);

  const download = async () => {
    setBusy(true);
    try {
      await downloadTutorPayCsv(month);
    } catch (e) {
      toast.error(apiMessage(e, t('Could not download.')));
    } finally {
      setBusy(false);
    }
  };

  const payLabel = (type: string, rate: number) =>
    type === 'FIXED'
      ? t('{amount} fixed', { amount: formatCurrency(rate) })
      : type === 'PER_SESSION' || type === 'PER_HOUR'
        ? t('Paid from sessions (see Tutor payouts)')
        : t('{amount} per student', { amount: formatCurrency(rate) });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Tutor pay')}
        description={t('Monthly pay per batch: a fixed amount, or a rate for every student enrolled during the month. Pay it through HR & Payroll.')}
        actions={canExport ? <Button variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={download} isLoading={busy}>{t('Download CSV')}</Button> : undefined}
      />
      <Input label={t('Month')} type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} containerClassName="w-full sm:w-56" />
      {report.isLoading ? (
        <SkeletonRows rows={4} />
      ) : report.isError ? (
        <ErrorState onRetry={() => report.refetch()} />
      ) : !report.data || report.data.rows.length === 0 ? (
        <EmptyState icon={<Wallet className="w-6 h-6" />} title={t('No tutor pay this month')} description={t('Set a pay type and rate on a batch with a teacher to see it here.')} />
      ) : (
        <>
          <Card className="p-4 flex items-center justify-between">
            <span className="text-sm text-slate-600 dark:text-slate-400">{t('Total for the month')}</span>
            <span className="text-xl font-bold tabular-nums">{formatCurrency(report.data.total)}</span>
          </Card>
          {report.data.rows.map((row) => (
            <section key={row.teacherId} className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">{row.teacherName}</h2>
                <span className="font-semibold tabular-nums">{formatCurrency(row.total)}</span>
              </div>
              <Table>
                <TableHead>
                  <TableHeaderCell>{t('Batch')}</TableHeaderCell>
                  <TableHeaderCell>{t('Rate')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('Students')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('Amount')}</TableHeaderCell>
                </TableHead>
                <tbody>
                  {row.batches.map((b) => (
                    <TableRow key={b.batchId}>
                      <TableCell>
                        <span className="font-medium">{b.name}</span>
                        <span className="block text-xs text-slate-500">{b.course}</span>
                      </TableCell>
                      <TableCell>{payLabel(b.payType, b.rate)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatNumber(b.activeStudents)}</TableCell>
                      <TableCell className="text-right tabular-nums font-semibold">{formatCurrency(b.amount)}</TableCell>
                    </TableRow>
                  ))}
                </tbody>
              </Table>
            </section>
          ))}
        </>
      )}
    </div>
  );
};

export default TutorPayPage;
