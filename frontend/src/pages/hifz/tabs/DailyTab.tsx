import React from 'react';
import toast from 'react-hot-toast';
import { CheckCheck, Save } from 'lucide-react';
import { Avatar, Badge, Button, Card, ErrorState, Input, Select, Skeleton } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatDate, formatNumber, useLocale, useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { apiMessage, useDaily, useHalaqas, useHifzSettings, useQuran, useSaveDaily, type DailyRow, type HifzConfig, type Surah } from '../hifz.api';
import {
  ENTRY_STATUSES, changedEntries, clampAyah, draftId, draftProblem, hijriLabel, markAllPresent, prefillFromLastSabaq, toDraft, todayKey,
  type Draft, type DraftKey, type EntryStatus, type EntryType,
} from '../hifz.logic';
import { SurahSelect, useHifzLabels, usePositionLabel } from '../shared';

// =============================================================================
// Hifz -> Daily. One card per student, one block per enabled lesson type.
// Built for a teacher on a phone: big status chips, "from" prefilled from the
// last Sabaq, Enter jumps to the next field, and Save sends only changed rows.
// =============================================================================

const NO_SURAHS: Surah[] = [];

const STATUS_CHIP: Record<EntryStatus, string> = {
  DONE: 'border-emerald-400 bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200',
  NOT_READY: 'border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200',
  ABSENT: 'border-rose-300 bg-rose-100 text-rose-900 dark:bg-rose-500/15 dark:text-rose-200',
};

const TypeBlock: React.FC<{
  type: EntryType;
  draft: Draft;
  surahs: Surah[];
  grades: HifzConfig['grades'];
  onChange: (patch: Partial<Draft>) => void;
}> = ({ type, draft, surahs, grades, onChange }) => {
  const t = useT();
  const labels = useHifzLabels();
  const { lang } = useLocale();
  const problem = draftProblem(surahs, draft);
  const num = (v: string) => (v === '' ? null : Number(v));

  const setFromSurah = (s: number | null) =>
    onChange({
      fromSurah: s,
      fromAyah: s ? clampAyah(surahs, s, draft.fromAyah ?? 1) : null,
      ...(draft.toSurah == null && s ? { toSurah: s } : {}),
    });
  const setToSurah = (s: number | null) => onChange({ toSurah: s, toAyah: s ? clampAyah(surahs, s, draft.toAyah ?? 1) : null });

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/8 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-slate-900 dark:text-white">{labels.type[type]}</p>
        <div className="flex gap-1.5" role="group" aria-label={`${labels.type[type]}: ${t('Status')}`}>
          {ENTRY_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={draft.status === s}
              onClick={() => onChange({ status: s })}
              className={cn(
                'min-h-9 px-2.5 rounded-full border text-xs font-semibold transition-colors',
                draft.status === s ? STATUS_CHIP[s] : 'border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5',
              )}
            >
              {labels.status[s]}
            </button>
          ))}
        </div>
      </div>

      {draft.status === 'DONE' && (
        <div className="grid grid-cols-2 gap-2">
          <SurahSelect
            label={t('From surah')}
            surahs={surahs}
            value={draft.fromSurah}
            onChange={setFromSurah}
            aria-label={t('From surah')}
          />
          <Input
            label={t('From ayah')}
            data-hf
            type="number"
            onFocus={(e) => e.currentTarget.select()}
            inputMode="numeric"
            min={1}
            value={draft.fromAyah ?? ''}
            onChange={(e) => onChange({ fromAyah: num(e.target.value) })}
          />
          <SurahSelect label={t('To surah')} surahs={surahs} value={draft.toSurah} onChange={setToSurah} aria-label={t('To surah')} />
          <Input
            label={t('To ayah')}
            data-hf
            type="number"
            onFocus={(e) => e.currentTarget.select()}
            inputMode="numeric"
            min={1}
            value={draft.toAyah ?? ''}
            onChange={(e) => onChange({ toAyah: num(e.target.value) })}
          />
          <Input
            label={t('Mistakes')}
            data-hf
            type="number"
            onFocus={(e) => e.currentTarget.select()}
            inputMode="numeric"
            min={0}
            value={draft.mistakes}
            onChange={(e) => onChange({ mistakes: Math.max(0, Number(e.target.value) || 0) })}
          />
          <Input
            label={t('Hesitations')}
            data-hf
            type="number"
            onFocus={(e) => e.currentTarget.select()}
            inputMode="numeric"
            min={0}
            value={draft.hesitations}
            onChange={(e) => onChange({ hesitations: Math.max(0, Number(e.target.value) || 0) })}
          />
          <Select
            label={t('Grade')}
            containerClassName="col-span-2"
            value={draft.grade}
            onChange={(e) => onChange({ grade: e.target.value })}
            placeholder={t('No grade')}
            options={grades.map((g) => ({ value: g.key, label: lang === 'bn' && g.labelBn ? g.labelBn : g.label }))}
          />
        </div>
      )}

      {draft.status != null && (
        <Input label={t('Note')} data-hf value={draft.note} onChange={(e) => onChange({ note: e.target.value })} maxLength={300} />
      )}

      {problem && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300">
          {problem === 'incomplete'
            ? t('Fill in all four fields of the range, or clear them.')
            : problem === 'order'
              ? t('The end of the range is before its start.')
              : t('That ayah does not exist in the chosen surah.')}
        </p>
      )}
    </div>
  );
};

