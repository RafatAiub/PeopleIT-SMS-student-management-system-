import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Archive, ArrowDown, ArrowUp, Columns3, GripVertical, Pencil, Plus, RotateCcw, Search, Settings2, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Card, Checkbox, ErrorState, Input, PageHeader, Select, Skeleton } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { useT, useLocaleStore } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { useCan } from '@/hooks/usePermissions';
import { cn } from '@/lib/cn';
import {
  OBJECTS,
  OBJECT_CATEGORIES,
  PROPERTY_TYPES,
  TYPE_META,
  objectByKey,
  type PropertyDefinition,
  type PropertyGroup,
} from '@/lib/properties';
import {
  useArchiveProperty,
  useDeleteProperty,
  useEnsureDefaultGroups,
  usePropertyDefinitions,
  useReorderGroups,
  useReorderProperties,
} from '@/lib/properties.api';
import { TypeIcon } from './TypeIcon';
import { PropertyEditor } from './PropertyEditor';
import { GroupsManager } from './GroupsManager';
import { moveBefore } from './editor.logic';

// Settings → Properties (T17). HubSpot-like: objects on the left, the chosen
// object's properties grouped on the right, a side panel to create/edit.
// Managed with the T6 `properties` right (ADMIN by default).

const NO_GROUP = '__none__';

interface Section {
  group: PropertyGroup | null;
  properties: PropertyDefinition[];
}

