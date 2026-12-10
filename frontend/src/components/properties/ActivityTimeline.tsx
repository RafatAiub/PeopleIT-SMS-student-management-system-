import React from 'react';
import { History, FileUp, FileX, Pencil, PlusCircle, StickyNote, RefreshCw } from 'lucide-react';
import { Button, Skeleton } from '@/components/ui';
import { formatDate, useLocaleStore, useT } from '@/i18n';
import { usePropertyDefinitions, useRecordActivity } from '@/lib/properties.api';
import type { RecordActivityItem } from '@/lib/properties';
import { useDisplayValue } from './PropertyValuesView';

// =============================================================================
// Shared record timeline (RecordActivity): property changes, documents,
// status changes, notes. Newest first.
// =============================================================================

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  created: PlusCircle,
  property_changed: Pencil,
  document_uploaded: FileUp,
  document_deleted: FileX,
  status_changed: RefreshCw,
  note: StickyNote,
};

export function relativeTime(iso: string, now: Date, t: (k: string, v?: Record<string, string | number>) => string): string {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return t('just now');
  if (min < 60) return t('{n} min ago', { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t('{n} h ago', { n: h });
  const d = Math.floor(h / 24);
  if (d < 7) return t('{n} days ago', { n: d });
  return formatDate(iso);
}

export const ActivityTimeline: React.FC<{ entityType: string; entityId: string | undefined; title?: string | null; className?: string }> = ({
  entityType,
  entityId,
  title,
  className,
}) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const display = useDisplayValue();
  const { data = [], isLoading, isError, refetch, isFetching } = useRecordActivity(entityType, entityId);
  // Definitions give option labels (select/radio/multiselect) for old/new values.
  const { data: defsData } = usePropertyDefinitions(entityType);
  const defByKey = React.useMemo(() => new Map((defsData?.definitions ?? []).map((d) => [d.key, d])), [defsData]);
  const now = new Date();
  const heading = title === undefined ? t('Activity') : title;

  const describe = (a: RecordActivityItem): React.ReactNode => {
    if (a.action === 'property_changed') {
      const name = (lang === 'bn' && a.fieldLabelBn) || a.fieldLabel || a.field || '';
      const known = a.field ? defByKey.get(a.field) : undefined;
      const def = known ?? ({ type: a.fieldType ?? 'text', options: [], validation: null } as const);
      const from = display(def as never, a.oldValue);
      const to = display(def as never, a.newValue);
      if (!from) return t('{name} set to {to}', { name, to: to || '—' });
      if (!to) return t('{name} cleared (was {from})', { name, from });
      return t('{name} changed from {from} to {to}', { name, from, to });
    }
    return a.summary ? t(a.summary) : t(a.action);
  };

  return (
    <section className={className ?? 'space-y-3'} aria-label={heading ?? t('Activity')}>
      {heading && (
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <History className="w-4 h-4 text-slate-500" aria-hidden />
          {heading}
        </h3>
      )}
      {isLoading ? (
        <Skeleton className="h-20 w-full rounded-xl" />
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2.5">
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('Could not load the activity.')}</p>
          <Button variant="outline" size="sm" isLoading={isFetching} onClick={() => refetch()} className="pointer-coarse:h-11">
            {t('Retry')}
          </Button>
        </div>
      ) : data.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('No activity yet. Changes to properties will show here.')}</p>
      ) : (
        <ol className="relative border-l border-slate-200 dark:border-white/10 ml-2 space-y-4">
          {data.map((a) => {
            const Icon = ICONS[a.action] ?? History;
            return (
              <li key={a.id} className="ml-4">
                <span className="absolute -left-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-white dark:bg-slate-900 ring-1 ring-slate-200 dark:ring-white/10">
                  <Icon className="w-3 h-3 text-slate-500" aria-hidden />
                </span>
                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100 break-words">{describe(a)}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {a.actorName ?? t('System')} ·{' '}
                  <time dateTime={a.createdAt} title={formatDate(a.createdAt, true)}>
                    {relativeTime(a.createdAt, now, t)}
                  </time>
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};

export default ActivityTimeline;
