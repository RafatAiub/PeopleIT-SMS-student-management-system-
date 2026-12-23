import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import apiClient from '../../api/client';
import toast from 'react-hot-toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTableParams } from '../../hooks/useTableParams';
import { DataTable, Column, RowAction } from '../../components/DataTable/DataTable';
import { Drawer, Button, Input, PageHeader, ErrorState } from '../../components/ui';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { showUndoToast } from '@/components/common/undoToast';
import { translate } from '@/i18n';
import AuthedImage from '@/components/common/AuthedImage';
import DocumentsPanel, { STAFF_DOCUMENT_CATEGORIES } from '@/components/common/DocumentsPanel'; // T16
import { useAllowed } from '@/hooks/usePermissions';
import { PropertyFieldsForm, useFormProperties } from '@/components/properties/PropertyFieldsForm';
import { PropertyValuesView } from '@/components/properties/PropertyValuesView';
import { ActivityTimeline } from '@/components/properties/ActivityTimeline';
import { ManagePropertiesLink } from '@/components/properties/ManagePropertiesLink';
import { EmployeeBdDetails } from '@/components/employee/EmployeeBdDetails'; // Track D
import { fieldErrors, useRecordValues } from '@/lib/properties.api';
import { toPayload as propertyPayload, validateForm as validateProperties, type PropertyValues } from '@/lib/properties';
import { useT } from '@/i18n';

interface TeacherRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  avatarUrl?: string | null;
  teacherProfile?: {
    /** Teacher.id — the record that carries TEACHER custom properties. */
    id?: string;
    gender?: string | null;
    dateOfBirth?: string | null;
    qualification?: string | null;
    address?: string | null;
    permanentAddress?: string | null;
    canManageStudents?: boolean;
  } | null;
}

const emptyEdit = () => ({
  firstName: '', lastName: '', phone: '', gender: 'MALE', dateOfBirth: '', qualification: '',
  address: '', permanentAddress: '', canManageStudents: false,
});

const TEACHERS_KEY = 'teachers';

