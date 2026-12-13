import { useMemo, useState } from 'react';
import { useModuleEnabled } from '@/hooks/useModules';
import { EMPTY_SPEC, completeSpec, listParams, sameSpec, type DataToolsEntity, type FilterSpec, type SavedView, type SortSpec } from './dataTools';
import { useSavedViews, useToolFields } from './dataTools.api';

// =============================================================================
// Track G: list state for one list — active saved view, filters, sort and
// hidden columns. Pages pass `params` to their GET and `hiddenColumns` to
// DataTable. With the `data_tools` module off, nothing is loaded or sent.
// =============================================================================

export interface ColumnLike {
  key: string;
  defaultHidden?: boolean;
}

export function useListTools(entity: DataToolsEntity, columns: ColumnLike[]) {
  const enabled = useModuleEnabled('data_tools');
  const fields = useToolFields(entity, enabled);
  const views = useSavedViews(entity, enabled);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [spec, setSpec] = useState<FilterSpec>(EMPTY_SPEC);
  const [sort, setSort] = useState<SortSpec | null>(null);
  const [hidden, setHidden] = useState<string[] | null>(null);

  const allKeys = columns.map((c) => c.key);
  const defaultHidden = columns.filter((c) => c.defaultHidden).map((c) => c.key);
  const hiddenColumns = hidden ?? defaultHidden;
  const visibleColumns = allKeys.filter((k) => !hiddenColumns.includes(k));
  const active: SavedView | undefined = views.data?.find((v) => v.id === activeId);

  const applyView = (view: SavedView | null) => {
    setActiveId(view?.id ?? null);
    setSpec(completeSpec(view?.filters));
    setSort(view?.sort ?? null);
    setHidden(view?.columns ? allKeys.filter((k) => !view.columns!.includes(k)) : null);
  };

  /** Unsaved changes compared with the active view (or with "All"). */
  const dirty = useMemo(() => {
    const base = active ?? null;
    const filtersChanged = !sameSpec(spec, base?.filters ?? EMPTY_SPEC);
    const sortChanged = JSON.stringify(sort ?? null) !== JSON.stringify(base?.sort ?? null);
    const baseHidden = base?.columns ? allKeys.filter((k) => !base.columns!.includes(k)) : defaultHidden;
    const colsChanged = JSON.stringify([...hiddenColumns].sort()) !== JSON.stringify([...baseHidden].sort());
    return filtersChanged || sortChanged || colsChanged;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, spec, sort, hiddenColumns.join(','), allKeys.join(',')]);

  return {
    enabled,
    entity,
    fields: fields.data,
    allFields: [...(fields.data?.standard ?? []), ...(fields.data?.custom ?? [])],
    views: views.data ?? [],
    viewsLoading: views.isLoading,
    active,
    activeId,
    applyView,
    spec,
    setSpec,
    sort,
    setSort,
    hiddenColumns,
    setHiddenColumns: (h: string[]) => setHidden(h),
    visibleColumns,
    dirty,
    /** ?filters=&sortBy=&sortDir= for the list GET. */
    params: enabled ? listParams(spec, sort) : {},
    /** Stable key for effects/queries that refetch on change. */
    paramsKey: enabled ? JSON.stringify(listParams(spec, sort)) : '',
  };
}

export type ListTools = ReturnType<typeof useListTools>;
