import React from 'react';
import { Link } from 'react-router-dom';
import { Layers, MessageSquareText, Plus } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Input, PageHeader, Select, SkeletonRows } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency, formatNumber, useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { useCan } from '@/hooks/usePermissions';
import { useBatches, type Batch } from './coaching.api';
import BatchFormModal, { DAY_LABELS } from './BatchFormModal';
import ReminderDialog from './ReminderDialog';

// =============================================================================
// Coaching → Batches (/coaching). Gated by <ProtectedRoute module="coaching">.
// =============================================================================

export const SETUP_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT'];
export const DESK_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT'];

export function scheduleText(b: Pick<Batch, 'days' | 'startTime' | 'endTime'>, t: (k: string) => string): string {
  const days = b.days.map((d) => t(DAY_LABELS[d])).join(', ');
  const time = b.startTime ? `${b.startTime}${b.endTime ? `–${b.endTime}` : ''}` : '';
  return [days, time].filter(Boolean).join(' · ');
}

export const SeatBadge: React.FC<{ b: Pick<Batch, 'seatLimit' | 'activeCount' | 'seatsLeft'> }> = ({ b }) => {
  const t = useT();
  if (b.seatLimit == null) return <Badge variant="neutral">{t('{n} enrolled', { n: formatNumber(b.activeCount) })}</Badge>;
  const full = b.seatsLeft === 0;
  return (
    <Badge variant={full ? 'warning' : 'neutral'}>
      {full ? t('Full') : t('{a} of {b} seats', { a: formatNumber(b.activeCount), b: formatNumber(b.seatLimit) })}
    </Badge>
  );
};

const BatchesPage: React.FC = () => {
  const t = useT();
  const role = useAuthStore((s) => s.user?.role) ?? '';
  const right = useCan('coaching', 'create');
  const canCreate = SETUP_ROLES.includes(role) && right;
  const editRight = useCan('coaching', 'edit');
  const canRemind = DESK_ROLES.includes(role) && editRight;
  const [remindOpen, setRemindOpen] = React.useState(false);
  const [status, setStatus] = React.useState<'active' | 'archived' | 'all'>('active');
  const [search, setSearch] = React.useState('');
  const batches = useBatches(status, search.trim());
  const [formOpen, setFormOpen] = React.useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Batches')}
        description={t('Courses, timings, seats and course fees. One student can join several batches.')}
        actions={
          canCreate || canRemind ? (
            <div className="flex flex-wrap gap-2">
              {canRemind && (
                <Button variant="secondary" leftIcon={<MessageSquareText className="w-4 h-4" />} onClick={() => setRemindOpen(true)}>{t('Fee reminders')}</Button>
              )}
              {canCreate && <Button variant="brand" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setFormOpen(true)}>{t('New batch')}</Button>}
            </div>
          ) : undefined
        }
      />
      <div className="flex flex-wrap gap-3 items-end">
        <Input label={t('Search')} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Batch or course')} containerClassName="w-full sm:w-64" />
        <Select
          label={t('Show')}
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          options={[{ value: 'active', label: t('Running') }, { value: 'archived', label: t('Archived') }, { value: 'all', label: t('All') }]}
        />
      </div>
      {batches.isLoading ? (
        <SkeletonRows rows={5} />
      ) : batches.isError ? (
        <ErrorState onRetry={() => batches.refetch()} />
      ) : (batches.data ?? []).length === 0 ? (
        <EmptyState
          icon={<Layers className="w-6 h-6" />}
          title={t('No batches yet')}
          description={t('Create a batch for each course and time slot, then enrol students into it.')}
          action={canCreate ? <Button onClick={() => setFormOpen(true)}>{t('New batch')}</Button> : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(batches.data ?? []).map((b) => (
            <Link key={b.id} to={`/coaching/batches/${b.id}`} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded-2xl">
              <Card className="h-full p-4 hover:border-slate-400 dark:hover:border-white/20 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{b.name}</p>
                    <p className="text-sm text-slate-600 dark:text-slate-400 truncate">{b.course}</p>
                  </div>
                  <SeatBadge b={b} />
                </div>
                <dl className="mt-3 space-y-1 text-sm text-slate-600 dark:text-slate-400">
                  <div className="flex gap-2"><dt className="sr-only">{t('Teacher')}</dt><dd>{b.teacher?.name || t('No teacher yet')}</dd></div>
                  <div className="flex gap-2"><dt className="sr-only">{t('Schedule')}</dt><dd>{scheduleText(b, t) || t('No schedule set')}</dd></div>
                  <div className="flex gap-2">
                    <dt className="sr-only">{t('Course fee')}</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(b.feeAmount)}
                      <span className="ml-1 font-normal text-slate-500">
                        {b.feeType === 'INSTALMENTS' ? t('in {n} instalments', { n: formatNumber(b.instalments?.length ?? 0) }) : t('one-time')}
                      </span>
                    </dd>
                  </div>
                </dl>
                {!b.isActive && <Badge variant="neutral" className="mt-3">{t('Archived')}</Badge>}
                {b.isActive && b.smsReminders && <Badge variant="neutral" className="mt-3">{t('SMS reminders on')}</Badge>}
              </Card>
            </Link>
          ))}
        </div>
      )}
      <BatchFormModal batch={null} open={formOpen} onClose={() => setFormOpen(false)} />
      {canRemind && <ReminderDialog open={remindOpen} onClose={() => setRemindOpen(false)} />}
    </div>
  );
};

export default BatchesPage;
