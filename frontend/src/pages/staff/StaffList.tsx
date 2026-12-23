import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, ShieldAlert } from 'lucide-react';
import apiClient from '../../api/client';
import toast from 'react-hot-toast';
import { useTableParams } from '../../hooks/useTableParams';
import { DataTable, Column, RowAction } from '../../components/DataTable/DataTable';
import { EmployeeBdDetails } from '../../components/employee/EmployeeBdDetails'; // Track D
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Feedback';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import FileUrlField from '@/components/common/FileUrlField';
import AuthedImage from '@/components/common/AuthedImage';
import { ACCEPT_IMAGES } from '@/lib/files.logic';
import { Drawer } from '../../components/ui/Drawer';
import DocumentsPanel, { STAFF_DOCUMENT_CATEGORIES } from '@/components/common/DocumentsPanel'; // T16
import { useAllowed } from '@/hooks/usePermissions';
import { translate } from '@/i18n';
import { useT } from '../../i18n';
import { PropertyFieldsForm, useFormProperties } from '@/components/properties/PropertyFieldsForm';
import { PropertyValuesView } from '@/components/properties/PropertyValuesView';
import { ActivityTimeline } from '@/components/properties/ActivityTimeline';
import { ManagePropertiesLink } from '@/components/properties/ManagePropertiesLink';
import { usePropertyColumns } from '@/components/properties/PropertyColumns';
import { fieldErrors } from '@/lib/properties.api';
import { initialValues, toPayload as propertyPayload, validateForm as validateProperties, type PropertyValues } from '@/lib/properties';

// B063: which login the new staff member gets. "Auto" follows the designation
// (Teacher → teacher login; guard, cleaner… → none). Never MANAGEMENT/ADMIN.
const LOGIN_OPTIONS = [
  { value: '', label: 'Auto (from the role name)' },
  { value: 'TEACHER', label: 'Teacher login' },
  { value: 'ACCOUNTANT', label: 'Accountant login' },
  { value: 'LIBRARIAN', label: 'Librarian login' },
  { value: 'TRANSPORT_OFFICER', label: 'Transport officer login' },
  { value: 'NONE', label: 'No login (cannot sign in)' },
];

interface StaffRow {
  id: string;
  gender: string | null;
  dateOfBirth: string | null;
  address: string | null;
  staffRole: { id: string; name: string } | null;
  user: { id: string; firstName: string; lastName: string; email: string; phone: string | null; avatarUrl: string | null };
  customFields?: Record<string, unknown> | null;
}

