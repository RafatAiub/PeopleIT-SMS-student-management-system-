import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { Checkbox, Input } from '@/components/ui';
import { useLocaleStore, useT } from '@/i18n';
import { colLabel, MAX_COLUMNS, type BuilderColumn } from './reportBuilder.api';

// Report builder → columns. Tick columns to show; the chips above keep the
// order they appear in the report (move left/right, remove).

interface Props {
  columns: BuilderColumn[];
  selected: string[];
  onChange: (next: string[]) => void;
}

export const ColumnPicker: React.FC<Props> = ({ columns, selected, onChange }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const [search, setSearch] = useState('');
  const byKey = useMemo(() => new Map(columns.map((c) => [c.key, c])), [columns]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return columns.filter((c) => !q || c.label.toLowerCase().includes(q) || c.labelBn.includes(q));
  }, [columns, search]);

  const toggle = (key: string) =>
    onChange(selected.includes(key) ? selected.filter((k) => k !== key) : selected.length >= MAX_COLUMNS ? selected : [...selected, key]);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= selected.length) return;
    const next = [...selected];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t('Columns in the report')}>
          {selected.map((k, i) => (
            <li key={k} className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 pl-2.5 pr-1 py-0.5 text-xs text-slate-700 dark:text-slate-200">
              <span className="mr-1">{byKey.get(k) ? colLabel(byKey.get(k)!, lang) : k}</span>
              <button type="button" className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t('Move left')}>
                <ArrowLeft className="h-3 w-3" />
              </button>
              <button type="button" className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30" onClick={() => move(i, 1)} disabled={i === selected.length - 1} aria-label={t('Move right')}>
                <ArrowRight className="h-3 w-3" />
              </button>
              <button type="button" className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-white/10" onClick={() => toggle(k)} aria-label={t('Remove')}>
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input id="rb-column-search" placeholder={t('Search columns')} value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
        {shown.length === 0 ? (
          <p className="p-3 text-sm text-slate-500 dark:text-slate-400">{t('No columns match your search.')}</p>
        ) : (
          shown.map((c) => (
            <div key={c.key} className="px-3 py-1.5">
              <Checkbox
                id={`rb-col-${c.key}`}
                label={colLabel(c, lang)}
                description={c.custom ? t('Custom property') : undefined}
                checked={selected.includes(c.key)}
                disabled={!selected.includes(c.key) && selected.length >= MAX_COLUMNS}
                onChange={() => toggle(c.key)}
              />
            </div>
          ))
        )}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('{n} of {max} columns picked', { n: selected.length, max: MAX_COLUMNS })}</p>
    </div>
  );
};

export default ColumnPicker;
