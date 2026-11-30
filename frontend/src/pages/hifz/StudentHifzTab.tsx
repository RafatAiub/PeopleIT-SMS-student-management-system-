import React from 'react';
import { ErrorState, SkeletonText } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { useT } from '@/i18n';
import { useCan } from '@/hooks/usePermissions';
import { useProgress } from './hifz.api';
import { ProgressView } from './shared';

/** Student profile -> Hifz tab (rendered only while the module is on). */
const StudentHifzTab: React.FC<{ studentId: string }> = ({ studentId }) => {
  const t = useT();
  const canEdit = useCan('hifz', 'edit');
  const q = useProgress(studentId);
  if (q.isLoading) return <SkeletonText lines={8} />;
  if (q.isError) return <ErrorState title={t('Could not load progress')} onRetry={() => q.refetch()} />;
  if (!q.data) return <EmptyState title={t('Nothing here yet')} />;
  if (!q.data.enrollment && q.data.recent.length === 0 && q.data.memorizedParas === 0) {
    return <EmptyState title={t('Not in a Hifz halaqa')} description={t('Add this student to a halaqa in Hifz -> Halaqas to start tracking.')} />;
  }
  return (
    <div className="space-y-4">
      {q.data.enrollment && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t('Halaqa')}: <span className="font-semibold text-slate-900 dark:text-white">{q.data.enrollment.halaqa.name}</span>
          {q.data.enrollment.halaqa.teacher ? ` - ${q.data.enrollment.halaqa.teacher.name}` : ''}
        </p>
      )}
      <ProgressView progress={q.data} canEditParas={canEdit} />
    </div>
  );
};

export default StudentHifzTab;
