import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowDownUp, Download, Filter, MoreHorizontal, Pencil, Save, Trash2, Upload, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { Modal } from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { exportRows, type Column } from '@/components/DataTable/DataTable';
import { formatNumber, useLocaleStore, useT } from '@/i18n';
import { apiErrorMessage } from '@/lib/properties.api';
import { cn } from '@/lib/cn';
import { describeCondition, fieldLabel, type FilterSpec } from './dataTools';
import { bulkDelete, useViewMutations } from './dataTools.api';
import { FilterBuilder, type OptionSources } from './FilterBuilder';
import { BulkEditModal } from './BulkEditModal';
import { ImportWizard } from './ImportWizard';
import type { ListTools } from './useListTools';

// =============================================================================
// Track G: saved-view tabs + filter / sort / save / import controls for a
// list, and the bulk action buttons for DataTable's selection bar.
// Pattern: tabs (role=tablist) → toolbar → inline filter panel → chips.
// =============================================================================

export const ListToolsBar: React.FC<{
  tools: ListTools;
  sources?: OptionSources;
  /** Shown on the Import button and wizard title, e.g. "Import students". */
  importTitle?: string;
  onImported?: () => void;
}> = ({ tools, sources = {}, importTitle, onImported }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const { create, update, remove } = useViewMutations(tools.entity);
  const [showFilters, setShowFilters] = useState(false);
  const [saveOpen, setSaveOpen] = useState<null | 'new' | 'rename'>(null);
  const [name, setName] = useState('');
  const [share, setShare] = useState(false);
  const [toDelete, setToDelete] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  if (!tools.enabled) return null;
  const fields = tools.allFields;
  const byId = new Map(fields.map((f) => [f.id, f]));
  const canShare = !!tools.fields?.canShare;
  const active = tools.active;
  const sortable = (tools.fields?.standard ?? []).filter((f) => f.sortable);

  const apply = (spec: FilterSpec) => {
    tools.setSpec(spec);
    setShowFilters(false);
  };
  const removeCondition = (i: number) => tools.setSpec({ ...tools.spec, conditions: tools.spec.conditions.filter((_, j) => j !== i) });

  const viewBody = () => ({ filters: tools.spec, columns: tools.visibleColumns, sort: tools.sort });

  const saveActive = async () => {
    if (!active) return;
    try {
      await update.mutateAsync({ id: active.id, ...viewBody() });
      toast.success(t('View saved'));
    } catch (e) {
      toast.error(apiErrorMessage(e, t('Could not save the view')));
    }
  };

  const submitName = async () => {
    try {
      if (saveOpen === 'rename' && active) {
        await update.mutateAsync({ id: active.id, name, isShared: share });
      } else {
        const v = await create.mutateAsync({ name, isShared: share, ...viewBody() });
        tools.applyView(v);
      }
      toast.success(t('View saved'));
      setSaveOpen(null);
    } catch (e) {
      toast.error(apiErrorMessage(e, t('Could not save the view')));
    }
  };

  const deleteActive = async () => {
    if (!active) return;
    try {
      await remove.mutateAsync(active.id);
      tools.applyView(null);
      toast.success(t('View deleted'));
    } catch (e) {
      toast.error(apiErrorMessage(e, t('Could not delete the view')));
    } finally {
      setToDelete(false);
    }
  };

  const tabClass = (on: boolean) =>
    cn(
      'inline-flex min-h-10 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white rounded-t-md',
      on
        ? 'border-[#0a0a0a] dark:border-white text-slate-900 dark:text-white'
        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white',
    );

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-2 border-b border-slate-200 dark:border-white/10">
        <div role="tablist" aria-label={t('Saved views')} className="flex min-w-0 flex-1 overflow-x-auto">
          <button type="button" role="tab" aria-selected={!tools.activeId} className={tabClass(!tools.activeId)} onClick={() => tools.applyView(null)}>
            {t('All records')}
          </button>
          {tools.views.map((v) => (
            <button key={v.id} type="button" role="tab" aria-selected={tools.activeId === v.id} className={tabClass(tools.activeId === v.id)} onClick={() => tools.applyView(v)}>
              {v.isShared && <Users className="w-3.5 h-3.5" aria-label={t('Shared with the school')} />}
              {v.name}
            </button>
          ))}
        </div>
        {active?.canManage && (
          <Dropdown
            width="w-56"
            trigger={(p) => (
              <button {...p} type="button" aria-label={t('View options')} className="mb-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white">
                <MoreHorizontal className="w-4 h-4" aria-hidden />
              </button>
            )}
            sections={[
              {
                items: [
                  {
                    id: 'rename',
                    label: t('Rename or share'),
                    icon: <Pencil className="w-4 h-4" />,
                    onSelect: () => {
                      setName(active.name);
                      setShare(active.isShared);
                      setSaveOpen('rename');
                    },
                  },
                  { id: 'delete', label: t('Delete view'), icon: <Trash2 className="w-4 h-4" />, danger: true, onSelect: () => setToDelete(true) },
                ],
              },
            ]}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={showFilters || tools.spec.conditions.length ? 'outline' : 'secondary'}
          size="sm"
          leftIcon={<Filter className="w-4 h-4" />}
          aria-expanded={showFilters}
          onClick={() => setShowFilters((s) => !s)}
        >
          {t('Filters')}
          {tools.spec.conditions.length > 0 && (
            <span className="ml-1 rounded-full bg-primary-600 dark:bg-white/20 px-1.5 text-xs font-semibold text-white tabular-nums">{formatNumber(tools.spec.conditions.length)}</span>
          )}
        </Button>
        {sortable.length > 0 && (
          <label className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
            <ArrowDownUp className="w-4 h-4" aria-hidden />
            <span className="sr-only">{t('Sort by')}</span>
            <select
              aria-label={t('Sort by')}
              className="input-field w-auto min-h-9 py-1"
              value={tools.sort ? `${tools.sort.field}:${tools.sort.dir}` : ''}
              onChange={(e) => {
                const [field, dir] = e.target.value.split(':');
                tools.setSort(field ? { field, dir: dir === 'asc' ? 'asc' : 'desc' } : null);
              }}
            >
              <option value="">{t('Newest first')}</option>
              {sortable.flatMap((f) => [
                <option key={`${f.id}:asc`} value={`${f.id}:asc`}>
                  {fieldLabel(f, lang)} ↑
                </option>,
                <option key={`${f.id}:desc`} value={`${f.id}:desc`}>
                  {fieldLabel(f, lang)} ↓
                </option>,
              ])}
            </select>
          </label>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {tools.dirty && active?.canManage && (
            <Button variant="secondary" size="sm" leftIcon={<Save className="w-4 h-4" />} onClick={saveActive} isLoading={update.isPending}>
              {t('Save view')}
            </Button>
          )}
          {tools.dirty && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setName('');
                setShare(false);
                setSaveOpen('new');
              }}
            >
              {t('Save as new view')}
            </Button>
          )}
          {tools.fields?.canImport && importTitle && (
            <Button variant="secondary" size="sm" leftIcon={<Upload className="w-4 h-4" />} onClick={() => setImportOpen(true)}>
              {importTitle}
            </Button>
          )}
        </div>
      </div>

      {showFilters && <FilterBuilder fields={fields} spec={tools.spec} sources={sources} onApply={apply} onClose={() => setShowFilters(false)} />}

      {!showFilters && tools.spec.conditions.length > 0 && (
        <ul className="flex flex-wrap items-center gap-2" aria-label={t('Active filters')}>
          {tools.spec.conditions.map((c, i) => (
            <li key={i} className="inline-flex items-center gap-1 rounded-full border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 pl-3 pr-1 text-xs text-slate-800 dark:text-slate-100">
              <span className="py-1.5">{describeCondition(c, byId.get(c.field), lang, t)}</span>
              <button
                type="button"
                aria-label={t('Remove filter')}
                onClick={() => removeCondition(i)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white"
              >
                <X className="w-3.5 h-3.5" aria-hidden />
              </button>
            </li>
          ))}
          {tools.spec.conditions.length > 1 && (
            <li className="text-xs text-slate-500">{tools.spec.match === 'any' ? t('Any filter matches') : t('All filters match')}</li>
          )}
          <li>
            <button type="button" onClick={() => tools.setSpec({ match: 'all', conditions: [] })} className="text-xs font-medium text-primary-600 dark:text-slate-100 hover:underline min-h-7 px-1">
              {t('Clear all')}
            </button>
          </li>
        </ul>
      )}

      <Modal
        isOpen={!!saveOpen}
        onClose={() => setSaveOpen(null)}
        title={saveOpen === 'rename' ? t('Rename or share view') : t('Save as new view')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSaveOpen(null)}>
              {t('Cancel')}
            </Button>
            <Button variant="primary" onClick={submitName} disabled={!name.trim()} isLoading={create.isPending || update.isPending}>
              {t('Save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label htmlFor="view-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
              {t('View name')}
            </label>
            <input id="view-name" className="input-field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          {canShare && (
            <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
              <input type="checkbox" className="mt-0.5 w-4 h-4 accent-[#0a0a0a]" checked={share} onChange={(e) => setShare(e.target.checked)} />
              <span>
                {t('Share with the whole school')}
                <span className="block text-xs text-slate-500 dark:text-slate-400">{t('Everyone who can open this list sees the view as a tab.')}</span>
              </span>
            </label>
          )}
        </div>
      </Modal>

      <ConfirmModal
        isOpen={toDelete}
        title={t('Delete view')}
        message={t('Delete the view "{name}"? The records are not affected.', { name: active?.name ?? '' })}
        confirmLabel={t('Delete')}
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={deleteActive}
        onCancel={() => setToDelete(false)}
      />

      {tools.fields?.canImport && importTitle && (
        <ImportWizard
          isOpen={importOpen}
          entity={tools.entity}
          targets={tools.fields.importTargets}
          title={importTitle}
          onClose={() => setImportOpen(false)}
          onImported={() => onImported?.()}
        />
      )}
    </div>
  );
};

/** Buttons for DataTable's `bulkActions` slot: edit a field, export, delete. */
export function useBulkActions<T extends { id: string }>(
  tools: ListTools,
  opts: { columns: Column<T>[]; exportName?: string; noun: string; onChanged: () => void; sources?: OptionSources },
) {
  const t = useT();
  const [editIds, setEditIds] = useState<string[] | null>(null);
  const [deleteIds, setDeleteIds] = useState<{ ids: string[]; clear: () => void } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const canEdit = tools.enabled && !!tools.fields?.canEdit;
  const canDelete = tools.enabled && !!tools.fields?.canDelete;
  const visible = opts.columns.filter((c) => !tools.hiddenColumns.includes(c.key));

  const render = (selected: T[], clear: () => void) => (
    <>
      {canEdit && (
        <Button variant="secondary" size="sm" leftIcon={<Pencil className="w-4 h-4" />} onClick={() => setEditIds(selected.map((r) => r.id))}>
          {t('Edit field')}
        </Button>
      )}
      {opts.exportName && (
        <Button variant="secondary" size="sm" leftIcon={<Download className="w-4 h-4" />} onClick={() => void exportRows(selected, visible, `${opts.exportName}-selected`, 'csv')}>
          {t('Export CSV')}
        </Button>
      )}
      {canDelete && (
        <Button variant="danger-soft" size="sm" leftIcon={<Trash2 className="w-4 h-4" />} onClick={() => setDeleteIds({ ids: selected.map((r) => r.id), clear })}>
          {t('Delete')}
        </Button>
      )}
    </>
  );

  const confirmDelete = async () => {
    if (!deleteIds) return;
    setDeleting(true);
    try {
      const res = await bulkDelete(tools.entity, deleteIds.ids);
      if (res.failed.length) toast.error(t('{n} moved to the trash, {f} failed: {msg}', { n: formatNumber(res.deleted), f: formatNumber(res.failed.length), msg: res.failed[0].message }));
      else toast.success(t('{n} moved to the trash', { n: formatNumber(res.deleted) }));
      deleteIds.clear();
      opts.onChanged();
    } catch (e) {
      toast.error(apiErrorMessage(e, t('Could not delete the records')));
    } finally {
      setDeleting(false);
      setDeleteIds(null);
    }
  };

  const modals = (
    <>
      <BulkEditModal
        isOpen={!!editIds}
        entity={tools.entity}
        ids={editIds ?? []}
        fields={tools.allFields}
        sources={opts.sources ?? {}}
        onClose={() => setEditIds(null)}
        onDone={opts.onChanged}
      />
      <ConfirmModal
        isOpen={!!deleteIds}
        title={t('Delete {n} {noun}', { n: formatNumber(deleteIds?.ids.length ?? 0), noun: opts.noun })}
        message={t('Move the selected records to the trash? You can restore them within 30 days.')}
        confirmLabel={t('Delete')}
        variant="danger"
        isLoading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteIds(null)}
      />
    </>
  );

  return { selectable: canEdit || canDelete || !!opts.exportName, render, modals };
}
