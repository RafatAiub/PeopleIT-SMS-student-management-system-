import React from 'react';
import toast from 'react-hot-toast';
import { MessageSquareText, RefreshCw, Settings2, Wallet } from 'lucide-react';
import {
  Alert, Badge, Button, Card, Checkbox, ErrorState, Input, Modal, PageHeader, Select, SkeletonRows, Textarea,
} from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency, formatDate, formatNumber, useT } from '@/i18n';
import { useCan } from '@/hooks/usePermissions';
import {
  apiMessage, smsSegments, useApproveRecovery, useFeeRecovery, usePrepareRecovery, useRejectRecovery, useSaveRecoverySettings,
  type FeeRecoverySettings, type RecoveryDraft,
} from './feeRecovery.api';

// =============================================================================
// AI → Fee recovery (/ai/fee-recovery). One click drafts one SMS per family
// with overdue fees; staff read, edit and approve; approval sends at once
// through the school's SMS credits. Nothing is sent without a person approving.
// =============================================================================

type Translate = ReturnType<typeof useT>;

const FeeRecoveryPage: React.FC = () => {
  const t = useT();
  const q = useFeeRecovery();
  const prepare = usePrepareRecovery();
  const approve = useApproveRecovery();
  const reject = useRejectRecovery();
  const canPrepare = useCan('aiFeeRecovery', 'create');
  const canApprove = useCan('aiFeeRecovery', 'approve');
  const canSettings = useCan('aiFeeRecovery', 'edit');

  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [edits, setEdits] = React.useState<Record<string, string>>({});
  const [confirm, setConfirm] = React.useState<string[] | null>(null);
  const [showSettings, setShowSettings] = React.useState(false);

  const drafts = React.useMemo(() => q.data?.drafts ?? [], [q.data]);
  const textOf = React.useCallback((d: RecoveryDraft) => edits[d.id] ?? d.content, [edits]);
  // Only drafts awaiting review or a failed send can be approved (a draft being sent right now cannot).
  const actionable = React.useMemo(() => drafts.filter((d) => d.status === 'DRAFT' || !!d.sendError), [drafts]);

  React.useEffect(() => {
    // Forget selections and edits of drafts that are gone (sent / rejected).
    const ids = new Set(actionable.map((d) => d.id));
    setSelected((s) => new Set([...s].filter((id) => ids.has(id))));
    setEdits((e) => Object.fromEntries(Object.entries(e).filter(([id]) => ids.has(id))));
  }, [actionable]);

  const runPrepare = () =>
    prepare.mutate(undefined, {
      onSuccess: (r) => {
        const skipped = r.skipped.NO_PHONE + r.skipped.BELOW_MIN + r.skipped.RECENTLY_REMINDED;
        toast.success(t('{n} reminders prepared. {skipped} families skipped.', { n: formatNumber(r.created), skipped: formatNumber(skipped) }));
        if (r.aiError) toast(t('AI was not used this time, so the built-in message was used.'));
      },
      onError: (e) => toast.error(apiMessage(e, t('Could not prepare reminders. Please try again.'))),
    });

  const send = (ids: string[]) => {
    const own = Object.fromEntries(ids.filter((id) => edits[id] !== undefined && edits[id].trim()).map((id) => [id, edits[id].trim()]));
    approve.mutate(
      { draftIds: ids, ...(Object.keys(own).length ? { edits: own } : {}) },
      {
        onSuccess: (r) => {
          setConfirm(null);
          if (r.sent) toast.success(t('{n} SMS sent.', { n: formatNumber(r.sent) }));
          if (r.failed.length) toast.error(t('{n} could not be sent. Check SMS credits, then try again.', { n: formatNumber(r.failed.length) }));
          if (r.paidSince) toast(t('{n} families have paid since; their reminders were closed.', { n: formatNumber(r.paidSince) }));
          if (!r.sent && !r.failed.length && !r.paidSince) toast(t('These reminders were already handled.'));
        },
        onError: (e) => {
          setConfirm(null);
          toast.error(apiMessage(e, t('Could not send. Please try again.')));
        },
      },
    );
  };

  const confirmDrafts = confirm ? actionable.filter((d) => confirm.includes(d.id)) : [];
  const confirmSegments = confirmDrafts.reduce((s, d) => s + smsSegments(textOf(d)).segments, 0);
  const pending = drafts.filter((d) => d.status === 'DRAFT').length;
  const allSelected = actionable.length > 0 && actionable.every((d) => selected.has(d.id));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Fee recovery')}
        description={t('One SMS per family with overdue fees, written in your school’s language and tone. Nothing is sent until you approve it.')}
        actions={
          <div className="flex flex-wrap gap-2">
            {canSettings && (
              <Button variant="secondary" leftIcon={<Settings2 className="w-4 h-4" />} onClick={() => setShowSettings((v) => !v)} aria-expanded={showSettings}>
                {t('Settings')}
              </Button>
            )}
            {canPrepare && (
              <Button variant="primary" leftIcon={<RefreshCw className="w-4 h-4" />} onClick={runPrepare} isLoading={prepare.isPending}>
                {t('Prepare reminders')}
              </Button>
            )}
          </div>
        }
      />

      {q.isLoading ? (
        <SkeletonRows rows={5} />
      ) : q.isError || !q.data ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <>
          <Card className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
            <p className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              {t('{families} families owe {amount} overdue.', { families: formatNumber(q.data.summary.families), amount: formatCurrency(q.data.summary.amount) })}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {pending
                ? t('{n} reminders are waiting for your approval.', { n: formatNumber(pending) })
                : t('No reminders are waiting. Prepare them when you are ready.')}
            </p>
          </Card>

          {showSettings && canSettings && <SettingsCard settings={q.data.settings} onDone={() => setShowSettings(false)} />}

          {drafts.length === 0 ? (
            <EmptyState
              icon={<Wallet className="w-6 h-6" />}
              title={t('No reminders to review')}
              description={t('Press “Prepare reminders” to draft one SMS for every family that owes overdue fees.')}
            />
          ) : (
            <section className="space-y-3" aria-labelledby="fr-drafts">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="fr-drafts" className="text-base font-semibold text-slate-900 dark:text-white">{t('Reminders to review')}</h2>
                {canApprove && actionable.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" size="sm" disabled={!selected.size} onClick={() => setConfirm([...selected])}>
                      {t('Approve selected ({n})', { n: formatNumber(selected.size) })}
                    </Button>
                    <Button variant="brand" size="sm" onClick={() => setConfirm(actionable.map((d) => d.id))}>
                      {t('Approve all')}
                    </Button>
                  </div>
                )}
              </div>
              {canApprove && actionable.length > 0 && (
                <Checkbox
                  label={t('Select all')}
                  checked={allSelected}
                  onChange={(e) => setSelected(e.target.checked ? new Set(actionable.map((d) => d.id)) : new Set())}
                />
              )}
              <ul className="space-y-3">
                {drafts.map((d) => (
                  <DraftRow
                    key={d.id}
                    draft={d}
                    text={textOf(d)}
                    t={t}
                    canApprove={canApprove}
                    selectable={actionable.includes(d)}
                    selected={selected.has(d.id)}
                    onSelect={(on) => setSelected((s) => { const n = new Set(s); if (on) n.add(d.id); else n.delete(d.id); return n; })}
                    onEdit={(v) => setEdits((e) => ({ ...e, [d.id]: v }))}
                    onSend={() => setConfirm([d.id])}
                    onReject={() =>
                      reject.mutate(d.id, {
                        onSuccess: () => toast.success(t('Reminder rejected.')),
                        onError: (e) => toast.error(apiMessage(e, t('Could not reject. Please try again.'))),
                      })
                    }
                    busy={approve.isPending || reject.isPending}
                  />
                ))}
              </ul>
            </section>
          )}

          {q.data.recent.length > 0 && (
            <section className="space-y-2" aria-labelledby="fr-recent">
              <h2 id="fr-recent" className="text-base font-semibold text-slate-900 dark:text-white">{t('Recently sent or closed')}</h2>
              <Card flush>
                <ul className="divide-y divide-slate-100 dark:divide-white/10">
                  {q.data.recent.map((d) => (
                    <li key={d.id} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <Badge variant={d.status === 'PUBLISHED' ? 'success' : 'neutral'}>{d.status === 'PUBLISHED' ? t('Sent') : t('Closed')}</Badge>
                      <span className="font-medium text-slate-800 dark:text-slate-100">{d.family?.students.map((s) => s.name).join(', ')}</span>
                      <span className="text-slate-500 tabular-nums">{d.family ? formatCurrency(d.family.amount) : ''}</span>
                      <span className="text-slate-500 ml-auto">{formatDate(d.reviewedAt ?? d.createdAt, true)}</span>
                      {d.sendError && <span className="basis-full text-xs text-slate-500">{d.sendError}</span>}
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}
        </>
      )}

      <Modal
        isOpen={!!confirm}
        onClose={() => !approve.isPending && setConfirm(null)}
        title={t('Send {n} SMS now?', { n: formatNumber(confirmDrafts.length) })}
        description={t('Each family gets one SMS. This uses about {segments} SMS credits from your school’s balance.', { segments: formatNumber(confirmSegments) })}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirm(null)} disabled={approve.isPending}>{t('Cancel')}</Button>
            <Button variant="primary" onClick={() => confirm && send(confirm)} isLoading={approve.isPending}>{t('Send SMS')}</Button>
          </div>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('Families who paid since the reminder was prepared are skipped automatically.')}</p>
      </Modal>
    </div>
  );
};

