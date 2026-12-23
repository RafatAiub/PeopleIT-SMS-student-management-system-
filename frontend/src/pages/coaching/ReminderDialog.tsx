import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Modal } from '@/components/ui';
import { formatNumber, useT } from '@/i18n';
import { apiMessage, useRunReminders, type ReminderRun } from './coaching.api';

// =============================================================================
// Coaching → "Fee reminders" dialog. Opens with a dry run (counts only), then
// "Send now" sends exactly what the daily 10:00 job would send. Numbers are
// the server's honest counts: sent = accepted by the gateway; not sent = no
// credits or SMS switched off (retried on later mornings).
// =============================================================================

export function reminderSummary(r: ReminderRun, t: (k: string, v?: Record<string, string | number>) => string): string[] {
  if (r.planLocked) return [t('SMS is not included in your current plan.')];
  if (r.dryRun) {
    const lines = [t('{n} instalment reminders are due today.', { n: formatNumber(r.due) })];
    if (r.noPhone) lines.push(t('{n} have no guardian or student phone number and will be skipped.', { n: formatNumber(r.noPhone) }));
    if (r.recentlyReminded) lines.push(t('{n} families got a fee SMS recently and will wait until the reminder gap has passed.', { n: formatNumber(r.recentlyReminded) }));
    return lines;
  }
  const lines = [t('Sent: {n}', { n: formatNumber(r.sent) })];
  if (r.skipped) lines.push(t('Not sent (no SMS credits or SMS switched off): {n}. They will be tried again tomorrow.', { n: formatNumber(r.skipped) }));
  if (r.failed) lines.push(t('Failed at the SMS gateway: {n}. They will be tried again tomorrow.', { n: formatNumber(r.failed) }));
  if (r.noPhone) lines.push(t('No phone number: {n}', { n: formatNumber(r.noPhone) }));
  if (r.alreadySent) lines.push(t('Already sent a moment ago: {n}', { n: formatNumber(r.alreadySent) }));
  if (r.recentlyReminded) lines.push(t('Waiting for the reminder gap (fee SMS sent recently): {n}', { n: formatNumber(r.recentlyReminded) }));
  return lines;
}

const ReminderDialog: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const t = useT();
  const run = useRunReminders();
  const [result, setResult] = React.useState<ReminderRun | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const { mutate } = run;

  React.useEffect(() => {
    if (!open) return;
    setResult(null);
    setError(null);
    mutate(true, { onSuccess: setResult, onError: (e) => setError(apiMessage(e, t('Could not check reminders. Please try again.'))) });
  }, [open, mutate, t]);

  const sendable = result && result.dryRun && !result.planLocked ? result.due - result.noPhone : 0;
  const send = () =>
    run.mutate(false, { onSuccess: setResult, onError: (e) => setError(apiMessage(e, t('Could not send. Please try again.'))) });

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={t('Fee reminders by SMS')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('Close')}</Button>
          {result?.dryRun && sendable > 0 && (
            <Button onClick={send} isLoading={run.isPending}>{t('Send {n} SMS now', { n: formatNumber(sendable) })}</Button>
          )}
        </div>
      }
    >
      <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
        <p>{t('Batches with SMS reminders switched on text the guardian 3 days before each instalment is due and once if it is overdue. This runs every morning by itself; use this to send today’s now.')}</p>
        {run.isPending && !result && <p className="text-slate-500">{t('Checking…')}</p>}
        {error && <p className="font-semibold text-red-700 dark:text-red-400" role="alert">{error}</p>}
        {result && (
          <ul className="space-y-1" aria-live="polite">
            {reminderSummary(result, t).map((line) => (
              <li key={line} className="font-medium text-slate-900 dark:text-white">{line}</li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500">
          {t('Each reminder is a short English SMS, usually one credit.')}{' '}
          <Link to="/sms" className="underline">{t('SMS credits')}</Link>
        </p>
      </div>
    </Modal>
  );
};

export default ReminderDialog;
