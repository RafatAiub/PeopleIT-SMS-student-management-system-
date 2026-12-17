import React, { useMemo, useState } from 'react';
import { Columns3 } from 'lucide-react';
import { Dropdown } from '@/components/ui';
import type { Column as DataColumn } from '@/components/DataTable/DataTable';
import { formatCurrency, formatDate, formatNumber, useLocaleStore, useT } from '@/i18n';
import { usePropertyDefinitions } from '@/lib/properties.api';
import {
  loadVisibleColumns,
  propertyCell,
  propertyColumns,
  propertyExport,
  saveVisibleColumns,
  type FormatOptions,
  type PropertyColumn,
} from '@/lib/properties';

// =============================================================================
// Reusable column adapter for any list: custom properties marked "show in
// table" become optional columns (visibility saved per list), with cell text
// and CSV export helpers. Usage:
//   const cols = usePropertyColumns('STUDENT', 'students-list');
//   <PropertyColumnsMenu {...cols} />
//   cols.visible.map(c => <th>{c.header}</th>) / cols.cell(c, row)
//   const exp = cols.exportAll(); headers.push(...exp.headers); row.push(...exp.row(r))
// =============================================================================

export function usePropertyColumns(entity: string, storageKey: string) {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const { data } = usePropertyDefinitions(entity);
  const all = useMemo(() => propertyColumns(data?.definitions, lang), [data, lang]);
  const key = `cols:${storageKey}`;
  const [chosen, setChosen] = useState<string[] | null>(() => loadVisibleColumns(key));
  // Default: every showInTable property is visible.
  const visibleIds = chosen ?? all.map((c) => c.id);
  const visible = all.filter((c) => visibleIds.includes(c.id));

  const opts: FormatOptions = {
    lang,
    formatMoney: (n) => formatCurrency(n, { decimals: 2 }),
    formatNumber: (n) => formatNumber(n),
    formatDate: (iso) => formatDate(iso),
    yes: t('Yes'),
    no: t('No'),
  };
  /** CSV-safe options: plain numbers, ISO dates, so spreadsheets can sort them. */
  const csvOpts: FormatOptions = { lang, yes: t('Yes'), no: t('No') };

  const toggle = (id: string) => {
    const next = visibleIds.includes(id) ? visibleIds.filter((x) => x !== id) : [...visibleIds, id];
    setChosen(next);
    saveVisibleColumns(key, next);
  };

  return {
    all,
    visible,
    visibleIds,
    toggle,
    cell: (col: PropertyColumn, row: { customFields?: unknown } | null | undefined) => propertyCell(col, row, opts),
    /** Every showInTable property (not only the visible ones) for CSV export. */
    exportAll: () => propertyExport(all, csvOpts),
    /**
     * Columns for components/DataTable: rendered cells, CSV/Excel values, and
     * toggled from the table's own Columns menu (hidden ones are not exported).
     */
    dataColumns: <T extends { customFields?: unknown }>(): DataColumn<T>[] =>
      all.map((c) => ({
        key: c.id,
        header: c.header,
        sortable: false,
        hideOnMobile: true,
        defaultHidden: !visibleIds.includes(c.id),
        render: (row: T) => propertyCell(c, row, opts) || '—',
        exportValue: (row: T) => propertyCell(c, row, csvOpts),
      })),
  };
}

export const PropertyColumnsMenu: React.FC<{ all: PropertyColumn[]; visibleIds: string[]; toggle: (id: string) => void }> = ({
  all,
  visibleIds,
  toggle,
}) => {
  const t = useT();
  if (all.length === 0) return null;
  return (
    <Dropdown
      width="w-64"
      header={<span className="text-xs text-slate-500">{t('Custom property columns')}</span>}
      trigger={(p) => (
        <button
          {...p}
          type="button"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white"
        >
          <Columns3 className="w-4 h-4" aria-hidden />
          {t('Columns')}
        </button>
      )}
      sections={[
        {
          items: all.map((c) => ({
            id: c.id,
            label: c.header,
            selected: visibleIds.includes(c.id),
            onSelect: () => toggle(c.id),
          })),
        },
      ]}
    />
  );
};