// ── One draft ───────────────────────────────────────────────────────────────

const DraftRow: React.FC<{
  draft: RecoveryDraft;
  text: string;
  t: Translate;
  canApprove: boolean;
  selectable: boolean;
  selected: boolean;
  busy: boolean;
  onSelect: (on: boolean) => void;
  onEdit: (v: string) => void;
  onSend: () => void;
  onReject: () => void;
}> = ({ draft: d, text, t, canApprove, selectable, selected, busy, onSelect, onEdit, onSend, onReject }) => {
  const seg = smsSegments(text);
  const f = d.family;
  const sending = d.status === 'APPROVED' && !d.sendError;
  return (
    <li>
      <Card className="space-y-3">
        <div className="flex flex-wrap items-start gap-3">
          {canApprove && selectable && (
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-slate-300"
              checked={selected}
              onChange={(e) => onSelect(e.target.checked)}
              aria-label={t('Select reminder for {names}', { names: f?.students.map((s) => s.name).join(', ') ?? '' })}
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-900 dark:text-slate-50">{f?.students.map((s) => s.name).join(', ')}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {[f?.guardianName, f?.phone, f?.students.map((s) => [s.className, s.sectionName].filter(Boolean).join(' ')).filter(Boolean).join(', ')]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div className="text-right">
            <p className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{f ? formatCurrency(f.amount) : '—'}</p>
            <p className="text-xs text-slate-500">
              {f ? t('{n} days overdue', { n: formatNumber(f.oldestOverdueDays) }) : ''}
              {' · '}
              {f?.lastRemindedAt ? t('Last reminded {date}', { date: formatDate(f.lastRemindedAt) }) : t('Never reminded')}
            </p>
          </div>
        </div>

        {d.sendError && (
          <Alert tone="warning" title={t('Not sent yet')}>
            {d.sendError}
          </Alert>
        )}
        {sending && <Badge variant="info">{t('Sending…')}</Badge>}

        <Textarea
          label={t('SMS text')}
          rows={3}
          value={text}
          maxLength={1000}
          disabled={!canApprove || !selectable || busy}
          onChange={(e) => onEdit(e.target.value)}
          helperText={
            <span className="inline-flex items-center gap-1">
              <MessageSquareText className="w-3.5 h-3.5" aria-hidden />
              {t('{chars} characters · {n} SMS', { chars: formatNumber(seg.characters), n: formatNumber(seg.segments) })}
              {seg.unicode ? ` · ${t('Bangla / Unicode')}` : ''}
            </span>
          }
        />

        {canApprove && selectable && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={onReject} disabled={busy}>{t('Reject')}</Button>
            <Button variant="primary" size="sm" onClick={onSend} disabled={busy || !text.trim()}>
              {d.sendError ? t('Try again') : t('Approve & send')}
            </Button>
          </div>
        )}
      </Card>
    </li>
  );
};

// ── Settings ────────────────────────────────────────────────────────────────

const SettingsCard: React.FC<{ settings: FeeRecoverySettings; onDone: () => void }> = ({ settings, onDone }) => {
  const t = useT();
  const save = useSaveRecoverySettings();
  const [form, setForm] = React.useState(settings);
  const set = <K extends keyof FeeRecoverySettings>(k: K, v: FeeRecoverySettings[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(form, {
      onSuccess: () => {
        toast.success(t('Settings saved.'));
        onDone();
      },
      onError: (err) => toast.error(apiMessage(err, t('Could not save settings.'))),
    });
  };

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4" aria-label={t('Fee recovery settings')}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label={t('Days between reminders')}
            type="number"
            min={0}
            max={90}
            value={form.minDaysBetween}
            onChange={(e) => set('minDaysBetween', Math.max(0, Math.min(90, Math.round(Number(e.target.value) || 0))))}
            helperText={t('Coaching reminders wait for this gap too. Reminders sent from the dues page count.')}
          />
          <Input
            label={t('Skip families owing less than (৳)')}
            type="number"
            min={0}
            step="1"
            value={form.minAmount}
            onChange={(e) => set('minAmount', Math.max(0, Number(e.target.value) || 0))}
          />
          <Select
            label={t('Language')}
            value={form.language}
            onChange={(e) => set('language', e.target.value as FeeRecoverySettings['language'])}
            options={[{ value: 'bn', label: t('Bangla') }, { value: 'en', label: t('English') }]}
          />
          <Select
            label={t('Tone')}
            value={form.tone}
            onChange={(e) => set('tone', e.target.value as FeeRecoverySettings['tone'])}
            options={[{ value: 'formal', label: t('Formal') }, { value: 'friendly', label: t('Friendly') }, { value: 'urgent', label: t('Urgent') }]}
          />
        </div>
        <Checkbox
          label={t('Prepare reminders automatically every morning')}
          description={t('At about 9:00 the drafts are ready for you. They are never sent without your approval.')}
          checked={form.autoPrepare}
          onChange={(e) => set('autoPrepare', e.target.checked)}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onDone}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" isLoading={save.isPending}>{t('Save settings')}</Button>
        </div>
      </form>
    </Card>
  );
};

export default FeeRecoveryPage;
