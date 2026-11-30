import React from 'react';
import toast from 'react-hot-toast';
import { Download, Printer } from 'lucide-react';
import { Button, Card, ErrorState, Input, Select, Skeleton, SkeletonText } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatNumber, useLocale, useT } from '@/i18n';
import { useCan } from '@/hooks/usePermissions';
import { apiMessage, downloadMonthlyCsv, useHalaqas, useHifzSettings, useMonthlyReport } from '../hifz.api';
import { monthKeyOf, todayKey } from '../hifz.logic';

// =============================================================================
// Hifz -> Reports: monthly table per halaqa, CSV export and a print view
// (controls are hidden when printing).
// =============================================================================

const ReportsTab: React.FC = () => {
  const t = useT();
  const { lang, timeZone } = useLocale();
  const canExport = useCan('hifz', 'export');
  const halaqas = useHalaqas();
  const settings = useHifzSettings();
  const [halaqaId, setHalaqaId] = React.useState('');
  const [month, setMonth] = React.useState(() => monthKeyOf(todayKey(timeZone)));
  const [exporting, setExporting] = React.useState(false);
  React.useEffect(() => {
    if (!halaqaId && halaqas.data && halaqas.data.length > 0) setHalaqaId(halaqas.data[0].id);
  }, [halaqas.data, halaqaId]);
  const report = useMonthlyReport(halaqaId || undefined, month);
  const grades = settings.data?.grades ?? [];
  const halaqa = (halaqas.data ?? []).find((h) => h.id === halaqaId);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadMonthlyCsv(halaqaId, month);
    } catch (e) {
      toast.error(apiMessage(e, t('Could not export. Please try again.')));
    } finally {
      setExporting(false);
    }
  };

  if (halaqas.isLoading) return <Skeleton className="h-40 rounded-2xl" />;
  if (halaqas.isError) return <ErrorState title={t('Could not load halaqas')} onRetry={() => halaqas.refetch()} />;
  if ((halaqas.data ?? []).length === 0) return <EmptyState title={t('No halaqas yet')} description={t('Reports appear once a halaqa has recorded lessons.')} />;

  const th = 'px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 text-right whitespace-nowrap';
  const td = 'px-3 py-2 text-sm tabular-nums text-right whitespace-nowrap';

  return (
    <div className="space-y-4">
      <Card className="print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <Select
            label={t('Halaqa')}
            value={halaqaId}
            onChange={(e) => setHalaqaId(e.target.value)}
            options={(halaqas.data ?? []).map((h) => ({ value: h.id, label: lang === 'bn' && h.nameBn ? h.nameBn : h.name }))}
          />
          <Input label={t('Month')} type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          <div className="flex gap-2">
            {canExport && (
              <Button variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={exportCsv} isLoading={exporting} disabled={!halaqaId}>
                {t('Export CSV')}
              </Button>
            )}
            <Button variant="secondary" leftIcon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>{t('Print')}</Button>
          </div>
        </div>
      </Card>

      <div>
        <h2 className="hidden print:block text-lg font-bold mb-2">
          {t('Hifz monthly report')} - {halaqa?.name} - {month}
        </h2>
        {report.isLoading ? (
          <SkeletonText lines={6} />
        ) : report.isError ? (
          <ErrorState title={t('Could not load the report')} onRetry={() => report.refetch()} />
        ) : (report.data?.rows ?? []).length === 0 ? (
          <EmptyState title={t('Nothing to report for this month')} description={t('Record daily lessons and they will be summarised here.')} />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/8">
            <table className="min-w-full">
              <thead className="bg-slate-50 dark:bg-white/4">
                <tr>
                  <th className={`${th} !text-left`}>{t('Student')}</th>
                  <th className={th}>{t('Present')}</th>
                  <th className={th}>{t('Absent')}</th>
                  <th className={th}>{t('Sabaq days')}</th>
                  <th className={th}>{t('New ayahs')}</th>
                  <th className={th}>{t('Paras completed')}</th>
                  <th className={th}>{t('Avg mistakes')}</th>
                  {grades.map((g) => <th key={g.key} className={th}>{lang === 'bn' && g.labelBn ? g.labelBn : g.label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/6">
                {report.data!.rows.map((r) => (
                  <tr key={r.student.id}>
                    <td className="px-3 py-2 text-sm font-medium text-slate-900 dark:text-white whitespace-nowrap">{r.student.name}</td>
                    <td className={td}>{formatNumber(r.daysPresent)}</td>
                    <td className={td}>{formatNumber(r.daysAbsent)}</td>
                    <td className={td}>{formatNumber(r.sabaqDays)}</td>
                    <td className={td}>{formatNumber(r.newAyahs)}</td>
                    <td className={td}>{formatNumber(r.parasCompleted)}</td>
                    <td className={td}>{formatNumber(r.avgMistakes, { maximumFractionDigits: 1 })}</td>
                    {grades.map((g) => <td key={g.key} className={td}>{formatNumber(r.grades?.[g.key] ?? 0)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReportsTab;