const StudentCard: React.FC<{
  row: DailyRow;
  types: EntryType[];
  drafts: Record<string, Draft>;
  surahs: Surah[];
  grades: HifzConfig['grades'];
  patch: (id: string, p: Partial<Draft>) => void;
}> = ({ row, types, drafts, surahs, grades, patch }) => {
  const t = useT();
  const pos = usePositionLabel();
  const last = row.lastSabaq;
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-3">
        <Avatar name={row.student.name} src={row.student.photo ?? undefined} />
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-slate-900 dark:text-white truncate">{row.student.name}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {[row.student.rollNo ? `${t('Roll')} ${row.student.rollNo}` : null, row.student.className, row.student.sectionName].filter(Boolean).join(' - ')}
          </p>
        </div>
        {last?.toSurah ? (
          <Badge variant="neutral" title={t('Last Sabaq ended here')}>
            {t('Last')}: {pos(last.toSurah, last.toAyah)}
          </Badge>
        ) : null}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {types.map((type) => {
          const id = draftId({ studentId: row.student.id, type });
          const d = drafts[id];
          if (!d) return null;
          return <TypeBlock key={type} type={type} draft={d} surahs={surahs} grades={grades} onChange={(p) => patch(id, p)} />;
        })}
      </div>
    </Card>
  );
};

