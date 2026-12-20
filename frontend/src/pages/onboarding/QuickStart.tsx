import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, FileSpreadsheet, Lock, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Badge, Button, Card, ErrorState, Input, PageHeader, SkeletonText } from '@/components/ui';
import { formatNumber, useLocale, useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { madrasaPayload, madrasaState } from '@/lib/madrasa';
import { useAuthStore } from '@/store/authStore';
import { useModules, useUpdateModules } from '@/hooks/useModules';
import { ENTITLEMENTS_KEY, ONBOARDING_KEY, apiErrorMessage, useEntitlements } from '@/components/saas/saas.api';
import { PlanActions } from '@/components/saas/PlanActions';
import {
  KIND_OPTIONS,
  KIND_VARIANTS,
  QUICK_START_KEY,
  defaultTemplate,
  initialStep,
  kindForTemplate,
  nextSteps,
  parseTuitionAmount,
  turnsOnMadrasa,
  type InstitutionKind,
  type QuickStartCounts,
  type QuickStartStep,
  type TemplateKey,
} from './quickStart.logic';

// =============================================================================
// Day 1 quick start (SUPER_ADMIN, ADMIN) — /onboarding/quick-start
//   1. What kind of institution?   2. Confirm a ready template
//   3. Add or import the first student   4. Take attendance, collect a fee
// Backend: GET/POST /saas/quick-start (idempotent, never duplicates classes).
// =============================================================================

interface TemplateView {
  key: TemplateKey;
  kind: string;
  classes: string[];
  sections: string[];
  subjects: { name: string; nameBn: string }[];
  feeHeads: { name: string; nameBn: string; frequency: string; tuition: boolean }[];
}

interface QuickStartData {
  institutionType: string | null;
  suggestedTemplate: TemplateKey | null;
  counts: QuickStartCounts;
  session: { label: string; exists: boolean };
  templates: TemplateView[];
}

interface ApplyResult {
  created: { classes: number; sections: number; subjects: number; offerings: number; feeHeads: number; sessionYear: string | null };
  skipped: { classes: string[]; subjects: string[]; feeHeads: string[]; sessionYear: boolean };
}

const STEP_TITLES: Record<QuickStartStep, string> = {
  1: 'Type of institution',
  2: 'Ready template',
  3: 'First student',
  4: 'Next steps',
};

const Stepper: React.FC<{ step: QuickStartStep; onPick: (s: QuickStartStep) => void; maxReachable: QuickStartStep }> = ({ step, onPick, maxReachable }) => {
  const t = useT();
  return (
    <ol className="flex flex-wrap gap-2" aria-label={t('Quick start steps')}>
      {([1, 2, 3, 4] as QuickStartStep[]).map((s) => (
        <li key={s}>
          <button
            type="button"
            disabled={s > maxReachable}
            onClick={() => onPick(s)}
            aria-current={s === step ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50',
              s === step
                ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5'
            )}
          >
            <span className="tabular-nums">{formatNumber(s)}</span>
            {t(STEP_TITLES[s])}
          </button>
        </li>
      ))}
    </ol>
  );
};

const List: React.FC<{ title: string; items: string[] }> = ({ title, items }) => {
  const t = useT();
  return (
    <div>
      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
        {t(title)} <span className="tabular-nums">({formatNumber(items.length)})</span>
      </h3>
      <p className="mt-1 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{items.join(', ')}</p>
    </div>
  );
};