const PropertiesSettings: React.FC = () => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const canView = useCan('properties', 'view') || isAdmin;
  const canCreate = useCan('properties', 'create') || isAdmin;
  const canEdit = useCan('properties', 'edit') || isAdmin;
  const canDelete = useCan('properties', 'delete') || isAdmin;

  const [params, setParams] = useSearchParams();
  const entity = objectByKey(params.get('object') ?? '')?.key ?? 'STUDENT';
  const object = objectByKey(entity)!;
  const objectLabel = lang === 'bn' ? object.labelBn : t(object.label);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editor, setEditor] = useState<{ open: boolean; property: PropertyDefinition | null; groupId?: string }>({ open: false, property: null });
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'archive'; property: PropertyDefinition } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragGroupId, setDragGroupId] = useState<string | null>(null);

  const query = usePropertyDefinitions(entity, { includeArchived: true }, canView);
  const definitions = useMemo(() => query.data?.definitions ?? [], [query.data]);
  const groups = useMemo(() => [...(query.data?.groups ?? [])].sort((a, b) => a.sortOrder - b.sortOrder), [query.data]);

  const ensureDefaults = useEnsureDefaultGroups();
  const ensured = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!canCreate || !query.data || query.data.groups.length > 0 || ensured.current.has(entity)) return;
    ensured.current.add(entity);
    ensureDefaults.mutate(entity);
  }, [canCreate, query.data, entity, ensureDefaults]);

  // Reset filters when switching object.
  useEffect(() => {
    setSearch('');
    setTypeFilter('');
    setGroupFilter('');
  }, [entity]);

  const archiveMut = useArchiveProperty();
  const deleteMut = useDeleteProperty();
  const reorderProps = useReorderProperties();
  const reorderGroups = useReorderGroups();

  const filtering = !!(search.trim() || typeFilter || groupFilter);
  const canReorder = canEdit && !filtering;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return definitions
      .filter((d) => showArchived || !d.archivedAt)
      .filter((d) => !typeFilter || d.type === typeFilter)
      .filter((d) => !groupFilter || (groupFilter === NO_GROUP ? !d.groupId || !groups.some((g) => g.id === d.groupId) : d.groupId === groupFilter))
      .filter(
        (d) =>
          !q ||
          d.label.toLowerCase().includes(q) ||
          d.key.includes(q) ||
          (d.labelBn ?? '').toLowerCase().includes(q) ||
          (d.description ?? '').toLowerCase().includes(q),
      );
  }, [definitions, showArchived, typeFilter, groupFilter, search, groups]);

  const sections: Section[] = useMemo(() => {
    const out: Section[] = groups.map((g) => ({
      group: g,
      properties: visible.filter((d) => d.groupId === g.id).sort((a, b) => a.sortOrder - b.sortOrder),
    }));
    const known = new Set(groups.map((g) => g.id));
    out.push({ group: null, properties: visible.filter((d) => !d.groupId || !known.has(d.groupId)).sort((a, b) => a.sortOrder - b.sortOrder) });
    // While filtering, hide empty groups.
    return filtering ? out.filter((s) => s.properties.length) : out.filter((s) => s.group || s.properties.length);
  }, [groups, visible, filtering]);

  const groupName = (g: PropertyGroup | null) => (g ? (lang === 'bn' && g.nameBn ? g.nameBn : g.name) : t('No group'));
  const groupOf = (d: PropertyDefinition) => groups.find((g) => g.id === d.groupId) ?? null;

  /** All (unfiltered) property ids of a group, in order. */
  const groupIds = (groupId: string | null) => {
    const known = new Set(groups.map((g) => g.id));
    return definitions
      .filter((d) => (groupId ? d.groupId === groupId : !d.groupId || !known.has(d.groupId)))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((d) => d.id);
  };

  const moveProperty = (d: PropertyDefinition, delta: number) => {
    const gid = groupOf(d)?.id ?? null;
    const ids = groupIds(gid);
    const i = ids.indexOf(d.id);
    const to = i + delta;
    if (i < 0 || to < 0 || to >= ids.length) return;
    const next = [...ids];
    next.splice(i, 1);
    next.splice(to, 0, d.id);
    reorderProps.mutate({ entity, ids: next, groupId: gid });
  };

  /** Drop `id` before `beforeId` in `groupId` (moves it into that group when it came from another). */
  const dropProperty = (id: string, groupId: string | null, beforeId: string | null) => {
    if (id === beforeId) return;
    const next = moveBefore(groupIds(groupId), id, beforeId);
    reorderProps.mutate({ entity, ids: next, groupId });
  };

  const moveGroup = (index: number, delta: number) => {
    const ids = groups.map((g) => g.id);
    const to = index + delta;
    if (to < 0 || to >= ids.length) return;
    const [g] = ids.splice(index, 1);
    ids.splice(to, 0, g);
    reorderGroups.mutate({ entity, ids });
  };

  const dropGroup = (id: string, beforeId: string) => {
    if (id === beforeId) return;
    reorderGroups.mutate({ entity, ids: moveBefore(groups.map((g) => g.id), id, beforeId) });
  };

  const selectObject = (key: string) => setParams({ object: key }, { replace: true });

  if (!canView) {
    return (
      <div className="max-w-3xl mx-auto">
        <PageHeader title={t('Properties')} />
        <Alert tone="warning">{t('You do not have access to manage properties. Ask an admin.')}</Alert>
      </div>
    );
  }

  const activeCount = definitions.filter((d) => !d.archivedAt).length;
  const archivedCount = definitions.length - activeCount;

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title={t('Properties')}
        description={t('Add your own fields to students, guardians, staff and other records. Values appear in forms, record pages, lists and exports.')}
        breadcrumbs={[{ label: t('Settings'), to: '/settings' }, { label: t('Properties') }]}
      />

      <div className="flex flex-col lg:flex-row gap-5">
        {/* Objects */}
        <nav aria-label={t('Objects')} className="lg:w-60 shrink-0">
          <label className="lg:hidden block">
            <span className="sr-only">{t('Object')}</span>
            <Select value={entity} onChange={(e) => selectObject(e.target.value)}>
              {OBJECT_CATEGORIES.map((c) => (
                <optgroup key={c.key} label={t(c.label)}>
                  {OBJECTS.filter((o) => o.category === c.key).map((o) => (
                    <option key={o.key} value={o.key}>
                      {lang === 'bn' ? o.labelBn : t(o.label)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </label>
          <div className="hidden lg:block space-y-4">
            {OBJECT_CATEGORIES.map((c) => (
              <div key={c.key}>
                <h2 className="px-2 mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t(c.label)}</h2>
                <ul>
                  {OBJECTS.filter((o) => o.category === c.key).map((o) => {
                    const active = o.key === entity;
                    return (
                      <li key={o.key}>
                        <button
                          type="button"
                          onClick={() => selectObject(o.key)}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'w-full text-left px-2 py-1.5 pointer-coarse:py-3 rounded-md text-sm leading-snug focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                            active
                              ? 'bg-primary-50 text-primary-800 font-medium dark:bg-primary-500/15 dark:text-primary-200'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/6',
                          )}
                        >
                          {lang === 'bn' ? o.labelBn : t(o.label)}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        {/* Properties of the object */}
        <section className="flex-1 min-w-0" aria-labelledby="props-heading">
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h2 id="props-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                  {t('{object} properties', { object: objectLabel })}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {t('{n} active', { n: activeCount })}
                  {archivedCount > 0 ? ` · ${t('{n} archived', { n: archivedCount })}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" leftIcon={<Settings2 className="w-4 h-4" />} onClick={() => setGroupsOpen(true)}>
                  {t('Groups')}
                </Button>
                {canCreate && (
                  <Button leftIcon={<Plus className="w-4 h-4" />} onClick={() => setEditor({ open: true, property: null })}>
                    {t('Create property')}
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 mb-4">
              <Input
                aria-label={t('Search properties')}
                placeholder={t('Search properties')}
                leftIcon={<Search />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select aria-label={t('Filter by type')} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="">{t('All types')}</option>
                {PROPERTY_TYPES.map((ty) => (
                  <option key={ty} value={ty}>
                    {t(TYPE_META[ty].label)}
                  </option>
                ))}
              </Select>
              <Select aria-label={t('Filter by group')} value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
                <option value="">{t('All groups')}</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {groupName(g)}
                  </option>
                ))}
                <option value={NO_GROUP}>{t('No group')}</option>
              </Select>
              <div className="flex items-center">
                <Checkbox label={t('Show archived')} checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
              </div>
            </div>

            {query.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : query.isError ? (
              <ErrorState onRetry={() => query.refetch()} />
            ) : definitions.length === 0 ? (
              <EmptyState
                icon={<SlidersHorizontal />}
                title={t('No properties yet')}
                description={t('Create a property to collect extra information about {object}.', { object: objectLabel })}
                action={
                  canCreate ? (
                    <Button leftIcon={<Plus className="w-4 h-4" />} onClick={() => setEditor({ open: true, property: null })}>
                      {t('Create property')}
                    </Button>
                  ) : undefined
                }
              />
            ) : sections.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">{t('No properties match these filters.')}</p>
            ) : (
              <div className="space-y-5">
                {filtering && canEdit && <p className="text-xs text-slate-500">{t('Clear the filters to reorder properties.')}</p>}
                {sections.map((sec) => {
                  const gIndex = sec.group ? groups.findIndex((g) => g.id === sec.group!.id) : -1;
                  const gid = sec.group?.id ?? null;
                  return (
                    <div
                      key={gid ?? NO_GROUP}
                      onDragOver={(e) => {
                        if (canReorder && (dragId || (dragGroupId && sec.group))) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragId) dropProperty(dragId, gid, null);
                        setDragId(null);
                      }}
                    >
                      <div
                        className="flex items-center gap-2 mb-1.5"
                        draggable={canReorder && !!sec.group}
                        onDragStart={() => sec.group && setDragGroupId(sec.group.id)}
                        onDragEnd={() => setDragGroupId(null)}
                        onDragOver={(e) => {
                          if (dragGroupId && sec.group) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          if (!dragGroupId || !sec.group) return;
                          e.preventDefault();
                          e.stopPropagation();
                          dropGroup(dragGroupId, sec.group.id);
                          setDragGroupId(null);
                        }}
                      >
                        {canReorder && sec.group && <GripVertical className="w-4 h-4 text-slate-400 cursor-grab" aria-hidden />}
                        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {groupName(sec.group)}
                          {sec.group?.nameBn && lang !== 'bn' && <span className="ml-2 font-normal text-slate-500" lang="bn">{sec.group.nameBn}</span>}
                        </h3>
                        <span className="text-xs text-slate-500">({sec.properties.length})</span>
                        {canReorder && sec.group && (
                          <span className="ml-auto flex">
                            <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Move group up')} disabled={gIndex <= 0} onClick={() => moveGroup(gIndex, -1)}>
                              <ArrowUp className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Move group down')} disabled={gIndex === groups.length - 1} onClick={() => moveGroup(gIndex, 1)}>
                              <ArrowDown className="w-4 h-4" />
                            </Button>
                          </span>
                        )}
                      </div>

                      {sec.properties.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-200 dark:border-white/10 px-3 py-3 text-xs text-slate-500 flex items-center justify-between gap-2">
                          <span>{canReorder ? t('No properties in this group. Drag one here or create one.') : t('No properties in this group.')}</span>
                          {canCreate && (
                            <Button variant="link" size="xs" onClick={() => setEditor({ open: true, property: null, groupId: gid ?? '' })}>
                              {t('Add property')}
                            </Button>
                          )}
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
                          <table className="w-full text-sm">
                            <thead className="bg-slate-50 dark:bg-white/4 text-left text-xs text-slate-500 dark:text-slate-400">
                              <tr>
                                <th scope="col" className="px-3 py-2 font-medium">{t('Label')}</th>
                                <th scope="col" className="px-3 py-2 font-medium hidden md:table-cell">{t('Bangla label')}</th>
                                <th scope="col" className="px-3 py-2 font-medium">{t('Type')}</th>
                                <th scope="col" className="px-3 py-2 font-medium hidden sm:table-cell">{t('Badges')}</th>
                                <th scope="col" className="px-3 py-2 font-medium text-right hidden sm:table-cell">{t('Records')}</th>
                                <th scope="col" className="px-3 py-2 font-medium text-right">
                                  <span className="sr-only">{t('Actions')}</span>
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {sec.properties.map((d) => {
                                const ids = groupIds(gid);
                                const pos = ids.indexOf(d.id);
                                return (
                                  <tr
                                    key={d.id}
                                    draggable={canReorder}
                                    onDragStart={(e) => {
                                      e.stopPropagation();
                                      setDragId(d.id);
                                    }}
                                    onDragEnd={() => setDragId(null)}
                                    onDragOver={(e) => {
                                      if (dragId) e.preventDefault();
                                    }}
                                    onDrop={(e) => {
                                      if (!dragId) return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      dropProperty(dragId, gid, d.id);
                                      setDragId(null);
                                    }}
                                    className={cn(
                                      'border-t border-slate-100 dark:border-white/6 first:border-t-0',
                                      d.archivedAt && 'opacity-60',
                                      dragId === d.id && 'bg-primary-50 dark:bg-primary-500/10',
                                    )}
                                  >
                                    <td className="px-3 py-2 align-top">
                                      <div className="flex items-start gap-1.5">
                                        {canReorder && <GripVertical className="w-4 h-4 mt-0.5 text-slate-300 cursor-grab shrink-0" aria-hidden />}
                                        <div className="min-w-0">
                                          <button
                                            type="button"
                                            onClick={() => setEditor({ open: true, property: d })}
                                            className="font-medium text-slate-900 dark:text-slate-50 hover:underline text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 rounded"
                                          >
                                            {lang === 'bn' && d.labelBn ? d.labelBn : d.label}
                                          </button>
                                          <div className="font-mono text-xs text-slate-500 dark:text-slate-400">{d.key}</div>
                                          {d.description && <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{d.description}</div>}
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 align-top hidden md:table-cell" lang="bn">
                                      {d.labelBn || <span className="text-slate-400">—</span>}
                                    </td>
                                    <td className="px-3 py-2 align-top">
                                      <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                                        <TypeIcon type={d.type} className="w-4 h-4 text-slate-500" />
                                        <span className="whitespace-nowrap">{t(TYPE_META[d.type]?.label ?? d.type)}</span>
                                      </span>
                                    </td>
                                    <td className="px-3 py-2 align-top hidden sm:table-cell">
                                      <div className="flex flex-wrap gap-1">
                                        <Badge variant={d.isSystem ? 'info' : 'neutral'}>{d.isSystem ? t('System') : t('Custom')}</Badge>
                                        {d.required && <Badge variant="warning">{t('Required')}</Badge>}
                                        {d.isUnique && <Badge variant="neutral">{t('Unique')}</Badge>}
                                        {d.visibility !== 'ALL_STAFF' && (
                                          <Badge variant="neutral">{d.visibility === 'ADMIN_ONLY' ? t('Admins only') : t('Chosen roles')}</Badge>
                                        )}
                                        {d.showInTable && (
                                          <Badge variant="primary" title={t('Shown as a list column')}>
                                            <Columns3 className="w-3 h-3 inline mr-0.5" aria-hidden />
                                            {t('Column')}
                                          </Badge>
                                        )}
                                        {d.archivedAt && <Badge variant="danger">{t('Archived')}</Badge>}
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 align-top text-right tabular-nums hidden sm:table-cell">{d.usage}</td>
                                    <td className="px-3 py-2 align-top">
                                      <div className="flex justify-end gap-0.5">
                                        {canReorder && (
                                          <>
                                            <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Move {label} up', { label: d.label })} disabled={pos <= 0} onClick={() => moveProperty(d, -1)}>
                                              <ArrowUp className="w-4 h-4" />
                                            </Button>
                                            <Button
                                              variant="ghost"
                                              size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11"
                                              aria-label={t('Move {label} down', { label: d.label })}
                                              disabled={pos === ids.length - 1}
                                              onClick={() => moveProperty(d, 1)}
                                            >
                                              <ArrowDown className="w-4 h-4" />
                                            </Button>
                                          </>
                                        )}
                                        <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Edit {label}', { label: d.label })} onClick={() => setEditor({ open: true, property: d })}>
                                          <Pencil className="w-4 h-4" />
                                        </Button>
                                        {canEdit && !d.isSystem && (
                                          d.archivedAt ? (
                                            <Button
                                              variant="ghost"
                                              size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11"
                                              aria-label={t('Restore {label}', { label: d.label })}
                                              onClick={() => archiveMut.mutate({ id: d.id, restore: true })}
                                            >
                                              <RotateCcw className="w-4 h-4" />
                                            </Button>
                                          ) : (
                                            <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Archive {label}', { label: d.label })} onClick={() => setConfirm({ kind: 'archive', property: d })}>
                                              <Archive className="w-4 h-4" />
                                            </Button>
                                          )
                                        )}
                                        {canDelete && !d.isSystem && (
                                          <Button
                                            variant="ghost"
                                            size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11"
                                            aria-label={t('Delete {label}', { label: d.label })}
                                            title={d.usage > 0 ? t('{n} records have a value. Archive it instead.', { n: d.usage }) : undefined}
                                            disabled={d.usage > 0}
                                            onClick={() => setConfirm({ kind: 'delete', property: d })}
                                          >
                                            <Trash2 className={cn('w-4 h-4', d.usage > 0 ? 'text-slate-400' : 'text-red-600')} />
                                          </Button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </section>
      </div>

      <PropertyEditor
        isOpen={editor.open}
        onClose={() => setEditor({ open: false, property: null })}
        entity={entity}
        property={editor.property}
        groups={groups}
        definitions={definitions}
        defaultGroupId={editor.groupId}
        onManageGroups={() => setGroupsOpen(true)}
        readOnly={editor.property ? !canEdit : !canCreate}
      />
      <GroupsManager
        isOpen={groupsOpen}
        onClose={() => setGroupsOpen(false)}
        entity={entity}
        groups={groups}
        canCreate={canCreate}
        canEdit={canEdit}
        canDelete={canDelete}
      />
      <ConfirmModal
        isOpen={!!confirm}
        variant={confirm?.kind === 'delete' ? 'danger' : 'warning'}
        title={confirm?.kind === 'delete' ? t('Delete this property?') : t('Archive this property?')}
        message={
          confirm?.kind === 'delete'
            ? t('No record uses {label}, so it will be deleted for good.', { label: confirm?.property.label ?? '' })
            : t('{label} disappears from forms and lists. Saved values are kept and come back if you restore it.', { label: confirm?.property.label ?? '' })
        }
        confirmLabel={confirm?.kind === 'delete' ? t('Delete') : t('Archive')}
        cancelLabel={t('Cancel')}
        isLoading={archiveMut.isPending || deleteMut.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          const done = { onSettled: () => setConfirm(null) };
          if (confirm.kind === 'delete') deleteMut.mutate(confirm.property.id, done);
          else archiveMut.mutate({ id: confirm.property.id }, done);
        }}
      />
    </div>
  );
};

export default PropertiesSettings;