const TeacherDetails = () => {
  const t = useT();
  const queryClient = useQueryClient();
  const { params, debouncedSearch, setPage, setPageSize, setSearch } = useTableParams();

  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: [TEACHERS_KEY, params.page, params.pageSize, debouncedSearch],
    queryFn: async () => {
      const res = await apiClient.get('/users', {
        params: { role: 'TEACHER', page: params.page, pageSize: params.pageSize, search: debouncedSearch || undefined },
      });
      return { teachers: (res.data?.data || []) as TeacherRow[], total: res.data?.meta?.total || 0 };
    },
  });
  const teachers = data?.teachers ?? [];
  const total = data?.total ?? 0;
  const navigate = useNavigate();
  // Track E: the record page's Edit button links here with ?q=<email>&edit=<userId>.
  const [searchParams, setSearchParams] = useSearchParams();
  const editParam = searchParams.get('edit');
  React.useEffect(() => {
    const q = searchParams.get('q');
    if (q) setSearch(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [editTarget, setEditTarget] = useState<TeacherRow | null>(null);
  const [editData, setEditData] = useState(emptyEdit());
  const [deleteTarget, setDeleteTarget] = useState<TeacherRow | null>(null);
  const [docsTarget, setDocsTarget] = useState<TeacherRow | null>(null);
  const canEditStaffDocs = useAllowed(['SUPER_ADMIN', 'ADMIN'], 'staff', 'edit');
  // T17 custom properties of TEACHER (values loaded from the generic endpoint).
  const { definitions: propertyDefs } = useFormProperties('TEACHER');
  const editTeacherId = editTarget?.teacherProfile?.id;
  const editValues = useRecordValues('TEACHER', editTeacherId, !!editTeacherId && propertyDefs.length > 0);
  const [props, setProps] = useState<PropertyValues>({});
  const [propErrors, setPropErrors] = useState<Record<string, string>>({});
  React.useEffect(() => {
    setProps(editValues.data?.values ? { ...editValues.data.values } : {});
    setPropErrors({});
  }, [editValues.data, editTarget]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: [TEACHERS_KEY] });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, any> }) => apiClient.put(`/users/${id}`, payload),
    onSuccess: () => {
      toast.success('Teacher updated successfully');
      setEditTarget(null);
      invalidate();
    },
    onError: (error: any) => {
      console.error('Failed to update teacher', error);
      setPropErrors(fieldErrors(error));
      toast.error(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || 'Failed to update teacher');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/users/${id}`),
    onSuccess: (res) => {
      showUndoToast(translate('Teacher moved to trash'), res.data, () => invalidate());
      setDeleteTarget(null);
      invalidate();
    },
    onError: (error: any) => {
      console.error('Failed to delete teacher', error);
      toast.error(error.response?.data?.message || 'Failed to delete teacher');
    },
  });

  const openEdit = (row: TeacherRow) => {
    setEditTarget(row);
    setEditData({
      firstName: row.firstName,
      lastName: row.lastName,
      phone: row.phone || '',
      gender: row.teacherProfile?.gender || 'MALE',
      dateOfBirth: row.teacherProfile?.dateOfBirth ? String(row.teacherProfile.dateOfBirth).slice(0, 10) : '',
      qualification: row.teacherProfile?.qualification || '',
      address: row.teacherProfile?.address || '',
      permanentAddress: row.teacherProfile?.permanentAddress || '',
      canManageStudents: !!row.teacherProfile?.canManageStudents,
    });
  };

  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!editParam) return;
    const row = teachers.find((r) => r.id === editParam);
    if (!row) return;
    openEdit(row);
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editParam, teachers]);

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const errs: Record<string, string> = {};
    if (!editData.firstName.trim()) errs.firstName = 'First name is required';
    if (!editData.lastName.trim()) errs.lastName = 'Last name is required';
    setEditErrors(errs);
    const pErrs = validateProperties(propertyDefs, props, 'edit');
    setPropErrors(pErrs);
    if (Object.keys(errs).length > 0 || Object.keys(pErrs).length > 0) return;

    updateMutation.mutate({
      id: editTarget.id,
      payload: {
        firstName: editData.firstName,
        lastName: editData.lastName,
        phone: editData.phone || undefined,
        gender: editData.gender,
        dateOfBirth: editData.dateOfBirth || undefined,
        qualification: editData.qualification || undefined,
        address: editData.address || undefined,
        permanentAddress: editData.permanentAddress || undefined,
        canManageStudents: editData.canManageStudents,
        ...(propertyDefs.length && editValues.data ? { customFields: propertyPayload(propertyDefs, props, 'edit') } : {}),
      },
    });
  };

  const columns: Column<TeacherRow>[] = [
    {
      key: 'no', header: 'No.', sortable: false, width: '60px',
      render: (row) => <span className="text-slate-500 dark:text-slate-400">{teachers.findIndex((t) => t.id === row.id) + 1 + (params.page - 1) * params.pageSize}</span>,
    },
    {
      key: 'teacher', header: 'Teacher', primary: true,
      exportValue: (row) => `${row.firstName} ${row.lastName}`,
      render: (row) => (
        <div className="flex items-center gap-3">
          {row.avatarUrl ? (
            <AuthedImage src={row.avatarUrl} alt="Avatar" className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-white/10" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary-500/10 dark:bg-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-xs flex-shrink-0">
              {row.firstName?.[0] || '?'}
            </div>
          )}
          <div className="min-w-0">
            <Link to={`/staff/${row.id}`} className="block font-medium text-slate-900 dark:text-white truncate hover:underline">{row.firstName} {row.lastName}</Link>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{row.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'gender', header: 'Gender',
      exportValue: (row) => row.teacherProfile?.gender || '',
      render: (row) => row.teacherProfile?.gender ? row.teacherProfile.gender.charAt(0) + row.teacherProfile.gender.slice(1).toLowerCase() : '—',
    },
    {
      key: 'dob', header: t('Date of Birth'),
      exportValue: (row) => row.teacherProfile?.dateOfBirth ? String(row.teacherProfile.dateOfBirth).slice(0, 10) : '',
      render: (row) => row.teacherProfile?.dateOfBirth ? new Date(row.teacherProfile.dateOfBirth).toLocaleDateString('en-GB').replace(/\//g, '-') : '—',
    },
    {
      key: 'qualification', header: 'Qualification',
      exportValue: (row) => row.teacherProfile?.qualification || '',
      render: (row) => row.teacherProfile?.qualification || '—',
    },
  ];

  const actions: RowAction<TeacherRow>[] = [
    { label: translate('View record'), icon: 'view', onClick: (row) => navigate(`/staff/${row.id}`) },
    { label: 'Edit', icon: 'edit', onClick: openEdit },
    { label: translate('Details & documents'), onClick: (row) => setDocsTarget(row) },
    { label: 'Delete', icon: 'delete', onClick: (row) => setDeleteTarget(row), variant: 'danger' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t('Manage Teacher')} description={t('List Teacher')} actions={<ManagePropertiesLink object="TEACHER" />} />

      <div className="glass-card rounded-2xl overflow-hidden border border-slate-200/50 dark:border-white/10 shadow-xs">
        <div className="p-4">
          {isError ? (
            <ErrorState compact title={translate('Could not load teachers')} onRetry={() => refetch()} />
          ) : (
            <DataTable
              data={teachers}
              columns={columns}
              actions={actions}
              isLoading={isLoading}
              searchPlaceholder="Search by name or email..."
              serverSearch
              onSearch={setSearch}
              serverPagination
              totalCount={total}
              page={params.page}
              pageSize={params.pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              exportFileName="teachers"
              emptyTitle="No teachers found"
              emptyDescription="Add a teacher from Add New Teacher."
            />
          )}
        </div>
      </div>

      <Drawer
        isOpen={!!editTarget}
        onClose={() => setEditTarget(null)}
        title="Edit Teacher"
        width="lg"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button type="submit" form="teacher-edit-form" variant="primary" isLoading={updateMutation.isPending}>
              {updateMutation.isPending ? t('Saving…') : t('Save Changes')}
            </Button>
          </>
        }
      >
        <form id="teacher-edit-form" onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="edit-teacher-first-name"
              label={t('First Name')}
              required
              value={editData.firstName}
              onChange={(e) => setEditData((p) => ({ ...p, firstName: e.target.value }))}
              error={editErrors.firstName}
              data-autofocus
            />
            <Input
              id="edit-teacher-last-name"
              label={t('Last Name')}
              required
              value={editData.lastName}
              onChange={(e) => setEditData((p) => ({ ...p, lastName: e.target.value }))}
              error={editErrors.lastName}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="edit-teacher-phone"
              label="Mobile"
              value={editData.phone}
              onChange={(e) => setEditData((p) => ({ ...p, phone: e.target.value }))}
            />
            <div>
              <label className="field-label">Gender</label>
              <div className="flex items-center gap-6 h-10">
                {(['MALE', 'FEMALE'] as const).map((g) => (
                  <label key={g} className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input type="radio" checked={editData.gender === g} onChange={() => setEditData((p) => ({ ...p, gender: g }))} className="w-4 h-4 accent-primary-500 cursor-pointer" />
                    {g.charAt(0) + g.slice(1).toLowerCase()}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="edit-teacher-dob"
              type="date"
              label={t('Date of Birth')}
              value={editData.dateOfBirth}
              onChange={(e) => setEditData((p) => ({ ...p, dateOfBirth: e.target.value }))}
            />
            <Input
              id="edit-teacher-qualification"
              label="Qualification"
              value={editData.qualification}
              onChange={(e) => setEditData((p) => ({ ...p, qualification: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="edit-teacher-address"
              label={t('Current Address')}
              value={editData.address}
              onChange={(e) => setEditData((p) => ({ ...p, address: e.target.value }))}
            />
            <Input
              id="edit-teacher-permanent-address"
              label={t('Permanent Address')}
              value={editData.permanentAddress}
              onChange={(e) => setEditData((p) => ({ ...p, permanentAddress: e.target.value }))}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={editData.canManageStudents} onChange={(e) => setEditData((p) => ({ ...p, canManageStudents: e.target.checked }))} className="w-4 h-4 rounded-sm accent-primary-500 cursor-pointer" />
            {t('Grant permission to manage students and parents')}
          </label>
          {editTeacherId && (
            <PropertyFieldsForm entity="TEACHER" mode="edit" values={props} onChange={setProps} errors={propErrors} recordId={editTeacherId} />
          )}
          {editTarget && <EmployeeBdDetails userId={editTarget.id} />}
        </form>
      </Drawer>

      <Drawer
        isOpen={!!docsTarget}
        onClose={() => setDocsTarget(null)}
        title={docsTarget ? `${translate('Documents')}: ${docsTarget.firstName} ${docsTarget.lastName}` : ''}
        width="lg"
      >
        {docsTarget?.teacherProfile?.id && (
          <div className="space-y-6 mb-6">
            <PropertyValuesView entity="TEACHER" recordId={docsTarget.teacherProfile.id} editable={canEditStaffDocs} />
            <ActivityTimeline entityType="TEACHER" entityId={docsTarget.teacherProfile.id} />
          </div>
        )}
        {docsTarget && (
          <DocumentsPanel
            entityType="staff"
            entityId={docsTarget.id}
            purpose="staff_document"
            categories={STAFF_DOCUMENT_CATEGORIES}
            canUpload={canEditStaffDocs}
            canManage={canEditStaffDocs}
          />
        )}
      </Drawer>

      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Delete this teacher?"
        message={`${deleteTarget?.firstName} ${deleteTarget?.lastName}'s account moves to the trash and their login stops. You can restore it within 30 days.`}
        confirmLabel="Delete"
        variant="danger"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default TeacherDetails;
