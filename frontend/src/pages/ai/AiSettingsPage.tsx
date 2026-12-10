import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BarChart3, CheckCircle2, Settings2, XCircle } from 'lucide-react';
import { Alert, Badge, Button, Card, CardHeader, Checkbox, ErrorState, Input, PageHeader, Select, SkeletonText } from '../../components/ui';
import { useT } from '../../i18n';
import { errorMessage } from './aiUtils';
import {
  AI_TASKS,
  MODEL_ID_RE,
  PROVIDER_LABEL,
  TASK_LABEL,
  useAiSettings,
  useSaveAiSettings,
  type AiProviderChoice,
  type AiProvidersStatus,
  type AiTask,
  type AiTaskSetting,
} from './aiConfig.api';

// Track H: which AI provider and model each task uses, task on/off and the
// monthly cap. A school admin edits their school; a super admin without a
// school selected edits the platform defaults every school starts from.
// API keys are never shown or stored here: they stay in the server settings.

interface Row extends AiTaskSetting {
  /** School scope only: follow the platform default for this task. */
  inherit: boolean;
}

const PROVIDERS: AiProviderChoice[] = ['auto', 'anthropic', 'openrouter', 'gemini'];

function defaultModelFor(p: AiProviderChoice, providers: AiProvidersStatus | undefined): string {
  if (!providers || p === 'auto') return '';
  return providers[p].defaultModel;
}

const toCap = (v: string): number | null => (v.trim() === '' ? null : Math.max(0, Math.floor(Number(v))));