const DailyTab: React.FC = () => {
  const t = useT();
  const { lang, numerals, timeZone } = useLocale();
  const halaqas = useHalaqas(true);
  const quran = useQuran();
  const settings = useHifzSettings();
  const save = useSaveDaily();
  const [halaqaId, setHalaqaId] = React.useState('');
  const [date, setDate] = React.useState(() => todayKey(timeZone));
  const daily = useDaily(halaqaId || undefined, date);
  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!halaqaId && halaqas.data && halaqas.data.length > 0) setHalaqaId(halaqas.data[0].id);
  }, [halaqas.data, halaqaId]);

  const surahs = quran.data?.surahs ?? NO_SURAHS;
  const config = settings.data;
  const types = React.useMemo<EntryType[]>(
    () => ['SABAQ', ...(config?.usesSabqi !== false ? (['SABQI'] as EntryType[]) : []), ...(config?.usesManzil !== false ? (['MANZIL'] as EntryType[]) : [])],
    [config],
  );

  const keys = React.useMemo<DraftKey[]>(
    () => (daily.data?.rows ?? []).flatMap((r) => types.map((type) => ({ studentId: r.student.id, type }))),
    [daily.data, types],
  );
  const baselines = React.useMemo(() => {
    const out: Record<string, Draft> = {};
    for (const r of daily.data?.rows ?? []) {
      for (const type of types) {
        const prefill = type === 'SABAQ' ? prefillFromLastSabaq(surahs, r.lastSabaq) : null;
        out[draftId({ studentId: r.student.id, type })] = toDraft(r.entries[type], prefill);
      }
    }
    return out;
  }, [daily.data, types, surahs]);

  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  React.useEffect(() => setDrafts(baselines), [baselines]);

  const patch = (id: string, p: Partial<Draft>) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...p } }));
  const changed = changedEntries(keys, drafts, baselines);
  const hasProblem = changed.some((c) => draftProblem(surahs, drafts[draftId(c)]) !== null);

  const onSave = () => {
    if (!halaqaId || changed.length === 0) return;
    if (hasProblem) {
      toast.error(t('Fix the highlighted ranges first.'));
      return;
    }
    save.mutate(
      { halaqaId, date, entries: changed },
      {
        onSuccess: (r) => toast.success(t('{n} saved', { n: formatNumber(r?.saved ?? changed.length) })),
        onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))),
      },
    );
  };

  // Enter moves to the next field (selects and buttons keep their own behaviour).
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement;
    if (e.key !== 'Enter' || el.tagName !== 'INPUT') return;
    const fields = Array.from(rootRef.current?.querySelectorAll<HTMLElement>('input:not([type=date]), select') ?? []).filter((f) => !f.hasAttribute('disabled'));
    const next = fields[fields.indexOf(el) + 1];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  const hijri = hijriLabel(date, lang, numerals);

  if (halaqas.isLoading) return <Skeleton className="h-40 rounded-2xl" />;
  if (halaqas.isError) return <ErrorState title={t('Could not load halaqas')} onRetry={() => halaqas.refetch()} />;
  if ((halaqas.data ?? []).length === 0) {
    return <EmptyState title={t('No halaqas yet')} description={t('Create a halaqa and add students in the Halaqas tab to start recording daily lessons.')} />;
  }

  return (
    <div className="space-y-4" ref={rootRef} onKeyDown={onKeyDown}>
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <Select
            label={t('Halaqa')}
            value={halaqaId}
            onChange={(e) => setHalaqaId(e.target.value)}
            options={(halaqas.data ?? []).map((h) => ({ value: h.id, label: lang === 'bn' && h.nameBn ? h.nameBn : h.name }))}
          />
          <div>
            <Input label={t('Date')} type="date" value={date} max={todayKey(timeZone)} onChange={(e) => e.target.value && setDate(e.target.value)} />
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {formatDate(date)}
              {hijri ? ` - ${hijri}` : ''}
            </p>
          </div>
        </div>
      </Card>

      {daily.isLoading || quran.isLoading ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
        </div>
      ) : daily.isError || quran.isError ? (
        <ErrorState title={t('Could not load this day')} onRetry={() => daily.refetch()} />
      ) : (daily.data?.rows ?? []).length === 0 ? (
        <EmptyState title={t('No students in this halaqa')} description={t('Add students to the halaqa in the Halaqas tab.')} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('{n} students', { n: formatNumber(daily.data?.rows.length ?? 0) })}</p>
            <Button variant="secondary" size="sm" leftIcon={<CheckCheck className="w-4 h-4" />} onClick={() => setDrafts((d) => markAllPresent(d))}>
              {t('Mark all present')}
            </Button>
          </div>
          {(daily.data?.rows ?? []).map((row) => (
            <StudentCard key={row.enrollmentId} row={row} types={types} drafts={drafts} surahs={surahs} grades={config?.grades ?? []} patch={patch} />
          ))}
          <div className="sticky bottom-0 -mx-1 px-1 pb-[env(safe-area-inset-bottom)] z-10">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-slate-900/95 backdrop-blur p-3 shadow-lg">
              <span className="text-sm text-slate-600 dark:text-slate-300">
                {changed.length === 0 ? t('No changes') : t('{n} changed', { n: formatNumber(changed.length) })}
              </span>
              <Button leftIcon={<Save className="w-4 h-4" />} onClick={onSave} isLoading={save.isPending} disabled={changed.length === 0}>
                {t('Save')}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default DailyTab;
