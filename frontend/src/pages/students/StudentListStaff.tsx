import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import apiClient from '../../api/client';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import { useTableParams } from '../../hooks/useTableParams';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { DataTable, Column, RowAction } from '../../components/DataTable/DataTable';
import { PageHeader, Select } from '../../components/ui';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { ErrorState } from '../../components/ui/Feedback';
import { StudentEditDrawer } from './StudentEditDrawer';
import { ClassMeta } from './studentFormUtils';
import { useOpenFamily } from '../families/useOpenFamily';
import { showUndoToast } from '@/components/common/undoToast';
import { translate } from '@/i18n';
import { useCan, useCanOpen, useMyPermissions } from '@/hooks/usePermissions';
import { useBranches } from '@/components/saas/saas.api';
import { usePropertyColumns } from '@/components/properties/PropertyColumns';
import { ManagePropertiesLink } from '@/components/properties/ManagePropertiesLink';
import { useListTools } from '@/components/datatools/useListTools';
import { ListToolsBar, useBulkActions } from '@/components/datatools/ListToolsBar';
import { useT } from '@/i18n';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'GRADUATED', label: 'Graduated' },
  { value: 'TRANSFERRED', label: 'Transferred' },
];

const StudentListStaff = () => {
  const t = useT();
  const { user } = useAuthStore();
  const navigate = useNavigate();
  // T6: the role grid decides (admins, or staff given "Students: create").
  const canOpenPage = useCanOpen();
  const canAdmit = canOpenPage('/students/admission', ['SUPER_ADMIN', 'ADMIN']);
  const canEdit = useCan('students', 'edit');
  const canDelete = useCan('students', 'delete');
  // T6 branch filter: admins pick any branch; a branch-limited user picks among theirs.
  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const { data: myPerms } = useMyPermissions();
  const { data: allBranches } = useBranches({ status: 'all', enabled: isAdmin });
  const branchOptions = (isAdmin ? allBranches?.items ?? [] : myPerms?.branches ?? []).map((b) => ({ value: b.id, label: b.name }));
  // T3: family lookup is open to staff that can read families (teachers: own sections, server-checked).
  const canOpenFamily = ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT', 'TEACHER'].includes(user?.role ?? '');
  const openFamily = useOpenFamily();

  const [students, setStudents] = useState<any[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [classes, setClasses] = useState<ClassMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const { params, debouncedSearch, setPage, setPageSize, setSearch, setFilter } = useTableParams();
  // T17: custom properties marked "show in table" (also in the CSV/Excel export).
  const propertyCols = usePropertyColumns('STUDENT', 'students-list');
  const listTools = useListTools('STUDENT', [
    { key: 'name' },
    { key: 'studentId' },
    { key: 'class' },
    { key: 'status' },
    ...propertyCols.dataColumns<any>().map((c) => ({ key: c.key, defaultHidden: c.defaultHidden })),
  ]);

  const [editingStudent, setEditingStudent] = useState<any>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState<any>(null);
  const [deletingStudent, setDeletingStudent] = useState(false);

  const fetchStudents = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const queryParams = new URLSearchParams({
        page: params.page.toString(),
        pageSize: params.pageSize.toString(),
      });
      if (debouncedSearch) queryParams.append('search', debouncedSearch);
      if (params.filters.classId) queryParams.append('classId', params.filters.classId);
      if (params.filters.status) queryParams.append('status', params.filters.status);
      if (params.filters.branchId) queryParams.append('branchId', params.filters.branchId);
      // Track G: field/property filters and sort of the active view.
      for (const [k, v] of Object.entries(listTools.params)) queryParams.append(k, v);

      const response = await apiClient.get(`/students?${queryParams.toString()}`);
      setStudents(response.data.data || []);
      setTotalStudents(response.data.meta?.total || 0);
    } catch (error: any) {
      console.error('Failed to fetch students data', error);
      toast.error(error.response?.data?.message || 'Failed to fetch student data');
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const fetchClasses = async () => {
    try {
      const response = await apiClient.get('/students/meta/classes');
      setClasses(response.data.data || []);
    } catch (error) {
      console.error('Failed to fetch classes metadata', error);
      toast.error('Failed to load class list');
    }
  };

  useEffect(() => {
    fetchStudents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.page, params.pageSize, debouncedSearch, params.filters.classId, params.filters.status, params.filters.branchId, listTools.paramsKey]);

  useEffect(() => {
    fetchClasses();
  }, []);

  const handleOpenEdit = (student: any) => {
    setEditingStudent(student);
    setIsEditOpen(true);
  };

  const handleConfirmDeleteStudent = async () => {
    if (!studentToDelete) return;
    setDeletingStudent(true);
    try {
      const res = await apiClient.delete(`/students/${studentToDelete.id}`);
      showUndoToast(translate('Student moved to trash'), res.data, () => fetchStudents());
      setStudentToDelete(null);
      fetchStudents();
    } catch (error: any) {
      console.error('Failed to delete student', error);
      toast.error(error.response?.data?.message || 'Failed to delete student');
    } finally {
      setDeletingStudent(false);
    }
  };

  const studentColumns: Column<any>[] = [
    {
      key: 'name',
      header: t('Student Name'),
      accessor: 'firstName',
      primary: true,
      exportValue: (s) => `${s.firstName} ${s.lastName}`,
      render: (student) => (
        <div className="flex items-center gap-3">
          {student.avatarUrl || student.user?.avatarUrl ? (
            <img
              src={student.avatarUrl || student.user?.avatarUrl}
              alt="Avatar"
              className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-white/10"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-blue-500/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              {student.firstName?.[0] || '?'}
            </div>
          )}
          <div>
            <div className="font-medium text-slate-900 dark:text-white">{student.firstName} {student.lastName}</div>
            <div className="text-xs text-slate-500">{student.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'studentId',
      header: t('Admission No'),
      accessor: 'studentId',
    },
    {
      key: 'class',
      header: t('Class / Roll'),
      sortable: false,
      exportValue: (s) => `${s.class?.name || 'N/A'} (Roll: ${s.rollNumber || 'N/A'})`,
      render: (student) => (
        <>
          <span className="font-medium text-slate-900 dark:text-white">{student.class?.name || 'N/A'}</span>
          <span className="text-slate-500"> (Roll: {student.rollNumber || 'N/A'})</span>
        </>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: false,
      exportValue: (s) => s.status || 'ACTIVE',
      render: (student) => (
        <Badge variant={student.status === 'ACTIVE' ? 'success' : 'danger'} motionKey={student.status}>
          {student.status || 'ACTIVE'}
        </Badge>
      ),
    },
    ...propertyCols.dataColumns<any>(),
  ];

  // Track G: saved views, filters, column choice, bulk actions.
  const classOptions = classes.map((c) => ({ value: c.id, label: c.name }));
  const optionSources = { classes: classOptions, branches: branchOptions };
  const bulk = useBulkActions<any>(listTools, {
    columns: studentColumns,
    exportName: user?.role === 'LIBRARIAN' ? undefined : 'students',
    noun: translate('students'),
    onChanged: () => fetchStudents(),
    sources: optionSources,
  });

  const studentActions: RowAction<any>[] = [
    { label: t('View profile'), icon: 'view', onClick: (student) => navigate(`/students/${student.id}`) },
    // T3: open the student's family (siblings, guardians, combined fees)
    ...(canOpenFamily ? [{ label: 'Family', icon: 'view' as const, onClick: (student: { id: string }) => { void openFamily({ studentId: student.id }); } }] : []),
    ...(canEdit ? [{ label: t('Edit student'), icon: 'edit' as const, onClick: handleOpenEdit }] : []),
    ...(canDelete ? [{ label: t('Delete student'), icon: 'delete' as const, variant: 'danger' as const, onClick: (student: any) => setStudentToDelete(student) }] : []),
  ];

  const toolbar = (
    <>
      {branchOptions.length > 1 && (
        <Select
          aria-label={translate('Filter by branch')}
          value={params.filters.branchId || ''}
          onChange={(e) => setFilter('branchId', e.target.value)}
          className="w-auto min-w-40"
          placeholder={translate('All branches')}
          options={branchOptions}
        />
      )}
      <Select
        aria-label="Filter by class"
        value={params.filters.classId || ''}
        onChange={(e) => setFilter('classId', e.target.value)}
        className="w-auto min-w-40"
        placeholder={t('All Classes')}
        options={classes.map((c) => ({ value: c.id, label: c.name }))}
      />
      <Select
        aria-label="Filter by status"
        value={params.filters.status || ''}
        onChange={(e) => setFilter('status', e.target.value)}
        className="w-auto min-w-36"
        placeholder={t('All Statuses')}
        options={STATUS_OPTIONS}
      />
    </>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students"
        description={t('Manage student enrollments and profiles.')}
        actions={
          <div className="flex items-center gap-3">
            <ManagePropertiesLink object="STUDENT" />
            {canAdmit && (
              <Button variant="outline" onClick={() => navigate('/students/bulk-data')}>
                {translate('Import from Excel')}
              </Button>
            )}
            {canAdmit && (
              <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={() => navigate('/students/admission')}>
                {translate('Add Student')}
              </Button>
            )}
          </div>
        }
      />

      <ListToolsBar tools={listTools} sources={optionSources} importTitle={translate('Import students')} onImported={fetchStudents} />

      {loadError ? (
        <ErrorState compact title={translate('Could not load students')} onRetry={fetchStudents} />
      ) : (
        <DataTable
          data={students}
          columns={studentColumns}
          actions={studentActions}
          onRowClick={(student) => navigate(`/students/${student.id}`)}
          isLoading={loading}
          searchPlaceholder={translate('Search students by name or ID...')}
          serverSearch
          onSearch={setSearch}
          serverPagination
          totalCount={totalStudents}
          page={params.page}
          pageSize={params.pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          toolbar={toolbar}
          selectable={bulk.selectable}
          bulkActions={bulk.render}
          hiddenColumns={listTools.enabled ? listTools.hiddenColumns : undefined}
          onHiddenColumnsChange={listTools.setHiddenColumns}
          // B052: the librarian gets a lookup (name, ID, class), never a bulk export.
          exportFileName={user?.role === 'LIBRARIAN' ? undefined : 'students'}
          emptyTitle={t('No students found')}
          emptyDescription="Try adjusting your search or filters, or add a new student."
        />
      )}

      {bulk.modals}

      <StudentEditDrawer
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        mode="staff"
        student={editingStudent}
        classes={classes}
        onSaved={fetchStudents}
      />

      <ConfirmModal
        isOpen={!!studentToDelete}
        title={t('Delete student')}
        message={`Move ${studentToDelete?.firstName} ${studentToDelete?.lastName} to the trash? You can restore them within 30 days.`}
        confirmLabel="Delete"
        variant="danger"
        isLoading={deletingStudent}
        onConfirm={handleConfirmDeleteStudent}
        onCancel={() => setStudentToDelete(null)}
      />
    </div>
  );
};

export default StudentListStaff;
