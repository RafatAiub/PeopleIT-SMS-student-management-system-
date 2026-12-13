import React from 'react';
import { ErrorState, PageHeader, SkeletonText } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { ChildSwitcher } from '../fees/ChildSwitcher';
import { useLinkedChildren } from '../fees/hooks';
import { useMyHifz } from './hifz.api';
import { ProgressView } from './shared';

// =============================================================================
// T15 - "My Hifz" for students (self) and guardians (child switcher).
// Gated by <ProtectedRoute module="islamic.hifz"> in App.tsx.
// =============================================================================

const MyHifz: React.FC = () => {
  const t = useT();
  const role = useAuthStore((s) => s.user?.role);
  const isGuardian = role === 'GUARDIAN';
  const children = useLinkedChildren(isGuardian);
  const [childId, setChildId] = React.useState<string | null>(null);
  // B106: with no child picked, the server opens on a Hifz-enrolled child;
  // the switcher then follows the child it returned.
  const q = useMyHifz(isGuardian ? childId ?? undefined : undefined);
  React.useEffect(() => {
    if (isGuardian && !childId && q.data?.student?.id) setChildId(q.data.student.id);
  }, [isGuardian, childId, q.data]);
  const waitingForChild = isGuardian && children.isLoading;
  const noChildren = isGuardian && !children.isLoading && (children.data ?? []).length === 0;

  return (
    <div className="space-y-6">
      <PageHeader title={t('My Hifz')} description={t('Para progress, recent lessons and teacher notes.')} />
      {isGuardian && <ChildSwitcher items={children.data ?? []} selectedId={childId} onSelect={setChildId} />}
      {noChildren ? (
        <EmptyState title={t('No linked children')} description={t('Ask the school to link your child to your account.')} />
      ) : waitingForChild || q.isLoading ? (
        <SkeletonText lines={8} />
      ) : q.isError || !q.data ? (
        <ErrorState title={t('Could not load Hifz progress')} onRetry={() => q.refetch()} />
      ) : !q.data.enrollment && q.data.recent.length === 0 && q.data.memorizedParas === 0 ? (
        <EmptyState title={t('Nothing here yet')} description={t('Hifz progress appears here once a teacher records lessons.')} />
      ) : (
        <ProgressView progress={q.data} />
      )}
    </div>
  );
};

export default MyHifz;
