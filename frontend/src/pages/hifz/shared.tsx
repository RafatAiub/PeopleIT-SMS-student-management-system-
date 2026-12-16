import React from 'react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, CardHeader, Input, Modal, Select, Textarea } from '@/components/ui';
import { formatDate, formatNumber, useLocale, useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { apiMessage, useQuran, useSetPara, type Entry, type Progress, type Surah } from './hifz.api';
import {
  HEAT_TONE, SETTABLE_PARA_STATUSES, bucketHeatmap, clampPercent, heatmapCounts, normalizeParas, paraTone, todayKey,
  type EntryStatus, type EntryType, type ParaStatus,
} from './hifz.logic';

// =============================================================================
// T15 Hifz - shared bits: labels, surah picker, 30-para grid, 120-day heatmap
// and the per-student progress view (drawer, student profile tab, /hifz/mine).
// =============================================================================

/** Translated labels for entry types, entry statuses and para statuses. */
export function useHifzLabels() {
  const t = useT();
  return React.useMemo(
    () => ({
      type: { SABAQ: t('Sabaq'), SABQI: t('Sabqi'), MANZIL: t('Manzil') } as Record<EntryType, string>,
      status: { DONE: t('Done'), NOT_READY: t('Not ready'), ABSENT: t('Absent') } as Record<EntryStatus, string>,
      para: {
        NOT_STARTED: t('Not started'),
        IN_PROGRESS: t('In progress'),
        MEMORIZED: t('Memorized'),
        TESTED: t('Para test passed'),
      } as Record<ParaStatus, string>,
    }),
    [t],
  );
}

/** Surah display name in the dashboard language. */
export function surahName(s: Surah | undefined, lang: 'en' | 'bn'): string {
  if (!s) return '';
  return lang === 'bn' ? s.nameBn || s.nameEn : s.nameEn;
}

/** "2:255 Al-Baqarah" style position text. */
export function usePositionLabel() {
  const quran = useQuran();
  const { lang } = useLocale();
  return React.useCallback(
    (surah?: number | null, ayah?: number | null) => {
      if (!surah) return '';
      const s = quran.data?.surahs.find((x) => x.number === surah);
      const name = surahName(s, lang);
      return `${name ? `${name} ` : ''}${formatNumber(surah)}:${ayah ? formatNumber(ayah) : '-'}`;
    },
    [quran.data, lang],
  );
}

export const SurahSelect: React.FC<{
  value: number | null;
  onChange: (v: number | null) => void;
  surahs: Surah[];
  label?: string;
  className?: string;
  'aria-label'?: string;
  id?: string;
}> = ({ value, onChange, surahs, label, className, id, ...rest }) => {
  const t = useT();
  const { lang } = useLocale();
  return (
    <Select
      id={id}
      label={label}
      aria-label={rest['aria-label']}
      value={value == null ? '' : String(value)}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      className={cn('!py-1.5 text-sm', className)}
      placeholder={t('Surah')}
      options={surahs.map((s) => ({ value: String(s.number), label: `${formatNumber(s.number)}. ${surahName(s, lang)}` }))}
    />
  );
};

// -- Para grid ----------------------------------------------------------------

export const ParaLegend: React.FC = () => {
  const labels = useHifzLabels();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
      {(['NOT_STARTED', 'IN_PROGRESS', 'MEMORIZED', 'TESTED'] as ParaStatus[]).map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span className={cn('w-3 h-3 rounded-sm', paraTone(s).dot)} aria-hidden />
          {labels.para[s]}
        </li>
      ))}
    </ul>
  );
};

