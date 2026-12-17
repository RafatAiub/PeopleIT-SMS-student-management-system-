import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useLocaleStore, useT } from '@/i18n';
import { cn } from '@/lib/cn';
import {
  defaultOp,
  fieldLabel,
  isComplete,
  needsValue,
  opLabel,
  optionLabel,
  type FieldOption,
  type FilterCondition,
  type FilterKind,
  type FilterSpec,
  type ToolField,
} from './dataTools';

// =============================================================================
// Track G: filter rows (field · operator · value), match all / any.
// Inline panel under the view tabs; nothing is applied until "Apply".
// =============================================================================

export type OptionSources = Partial<Record<'classes' | 'sections' | 'branches', FieldOption[]>>;

export function optionsOf(f: ToolField | undefined, sources: OptionSources): FieldOption[] {
  if (!f) return [];
  if (f.optionsFrom) return sources[f.optionsFrom] ?? [];
  return f.options ?? [];
}

/** One value editor for a field kind (filter rows and bulk edit). */
export const ValueInput: React.FC<{
  kind: FilterKind | null;
  value: FilterCondition['value'];
  onChange: (v: FilterCondition['value']) => void;
  options: FieldOption[];
  /** Several options at once (filters) or exactly one (bulk edit). */
  multiple?: boolean;
  label: string;
  id?: string;
}> = ({ kind, value, onChange, options, multiple = true, label, id }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  if (kind === 'select' || kind === 'multi') {
    if (!multiple) {
      return (
        <select id={id} aria-label={label} className="input-field min-h-10" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t('— none —')}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {optionLabel(o, lang)}
            </option>
          ))}
        </select>
      );
    }
    const chosen = Array.isArray(value) ? value : value ? [String(value)] : [];
    if (!options.length) return <p className="text-xs text-slate-500 py-2">{t('No options yet')}</p>;
    return (
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 py-1">
        {options.map((o) => {
          const on = chosen.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? chosen.filter((x) => x !== o.value) : [...chosen, o.value])}
              className={cn(
                'min-h-9 rounded-full border px-3 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white',
                on
                  ? 'border-[#0a0a0a] dark:border-white bg-primary-600 dark:bg-white/20 text-white'
                  : 'border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5',
              )}
            >
              {optionLabel(o, lang)}
            </button>
          );
        })}
      </div>
    );
  }
  if (kind === 'boolean') {
    return (
      <select
        id={id}
        aria-label={label}
        className="input-field min-h-10"
        value={value === true ? 'true' : value === false ? 'false' : ''}
        onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value === 'true')}
      >
        <option value="">{t('Choose…')}</option>
        <option value="true">{t('Yes')}</option>
        <option value="false">{t('No')}</option>
      </select>
    );
  }
  return (
    <input
      id={id}
      aria-label={label}
      className="input-field min-h-10"
      type={kind === 'number' ? 'number' : kind === 'date' ? 'date' : 'text'}
      value={value === undefined || value === null ? '' : String(value)}
      onChange={(e) => onChange(kind === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}
    />
  );
};

export const FilterBuilder: React.FC<{
  fields: ToolField[];
  spec: FilterSpec;
  sources: OptionSources;
  onApply: (spec: FilterSpec) => void;
  onClose: () => void;
}> = ({ fields, spec, sources, onApply, onClose }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const [draft, setDraft] = useState<FilterSpec>(spec);
  useEffect(() => setDraft(spec), [spec]);
  const filterable = fields.filter((f) => f.kind && f.ops.length && f.filterable !== false);
  const byId = new Map(filterable.map((f) => [f.id, f]));
  const standard = filterable.filter((f) => f.source === 'standard');
  const custom = filterable.filter((f) => f.source === 'custom');

  const setRow = (i: number, patch: Partial<FilterCondition>) =>
    setDraft((d) => ({ ...d, conditions: d.conditions.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));
  const addRow = () => {
    const first = standard[0] ?? custom[0];
    if (!first) return;
    setDraft((d) => ({ ...d, conditions: [...d.conditions, { field: first.id, op: defaultOp(first) }] }));
  };
  const incomplete = draft.conditions.filter((c) => !isComplete(c)).length;

  return (
    <section aria-label={t('Filters')} className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-3 sm:p-4 space-y-3 animate-fadeIn">
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
        <span>{t('Show records that match')}</span>
        <select
          aria-label={t('Match')}
          className="input-field w-auto min-h-9 py-1"
          value={draft.match}
          onChange={(e) => setDraft((d) => ({ ...d, match: e.target.value === 'any' ? 'any' : 'all' }))}
        >
          <option value="all">{t('all filters')}</option>
          <option value="any">{t('any filter')}</option>
        </select>
      </div>

      {draft.conditions.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{t('No filters yet. Add one to narrow the list.')}</p>}

      <ul className="space-y-2">
        {draft.conditions.map((c, i) => {
          const f = byId.get(c.field);
          const rowLabel = t('Filter {n}', { n: i + 1 });
          return (
            <li key={i} className="grid gap-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,10rem)_minmax(0,1fr)_auto] items-start rounded-lg bg-slate-50 dark:bg-white/3 p-2">
              <select
                aria-label={`${rowLabel}: ${t('Field')}`}
                className="input-field min-h-10"
                value={c.field}
                onChange={(e) => {
                  const nf = byId.get(e.target.value);
                  setRow(i, { field: e.target.value, op: nf ? defaultOp(nf) : 'is', value: undefined });
                }}
              >
                <optgroup label={t('Fields')}>
                  {standard.map((x) => (
                    <option key={x.id} value={x.id}>
                      {fieldLabel(x, lang)}
                    </option>
                  ))}
                </optgroup>
                {custom.length > 0 && (
                  <optgroup label={t('Custom properties')}>
                    {custom.map((x) => (
                      <option key={x.id} value={x.id}>
                        {fieldLabel(x, lang)}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <select
                aria-label={`${rowLabel}: ${t('Condition')}`}
                className="input-field min-h-10"
                value={c.op}
                onChange={(e) => setRow(i, { op: e.target.value as FilterCondition['op'] })}
              >
                {(f?.ops ?? []).map((op) => (
                  <option key={op} value={op}>
                    {t(opLabel(op, f?.kind ?? null))}
                  </option>
                ))}
              </select>
              <div className="min-w-0">
                {needsValue(c.op) ? (
                  <ValueInput
                    kind={f?.kind ?? 'text'}
                    value={c.value}
                    onChange={(v) => setRow(i, { value: v })}
                    options={optionsOf(f, sources)}
                    label={`${rowLabel}: ${t('Value')}`}
                  />
                ) : (
                  <span className="sr-only">{t('No value needed')}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, conditions: d.conditions.filter((_, j) => j !== i) }))}
                aria-label={`${t('Remove')} ${rowLabel}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white"
              >
                <Trash2 className="w-4 h-4" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={addRow} disabled={draft.conditions.length >= 20}>
          {t('Add filter')}
        </Button>
        <div className="ml-auto flex items-center gap-2">
          {incomplete > 0 && <span className="text-xs text-amber-700 dark:text-amber-300">{t('{n} filter(s) need a value', { n: incomplete })}</span>}
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button variant="primary" size="sm" onClick={() => onApply(draft)} disabled={incomplete > 0}>
            {t('Apply filters')}
          </Button>
        </div>
      </div>
    </section>
  );
};
