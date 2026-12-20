import React from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Lock, MessageSquareText } from 'lucide-react';
import { Button, Checkbox, Modal, Skeleton } from '@/components/ui';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { batchSummary, creditsShort, parentLoopApi, type RegisterRef, type SmsBatchResult, type SmsCapacity } from './parentLoop.api';

// =============================================================================
// Parent loop (gap review D). Two small prompts that close the loop with
// families right after the work is done:
//   • attendance saved with absentees → "N absent today — send SMS to their parents?"
//   • exam published                   → "Results published — notify parents?"
// Both use the existing notification path (ABSENCE_ALERT / RESULTS_PUBLISHED
// through notify(), paid from the school's SMS credits); the server checks
// plan, credits, tenant and permissions again.
// =============================================================================

const errMessage = (e: unknown, fallback: string): string =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (e as any)?.response?.data?.message || fallback;

/** Plan lock / credits line shared by both prompts. */
const SmsStatus: React.FC<{ sms: SmsCapacity; needed: number }> = ({ sms, needed }) => {
  const t = useT();
  const isAdmin = useAuthStore((s) => s.user?.role === 'ADMIN');
  if (!sms.planIncludesSms) {
    return (
      <p className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
        <Lock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
        <span>
          {t('SMS is not included in your plan.')}{' '}
          {isAdmin ? (
            <Link to="/billing" className="font-semibold underline underline-offset-2">{t('See plans')}</Link>
          ) : (
            t('Ask your school admin to upgrade.')
          )}
        </span>
      </p>
    );
  }
  return (
    <div className="text-sm text-slate-700 dark:text-slate-300 space-y-1">
      <p>{t('About {n} SMS (1 credit each for a short message).', { n: needed })}</p>
      {sms.available !== null && (
        <p>
          {t('SMS credits left: {n}', { n: sms.available })}
          {creditsShort(sms, needed) && (
            <>
              {' · '}
              <span className="font-semibold text-red-700 dark:text-red-300">{t('Not enough for everyone.')}</span>{' '}
              {isAdmin && <Link to="/sms" className="font-semibold underline underline-offset-2">{t('Buy credits')}</Link>}
            </>
          )}
        </p>
      )}
      {!sms.smsLive && <p className="text-xs text-slate-500">{t('SMS sending is switched off on this server; messages will be logged, not sent.')}</p>}
    </div>
  );
};

const i18nRowClass = (key: string) => (key.startsWith('{n} will') ? 'font-semibold text-slate-900 dark:text-white' : '');

/** What pressing Send would do right now (dry run from the server). */
const SmsPlanLines: React.FC<{ plan: SmsBatchResult }> = ({ plan }) => {
  const t = useT();
  const rows: Array<[string, number]> = [
    ['{n} will get an SMS now', plan.queued],
    ['{n} already texted earlier (not sent again)', plan.alreadySent],
    ['{n} skipped: no phone number', plan.noPhone],
    ['{n} skipped: turned off SMS', plan.optedOut],
    ['{n} blocked: not enough SMS credits', plan.blockedNoCredits],
  ];
  return (
    <ul className="text-sm text-slate-700 dark:text-slate-300 space-y-0.5">
      {rows.filter(([, n], i) => i === 0 || n > 0).map(([key, n]) => (
        <li key={key} className={i18nRowClass(key)}>{t(key, { n })}</li>
      ))}
    </ul>
  );
};

/** The honest result after Send: what went to the queue and what did not. */
const SmsResultLines: React.FC<{ result: SmsBatchResult }> = ({ result }) => {
  const t = useT();
  return (
    <div className="space-y-2">
      <ul className="text-sm text-slate-700 dark:text-slate-300 space-y-0.5" role="status">
        {batchSummary(result).map(([key, n]) => (
          <li key={key} className={key.startsWith('{n} SMS sent') ? 'font-semibold text-slate-900 dark:text-white' : ''}>{t(key, { n })}</li>
        ))}
      </ul>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('Delivery reports appear on the SMS Credits page.')}</p>
    </div>
  );
};

// ── Attendance → absence SMS ────────────────────────────────────────────────