export const ParaGrid: React.FC<{
  paras: Progress['paras'];
  onSelect?: (para: number) => void;
}> = ({ paras, onSelect }) => {
  const t = useT();
  const labels = useHifzLabels();
  const cells = normalizeParas(paras);
  return (
    <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5" role="list" aria-label={t('30 paras')}>
      {cells.map((p) => {
        const text = `${t('Para')} ${formatNumber(p.para)}: ${labels.para[p.status]}${p.testScore != null ? ` (${formatNumber(p.testScore)})` : ''}`;
        const cls = cn('h-10 rounded-lg border text-sm font-semibold tabular-nums flex items-center justify-center', paraTone(p.status).cell);
        return onSelect ? (
          <button
            key={p.para}
            type="button"
            role="listitem"
            title={text}
            aria-label={text}
            onClick={() => onSelect(p.para)}
            className={cn(cls, 'transition hover:ring-2 hover:ring-primary-600/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600')}
          >
            {formatNumber(p.para)}
          </button>
        ) : (
          <div key={p.para} role="listitem" title={text} aria-label={text} className={cls}>
            {formatNumber(p.para)}
          </div>
        );
      })}
    </div>
  );
};

/** Record a para status / para test for one student. */
export const ParaDialog: React.FC<{ studentId: string; para: number | null; current?: Progress['paras'][number]; onClose: () => void }> = ({ studentId, para, current, onClose }) => {
  const t = useT();
  const labels = useHifzLabels();
  const set = useSetPara();
  const [status, setStatus] = React.useState<ParaStatus>('MEMORIZED');
  const [score, setScore] = React.useState('');
  const [note, setNote] = React.useState('');
  React.useEffect(() => {
    if (para == null) return;
    setStatus(current && current.status !== 'NOT_STARTED' ? current.status : 'IN_PROGRESS');
    setScore(current?.testScore != null ? String(current.testScore) : '');
    setNote('');
  }, [para, current]);
  const scoreNum = score.trim() === '' ? undefined : Number(score);
  const scoreBad = status === 'TESTED' && scoreNum !== undefined && (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > 100);
  const save = () => {
    if (para == null || scoreBad) return;
    set.mutate(
      { studentId, para, status, testScore: status === 'TESTED' ? scoreNum : undefined, note: note.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(t('Para updated'));
          onClose();
        },
        onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))),
      },
    );
  };
  return (
    <Modal
      isOpen={para != null}
      onClose={onClose}
      size="sm"
      title={`${t('Para')} ${formatNumber(para ?? 0)}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button onClick={save} isLoading={set.isPending} disabled={scoreBad}>{t('Save')}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div role="radiogroup" aria-label={t('Para status')} className="grid gap-2">
          {SETTABLE_PARA_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={status === s}
              onClick={() => setStatus(s)}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-left',
                status === s ? 'border-primary-600 ring-1 ring-primary-600' : 'border-slate-200 dark:border-white/10',
              )}
            >
              <span className={cn('w-3 h-3 rounded-sm', paraTone(s).dot)} aria-hidden />
              {labels.para[s]}
            </button>
          ))}
        </div>
        {status === 'TESTED' && (
          <Input
            label={t('Para test score (0-100)')}
            type="number"
            onFocus={(e) => e.currentTarget.select()}
            inputMode="numeric"
            min={0}
            max={100}
            value={score}
            onChange={(e) => setScore(e.target.value)}
            error={scoreBad ? t('Enter a score between 0 and 100') : undefined}
          />
        )}
        <Textarea label={t('Note')} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
};

// -- Heatmap ------------------------------------------------------------------

export const Heatmap: React.FC<{ data: Progress['heatmap']; endDate?: string }> = ({ data, endDate }) => {
  const t = useT();
  const labels = useHifzLabels();
  const { timeZone } = useLocale();
  const weeks = React.useMemo(() => bucketHeatmap(data, endDate ?? todayKey(timeZone)), [data, endDate, timeZone]);
  const counts = heatmapCounts(data);
  return (
    <div>
      <div className="overflow-x-auto scrollbar-none pb-1" role="img" aria-label={t('Last 120 days of Sabaq')}>
        <div className="flex gap-[3px] w-max">
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-col gap-[3px]">
              {w.map((c) => (
                <span
                  key={c.date}
                  title={c.inRange ? `${formatDate(c.date)}${c.status === 'NONE' ? '' : `: ${labels.status[c.status as EntryStatus]}`}` : undefined}
                  className={cn('w-3 h-3 rounded-[3px]', c.inRange ? HEAT_TONE[c.status] : 'opacity-0')}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
        {(['DONE', 'NOT_READY', 'ABSENT'] as EntryStatus[]).map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className={cn('w-3 h-3 rounded-[3px]', HEAT_TONE[s])} aria-hidden />
            {labels.status[s]} ({formatNumber(counts[s])})
          </li>
        ))}
      </ul>
    </div>
  );
};

// -- Recent entries -----------------------------------------------------------

export const RecentEntries: React.FC<{ entries: Entry[] }> = ({ entries }) => {
  const t = useT();
  const labels = useHifzLabels();
  const pos = usePositionLabel();
  if (entries.length === 0) return <p className="text-sm text-slate-500">{t('No lessons recorded yet.')}</p>;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-white/6 text-sm">
      {entries.map((e) => (
        <li key={e.id} className="py-2 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium text-slate-900 dark:text-white">
              {labels.type[e.type]}
              <span className="ml-2 text-xs font-normal text-slate-500">{formatDate(e.date)}</span>
            </p>
            {e.status === 'DONE' && e.fromSurah ? (
              <p className="text-slate-600 dark:text-slate-300">{pos(e.fromSurah, e.fromAyah)} {'->'} {pos(e.toSurah, e.toAyah)}</p>
            ) : null}
            {e.note && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{e.note}</p>}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {(e.mistakes ?? 0) > 0 && <Badge variant="warning">{t('{n} mistakes', { n: formatNumber(e.mistakes) })}</Badge>}
            {e.grade && <Badge variant="info">{e.grade}</Badge>}
            <Badge variant={e.status === 'DONE' ? 'success' : e.status === 'ABSENT' ? 'danger' : 'warning'}>{labels.status[e.status]}</Badge>
          </div>
        </li>
      ))}
    </ul>
  );
};

// -- Progress view ------------------------------------------------------------

const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: string }> = ({ label, value, hint }) => (
  <div className="rounded-xl border border-slate-200 dark:border-white/8 p-3">
    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
    <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{value}</p>
    {hint && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
  </div>
);

/** Everything about one student's Hifz progress. Pass `canEditParas` for teachers/admins. */
export const ProgressView: React.FC<{ progress: Progress; canEditParas?: boolean }> = ({ progress: p, canEditParas }) => {
  const t = useT();
  const pos = usePositionLabel();
  const [para, setPara] = React.useState<number | null>(null);
  const percent = clampPercent(p.percent);
  const cells = normalizeParas(p.paras);
  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-1">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">{t('{n} of 30 paras memorized', { n: formatNumber(p.memorizedParas) })}</span>
          <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{formatNumber(percent)}%</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 dark:bg-white/8 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t('Quran memorized')}>
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Stat
          label={t('Current position')}
          value={p.currentPosition ? pos(p.currentPosition.surah, p.currentPosition.ayah) : '-'}
          hint={p.currentPosition ? `${t('Para')} ${formatNumber(p.currentPosition.para)}` : undefined}
        />
        <Stat label={t('Ayahs in last 30 days')} value={formatNumber(p.ayahsLast30Days)} />
        <Stat label={t('Estimated completion')} value={p.estimatedCompletion ? formatDate(p.estimatedCompletion) : '-'} hint={p.estimatedCompletion ? undefined : t('Not enough data yet')} />
      </div>

      <Card>
        <CardHeader title={t('Paras')} description={canEditParas ? t('Tap a para to set its status or record a para test.') : undefined} />
        <ParaGrid paras={p.paras} onSelect={canEditParas ? setPara : undefined} />
        <div className="mt-3"><ParaLegend /></div>
      </Card>

      <Card>
        <CardHeader title={t('Last 120 days')} />
        <Heatmap data={p.heatmap} />
      </Card>

      <Card>
        <CardHeader title={t('Recent lessons')} />
        <RecentEntries entries={p.recent} />
      </Card>

      {canEditParas && <ParaDialog studentId={p.student.id} para={para} current={cells.find((c) => c.para === para)} onClose={() => setPara(null)} />}
    </div>
  );
};
