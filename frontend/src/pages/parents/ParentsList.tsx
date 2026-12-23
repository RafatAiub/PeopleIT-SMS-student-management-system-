import React, { useState, useEffect, useRef } from 'react';
import { UsersRound } from 'lucide-react';
import apiClient from '../../api/client';
import toast from 'react-hot-toast';
import { useTableParams } from '../../hooks/useTableParams';
import { DataTable, Column, RowAction } from '../../components/DataTable/DataTable';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Feedback';
import { useOpenFamily } from '../families/useOpenFamily';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { showUndoToast } from '../../components/common/undoToast';
import { useAuthStore } from '../../store/authStore';
import { useT } from '../../i18n';
import FileUrlField from '@/components/common/FileUrlField';
import { ACCEPT_IMAGES } from '@/lib/files.logic';
import { PropertyFieldsForm, useFormProperties } from '@/components/properties/PropertyFieldsForm';
import { PropertyValuesView } from '@/components/properties/PropertyValuesView';
import { ActivityTimeline } from '@/components/properties/ActivityTimeline';
import { ManagePropertiesLink } from '@/components/properties/ManagePropertiesLink';
import { usePropertyColumns } from '@/components/properties/PropertyColumns';
import { useListTools } from '@/components/datatools/useListTools';
import { ListToolsBar, useBulkActions } from '@/components/datatools/ListToolsBar';
import { checkBanglaName, checkBdMobileRequired, checkNid, cleanDigits, clean, normalizeBdMobile } from '@/lib/bdFields'; // Track D
import { fieldErrors } from '@/lib/properties.api';
import { toPayload as propertyPayload, validateForm as validateProperties, type PropertyValues } from '@/lib/properties';

interface ParentRow {
  id: string;
  firstName: string;
  lastName: string;
  nameBn?: string | null;
  nidNumber?: string | null;
  nidHidden?: boolean;
  email: string | null;
  phone: string;
  relationship: string;
  gender: string | null;
  dateOfBirth: string | null;
  occupation: string | null;
  avatarUrl: string | null;
  customFields?: Record<string, unknown> | null;
}

