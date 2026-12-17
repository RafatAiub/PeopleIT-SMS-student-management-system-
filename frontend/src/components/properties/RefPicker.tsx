import React, { useEffect, useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import apiClient from '@/api/client';
import { useT } from '@/i18n';
import type { RefValue } from '@/lib/properties';

// =============================================================================
// Search-and-pick for `user` (staff) and `record` (another object) properties.
// Stores { id, label }; the server re-checks the id and fills the label.
// =============================================================================

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const nm = (r: Row | null | undefined) => [r?.firstName, r?.lastName].filter(Boolean).join(' ');

interface Source {
  url: string;
  params: (q: string) => Record<string, string | number>;
  label: (r: Row) => string;
  /** Client-side filter (lists without a search parameter). */
  local?: boolean;
}

/** Search endpoints per target object. Objects not listed here take a pasted record ID. */
const SOURCES: Record<string, Source> = {
  USER: {
    url: '/users/search',
    params: (q) => ({ q }),
    label: (r) => `${nm(r)}${r.role ? ` · ${r.role}` : ''}`,
  },
  STUDENT: {
    url: '/students',
    params: (q) => ({ search: q, pageSize: 20 }),
    label: (r) => `${nm(r)}${r.studentId ? ` (${r.studentId})` : ''}`,
  },
  GUARDIAN: {
    url: '/guardians',
    params: (q) => ({ search: q, pageSize: 20 }),
    label: (r) => `${nm(r)}${r.phone ? ` (${r.phone})` : ''}`,
  },
  ENQUIRY: {
    url: '/enquiries',
    params: (q) => ({ search: q, pageSize: 20 }),
    label: (r) => `${r.studentName}${r.phone ? ` (${r.phone})` : ''}`,
  },
  FAMILY: { url: '/families', params: (q) => ({ search: q, pageSize: 20 }), label: (r) => r.name },
  STAFF: {
    url: '/hr/staff',
    params: (q) => ({ search: q, pageSize: 20 }),
    label: (r) => `${nm(r.user ?? r)}${r.employeeId ? ` (${r.employeeId})` : ''}`,
  },
  BRANCH: { url: '/branches', params: () => ({}), label: (r) => r.name, local: true },
};

function rowsOf(body: unknown): Row[] {
  const d = (body as { data?: unknown })?.data ?? body;
  if (Array.isArray(d)) return d as Row[];
  const o = d as Record<string, unknown> | null;
  for (const k of ['items', 'data', 'rows', 'students', 'guardians', 'enquiries', 'families', 'staff']) {
    if (o && Array.isArray(o[k])) return o[k] as Row[];
  }
  return [];
}

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}

interface Props {
  /** 'USER' for staff, else an object key (STUDENT, GUARDIAN…). */
  target: string;
  value: RefValue | null;
  onChange: (v: RefValue | null) => void;
  id: string;
  disabled?: boolean;
  describedBy?: string;
  invalid?: boolean;
  placeholder?: string | null;
}

export const RefPicker: React.FC<Props> = ({ target, value, onChange, id, disabled, describedBy, invalid, placeholder }) => {
  const t = useT();
  const listId = useId();
  const source = SOURCES[target];
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const query = useDebounced(q.trim());

  const { data = [], isFetching } = useQuery({
    queryKey: ['property-ref', target, source?.local ? '' : query],
    enabled: !!source && open && (source.local || query.length >= 2),
    staleTime: 30_000,
    queryFn: async () => {
      const res = await apiClient.get(source!.url, { params: source!.params(query) });
      return rowsOf(res.data);
    },
  });
  const rows = data
    .filter((r) => (target === 'USER' ? !['STUDENT', 'GUARDIAN'].includes(r.role) : true))
    .map((r) => ({ id: String(r.id), label: source ? source.label(r) : String(r.id) }))
    .filter((r) => !source?.local || !query || r.label.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 20);

  if (value) {
    return (
      <div className="flex items-center gap-2 input-field" id={id} aria-describedby={describedBy}>
        <span className="flex-1 truncate text-sm">{value.label || value.id}</span>
        {!disabled && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="p-1 rounded text-slate-500 hover:text-slate-800 dark:hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white"
            aria-label={t('Clear')}
          >
            <X className="w-4 h-4" aria-hidden />
          </button>
        )}
      </div>
    );
  }

  if (!source) {
    // No search API for this object yet: accept a record ID (validated by the server).
    return (
      <input
        id={id}
        className="input-field"
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        placeholder={placeholder || t('Paste the record ID')}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v) onChange({ id: v, label: v });
        }}
      />
    );
  }

  const choose = (r: RefValue) => {
    onChange(r);
    setQ('');
    setOpen(false);
  };

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden />
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        className="input-field pl-9"
        placeholder={placeholder || (source.local ? t('Choose…') : t('Type at least 2 letters to search'))}
        value={q}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, rows.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && open && rows[active]) {
            e.preventDefault();
            choose(rows[active]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && (source.local || query.length >= 2) && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 w-full max-h-60 overflow-auto rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 shadow-lg text-sm"
        >
          {isFetching && rows.length === 0 && <li className="px-3 py-2 text-slate-500">{t('Searching…')}</li>}
          {!isFetching && rows.length === 0 && <li className="px-3 py-2 text-slate-500">{t('No matches')}</li>}
          {rows.map((r, i) => (
            <li
              key={r.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(r);
              }}
              className={`px-3 py-2 pointer-coarse:py-3 cursor-pointer leading-snug ${i === active ? 'bg-slate-100 dark:bg-white/10' : 'hover:bg-slate-50 dark:hover:bg-white/5'}`}
            >
              {r.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
