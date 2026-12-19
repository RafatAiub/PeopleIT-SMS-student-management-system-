// Pricing and plans (2026-12-19): the super-admin's money box at the top of
// the dashboard: who pays, who is free, what is expected and overdue this
// month, and the schools asking to upgrade (one click to the paid plan).
import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Banknote, Building2, Clock, AlertTriangle, ArrowUpCircle, School } from 'lucide-react';
import { Button, Card, CardHeader, StatCard, Checkbox } from '@/components/ui';
import { usePlatformSummary, useUpgradeRequests, useUpgradeInstitution, type UpgradeRequestRow } from '@/api/pricing.api';
import { apiErrorMessage } from '@/lib/properties.api';
import { taka } from '@/lib/pricing';
import { formatDate, useT } from '@/i18n';

const RequestRow: React.FC<{ row: UpgradeRequestRow }> = ({ row }) => {
  const t = useT();
  const upgrade = useUpgradeInstitution();
  const [firstMonthFree, setFirstMonthFree] = useState(true);

  const onUpgrade = async () => {
    try {
      await upgrade.mutateAsync({ institutionId: row.institutionId, firstMonthFree });
      toast.success(t('School upgraded to the paid plan'));
    } catch (e) {
      toast.error(apiErrorMessage(e, t('Could not save. Try again.')));
    }
  };

  const contact = row.requesterPhone || row.institutionPhone || row.requesterEmail;
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-semibold text-slate-900 dark:text-white">{row.institutionName}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {row.requestedBy ? t('Requested by {name}', { name: row.requestedBy }) : null}
          {contact ? ` · ${contact}` : null}
          {` · ${formatDate(row.createdAt)}`}
        </p>
        {row.note && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{row.note}</p>}
      </div>
      <div className="flex flex-shrink-0 items-center gap-4">
        <Checkbox label={t('First month free')} checked={firstMonthFree} onChange={(e) => setFirstMonthFree(e.target.checked)} />
        <Button size="sm" onClick={onUpgrade} isLoading={upgrade.isPending} disabled={upgrade.isPending}>
          {t('Upgrade to paid')}
        </Button>
      </div>
    </li>
  );
};

export const PlatformMoneySummary: React.FC = () => {
  const t = useT();
  const { data: s } = usePlatformSummary();
  const { data: requests } = useUpgradeRequests();

  if (!s) return null;

  return (
    <section aria-label={t('Money this month')} className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label={t('Expected this month')} value={taka(s.expectedThisMonth)} icon={<Banknote />} tone="neutral" hint={s.period} />
        <StatCard label={t('Overdue')} value={taka(s.overdueAmount)} icon={<AlertTriangle />} tone={s.overdueAmount > 0 ? 'danger' : 'neutral'} />
        <StatCard label={t('Paying schools')} value={s.payingSchools} icon={<Building2 />} tone="neutral" />
        <StatCard label={t('Free schools')} value={s.freeSchools} icon={<School />} tone="neutral" />
        <StatCard label={t('Trials ending in 7 days')} value={s.trialsEndingSoon} icon={<Clock />} tone={s.trialsEndingSoon > 0 ? 'warning' : 'neutral'} />
        <StatCard label={t('Upgrade requests')} value={s.openUpgradeRequests} icon={<ArrowUpCircle />} tone="neutral" />
      </div>

      {requests && requests.length > 0 && (
        <Card>
          <CardHeader title={t('Upgrade requests')} />
          <ul className="divide-y divide-slate-200 dark:divide-white/10">
            {requests.map((r) => <RequestRow key={r.id} row={r} />)}
          </ul>
        </Card>
      )}
    </section>
  );
};

export default PlatformMoneySummary;
