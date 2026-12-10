import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button, Input, Modal } from '@/components/ui';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { useT } from '@/i18n';
import type { PropertyGroup } from '@/lib/properties';
import { useCreateGroup, useDeleteGroup, useReorderGroups, useUpdateGroup } from '@/lib/properties.api';
import { move } from './editor.logic';

// Create, rename (English + Bangla), reorder and delete the property groups of one object.

interface Row {
  id: string;
  name: string;
  nameBn: string;
}

export const GroupsManager: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  entity: string;
  groups: PropertyGroup[];
  canEdit: boolean;
  canDelete: boolean;
  canCreate: boolean;
}> = ({ isOpen, onClose, entity, groups, canEdit, canDelete, canCreate }) => {
  const t = useT();
  const createGroup = useCreateGroup();
  const updateGroup = useUpdateGroup();
  const deleteGroup = useDeleteGroup();
  const reorderGroups = useReorderGroups();
  const [rows, setRows] = useState<Row[]>([]);
  const [newName, setNewName] = useState('');
  const [newNameBn, setNewNameBn] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<Row | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRows([...groups].sort((a, b) => a.sortOrder - b.sortOrder).map((g) => ({ id: g.id, name: g.name, nameBn: g.nameBn ?? '' })));
  }, [isOpen, groups]);

  const original = (id: string) => groups.find((g) => g.id === id);
  const changed = (r: Row) => {
    const g = original(r.id);
    return !!g && (g.name !== r.name.trim() || (g.nameBn ?? '') !== r.nameBn.trim());
  };

  const saveRow = (r: Row) => {
    if (!r.name.trim()) return;
    updateGroup.mutate({ id: r.id, data: { name: r.name.trim(), nameBn: r.nameBn.trim() || null } });
  };

  const reorder = (index: number, delta: number) => {
    const next = move(rows, index, delta);
    if (next === rows) return;
    setRows(next);
    reorderGroups.mutate({ entity, ids: next.map((r) => r.id) });
  };

  const add = async () => {
    if (!newName.trim()) return;
    await createGroup.mutateAsync({ entity, name: newName.trim(), nameBn: newNameBn.trim() || null });
    setNewName('');
    setNewNameBn('');
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={t('Property groups')} size="lg">
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
          {t('Groups organise properties in forms and on record pages. Deleting a group keeps its properties; they move to "No group".')}
        </p>
        <ul className="space-y-2" aria-label={t('Property groups')}>
          {rows.map((r, i) => (
            <li key={r.id} className="flex flex-col sm:flex-row sm:items-end gap-2 rounded-lg border border-slate-200 dark:border-white/10 p-2">
              <Input
                label={t('Name')}
                value={r.name}
                disabled={!canEdit}
                onChange={(e) => setRows(rows.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)))}
                containerClassName="flex-1"
              />
              <Input
                label={t('Name in Bangla')}
                value={r.nameBn}
                disabled={!canEdit}
                lang="bn"
                onChange={(e) => setRows(rows.map((x) => (x.id === r.id ? { ...x, nameBn: e.target.value } : x)))}
                containerClassName="flex-1"
              />
              <div className="flex items-center gap-1 shrink-0">
                {canEdit && changed(r) && (
                  <Button size="sm" onClick={() => saveRow(r)} isLoading={updateGroup.isPending} disabled={!r.name.trim()}>
                    {t('Save')}
                  </Button>
                )}
                {canEdit && (
                  <>
                    <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Move up')} disabled={i === 0} onClick={() => reorder(i, -1)}>
                      <ArrowUp className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Move down')} disabled={i === rows.length - 1} onClick={() => reorder(i, 1)}>
                      <ArrowDown className="w-4 h-4" />
                    </Button>
                  </>
                )}
                {canDelete && (
                  <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Delete group')} onClick={() => setConfirmDelete(r)}>
                    <Trash2 className="w-4 h-4 text-red-600" />
                  </Button>
                )}
              </div>
            </li>
          ))}
          {rows.length === 0 && <li className="text-sm text-slate-500">{t('No groups yet.')}</li>}
        </ul>

        {canCreate && (
          <div className="mt-5 border-t border-slate-100 dark:border-white/6 pt-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 mb-2">{t('Add a group')}</h3>
            <div className="flex flex-col sm:flex-row sm:items-end gap-2">
              <Input label={t('Name')} value={newName} onChange={(e) => setNewName(e.target.value)} containerClassName="flex-1" maxLength={80} />
              <Input label={t('Name in Bangla')} value={newNameBn} lang="bn" onChange={(e) => setNewNameBn(e.target.value)} containerClassName="flex-1" maxLength={80} />
              <Button leftIcon={<Plus className="w-4 h-4" />} onClick={add} isLoading={createGroup.isPending} disabled={!newName.trim()}>
                {t('Add')}
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmModal
        isOpen={!!confirmDelete}
        title={t('Delete this group?')}
        message={t('Its properties are kept and move to "No group".')}
        confirmLabel={t('Delete')}
        cancelLabel={t('Cancel')}
        isLoading={deleteGroup.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          deleteGroup.mutate(confirmDelete.id, { onSettled: () => setConfirmDelete(null) });
        }}
      />
    </>
  );
};
