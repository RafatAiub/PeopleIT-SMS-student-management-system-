import React from 'react';
import { Card, CardHeader, ErrorState, SkeletonText } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { useT } from '@/i18n';
import { apiErrorMessage, useStudentMeetings } from './appointments.api';
import { PlaceLine, StatusBadge, dayLabel, useDigits } from './shared';

/** Student profile → Meetings tab (staff only; rendered only while the module is on). */
const StudentMeetingsTab: React.FC<{ studentId: string }> = ({ studentId }) => {
  const t = useT();
  const digits = useDigits();
  const q = useStudentMeetings(studentId);
  if (q.isLoading) return <SkeletonText lines={5} />;
  if (q.isError) return <ErrorState title={apiErrorMessage(q.error, t('Could not load meetings'))} onRetry={() => q.refetch()} />;
  if (!q.data || q.data.length === 0) return <EmptyState title={t('No parent–teacher meetings yet')} />;
  return (
    <Card>
      <CardHeader title={t('Parent–teacher meetings')} description={t('Private notes are visible to staff only.')} />
      <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/6">
        {q.data.map((m) => (
          <li key={m.id} className="py-3 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900 dark:text-white">
                {dayLabel(m.date)} · <span className="tabular-nums">{digits(m.startTime)}</span>
              </span>
              <span className="text-sm text-slate-600 dark:text-slate-300">{m.teacher.name}</span>
              <StatusBadge status={m.status} />
            </div>
            {(m.guardian?.name || m.bookedBy) && <p className="text-sm text-slate-600 dark:text-slate-300">{t('Booked by')}: {m.guardian?.name ?? m.bookedBy}</p>}
            {m.reason && <p className="text-sm">{t('Reason')}: {t(m.reason)}</p>}
            <PlaceLine mode={m.mode} location={m.location} meetingUrl={m.meetingUrl} />
            {m.staffNote && <p className="text-sm whitespace-pre-line rounded-lg bg-slate-50 dark:bg-white/5 p-2">{m.staffNote}</p>}
          </li>
        ))}
      </ul>
    </Card>
  );
};

export default StudentMeetingsTab;
