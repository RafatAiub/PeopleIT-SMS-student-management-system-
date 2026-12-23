import React, { useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, ErrorState, Input, Modal, Select, Skeleton } from '@/components/ui';
import { formatDate, useT } from '@/i18n';
import { useCronPreview } from '@/pages/analytics/analytics.queries';
import { buildCron, DEFAULT_CRON_PARTS, WEEKDAY_NAMES, type CronParts, type Frequency } from '@/pages/analytics/cronBuilder';
import { useBuilderRecipients, useCreateBuilderSchedule, type SavedReport } from './reportBuilder.api';

// Report builder → "Email on a schedule" for a saved custom report.
// Recipients are picked from a list of staff who may see the report's source
// (spec decision 8): no free-typed addresses. The server re-checks (422).

const MAX_RECIPIENTS = 20;

interface Props {
  isOpen: boolean;
  onClose: () => void;
  report: SavedReport | null;
}

export const ScheduleReportModal: React.FC<Props> = ({ isOpen, onClose, report }) => {
  const t = useT();
  const recipientsQ = useBuilderRecipients(report?.source ?? null, isOpen);
  const save = useCreateBuilderSchedule();
  const [parts, setParts] = useState<CronParts>(DEFAULT_CRON_PARTS);
  const [recipients, setRecipients] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setParts(DEFAULT_CRON_PARTS);
    setRecipients([]);
    setSearch('');
    setError('');
  }, [isOpen]);

  const cron = buildCron(parts);
  const preview = useCronPreview(cron, isOpen);
  const set = (patch: Partial<CronParts>) => setParts((p) => ({ ...p, ...patch }));
  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (recipientsQ.data ?? []).filter((r) => !s || r.name.toLowerCase().includes(s) || r.email.includes(s));
  }, [recipientsQ.data, search]);
  const toggle = (email: string) =>
    setRecipients((prev) => (prev.includes(email) ? prev.filter((e) => e !== email) : prev.length >= MAX_RECIPIENTS ? prev : [...prev, email]));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!report) return;
    if (recipients.length === 0) return setError(t('Add at least one recipient'));
    if (preview.isError) return setError(t('Invalid schedule'));
    save.mutate({ savedViewId: report.id, cron, recipients, isActive: true }, { onSuccess: onClose });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={t('Email this report on a schedule')}
      description={report ? t('“{name}” is emailed as a CSV file to the staff you pick.', { name: report.name }) : undefined}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" form="rb-schedule-form" isLoading={save.isPending}>{t('Save schedule')}</Button>
        </div>
      }
    >
      <form id="rb-schedule-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select
            id="rb-schedule-frequency"
            label={t('Frequency')}
            value={parts.frequency}
            onChange={(e) => set({ frequency: e.target.value as Frequency, custom: cron })}
            options={[
              { value: 'daily', label: t('Daily') },
              { value: 'weekly', label: t('Weekly') },
              { value: 'monthly', label: t('Monthly') },
            ]}
          />
          {parts.frequency === 'weekly' && (
            <Select
              id="rb-schedule-weekday"
              label={t('Day')}
              value={String(parts.weekday)}
              onChange={(e) => set({ weekday: Number(e.target.value) })}
              options={WEEKDAY_NAMES.map((d, i) => ({ value: String(i), label: t(d) }))}
            />
          )}
          {parts.frequency === 'monthly' && (
            <Select
              id="rb-schedule-dom"
              label={t('Day of month')}
              value={String(parts.dayOfMonth)}
              onChange={(e) => set({ dayOfMonth: Number(e.target.value) })}
              options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
            />
          )}
          <Input id="rb-schedule-time" type="time" label={t('Time')} value={parts.time} onChange={(e) => set({ time: e.target.value || '08:00' })} />
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-white/10 p-3 text-sm">
          <p className="font-medium text-slate-700 dark:text-slate-200">{t('Next runs')}</p>
          {preview.isLoading ? (
            <Skeleton className="h-4 w-48 mt-2" />
          ) : preview.isError ? (
            <p className="mt-1 text-red-600 dark:text-red-300">{t('Invalid schedule')}</p>
          ) : (
            <ul className="mt-1 text-slate-600 dark:text-slate-300 space-y-0.5">
              {(preview.data?.runs ?? []).map((r) => (
                <li key={r}>{formatDate(r, true)}</li>
              ))}
            </ul>
          )}
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {t('Recipients')} <span className="text-slate-500 dark:text-slate-400 font-normal">({recipients.length}/{MAX_RECIPIENTS})</span>
          </legend>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('Only staff who are allowed to see this data are listed.')}</p>
          <Input id="rb-recipient-search" placeholder={t('Search staff by name or email')} value={search} onChange={(e) => setSearch(e.target.value)} />
          {recipientsQ.isError ? (
            <ErrorState compact message={t('Could not load staff.')} onRetry={() => recipientsQ.refetch()} />
          ) : recipientsQ.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
              {shown.length === 0 ? (
                <p className="p-3 text-sm text-slate-500 dark:text-slate-400">{t('No staff match your search.')}</p>
              ) : (
                shown.map((r) => (
                  <div key={r.id} className="px-3 py-2">
                    <Checkbox
                      id={`rb-recipient-${r.id}`}
                      label={r.name}
                      description={`${r.email} · ${t(r.role)}`}
                      checked={recipients.includes(r.email)}
                      disabled={!recipients.includes(r.email) && recipients.length >= MAX_RECIPIENTS}
                      onChange={() => toggle(r.email)}
                    />
                  </div>
                ))
              )}
            </div>
          )}
          {error && <p className="text-xs text-red-600 dark:text-red-300" role="alert">{error}</p>}
        </fieldset>
      </form>
    </Modal>
  );
};

export default ScheduleReportModal;