export const AbsentSmsPrompt: React.FC<{ register: RegisterRef | null; absent: number; onClose: () => void }> = ({ register, absent, onClose }) => {
  const t = useT();
  const [preview, setPreview] = React.useState<Awaited<ReturnType<typeof parentLoopApi.absencePreview>> | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [result, setResult] = React.useState<SmsBatchResult | null>(null);

  React.useEffect(() => {
    setPreview(null);
    setFailed(false);
    setResult(null);
    if (!register) return;
    parentLoopApi.absencePreview(register).then(setPreview).catch(() => setFailed(true));
  }, [register]);

  const send = async () => {
    if (!register) return;
    setSending(true);
    try {
      const r = await parentLoopApi.sendAbsenceSms(register);
      setResult(r);
      if (r.queued > 0) toast.success(t('SMS queued for the parents of {n} absent students', { n: r.absent }));
    } catch (e) {
      toast.error(errMessage(e, t('Could not send the SMS')));
    } finally {
      setSending(false);
    }
  };

  const n = preview?.absent ?? absent;
  const canSend = !!preview && preview.sms.planIncludesSms && preview.plan.queued > 0;

  return (
    <Modal
      isOpen={!!register}
      onClose={onClose}
      size="sm"
      title={
        <span className="flex items-center gap-2">
          <MessageSquareText className="w-5 h-5" aria-hidden />
          {t('{n} absent today — send SMS to their parents?', { n })}
        </span>
      }
      footer={
        result ? (
          <Button onClick={onClose}>{t('Done')}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>{t('Not now')}</Button>
            <Button onClick={send} isLoading={sending} disabled={!canSend}>{t('Send SMS')}</Button>
          </>
        )
      }
    >
      <div className="space-y-3">
        {result ? (
          <SmsResultLines result={result} />
        ) : (
        <>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t('Parents already got an in-app notice. SMS reaches parents who do not use the app.')}</p>
        {failed ? (
          <p className="text-sm text-slate-700 dark:text-slate-300">{t('Could not check SMS credits right now.')}</p>
        ) : !preview ? (
          <Skeleton className="h-12 rounded-lg" />
        ) : (
          <>
            {preview.sms.planIncludesSms && <SmsPlanLines plan={preview.plan} />}
            <SmsStatus sms={preview.sms} needed={preview.plan.queued} />
          </>
        )}
        </>
        )}
      </div>
    </Modal>
  );
};

// ── Exam published → notify parents ─────────────────────────────────────────

export const ResultsNoticePrompt: React.FC<{ exam: { id: string; name: string } | null; onClose: () => void }> = ({ exam, onClose }) => {
  const t = useT();
  const [preview, setPreview] = React.useState<Awaited<ReturnType<typeof parentLoopApi.resultsPreview>> | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [withSms, setWithSms] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [smsResult, setSmsResult] = React.useState<SmsBatchResult | null>(null);

  React.useEffect(() => {
    setPreview(null);
    setFailed(false);
    setWithSms(false);
    setSmsResult(null);
    if (!exam) return;
    parentLoopApi.resultsPreview(exam.id).then(setPreview).catch(() => setFailed(true));
  }, [exam]);

  const send = async () => {
    if (!exam) return;
    setSending(true);
    try {
      const r = await parentLoopApi.notifyResults(exam.id, withSms);
      toast.success(t('Notified the families of {n} students', { n: r.students }));
      if (r.sms) setSmsResult(r.sms);
      else onClose();
    } catch (e) {
      toast.error(errMessage(e, t('Could not notify parents')));
    } finally {
      setSending(false);
    }
  };

  const smsOk = !!preview && preview.sms.planIncludesSms && preview.smsPlan.queued > 0;

  return (
    <Modal
      isOpen={!!exam}
      onClose={onClose}
      size="sm"
      title={t('Results published — notify parents?')}
      description={exam?.name}
      footer={
        smsResult ? (
          <Button onClick={onClose}>{t('Done')}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>{t('Not now')}</Button>
            <Button onClick={send} isLoading={sending} disabled={!preview || preview.students === 0}>{t('Notify parents')}</Button>
          </>
        )
      }
    >
      {smsResult ? (
        <SmsResultLines result={smsResult} />
      ) : failed ? (
        <p className="text-sm text-slate-700 dark:text-slate-300">{t('Could not load who will be notified.')}</p>
      ) : !preview ? (
        <Skeleton className="h-16 rounded-lg" />
      ) : preview.students === 0 ? (
        <p className="text-sm text-slate-700 dark:text-slate-300">{t('No marks are entered for this exam yet, so there is nobody to notify.')}</p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            {t('{s} students and their parents ({r} accounts) get an in-app notice and an email.', { s: preview.students, r: preview.recipients })}
          </p>
          <Checkbox
            label={t('Also send SMS')}
            description={t('{n} parent phone numbers on file.', { n: preview.withPhone })}
            checked={withSms}
            disabled={!smsOk}
            onChange={(e) => setWithSms(e.target.checked)}
          />
          {preview.sms.planIncludesSms && <SmsPlanLines plan={preview.smsPlan} />}
          <SmsStatus sms={preview.sms} needed={preview.smsPlan.queued} />
        </div>
      )}
    </Modal>
  );
};