const emptyForm = () => ({
  staffRoleId: '', firstName: '', lastName: '', email: '', phone: '',
  gender: '', dateOfBirth: '', avatarUrl: '', address: '',
});

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleDateString('en-GB').replace(/\//g, '-') : '—';

const labelClass = 'block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1';
const Req = () => <span className="text-rose-500">*</span>;

type FormState = ReturnType<typeof emptyForm>;

const StaffFields: React.FC<{
  data: FormState;
  setData: React.Dispatch<React.SetStateAction<FormState>>;
  roles: { id: string; name: string }[];
  emailReadOnly?: boolean;
}> = ({ data, setData, roles, emailReadOnly }) => {
  const t = useT();
  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setData((p) => ({ ...p, [key]: e.target.value }));

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className={labelClass}>Role <Req /></label>
          <select value={data.staffRoleId} onChange={set('staffRoleId')} className="input-field">
            <option value="">{t('Select Role')}</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <div>
          <label className={labelClass}>{t('First Name')} <Req /></label>
          <input type="text" value={data.firstName} onChange={set('firstName')} placeholder={t('First Name')} className="input-field" />
        </div>
        <div>
          <label className={labelClass}>{t('Last Name')} <Req /></label>
          <input type="text" value={data.lastName} onChange={set('lastName')} placeholder={t('Last Name')} className="input-field" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className={labelClass}>Email <Req /></label>
          <input type="email" value={data.email} onChange={set('email')} placeholder="Email" readOnly={emailReadOnly}
            className={`input-field ${emailReadOnly ? 'opacity-70 cursor-not-allowed' : ''}`} />
        </div>
        <div>
          <label className={labelClass}>Mobile <Req /></label>
          <input type="text" value={data.phone} onChange={set('phone')} placeholder="Mobile" className="input-field" />
        </div>
        <div>
          <label className={labelClass}>Gender <Req /></label>
          <div className="flex items-center gap-6 h-10">
            {(['MALE', 'FEMALE'] as const).map((g) => (
              <label key={g} className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input type="radio" checked={data.gender === g} onChange={() => setData((p) => ({ ...p, gender: g }))} className="w-4 h-4 accent-primary-500 cursor-pointer" />
                {g.charAt(0) + g.slice(1).toLowerCase()}
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className={labelClass}>{t('Date of Birth')} <Req /></label>
          <input type="date" value={data.dateOfBirth} onChange={set('dateOfBirth')} className="input-field" />
        </div>
        <div>
          <FileUrlField label="Image" value={data.avatarUrl} onChange={(u) => setData((p) => ({ ...p, avatarUrl: u }))} purpose="avatar" accept={ACCEPT_IMAGES} capture />
        </div>
        <div>
          <label className={labelClass}>Address <Req /></label>
          <input type="text" value={data.address} onChange={set('address')} placeholder="Address" className="input-field" />
        </div>
      </div>
    </>
  );
};

const validate = (data: FormState): string | null => {
  if (!data.staffRoleId) return 'Please select a role';
  if (!data.firstName.trim() || !data.lastName.trim()) return 'First and last name are required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) return 'Enter a valid email address';
  if (!data.phone.trim()) return 'Mobile is required';
  if (!data.gender) return 'Please select a gender';
  if (!data.dateOfBirth) return 'Date of birth is required';
  if (!data.address.trim()) return 'Address is required';
  return null;
};

const StaffList = () => {
  const [roles, setRoles] = useState<{ id: string; name: string }[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false); // Track L: inline error + Retry instead of an empty table
  const { params, debouncedSearch, setPage, setPageSize, setSearch } = useTableParams();

  const [form, setForm] = useState(emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [loginRole, setLoginRole] = useState('');
  const t = useT();
  const navigate = useNavigate();
  // Track E: the record page's Edit button links here with ?q=<email>&edit=<userId>.
  const [searchParams, setSearchParams] = useSearchParams();
  const editParam = searchParams.get('edit');
  useEffect(() => {
    const q = searchParams.get('q');
    if (q) setSearch(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [editTarget, setEditTarget] = useState<StaffRow | null>(null);
  const [editForm, setEditForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StaffRow | null>(null);
  const [docsTarget, setDocsTarget] = useState<StaffRow | null>(null);
  const canEditStaffDocs = useAllowed(['SUPER_ADMIN', 'ADMIN'], 'staff', 'edit');
  const [deleting, setDeleting] = useState(false);
  // T17 custom properties of STAFF (sent with create/update).
  const { definitions: propertyDefs } = useFormProperties('STAFF');
  const propertyCols = usePropertyColumns('STAFF', 'staff-list');
  const [createProps, setCreateProps] = useState<PropertyValues>({});
  const [createPropErrors, setCreatePropErrors] = useState<Record<string, string>>({});
  const [editProps, setEditProps] = useState<PropertyValues>({});
  const [editPropErrors, setEditPropErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (propertyDefs.length) setCreateProps((p) => (Object.keys(p).length ? p : initialValues(propertyDefs)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyDefs.length]);

  const fetchStaff = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await apiClient.get('/staff-management/staff', {
        params: { page: params.page, pageSize: params.pageSize, search: debouncedSearch || undefined },
      });
      setStaff(res.data.data || []);
      setTotal(res.data.meta?.total || 0);
    } catch (error) {
      console.error('Failed to fetch staff', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiClient.get('/staff-management/roles')
      .then((res) => setRoles(res.data.data || []))
      .catch((err) => console.error('Failed to fetch roles', err));
  }, []);

  useEffect(() => {
    fetchStaff();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.page, params.pageSize, debouncedSearch]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validate(form);
    if (err) { toast.error(err); return; }
    const pErrs = validateProperties(propertyDefs, createProps, 'create');
    setCreatePropErrors(pErrs);
    if (Object.keys(pErrs).length) { toast.error(t('Please fix the highlighted fields')); return; }
    setSubmitting(true);
    try {
      const res = await apiClient.post('/staff-management/staff', {
        staffRoleId: form.staffRoleId,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        gender: form.gender,
        dateOfBirth: form.dateOfBirth,
        avatarUrl: form.avatarUrl || undefined,
        address: form.address.trim(),
        ...(loginRole ? { loginRole } : {}),
        ...(propertyDefs.length ? { customFields: propertyPayload(propertyDefs, createProps, 'create') } : {}),
      });
      toast.success(t('Staff member created successfully'));
      if (res.data.data.password) setCredentials({ email: res.data.data.email, password: res.data.data.password });
      else toast(t('Added without a login. They cannot sign in until an admin gives them one on the Users page.'), { duration: 7000 });
      setLoginRole('');
      setForm(emptyForm());
      setCreateProps(initialValues(propertyDefs));
      setCreatePropErrors({});
      fetchStaff();
    } catch (error: any) {
      console.error('Failed to create staff', error);
      setCreatePropErrors(fieldErrors(error));
      toast.error(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || 'Failed to create staff member');
    } finally {
      setSubmitting(false);
    }
  };

  const openEdit = (row: StaffRow) => {
    setEditTarget(row);
    setEditProps(row.customFields ? { ...row.customFields } : {});
    setEditPropErrors({});
    setEditForm({
      staffRoleId: row.staffRole?.id || '',
      firstName: row.user.firstName,
      lastName: row.user.lastName,
      email: row.user.email,
      phone: row.user.phone || '',
      gender: row.gender || '',
      dateOfBirth: row.dateOfBirth ? String(row.dateOfBirth).slice(0, 10) : '',
      avatarUrl: row.user.avatarUrl || '',
      address: row.address || '',
    });
  };

  useEffect(() => {
    if (!editParam) return;
    const row = staff.find((r) => r.user.id === editParam);
    if (!row) return;
    openEdit(row);
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editParam, staff]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const err = validate(editForm);
    if (err) { toast.error(err); return; }
    const pErrs = validateProperties(propertyDefs, editProps, 'edit');
    setEditPropErrors(pErrs);
    if (Object.keys(pErrs).length) { toast.error(t('Please fix the highlighted fields')); return; }
    setSaving(true);
    try {
      await apiClient.put(`/staff-management/staff/${editTarget.id}`, {
        staffRoleId: editForm.staffRoleId,
        firstName: editForm.firstName.trim(),
        lastName: editForm.lastName.trim(),
        phone: editForm.phone.trim(),
        gender: editForm.gender,
        dateOfBirth: editForm.dateOfBirth,
        avatarUrl: editForm.avatarUrl || null,
        address: editForm.address.trim(),
        ...(propertyDefs.length ? { customFields: propertyPayload(propertyDefs, editProps, 'edit') } : {}),
      });
      toast.success('Staff member updated successfully');
      setEditTarget(null);
      fetchStaff();
    } catch (error: any) {
      console.error('Failed to update staff', error);
      setEditPropErrors(fieldErrors(error));
      toast.error(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || 'Failed to update staff member');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/staff-management/staff/${deleteTarget.id}`);
      toast.success('Staff member removed');
      setDeleteTarget(null);
      fetchStaff();
    } catch (error: any) {
      console.error('Failed to remove staff', error);
      toast.error(error.response?.data?.message || 'Failed to remove staff member');
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<StaffRow>[] = [
    {
      key: 'no', header: 'No.', sortable: false, width: '60px',
      render: (row) => <span className="text-slate-500 dark:text-slate-400">{staff.findIndex((s) => s.id === row.id) + 1 + (params.page - 1) * params.pageSize}</span>,
    },
    {
      key: 'name', header: 'Name',
      render: (row) => (
        <div className="flex items-center gap-3">
          {row.user.avatarUrl ? (
            <AuthedImage src={row.user.avatarUrl} alt="Avatar" className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-white/10" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary-500/10 dark:bg-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-xs flex-shrink-0">
              {row.user.firstName?.[0] || '?'}
            </div>
          )}
          <div className="min-w-0">
            <Link to={`/staff/${row.user.id}`} className="block font-medium text-slate-900 dark:text-white truncate hover:underline">{row.user.firstName} {row.user.lastName}</Link>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{row.user.email}</div>
          </div>
        </div>
      ),
    },
    { key: 'role', header: 'Role', render: (row) => row.staffRole?.name || '—' },
    { key: 'mobile', header: 'Mobile', render: (row) => row.user.phone || '—' },
    { key: 'dob', header: t('Date of Birth'), render: (row) => formatDate(row.dateOfBirth) },
    { key: 'gender', header: 'Gender', render: (row) => (row.gender ? row.gender.charAt(0) + row.gender.slice(1).toLowerCase() : '—') },
    { key: 'address', header: 'Address', render: (row) => row.address || '—' },
    ...propertyCols.dataColumns<StaffRow>(),
  ];

  const actions: RowAction<StaffRow>[] = [
    { label: translate('View record'), icon: 'view', onClick: (row) => navigate(`/staff/${row.user.id}`) },
    { label: 'Edit', icon: 'edit', onClick: openEdit },
    { label: translate('Details & documents'), onClick: (row) => setDocsTarget(row) },
    { label: 'Remove', icon: 'delete', onClick: (row) => setDeleteTarget(row), variant: 'danger' },
  ];

  return (
    <div className="space-y-6">
      <div className="glass-card p-6 rounded-2xl">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t('Create Staff')}</h3>
          <ManagePropertiesLink object="STAFF" />
        </div>
        {roles.length === 0 && (
          <p className="text-sm text-amber-700 dark:text-amber-400 mb-4">{t('Create a role under Roles & Permissions first. Every staff member needs one.')}</p>
        )}
        <form onSubmit={handleCreate} className="space-y-4">
          <StaffFields data={form} setData={setForm} roles={roles} />
          <div>
            <label htmlFor="staff-login-role" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">{t('Login access')}</label>
            <select id="staff-login-role" value={loginRole} onChange={(e) => setLoginRole(e.target.value)} className="input-field">
              {LOGIN_OPTIONS.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
            </select>
          </div>
          <PropertyFieldsForm entity="STAFF" mode="create" values={createProps} onChange={setCreateProps} errors={createPropErrors} />
          <div className="pt-2">
            <Button type="submit" variant="gradient" isLoading={submitting}>{submitting ? 'Submitting…' : 'Submit'}</Button>
          </div>
        </form>
      </div>

      <div className="glass-card rounded-2xl overflow-hidden border border-slate-200/50 dark:border-white/10 shadow-xs">
        <div className="px-6 pt-5">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t('List Staff')}</h3>
        </div>
        <div className="p-4">
          {loadError ? (
            <ErrorState compact title={t('Could not load staff')} onRetry={fetchStaff} />
          ) : (
          <DataTable
            data={staff}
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
            emptyTitle={t('No staff yet')}
            emptyDescription={t('Staff you create above will show up here.')}
          />
          )}
        </div>
      </div>

      <Modal isOpen={!!editTarget} onClose={() => setEditTarget(null)} className="max-w-4xl space-y-5">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-white/5">Edit Staff</h3>
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <StaffFields data={editForm} setData={setEditForm} roles={roles} emailReadOnly />
          {editTarget && (
            <PropertyFieldsForm entity="STAFF" mode="edit" values={editProps} onChange={setEditProps} errors={editPropErrors} recordId={editTarget.id} />
          )}
          {editTarget && <EmployeeBdDetails userId={editTarget.user.id} />}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button type="submit" variant="gradient" isLoading={saving}>{saving ? t('Saving…') : t('Save Changes')}</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!credentials} onClose={() => setCredentials(null)} className="max-w-md space-y-4">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">Staff Login Created</h3>
        <div className="rounded-xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-4 space-y-3">
          <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <p className="text-xs">This password is shown only once. Share it with the staff member securely.</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Email</p>
            <code className="block px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-sm font-mono text-slate-900 dark:text-white break-all">{credentials?.email}</code>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Password</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-sm font-mono text-slate-900 dark:text-white break-all">{credentials?.password}</code>
              <button type="button" title="Copy password"
                onClick={() => { if (credentials) { navigator.clipboard.writeText(credentials.password); toast.success('Copied to clipboard!'); } }}
                className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-primary-600 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors flex-shrink-0">
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <Button type="button" variant="gradient" onClick={() => setCredentials(null)}>Done</Button>
        </div>
      </Modal>

      <Drawer
        isOpen={!!docsTarget}
        onClose={() => setDocsTarget(null)}
        title={docsTarget ? `${translate('Documents')}: ${docsTarget.user.firstName} ${docsTarget.user.lastName}` : ''}
        width="lg"
      >
        {docsTarget && (
          <div className="space-y-6 mb-6">
            <PropertyValuesView entity="STAFF" recordId={docsTarget.id} values={docsTarget.customFields ?? undefined} editable={canEditStaffDocs} onSaved={() => fetchStaff()} />
            <ActivityTimeline entityType="STAFF" entityId={docsTarget.id} />
          </div>
        )}
        {docsTarget && (
          <DocumentsPanel
            entityType="staff"
            entityId={docsTarget.user.id}
            purpose="staff_document"
            categories={STAFF_DOCUMENT_CATEGORIES}
            canUpload={canEditStaffDocs}
            canManage={canEditStaffDocs}
          />
        )}
      </Drawer>

      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Remove this staff member?"
        message={`${deleteTarget?.user.firstName} ${deleteTarget?.user.lastName} will be removed from the list and their login disabled. Payroll and ID card history is kept.`}
        confirmLabel="Remove"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default StaffList;
