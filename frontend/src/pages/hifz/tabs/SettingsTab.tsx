import React from 'react';
import toast from 'react-hot-toast';
import { Alert, Button, Card, CardHeader, Checkbox, ErrorState, Input, Select, SkeletonText } from '@/components/ui';
import { useT } from '@/i18n';
import { apiMessage, useHifzSettings, useSaveSettings, type Direction, type HifzConfig } from '../hifz.api';

// =============================================================================
// Hifz -> Settings (ADMIN): lesson types used, default direction, grade
// labels and guardian notifications. PUT /hifz/settings.
// =============================================================================

const Form: React.FC<{ initial: HifzConfig }> = ({ initial }) => {
  const t = useT();
  const save = useSaveSettings();
  const [cfg, setCfg] = React.useState<HifzConfig>(initial);
  React.useEffect(() => setCfg(initial), [initial]);
  const dirty = JSON.stringify(cfg) !== JSON.stringify(initial);
  const setGrade = (i: number, patch: Partial<HifzConfig['grades'][number]>) =>
    setCfg((c) => ({ ...c, grades: c.grades.map((g, k) => (k === i ? { ...g, ...patch } : g)) }));
  const blankLabel = cfg.grades.some((g) => !g.label.trim());

  const submit = () =>
    save.mutate(cfg, {
      onSuccess: () => toast.success(t('Saved')),
      onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))),
    });

  return (
    <div className="space-y-4 max-w-3xl">
      <Card className="space-y-3">
        <CardHeader title={t('Lesson types')} description={t('Sabaq (new lesson) is always recorded.')} />
        <Checkbox label={t('Record Sabqi (recent revision)')} checked={cfg.usesSabqi} onChange={(e) => setCfg({ ...cfg, usesSabqi: e.target.checked })} />
        <Checkbox label={t('Record Manzil (older revision)')} checked={cfg.usesManzil} onChange={(e) => setCfg({ ...cfg, usesManzil: e.target.checked })} />
        <Select
          label={t('Default direction for new students')}
          value={cfg.defaultDirection}
          onChange={(e) => setCfg({ ...cfg, defaultDirection: e.target.value as Direction })}
          options={[{ value: 'BACKWARD', label: t('Backward (from Para 30)') }, { value: 'FORWARD', label: t('Forward (from Para 1)') }]}
        />
      </Card>

      <Card className="space-y-3">
        <CardHeader title={t('Grades')} description={t('Labels teachers pick from when grading a lesson.')} />
        <div className="space-y-2">
          {cfg.grades.map((g, i) => (
            <div key={g.key} className="grid grid-cols-2 gap-2">
              <Input aria-label={`${t('Grade')} ${i + 1}`} value={g.label} onChange={(e) => setGrade(i, { label: e.target.value })} maxLength={40} />
              <Input aria-label={`${t('Grade')} ${i + 1} (${t('Bangla')})`} value={g.labelBn} onChange={(e) => setGrade(i, { labelBn: e.target.value })} maxLength={40} />
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <CardHeader title={t('Guardian notifications')} />
        <Checkbox
          label={t('Notify the guardian when a para is memorized or tested')}
          checked={cfg.notifyGuardianOnPara}
          onChange={(e) => setCfg({ ...cfg, notifyGuardianOnPara: e.target.checked })}
        />
        <Checkbox
          label={t('Send a daily SMS to the guardian')}
          description={t('Off by default because it uses your SMS credits.')}
          checked={cfg.dailySmsToGuardian}
          onChange={(e) => setCfg({ ...cfg, dailySmsToGuardian: e.target.checked })}
        />
        {cfg.dailySmsToGuardian && (
          <Alert tone="warning" title={t('This spends SMS credits')}>{t('One SMS per guardian per day is deducted from your balance.')}</Alert>
        )}
      </Card>

      <div className="flex justify-end">
        <Button onClick={submit} isLoading={save.isPending} disabled={!dirty || blankLabel}>{t('Save settings')}</Button>
      </div>
    </div>
  );
};

const SettingsTab: React.FC = () => {
  const t = useT();
  const q = useHifzSettings();
  if (q.isLoading) return <SkeletonText lines={8} />;
  if (q.isError || !q.data) return <ErrorState title={t('Could not load settings')} onRetry={() => q.refetch()} />;
  return <Form initial={q.data} />;
};

export default SettingsTab;