export default function AiSettingsPage() {
  const t = useT();
  const navigate = useNavigate();
  const query = useAiSettings();
  const save = useSaveAiSettings();
  const data = query.data;
  const isPlatform = data?.scope === 'PLATFORM';

  const [rows, setRows] = useState<Record<AiTask, Row> | null>(null);
  const [reqCap, setReqCap] = useState('');
  const [tokCap, setTokCap] = useState('');
  const [errors, setErrors] = useState<Partial<Record<AiTask | 'reqCap' | 'tokCap', string>>>({});

  useEffect(() => {
    if (!data) return;
    const own = isPlatform ? data.platform : data.school!;
    const next = {} as Record<AiTask, Row>;
    for (const task of AI_TASKS) {
      const mine = own.tasks[task];
      next[task] = mine ? { ...mine, inherit: false } : { ...data.effective.tasks[task], inherit: !isPlatform };
    }
    setRows(next);
    setReqCap(own.monthlyRequestCap == null ? '' : String(own.monthlyRequestCap));
    setTokCap(own.monthlyTokenCap == null ? '' : String(own.monthlyTokenCap));
    setErrors({});
  }, [data, isPlatform]);

  const providerOptions = useMemo(
    () =>
      PROVIDERS.map((p) => ({
        value: p,
        label: p === 'auto' || data?.providers[p].configured ? t(PROVIDER_LABEL[p]) : `${t(PROVIDER_LABEL[p])} (${t('no key on the server')})`,
      })),
    [data, t],
  );

  const update = (task: AiTask, patch: Partial<Row>) => setRows((r) => (r ? { ...r, [task]: { ...r[task], ...patch } } : r));

  const submit = () => {
    if (!rows) return;
    const e: typeof errors = {};
    for (const task of AI_TASKS) {
      const m = rows[task].model?.trim() ?? '';
      if (!rows[task].inherit && m && !MODEL_ID_RE.test(m)) e[task] = t('Model ids use letters, digits and . _ : / - only');
    }
    if (reqCap && !(Number(reqCap) >= 0)) e.reqCap = t('Enter a whole number, or leave it empty for no limit');
    if (tokCap && !(Number(tokCap) >= 0)) e.tokCap = t('Enter a whole number, or leave it empty for no limit');
    setErrors(e);
    if (Object.keys(e).length) return;

    const tasks: Partial<Record<AiTask, AiTaskSetting>> = {};
    for (const task of AI_TASKS) {
      const r = rows[task];
      if (r.inherit) continue;
      tasks[task] = { enabled: r.enabled, provider: r.provider, model: r.provider === 'auto' ? null : r.model?.trim() || null };
    }
    save.mutate(
      { tasks, monthlyRequestCap: toCap(reqCap), monthlyTokenCap: toCap(tokCap) },
      {
        onSuccess: () => toast.success(t('AI settings saved')),
        onError: (err) => toast.error(errorMessage(err, t('Could not save AI settings'))),
      },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={<span className="flex items-center gap-2"><Settings2 className="w-6 h-6 text-primary-600 dark:text-primary-400" />{isPlatform ? t('AI settings: platform defaults') : t('AI settings')}</span>}
        description={
          isPlatform
            ? t('Defaults every school starts from. A school can change its own tasks; its monthly limit can only be lower than yours.')
            : t('Choose which AI provider and model each task uses, switch tasks off, and set a monthly limit.')
        }
        breadcrumbs={[{ label: t('AI Assistant'), to: '/ai' }, { label: t('AI settings') }]}
        actions={
          <Button variant="secondary" leftIcon={<BarChart3 className="w-4 h-4" />} onClick={() => navigate('/ai/usage')}>{t('AI usage')}</Button>
        }
      />

      <Alert tone="info">
        {t('API keys stay in the server settings and are never stored per school. Here you only choose providers and models. If a chosen provider fails, the next one in the default order is tried.')}
      </Alert>

      {query.isError ? (
        <ErrorState title={t('Could not load AI settings')} message={errorMessage(query.error, '')} onRetry={() => query.refetch()} />
      ) : !data || !rows ? (
        <Card><SkeletonText lines={8} /></Card>
      ) : (
        <>
          <Card>
            <CardHeader title={t('Providers on this server')} description={t('Set by the platform team. Free OpenRouter models cost nothing but write weaker Bangla.')} />
            <ul className="grid gap-3 sm:grid-cols-3">
              {(['anthropic', 'openrouter', 'gemini'] as const).map((p) => (
                <li key={p} className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                  <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-50">
                    {data.providers[p].configured ? <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden /> : <XCircle className="w-4 h-4 text-slate-400" aria-hidden />}
                    {t(PROVIDER_LABEL[p])}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {data.providers[p].configured ? t('Ready') : t('No key on the server')} · {t('Default model: {model}', { model: data.providers[p].defaultModel })}
                  </p>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title={t('Tasks')} description={t('Each task can use its own provider and model, or be switched off. A switched-off task shows the template text built from your data.')} />
            <div className="divide-y divide-slate-200 dark:divide-slate-700">
              {AI_TASKS.map((task) => {
                const r = rows[task];
                const placeholder = defaultModelFor(r.provider, data.providers);
                return (
                  <div key={task} className="py-4 grid gap-3 lg:grid-cols-12 lg:items-start">
                    <div className="lg:col-span-3">
                      <p className="font-medium text-slate-900 dark:text-slate-50">{t(TASK_LABEL[task].label)}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t(TASK_LABEL[task].hint)}</p>
                      {!isPlatform && (
                        <Checkbox
                          className="mt-2"
                          label={t('Use the platform default')}
                          checked={r.inherit}
                          onChange={(e) => update(task, e.target.checked ? { ...data.effective.tasks[task], ...(data.platform.tasks[task] ?? { enabled: true, provider: 'auto', model: null }), inherit: true } : { inherit: false })}
                        />
                      )}
                    </div>
                    <div className="lg:col-span-2 lg:pt-7">
                      <Checkbox label={t('On')} checked={r.enabled} disabled={r.inherit} onChange={(e) => update(task, { enabled: e.target.checked })} />
                    </div>
                    <div className="lg:col-span-3">
                      <Select
                        label={t('Provider')}
                        value={r.provider}
                        disabled={r.inherit || !r.enabled}
                        options={providerOptions}
                        onChange={(e) => update(task, { provider: e.target.value as AiProviderChoice, model: null })}
                      />
                    </div>
                    <div className="lg:col-span-4">
                      <Input
                        label={t('Model')}
                        value={r.model ?? ''}
                        maxLength={120}
                        disabled={r.inherit || !r.enabled || r.provider === 'auto'}
                        placeholder={placeholder || t('Provider default')}
                        error={errors[task]}
                        helperText={r.provider === 'openrouter' ? t('Free models end in “:free”. Leave empty to use the server list.') : r.provider === 'auto' ? t('Automatic uses each provider’s default model.') : t('Leave empty to use the default model.')}
                        onChange={(e) => update(task, { model: e.target.value })}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t('Monthly limit')}
              description={
                isPlatform
                  ? t('A ceiling for every school. Leave empty for no limit.')
                  : t('Counts real AI calls this month (Dhaka time). Template text is free and not counted. Leave empty for no school limit.')
              }
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t('AI requests per month')}
                type="number"
                min={0}
                inputMode="numeric"
                value={reqCap}
                error={errors.reqCap}
                onChange={(e) => setReqCap(e.target.value)}
                helperText={!isPlatform && data.platform.monthlyRequestCap != null ? t('Platform limit: {n}', { n: data.platform.monthlyRequestCap.toLocaleString() }) : undefined}
              />
              <Input
                label={t('AI tokens per month')}
                type="number"
                min={0}
                inputMode="numeric"
                value={tokCap}
                error={errors.tokCap}
                onChange={(e) => setTokCap(e.target.value)}
                helperText={!isPlatform && data.platform.monthlyTokenCap != null ? t('Platform limit: {n}', { n: data.platform.monthlyTokenCap.toLocaleString() }) : undefined}
              />
            </div>
            {!isPlatform && data.usage && (
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                {t('Used this month: {requests} requests, {tokens} tokens.', { requests: data.usage.requests.toLocaleString(), tokens: data.usage.tokens.toLocaleString() })}{' '}
                {data.effective.monthlyRequestCap != null || data.effective.monthlyTokenCap != null ? (
                  <Badge variant="info">
                    {t('Limit in force: {req} requests, {tok} tokens', {
                      req: data.effective.monthlyRequestCap?.toLocaleString() ?? t('no limit'),
                      tok: data.effective.monthlyTokenCap?.toLocaleString() ?? t('no limit'),
                    })}
                  </Badge>
                ) : null}
              </p>
            )}
          </Card>

          <div className="flex justify-end">
            <Button isLoading={save.isPending} onClick={submit}>{t('Save settings')}</Button>
          </div>
        </>
      )}
    </div>
  );
}