const QuickStart: React.FC = () => {
  const t = useT();
  const { lang } = useLocale();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const entitlements = useEntitlements();
  const modules = useModules();
  const updateModules = useUpdateModules();

  const query = useQuery({
    queryKey: QUICK_START_KEY,
    queryFn: async (): Promise<QuickStartData> => (await apiClient.get('/saas/quick-start')).data.data,
  });
  const data = query.data;

  const [step, setStep] = useState<QuickStartStep>(1);
  const [positioned, setPositioned] = useState(false);
  const [kind, setKind] = useState<InstitutionKind | null>(null);
  const [template, setTemplate] = useState<TemplateKey | null>(null);
  const [tuition, setTuition] = useState('');
  const [result, setResult] = useState<ApplyResult | null>(null);

  useEffect(() => {
    if (!data || positioned) return;
    const k = kindForTemplate(data.suggestedTemplate);
    if (k) {
      setKind(k);
      setTemplate(defaultTemplate(k, data.suggestedTemplate));
    }
    setStep(initialStep(data.counts));
    setPositioned(true);
  }, [data, positioned]);

  const apply = useMutation({
    mutationFn: async (body: { template: TemplateKey; tuitionAmount?: number }): Promise<ApplyResult> =>
      (await apiClient.post('/saas/quick-start', body)).data.data,
    onSuccess: (r) => {
      setResult(r);
      qc.invalidateQueries({ queryKey: QUICK_START_KEY });
      qc.invalidateQueries({ queryKey: ONBOARDING_KEY });
      qc.invalidateQueries({ queryKey: ENTITLEMENTS_KEY });
      toast.success(t('Your classes, subjects and fee heads are ready'));
      setStep(3);
    },
    onError: (err) => toast.error(apiErrorMessage(err, t('Could not set up the template. Please try again.'))),
  });

  const chosen = useMemo(() => data?.templates.find((x) => x.key === template) ?? null, [data, template]);
  const amount = parseTuitionAmount(tuition);

  if (query.isLoading) {
    return (
      <div className="space-y-6 max-w-4xl">
        <PageHeader title={t('Quick start')} />
        <Card><SkeletonText lines={6} /></Card>
      </div>
    );
  }
  if (query.isError || !data) {
    return (
      <div className="space-y-6 max-w-4xl">
        <PageHeader title={t('Quick start')} />
        <ErrorState title={t('Could not load the quick start')} onRetry={() => query.refetch()} />
      </div>
    );
  }

  const counts = data.counts;
  const maxReachable: QuickStartStep = counts.classes > 0 ? 4 : kind ? 2 : 1;
  const feesEnabled = entitlements.isEnabled('fees');
  const steps = nextSteps(counts, feesEnabled);

  const pickKind = (k: InstitutionKind) => {
    setKind(k);
    setTemplate(defaultTemplate(k, data.suggestedTemplate));
  };

  const confirmKind = () => {
    if (!kind) return;
    const list = modules.data?.modules ?? [];
    const canOverride = role === 'SUPER_ADMIN';
    if (turnsOnMadrasa(kind) && madrasaState(list, canOverride).kind !== 'unavailable') {
      updateModules.mutate(madrasaPayload(list, true, canOverride), {
        onSuccess: () => toast.success(t('Madrasa mode is on')),
        onError: (err) => toast.error(apiErrorMessage(err, t('Could not update modules'))),
      });
    }
    setStep(2);
  };

  const subjectName = (s: { name: string; nameBn: string }) => (lang === 'bn' && s.nameBn ? s.nameBn : s.name);

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title={t('Quick start')}
        description={t('Get to your first student in a few minutes. You can change everything later.')}
        breadcrumbs={[{ label: t('Dashboard'), to: '/' }, { label: t('Setup wizard'), to: '/onboarding/setup' }, { label: t('Quick start') }]}
      />

      <Stepper step={step} onPick={(s) => setStep(s === 2 && !kind ? 1 : s)} maxReachable={maxReachable} />

      {step === 1 && (
        <Card>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('What kind of institution is this?')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t('We use this to suggest your classes, subjects and fee heads.')}</p>
          <div role="radiogroup" aria-label={t('What kind of institution is this?')} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {KIND_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={kind === o.value}
                onClick={() => pickKind(o.value)}
                className={cn(
                  'text-left rounded-xl border p-4 transition-colors',
                  kind === o.value
                    ? 'border-slate-900 bg-slate-50 dark:border-white dark:bg-white/10'
                    : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                )}
              >
                <span className="block font-semibold text-slate-900 dark:text-white">{t(o.label)}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">{t(o.hint)}</span>
              </button>
            ))}
          </div>
          <div className="mt-5 flex justify-end">
            <Button disabled={!kind} isLoading={updateModules.isPending} rightIcon={<ArrowRight className="w-4 h-4" />} onClick={confirmKind}>
              {t('Next')}
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && kind && (
        <Card>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('Confirm your ready template')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            {t('We add only what is missing. Classes you already have are kept and never duplicated.')}
          </p>

          {KIND_VARIANTS[kind].length > 1 && (
            <div role="radiogroup" aria-label={t('Which classes do you teach?')} className="mt-4 flex flex-wrap gap-2">
              {KIND_VARIANTS[kind].map((v) => (
                <button
                  key={v.template}
                  type="button"
                  role="radio"
                  aria-checked={template === v.template}
                  onClick={() => setTemplate(v.template)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-sm transition-colors',
                    template === v.template
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5'
                  )}
                >
                  {t(v.label)}
                </button>
              ))}
            </div>
          )}

          {chosen && (
            <div className="mt-5 grid gap-4">
              <List title="Classes" items={chosen.classes} />
              <List title="Sections in each class" items={chosen.sections} />
              <List title="Subjects" items={chosen.subjects.map(subjectName)} />
              <List title="Fee heads" items={chosen.feeHeads.map(subjectName)} />
              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Session year')}</h3>
                <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                  {data.session.exists
                    ? t('You already have a session ({label}); we keep it.', { label: data.session.label })
                    : t('{label} (January to December), set as the current session', { label: data.session.label })}
                </p>
              </div>
              <div className="max-w-xs">
                <Input
                  label={t('Monthly tuition amount (optional)')}
                  inputMode="decimal"
                  value={tuition}
                  onChange={(e) => setTuition(e.target.value)}
                  error={amount === null ? t('Enter an amount in taka, for example 800') : undefined}
                  helperText={t('Other fee amounts start at 0. Set them on the Fees page.')}
                />
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-between gap-2">
            <Button variant="ghost" leftIcon={<ArrowLeft className="w-4 h-4" />} onClick={() => setStep(1)}>
              {t('Back')}
            </Button>
            <Button
              variant="brand"
              disabled={!template || amount === null}
              isLoading={apply.isPending}
              onClick={() => template && apply.mutate({ template, ...(typeof amount === 'number' ? { tuitionAmount: amount } : {}) })}
            >
              {t('Set up my classes')}
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card>
          {result && (
            <p className="mb-4 rounded-xl bg-slate-50 dark:bg-white/5 px-4 py-3 text-sm text-slate-700 dark:text-slate-200">
              {t('Added {c} classes, {s} sections, {sub} subjects and {f} fee heads.', {
                c: formatNumber(result.created.classes),
                s: formatNumber(result.created.sections),
                sub: formatNumber(result.created.subjects),
                f: formatNumber(result.created.feeHeads),
              })}
              {result.skipped.classes.length > 0 &&
                ` ${t('Already there, kept as is: {names}.', { names: result.skipped.classes.join(', ') })}`}
            </p>
          )}
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('Add or import your first student')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t('Add one student now, or bring in your whole list from Excel.')}</p>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link to="/students/admission" className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-4 hover:bg-slate-50 dark:hover:bg-white/5">
              <UserPlus className="w-5 h-5 mt-0.5 text-slate-700 dark:text-slate-200" aria-hidden />
              <span>
                <span className="block font-semibold text-slate-900 dark:text-white">{t('Add student')}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">{t('Name, class, section and guardian phone.')}</span>
              </span>
            </Link>
            <Link to="/students/bulk-data" className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-4 hover:bg-slate-50 dark:hover:bg-white/5">
              <FileSpreadsheet className="w-5 h-5 mt-0.5 text-slate-700 dark:text-slate-200" aria-hidden />
              <span>
                <span className="block font-semibold text-slate-900 dark:text-white">{t('Import from Excel')}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">{t('Download the sample sheet, fill it in, upload it.')}</span>
              </span>
            </Link>
          </div>
          <div className="mt-6 flex justify-end">
            <Button variant="ghost" rightIcon={<ArrowRight className="w-4 h-4" />} onClick={() => setStep(4)}>
              {t('Next steps')}
            </Button>
          </div>
        </Card>
      )}

      {step === 4 && (
        <Card>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('Your first day')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t('Each step ticks itself once you have done it.')}</p>
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-white/6">
            {steps.map((s) => (
              <li key={s.key} className="flex flex-col sm:flex-row sm:items-center gap-3 py-3">
                <span className="flex items-start gap-3 flex-1 min-w-0">
                  {s.done ? (
                    <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden />
                  ) : s.locked ? (
                    <Lock className="w-5 h-5 mt-0.5 shrink-0 text-slate-400" aria-hidden />
                  ) : (
                    <Circle className="w-5 h-5 mt-0.5 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />
                  )}
                  <span>
                    <span className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
                      {t(s.title)}
                      {s.done && <Badge variant="success">{t('Done')}</Badge>}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {s.locked ? t('Fees are part of the paid plan. Try everything free for 30 days, no card needed.') : t(s.description)}
                    </span>
                  </span>
                </span>
                {s.locked ? (
                  <PlanActions />
                ) : (
                  !s.done && (
                    <Button size="sm" variant="outline" onClick={() => navigate(s.href)}>
                      {t('Open')}
                    </Button>
                  )
                )}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap justify-between gap-2">
            <Button variant="ghost" onClick={() => navigate('/onboarding/setup')}>{t('Open setup wizard')}</Button>
            <Button variant="secondary" onClick={() => navigate('/')}>{t('Go to dashboard')}</Button>
          </div>
        </Card>
      )}
    </div>
  );
};

export default QuickStart;
