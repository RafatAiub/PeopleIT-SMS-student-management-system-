import React from 'react';
import { ChevronRight } from 'lucide-react';
import { Avatar, Badge, Card, Drawer, ErrorState, Select, Skeleton, SkeletonText } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatNumber, useLocale, useT } from '@/i18n';
import { useCan } from '@/hooks/usePermissions';
import { useHalaqaStudents, useHalaqas, useProgress, type RosterRow } from '../hifz.api';
import { clampPercent } from '../hifz.logic';
import { ProgressView } from '../shared';

// =============================================================================
// Hifz -> Students: halaqa roster with percent and memorized paras. Opening a
// student shows the progress drawer (para grid, heatmap, pace, recent lessons).
// =============================================================================

const ProgressDrawer: React.FC<{ row: RosterRow | null; onClose: () => void; canEdit: boolean }> = ({ row, onClose, canEdit }) => {
  const t = useT();
  const q = useProgress(row?.studentId);
  return (
    <Drawer isOpen={!!row} onClose={onClose} width="lg" title={row?.student.name} description={t('Hifz progress')}>
      {q.isLoading ? (
        <SkeletonText lines={8} />
      ) : q.isError || !q.data ? (
        <ErrorState title={t('Could not load progress')} onRetry={() => q.refetch()} />
      ) : (
        <ProgressView progress={q.data} canEditParas={canEdit} />
      )}
    </Drawer>
  );
};

const StudentsTab: React.FC = () => {
  const t = useT();
  const { lang } = useLocale();
  const canEdit = useCan('hifz', 'edit');
  const halaqas = useHalaqas(true);
  const [halaqaId, setHalaqaId] = React.useState('');
  const [open, setOpen] = React.useState<RosterRow | null>(null);
  React.useEffect(() => {
    if (!halaqaId && halaqas.data && halaqas.data.length > 0) setHalaqaId(halaqas.data[0].id);
  }, [halaqas.data, halaqaId]);
  const roster = useHalaqaStudents(halaqaId || undefined);

  if (halaqas.isLoading) return <Skeleton className="h-40 rounded-2xl" />;
  if (halaqas.isError) return <ErrorState title={t('Could not load halaqas')} onRetry={() => halaqas.refetch()} />;
  if ((halaqas.data ?? []).length === 0) {
    return <EmptyState title={t('No halaqas yet')} description={t('Create a halaqa and add students in the Halaqas tab.')} />;
  }

  return (
    <div className="space-y-4">
      <Card>
        <Select
          label={t('Halaqa')}
          value={halaqaId}
          onChange={(e) => setHalaqaId(e.target.value)}
          options={(halaqas.data ?? []).map((h) => ({ value: h.id, label: lang === 'bn' && h.nameBn ? h.nameBn : h.name }))}
        />
      </Card>

      {roster.isLoading ? (
        <SkeletonText lines={6} />
      ) : roster.isError ? (
        <ErrorState title={t('Could not load students')} onRetry={() => roster.refetch()} />
      ) : (roster.data ?? []).length === 0 ? (
        <EmptyState title={t('No students in this halaqa')} description={t('Add students to the halaqa in the Halaqas tab.')} />
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {roster.data!.map((r) => {
            const pct = clampPercent(r.percent);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setOpen(r)}
                  className="w-full text-left rounded-2xl border border-slate-200 dark:border-white/8 bg-white dark:bg-white/3 p-3 flex items-center gap-3 hover:border-primary-600/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                >
                  <Avatar name={r.student.name} src={r.student.photo ?? undefined} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">{r.student.name}</span>
                      {r.status !== 'ACTIVE' && <Badge variant="neutral">{t(r.status === 'PAUSED' ? 'Paused' : r.status === 'COMPLETED' ? 'Completed' : 'Left')}</Badge>}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {[r.student.className, r.student.sectionName].filter(Boolean).join(' - ')}
                    </span>
                    <span className="mt-1.5 flex items-center gap-2">
                      <span className="h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-white/8 overflow-hidden">
                        <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="text-xs tabular-nums text-slate-600 dark:text-slate-300">{formatNumber(pct)}%</span>
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block text-lg font-bold tabular-nums text-slate-900 dark:text-white">{formatNumber(r.memorizedParas)}<span className="text-xs font-normal text-slate-500">/30</span></span>
                    <span className="block text-xs text-slate-500">{t('paras')}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ProgressDrawer row={open} onClose={() => setOpen(null)} canEdit={canEdit} />
    </div>
  );
};

export default StudentsTab;
