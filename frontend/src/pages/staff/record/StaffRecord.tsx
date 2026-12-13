import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Edit2, FileText, Mail, Phone } from 'lucide-react';
import { Avatar, Button, Card, ErrorState, PageHeader, Skeleton, SkeletonStatGrid, Tabs, TabPanel } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import DocumentsPanel, { STAFF_DOCUMENT_CATEGORIES } from '@/components/common/DocumentsPanel';
import { ActivityTimeline } from '@/components/properties/ActivityTimeline';
import { useAuthStore } from '@/store/authStore';
import { useT } from '@/i18n';
import { errorStatus, useStaffRecord, type StaffRecord as Rec } from './staffRecord.api';
import { AttendanceTab, ClassesTab, LeaveTab, OverviewTab, PayrollTab, roleLabel } from './StaffRecordTabs';

// =============================================================================
// Track E — /staff/:userId: one record page for teachers and other staff.
// Header card + tabs. The server decides who may open it (own record, or
// ADMIN / `staff` view) and trims what each viewer gets; tabs follow the flags.
// =============================================================================

type TabId = 'overview' | 'classes' | 'attendance' | 'leave' | 'payroll' | 'documents' | 'timeline';

const StaffRecord: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const t = useT();
  const navigate = useNavigate();
  const viewerRole = useAuthStore((s) => s.user?.role);
  const { data, isLoading, isError, error, refetch } = useStaffRecord(userId);
  const [tab, setTab] = useState<TabId>('overview');

  const tabs = useMemo(() => {
    if (!data) return [];
    const list: { id: TabId; label: string }[] = [{ id: 'overview', label: t('Overview') }];
    if (data.profile.teacherId) list.push({ id: 'classes', label: t('Classes & subjects') });
    list.push({ id: 'attendance', label: t('Attendance') }, { id: 'leave', label: t('Leave') });
    if (data.canSeePayroll && data.payroll) list.push({ id: 'payroll', label: t('Payroll') });
    list.push({ id: 'documents', label: t('Documents') });
    // Properties timeline follows the TEACHER/STAFF object rights (admins + staff view).
    if (data.canViewOthers && (data.profile.teacherId || data.profile.staffProfileId)) list.push({ id: 'timeline', label: t('Timeline') });
    return list;
  }, [data, t]);

  useEffect(() => {
    if (tabs.length && !tabs.some((x) => x.id === tab)) setTab('overview');
  }, [tabs, tab]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <SkeletonStatGrid count={4} />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !data) {
    const status = errorStatus(error);
    if (status === 403) return <ErrorState title={t('You cannot open this record')} message={t('Only admins and staff with the Staff view right can open other people’s records. You can always open your own.')} />;
    if (status === 404) return <ErrorState title={t('Staff member not found')} message={t('This person is not a teacher or staff member of your school.')} />;
    return <ErrorState title={t('Could not load this record')} onRetry={() => refetch()} />;
  }

  const p = data.profile;
  const fullName = `${p.firstName} ${p.lastName}`.trim();
  const title = data.employment.designation || roleLabel(t, p.role);
  const isAdminViewer = viewerRole === 'ADMIN' || viewerRole === 'SUPER_ADMIN';
  // The edit drawers live on admin-only list pages; open the right one.
  const editHref = !(data.canEdit && isAdminViewer)
    ? null
    : p.staffProfileId
      ? `/staff?q=${encodeURIComponent(p.email)}&edit=${p.userId}`
      : p.teacherId
        ? `/teacher/details?q=${encodeURIComponent(p.email)}&edit=${p.userId}`
        : null;
  const recordEntity = p.teacherId ? { type: 'TEACHER', id: p.teacherId } : p.staffProfileId ? { type: 'STAFF', id: p.staffProfileId } : null;
  const backTo = isAdminViewer ? (p.staffProfileId ? '/staff' : '/teacher/details') : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={fullName}
        description={data.isSelf ? t('Your staff record') : t('Staff record')}
        breadcrumbs={[...(backTo ? [{ label: t('Staff'), to: backTo }] : []), { label: fullName }]}
      />

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5">
          <Avatar name={fullName} src={p.avatarUrl} size="lg" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white wrap-break-word">{fullName}</h2>
              <StatusBadge status={p.isActive ? 'ACTIVE' : 'INACTIVE'} />
            </div>
            {p.nameBn && <p lang="bn" className="text-base text-slate-700 dark:text-slate-300 mt-0.5">{p.nameBn}</p>}
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              {title}
              {data.employment.department ? ` · ${data.employment.department}` : ''}
              {' · '}
              <span className="text-slate-500 dark:text-slate-400">{t('Login role')}: {p.customRole?.name || roleLabel(t, p.role)}</span>
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm text-slate-600 dark:text-slate-300">
              {p.phone && (
                <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1.5 hover:underline min-h-[44px] sm:min-h-0">
                  <Phone className="w-4 h-4" aria-hidden /> {p.phone}
                </a>
              )}
              <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1.5 hover:underline break-all min-h-[44px] sm:min-h-0">
                <Mail className="w-4 h-4 shrink-0" aria-hidden /> {p.email}
              </a>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {editHref && (
              <Button variant="secondary" size="sm" leftIcon={<Edit2 className="w-4 h-4" />} onClick={() => navigate(editHref)}>
                {t('Edit')}
              </Button>
            )}
            <Button variant="outline" size="sm" leftIcon={<FileText className="w-4 h-4" />} onClick={() => setTab('documents')}>
              {t('Documents')}
            </Button>
          </div>
        </div>
      </Card>

      <Tabs tabs={tabs} value={tab} onChange={(v) => setTab(v as TabId)} label={t('Staff record sections')} idPrefix="staff-record" />

      <TabPanel id="overview" value={tab} idPrefix="staff-record">
        <OverviewTab data={data} />
      </TabPanel>
      {p.teacherId && (
        <TabPanel id="classes" value={tab} idPrefix="staff-record">
          <ClassesTab data={data} />
        </TabPanel>
      )}
      <TabPanel id="attendance" value={tab} idPrefix="staff-record">
        <AttendanceTab summary={data.attendanceSummary} />
      </TabPanel>
      <TabPanel id="leave" value={tab} idPrefix="staff-record">
        <LeaveTab leave={data.leave} />
      </TabPanel>
      {data.canSeePayroll && data.payroll && (
        <TabPanel id="payroll" value={tab} idPrefix="staff-record">
          <PayrollTab rows={data.payroll} baseSalary={data.employment.baseSalary} />
        </TabPanel>
      )}
      <TabPanel id="documents" value={tab} idPrefix="staff-record">
        {tab === 'documents' && <DocumentsTab data={data} />}
      </TabPanel>
      {recordEntity && data.canViewOthers && (
        <TabPanel id="timeline" value={tab} idPrefix="staff-record">
          {tab === 'timeline' && <ActivityTimeline entityType={recordEntity.type} entityId={recordEntity.id} />}
        </TabPanel>
      )}
    </div>
  );
};

/** Same panel as the Teachers/Staff lists' "Details & documents" drawer. */
const DocumentsTab: React.FC<{ data: Rec }> = ({ data }) => (
  <Card className="p-5 sm:p-6">
    <DocumentsPanel
      entityType="staff"
      entityId={data.profile.userId}
      purpose="staff_document"
      categories={STAFF_DOCUMENT_CATEGORIES}
      canUpload={data.canEdit}
      canManage={data.canEdit}
    />
  </Card>
);

export default StaffRecord;