const emptyEdit = () => ({
  firstName: '', lastName: '', nameBn: '', nidNumber: '', email: '', phone: '', relationship: 'GUARDIAN',
  gender: 'MALE', dateOfBirth: '', occupation: '', avatarUrl: '',
});

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleDateString('en-GB').replace(/\//g, '-') : '—';

const ParentsList = () => {
  const [parents, setParents] = useState<ParentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false); // Track L: inline error + Retry instead of an empty table
  const { params, debouncedSearch, setPage, setPageSize, setSearch } = useTableParams();

  const t = useT();
  const role = useAuthStore((st) => st.user?.role);
  const canDelete = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const [deleteTarget, setDeleteTarget] = useState<ParentRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editTarget, setEditTarget] = useState<ParentRow | null>(null);
  const [editData, setEditData] = useState(emptyEdit());
  const [saving, setSaving] = useState(false);
  // T17 custom properties of GUARDIAN.
  const { definitions: propertyDefs } = useFormProperties('GUARDIAN');
  const propertyCols = usePropertyColumns('GUARDIAN', 'guardians-list');
  // Track G: saved views, filters, column choice, bulk actions.
  const listTools = useListTools('GUARDIAN', [
    ...['no', 'parent', 'gender', 'dob', 'occupation'].map((key) => ({ key })),
    ...propertyCols.dataColumns<ParentRow>().map((c) => ({ key: c.key, defaultHidden: c.defaultHidden })),
  ]);
  const [props, setProps] = useState<PropertyValues>({});
  const [propErrors, setPropErrors] = useState<Record<string, string>>({});
  const [bdErrors, setBdErrors] = useState<Record<string, string>>({});
  const [detailTarget, setDetailTarget] = useState<ParentRow | null>(null);

  const fetchParents = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await apiClient.get('/guardians', {
        params: { page: params.page, pageSize: params.pageSize, search: debouncedSearch || undefined, ...listTools.params },
      });
      setParents(res.data.data || []);
      setTotal(res.data.meta?.total || 0);
    } catch (error) {
      console.error('Failed to fetch parents', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.page, params.pageSize, debouncedSearch, listTools.paramsKey]);

  const openEdit = (row: ParentRow) => {
    setEditTarget(row);
    setProps(row.customFields ? { ...row.customFields } : {});
    setPropErrors({});
    setBdErrors({});
    setEditData({
      firstName: row.firstName,
      lastName: row.lastName,
      nameBn: row.nameBn || '',
      nidNumber: row.nidNumber || '',
      email: row.email || '',
      phone: row.phone || '',
      relationship: row.relationship || 'GUARDIAN',
      gender: row.gender || 'MALE',
      dateOfBirth: row.dateOfBirth ? String(row.dateOfBirth).slice(0, 10) : '',
      occupation: row.occupation || '',
      avatarUrl: row.avatarUrl || '',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editData.firstName.trim() || !editData.lastName.trim() || !editData.phone.trim()) {
      toast.error('First name, last name and mobile are required');
      return;
    }
    const bdErrs: Record<string, string> = {};
    const phoneErr = checkBdMobileRequired(editData.phone);
    if (phoneErr) bdErrs.phone = phoneErr;
    const bnErr = checkBanglaName(editData.nameBn);
    if (bnErr) bdErrs.nameBn = bnErr;
    if (!editTarget.nidHidden) {
      const nidErr = checkNid(editData.nidNumber);
      if (nidErr) bdErrs.nidNumber = nidErr;
    }
    setBdErrors(bdErrs);
    if (Object.keys(bdErrs).length) {
      toast.error(t('Please fix the highlighted fields'));
      return;
    }
    if (editData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editData.email.trim())) {
      toast.error('Enter a valid email address');
      return;
    }
    const pErrs = validateProperties(propertyDefs, props, 'edit');
    setPropErrors(pErrs);
    if (Object.keys(pErrs).length) {
      toast.error(t('Please fix the highlighted fields'));
      return;
    }
    setSaving(true);
    try {
      await apiClient.put(`/guardians/${editTarget.id}`, {
        ...(propertyDefs.length ? { customFields: propertyPayload(propertyDefs, props, 'edit') } : {}),
        firstName: editData.firstName.trim(),
        lastName: editData.lastName.trim(),
        email: editData.email.trim() || undefined,
        phone: normalizeBdMobile(editData.phone),
        nameBn: clean(editData.nameBn),
        ...(editTarget.nidHidden ? {} : { nidNumber: cleanDigits(editData.nidNumber) }),
        relationship: editData.relationship,
        gender: editData.gender,
        dateOfBirth: editData.dateOfBirth || undefined,
        occupation: editData.occupation.trim() || undefined,
        avatarUrl: editData.avatarUrl || undefined,
      });
      toast.success('Parent updated successfully');
      setEditTarget(null);
      fetchParents();
    } catch (error: any) {
      console.error('Failed to update parent', error);
      setPropErrors(fieldErrors(error));
      toast.error(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || 'Failed to update parent');
    } finally {
      setSaving(false);
    }
  };

  const columns: Column<ParentRow>[] = [
    {
      key: 'no', header: 'No.', sortable: false, width: '60px',
      render: (row) => (
        <span className="text-slate-500 dark:text-slate-400">
          {parents.findIndex((p) => p.id === row.id) + 1 + (params.page - 1) * params.pageSize}
        </span>
      ),
    },
    {
      key: 'parent', header: 'Parents',
      render: (row) => (
        <div className="flex items-center gap-3">
          {row.avatarUrl ? (
            <img src={row.avatarUrl} alt="Avatar" className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-white/10" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary-500/10 dark:bg-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-xs flex-shrink-0">
              {row.firstName?.[0] || '?'}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-medium text-slate-900 dark:text-white truncate">{row.firstName} {row.lastName}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{row.email || row.phone}</div>
          </div>
        </div>
      ),
    },
    { key: 'gender', header: 'Gender', render: (row) => (row.gender ? row.gender.charAt(0) + row.gender.slice(1).toLowerCase() : '—') },
    { key: 'dob', header: t('Date of Birth'), render: (row) => formatDate(row.dateOfBirth) },
    { key: 'occupation', header: 'Occupation', render: (row) => row.occupation || '—' },
    ...propertyCols.dataColumns<ParentRow>(),
  ];

  const bulk = useBulkActions<ParentRow>(listTools, { columns, exportName: canDelete ? 'guardians' : undefined, noun: t('guardians'), onChanged: () => fetchParents() });

  const openFamily = useOpenFamily();
  const actions: RowAction<ParentRow>[] = [
    { label: t('Details'), icon: 'view', onClick: (row) => setDetailTarget(row) },
    { label: 'Edit', icon: 'edit', onClick: openEdit },
    // T3: the guardian's household (children, combined fees, notes)
    { label: 'Family', icon: 'view', onClick: (row) => { void openFamily({ guardianId: row.id }); } },
    // T5: delete = move to the trash (restorable for 30 days, with Undo).
    ...(canDelete ? [{ label: t('Delete'), icon: 'delete' as const, variant: 'danger' as const, onClick: (row: ParentRow) => setDeleteTarget(row) }] : []),
  ];

  const confirmDeleteGuardian = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiClient.delete(`/guardians/${deleteTarget.id}`);
      showUndoToast(t('Guardian moved to trash'), res.data, () => fetchParents());
      setDeleteTarget(null);
      fetchParents();
    } catch (error: any) {
      toast.error(error.response?.data?.message || t('Could not delete'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <ConfirmModal
        isOpen={!!deleteTarget}
        title={t('Delete guardian')}
        message={t('Move this guardian to the trash? Their portal login is paused; restore within 30 days to undo.')}
        confirmLabel={t('Delete')}
        variant="danger"
        isLoading={deleting}
        onConfirm={confirmDeleteGuardian}
        onCancel={() => setDeleteTarget(null)}
      />
      <div className="glass-card p-6 rounded-2xl flex items-center gap-4">
        <div className="w-11 h-11 rounded-xl bg-primary-50 dark:bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center flex-shrink-0">
          <UsersRound className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Parents</h2>
          <p className="text-slate-600 dark:text-slate-400 mt-1 text-sm">{t('List Parents')}</p>
        </div>
        <div className="ml-auto">
          <ManagePropertiesLink object="GUARDIAN" />
        </div>
      </div>

      <div className="glass-card rounded-2xl overflow-hidden border border-slate-200/50 dark:border-white/10 shadow-xs">
        <div className="p-4 space-y-4">
          <ListToolsBar tools={listTools} />
          {loadError ? (
            <ErrorState compact title={t('Could not load parents')} onRetry={fetchParents} />
          ) : (
          <DataTable
            data={parents}
            columns={columns}
            actions={actions}
            isLoading={loading}
            searchPlaceholder={t('Search by name, email or mobile...')}
            serverSearch
            onSearch={setSearch}
            serverPagination
            totalCount={total}
            page={params.page}
            pageSize={params.pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            selectable={bulk.selectable}
            bulkActions={bulk.render}
            hiddenColumns={listTools.enabled ? listTools.hiddenColumns : undefined}
            onHiddenColumnsChange={listTools.setHiddenColumns}
            emptyTitle={t('No parents found')}
            emptyDescription={t('Parents are added from Students Admission or Online Registrations.')}
          />
          )}
        </div>
      </div>

      {bulk.modals}

      <Modal isOpen={!!editTarget} onClose={() => setEditTarget(null)} className="max-w-2xl space-y-5">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-white/5">Edit Parent</h3>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t('First Name')} <span className="text-rose-500">*</span></label>
              <input type="text" value={editData.firstName} onChange={(e) => setEditData((p) => ({ ...p, firstName: e.target.value }))} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t('Last Name')} <span className="text-rose-500">*</span></label>
              <input type="text" value={editData.lastName} onChange={(e) => setEditData((p) => ({ ...p, lastName: e.target.value }))} className="input-field" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
              <input type="email" value={editData.email} onChange={(e) => setEditData((p) => ({ ...p, email: e.target.value }))} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Mobile <span className="text-rose-500">*</span></label>
              <input type="text" value={editData.phone} onChange={(e) => { setEditData((p) => ({ ...p, phone: e.target.value })); setBdErrors((p) => ({ ...p, phone: '' })); }} className="input-field" placeholder="01XXXXXXXXX" />
              {bdErrors.phone && <p className="field-error" role="alert">{bdErrors.phone}</p>}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t('Name (Bangla)')}</label>
              <input type="text" lang="bn" maxLength={150} value={editData.nameBn} onChange={(e) => { setEditData((p) => ({ ...p, nameBn: e.target.value })); setBdErrors((p) => ({ ...p, nameBn: '' })); }} className="input-field" placeholder="বাংলায় লিখুন" />
              {bdErrors.nameBn && <p className="field-error" role="alert">{bdErrors.nameBn}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t('NID Number')}</label>
              {editTarget?.nidHidden ? (
                <div className="input-field flex items-center italic text-slate-500 dark:text-slate-400 cursor-not-allowed">{t('Hidden')}</div>
              ) : (
                <input type="text" inputMode="numeric" maxLength={25} value={editData.nidNumber} onChange={(e) => { setEditData((p) => ({ ...p, nidNumber: e.target.value })); setBdErrors((p) => ({ ...p, nidNumber: '' })); }} className="input-field" placeholder={t('10, 13 or 17 digits')} />
              )}
              {bdErrors.nidNumber && <p className="field-error" role="alert">{bdErrors.nidNumber}</p>}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Gender</label>
              <div className="flex items-center gap-6 h-10">
                {(['MALE', 'FEMALE'] as const).map((g) => (
                  <label key={g} className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input type="radio" checked={editData.gender === g} onChange={() => setEditData((p) => ({ ...p, gender: g }))} className="w-4 h-4 accent-primary-500 cursor-pointer" />
                    {g.charAt(0) + g.slice(1).toLowerCase()}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Relationship</label>
              <select value={editData.relationship} onChange={(e) => setEditData((p) => ({ ...p, relationship: e.target.value }))} className="input-field">
                <option value="FATHER">Father</option>
                <option value="MOTHER">Mother</option>
                <option value="GUARDIAN">Guardian</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t('Date of Birth')}</label>
              <input type="date" value={editData.dateOfBirth} onChange={(e) => setEditData((p) => ({ ...p, dateOfBirth: e.target.value }))} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Occupation</label>
              <input type="text" value={editData.occupation} onChange={(e) => setEditData((p) => ({ ...p, occupation: e.target.value }))} className="input-field" />
            </div>
          </div>
          <FileUrlField label="Image" value={editData.avatarUrl} onChange={(u) => setEditData((p) => ({ ...p, avatarUrl: u }))} purpose="avatar" accept={ACCEPT_IMAGES} capture />
          {editTarget && (
            <PropertyFieldsForm entity="GUARDIAN" mode="edit" values={props} onChange={setProps} errors={propErrors} recordId={editTarget.id} />
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button type="submit" variant="gradient" isLoading={saving}>{saving ? t('Saving…') : t('Save Changes')}</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!detailTarget} onClose={() => setDetailTarget(null)} className="max-w-2xl space-y-5">
        {detailTarget && (
          <>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-white/5">
              {detailTarget.firstName} {detailTarget.lastName}
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div><dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Name (Bangla)')}</dt><dd lang="bn" className="text-slate-900 dark:text-slate-100">{detailTarget.nameBn || '—'}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Mobile')}</dt><dd className="text-slate-900 dark:text-slate-100">{detailTarget.phone || '—'}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('NID Number')}</dt><dd className="text-slate-900 dark:text-slate-100">{detailTarget.nidHidden ? <span className="italic text-slate-500">{t('Hidden')}</span> : detailTarget.nidNumber || '—'}</dd></div>
            </dl>
            <PropertyValuesView
              entity="GUARDIAN"
              recordId={detailTarget.id}
              values={detailTarget.customFields ?? undefined}
              editable
              onSaved={() => fetchParents()}
            />
            <ActivityTimeline entityType="GUARDIAN" entityId={detailTarget.id} />
            <div className="flex justify-end">
              <Button type="button" variant="ghost" onClick={() => setDetailTarget(null)}>{t('Close')}</Button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};

export default ParentsList;
