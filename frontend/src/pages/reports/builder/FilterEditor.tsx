import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Input, Select } from '@/components/ui';
import { useLocaleStore, useT } from '@/i18n';
import { colLabel, OP_LABELS, type BuilderColumn, type BuilderFilter, type Cell, type FilterOp } from './reportBuilder.api';

// Report builder → filters. One row per filter: column, operator (only the
// ones the server allows for that column), value input by column type.
// Every filter must match (AND).

const MAX_FILTERS = 20;

interface Props {
  columns: BuilderColumn[];
  filters: BuilderFilter[];
  onChange: (next: BuilderFilter[]) => void;
}

const firstValue = (op: FilterOp): BuilderFilter['value'] => (op === 'in' ? [] : op === 'between' ? [null, null] : op === 'empty' || op === 'not_empty' ? undefined : '');

export const FilterEditor: React.FC<Props> = ({ columns, filters, onChange }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const byKey = new Map(columns.map((c) => [c.key, c]));

  const update = (i: number, patch: Partial<BuilderFilter>) => onChange(filters.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const remove = (i: number) => onChange(filters.filter((_, j) => j !== i));
  const add = () => {
    const c = columns[0];
    if (!c) return;
    onChange([...filters, { column: c.key, op: c.ops[0], value: firstValue(c.ops[0]) }]);
  };
  const setColumn = (i: number, key: string) => {
    const c = byKey.get(key);
    if (!c) return;
    const op = c.ops.includes(filters[i].op) ? filters[i].op : c.ops[0];
    update(i, { column: key, op, value: firstValue(op) });
  };

  const scalarInput = (c: BuilderColumn, id: string, value: Cell, onValue: (v: Cell) => void, label?: string) => {
    if (c.type === 'bool') {
      return (
        <Select
          id={id}
          aria-label={label ?? t('Value')}
          value={value === true ? 'true' : value === false ? 'false' : ''}
          placeholder={t('Choose…')}
          onChange={(e) => onValue(e.target.value === '' ? null : e.target.value === 'true')}
          options={[
            { value: 'true', label: t('Yes') },
            { value: 'false', label: t('No') },
          ]}
        />
      );
    }
    if (c.type === 'enum' && c.options) {
      return (
        <Select
          id={id}
          aria-label={label ?? t('Value')}
          value={typeof value === 'string' ? value : ''}
          placeholder={t('Choose…')}
          onChange={(e) => onValue(e.target.value)}
          options={c.options.map((o) => ({ value: o, label: t(o) }))}
        />
      );
    }
    return (
      <Input
        id={id}
        aria-label={label ?? t('Value')}
        type={c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : 'text'}
        value={value === null || value === undefined ? '' : String(value)}
        onChange={(e) => {
          const raw = e.target.value;
          onValue(c.type === 'number' ? (raw === '' ? null : Number(raw)) : raw);
        }}
      />
    );
  };

  const valueEditor = (f: BuilderFilter, i: number) => {
    const c = byKey.get(f.column);
    if (!c || f.op === 'empty' || f.op === 'not_empty') return null;
    if (f.op === 'between') {
      const [from, to] = (Array.isArray(f.value) ? f.value : [null, null]) as Cell[];
      return (
        <div className="grid grid-cols-2 gap-2">
          {scalarInput(c, `rb-f${i}-from`, from ?? null, (v) => update(i, { value: [v, to ?? null] }), t('From'))}
          {scalarInput(c, `rb-f${i}-to`, to ?? null, (v) => update(i, { value: [from ?? null, v] }), t('To'))}
        </div>
      );
    }
    if (f.op === 'in') {
      const list = (Array.isArray(f.value) ? f.value : []) as Cell[];
      if (c.type === 'enum' && c.options) {
        return (
          <div className="flex flex-wrap gap-1.5">
            {c.options.map((o) => {
              const on = list.includes(o);
              return (
                <button
                  key={o}
                  type="button"
                  aria-pressed={on}
                  onClick={() => update(i, { value: on ? list.filter((x) => x !== o) : [...list, o] })}
                  className={`rounded-full border px-2.5 py-0.5 text-xs ${on ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900' : 'border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300'}`}
                >
                  {t(o)}
                </button>
              );
            })}
          </div>
        );
      }
      return (
        <Input
          id={`rb-f${i}-in`}
          aria-label={t('Values, separated by commas')}
          placeholder={t('Values, separated by commas')}
          defaultValue={list.join(', ')}
          onBlur={(e) => {
            const parts = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
            update(i, { value: c.type === 'number' ? parts.map(Number).filter((n) => Number.isFinite(n)) : parts });
          }}
        />
      );
    }
    return scalarInput(c, `rb-f${i}-value`, (f.value as Cell) ?? null, (v) => update(i, { value: v }));
  };

  return (
    <div className="space-y-3">
      {filters.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{t('No filters: every row is included.')}</p>}
      {filters.map((f, i) => {
        const c = byKey.get(f.column);
        return (
          <div key={i} className="rounded-lg border border-slate-200 dark:border-white/10 p-3 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
              <Select
                id={`rb-f${i}-column`}
                aria-label={t('Column')}
                value={f.column}
                onChange={(e) => setColumn(i, e.target.value)}
                options={columns.map((col) => ({ value: col.key, label: colLabel(col, lang) }))}
              />
              <Select
                id={`rb-f${i}-op`}
                aria-label={t('Condition')}
                value={f.op}
                onChange={(e) => update(i, { op: e.target.value as FilterOp, value: firstValue(e.target.value as FilterOp) })}
                options={(c?.ops ?? []).map((op) => ({ value: op, label: t(OP_LABELS[op]) }))}
              />
              <Button type="button" variant="ghost" size="sm" onClick={() => remove(i)} aria-label={t('Remove filter')}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            {valueEditor(f, i)}
          </div>
        );
      })}
      <Button type="button" variant="secondary" size="sm" onClick={add} disabled={filters.length >= MAX_FILTERS || columns.length === 0} leftIcon={<Plus className="h-4 w-4" />}>
        {t('Add filter')}
      </Button>
    </div>
  );
};

export default FilterEditor;
