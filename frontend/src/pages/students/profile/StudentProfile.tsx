import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Edit2, KeyRound, Printer, Eye, EyeOff, Wand2, Copy, ShieldAlert,
  FileText, Download, Upload, BookOpen, CalendarDays, Receipt, Users, Bus, Library,
} from 'lucide-react';
import apiClient from '../../../api/client';
import { useAuthStore } from '../../../store/authStore';
import {
  Button, Card, Modal, Tabs, TabPanel, SkeletonRecord, SkeletonRows,
  Alert, ErrorState, EmptyState, PageHeader, StatCard, Avatar,
  DescriptionList, Input,
} from '../../../components/ui';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { AttendanceHeatmap, HeatmapDay } from '../../../components/Charts/AttendanceHeatmap';
import { formatCurrency, formatDate, useT } from '../../../i18n';
import { ProfileExtras, type StudentExtras } from './ProfileExtras';
import ProgressReport from '../../results/ProgressReport';
import { useModuleEnabled } from '../../../hooks/useModules';
import StudentCharacterTab from '../../character/StudentCharacterTab';
import StudentHifzTab from '../../hifz/StudentHifzTab';
import StudentMeetingsTab from '../../appointments/StudentMeetingsTab'; // T9
import { StudentFeeProfilePanel } from '../../fees/studentFees/StudentFeeProfilePanel'; // P2
import { OpenFamilyButton } from '../../families/useOpenFamily';
import FileLink from '@/components/common/FileLink';
import DocumentsPanel, { STUDENT_DOCUMENT_CATEGORIES } from '@/components/common/DocumentsPanel'; // T16
import { StudentBdDetails } from '@/components/bd/StudentBdDetails'; // Track D
import { useAllowed } from '@/hooks/usePermissions';
import { AssociationsPanel } from './AssociationsPanel'; // Track E
import { ActivityTimeline } from '@/components/properties/ActivityTimeline'; // Track E

// ─────────────────────────────────────────────────────────────────────────
// Types (only the fields this page actually reads — the real payload has
// more, see student.repository.ts studentDetailSelect).
// ─────────────────────────────────────────────────────────────────────────
interface StudentDetail extends StudentExtras {
  id: string;
  studentId: string;
  firstName: string;
  lastName: string;
  nameBn?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  permanentAddress?: string | null;
  bloodGroup?: string | null;
  religion?: string | null;
  nationality?: string | null;
  department?: string | null;
  category?: { id: string; name: string } | null;
  caste?: string | null;
  height?: string | null;
  weight?: string | null;
  hobbies?: string | null;
  avatarUrl?: string | null;
  status: string;
  admissionDate?: string | null;
  rollNumber?: string | null;
  class?: { id: string; name: string } | null;
  section?: { id: string; name: string } | null;
  branch?: { id: string; name: string } | null;
  academicYear?: { id: string; label: string } | null;
  guardians?: {
    isPrimary: boolean;
    relationship?: string | null;
    guardian: { id: string; firstName: string; lastName: string; nameBn?: string | null; phone?: string | null; email?: string | null; relationship?: string | null };
  }[];
}

type TabId = 'overview' | 'academics' | 'attendance' | 'fees' | 'documents' | 'guardian' | 'character' | 'hifz' | 'meetings' | 'transport' | 'library' | 'timeline';

const StudentProfile: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const t = useT();
  const { user } = useAuthStore();
  const role = user?.role;

  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('overview');

  const canWrite = role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'TEACHER';
  const canResetPassword = role === 'SUPER_ADMIN' || role === 'ADMIN';
  const canViewFees = role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'ACCOUNTANT';
  const canViewTransport = role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'TRANSPORT_OFFICER';
  const canViewLibrary = role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'LIBRARIAN';
  // T2: Character tab while the module is on (server re-checks section access for teachers).
  const characterOn = useModuleEnabled('islamic.character');
  const canViewCharacter = characterOn && (role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'MANAGEMENT' || role === 'TEACHER' || role === 'ACCOUNTANT');
  // T15: Hifz tab while the module is on (server re-checks teacher scoping).
  const hifzOn = useModuleEnabled('islamic.hifz');
  const canViewHifz = hifzOn && (role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'MANAGEMENT' || role === 'TEACHER');
  // T9: parent-teacher meeting history (staff who use appointments).
  const appointmentsOn = useModuleEnabled('appointments');
  const canViewMeetings = appointmentsOn && (role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'MANAGEMENT' || role === 'TEACHER');

  const fetchStudent = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get(`/students/${id}`);
      setStudent(res.data.data);
    } catch (err: any) {
      console.error('Failed to load student', err);
      setError(err.response?.data?.message || t('Failed to load student profile'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const tabs = useMemo(() => {
    const list: { id: TabId; label: string }[] = [
      { id: 'overview', label: t('Overview') },
      { id: 'academics', label: t('Academics') },
      { id: 'attendance', label: t('Attendance') },
    ];
    if (canViewFees) list.push({ id: 'fees', label: t('Fees') });
    list.push({ id: 'documents', label: t('Documents') });
    list.push({ id: 'guardian', label: t('Guardian') });
    if (canViewCharacter) list.push({ id: 'character', label: t('Character') });
    if (canViewHifz) list.push({ id: 'hifz', label: t('Hifz') });
    if (canViewMeetings) list.push({ id: 'meetings', label: t('Meetings') });
    if (canViewTransport) list.push({ id: 'transport', label: t('Transport') });
    if (canViewLibrary) list.push({ id: 'library', label: t('Library') });
    list.push({ id: 'timeline', label: t('Timeline') });
    return list;
  }, [canViewFees, canViewTransport, canViewLibrary, canViewCharacter, canViewHifz, canViewMeetings, t]);

  // Ensure the active tab stays valid if the role can't see it (e.g. deep link)
  useEffect(() => {
    if (!tabs.some((tb) => tb.id === tab)) setTab('overview');
  }, [tabs, tab]);

  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  if (loading) return <SkeletonRecord withSide />;

  if (error || !student) {
    return <ErrorState title={t('Could not load student')} message={error || t('Student not found')} onRetry={fetchStudent} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${student.firstName} ${student.lastName}`}
        description={`${student.studentId} · ${student.class?.name || t('No class')}${student.section?.name ? ` - ${student.section.name}` : ''} · ${t('Roll {n}', { n: student.rollNumber || t('N/A') })}`}
        breadcrumbs={[{ label: t('Students'), to: '/students' }, { label: `${student.firstName} ${student.lastName}` }]}
        actions={
          <>
            {canWrite && (
              <Button variant="secondary" size="sm" leftIcon={<Edit2 className="w-4 h-4" />} onClick={() => setEditOpen(true)}>
                {t('Edit')}
              </Button>
            )}
            {canResetPassword && (
              <Button variant="secondary" size="sm" leftIcon={<KeyRound className="w-4 h-4" />} onClick={() => setResetOpen(true)}>
                {t('Reset password')}
              </Button>
            )}
            {/* T3: siblings, guardians and combined fees */}
            {role !== 'LIBRARIAN' && <OpenFamilyButton studentId={student.id} variant="outline" />}
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Printer className="w-4 h-4" />}
              onClick={() => navigate('/id-cards/generate')}
            >
              {t('Print ID card')}
            </Button>
          </>
        }
      />

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <Avatar name={`${student.firstName} ${student.lastName}`} src={student.avatarUrl} size="lg" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white wrap-break-word">{student.firstName} {student.lastName}</h2>
              <StatusBadge status={student.status} />
            </div>
            {student.nameBn && (
              <p lang="bn" className="text-base text-slate-700 dark:text-slate-300 mt-0.5">{student.nameBn}</p>
            )}
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 break-all sm:break-normal">
              {student.email || t('No email')} · {student.phone || t('No phone')}
            </p>
          </div>
        </div>
      </Card>

      {/* Track E: associations sit in a right column on desktop, under the header on mobile. */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
      <aside className="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-4">
        <AssociationsPanel studentId={student.id} />
      </aside>
      <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
      <Tabs tabs={tabs} value={tab} onChange={(v) => setTab(v as TabId)} label={t('Student profile sections')} idPrefix="student-profile" />

      <TabPanel id="overview" value={tab} idPrefix="student-profile">
        <OverviewTab student={student} canWrite={canWrite} onSaved={fetchStudent} />
      </TabPanel>
      <TabPanel id="academics" value={tab} idPrefix="student-profile">
        <AcademicsTab studentId={student.id} canWrite={canWrite} />
        {/* Progress across exams — GET /results/progress/:id allows SA/A/T only */}
        {canWrite && (
          <div className="mt-6">
            <ProgressReport studentId={student.id} compact />
          </div>
        )}
      </TabPanel>
      <TabPanel id="attendance" value={tab} idPrefix="student-profile">
        <AttendanceTab studentId={student.id} />
      </TabPanel>
      {canViewFees && (
        <TabPanel id="fees" value={tab} idPrefix="student-profile">
          <div className="space-y-5">
            <StudentFeeProfilePanel studentId={student.id} canEdit={role === 'ADMIN' || role === 'ACCOUNTANT'} />
            <FeesTab studentId={student.id} />
          </div>
        </TabPanel>
      )}
      <TabPanel id="documents" value={tab} idPrefix="student-profile">
        <DocumentsTab studentId={student.id} canWrite={canWrite} />
      </TabPanel>
      <TabPanel id="guardian" value={tab} idPrefix="student-profile">
        <GuardianTab guardians={student.guardians || []} />
      </TabPanel>
      {canViewHifz && (
        <TabPanel id="hifz" value={tab} idPrefix="student-profile">
          {tab === 'hifz' && <StudentHifzTab studentId={student.id} />}
        </TabPanel>
      )}
      {canViewCharacter && (
        <TabPanel id="character" value={tab} idPrefix="student-profile">
          {tab === 'character' && <StudentCharacterTab studentId={student.id} />}
        </TabPanel>
      )}
      {canViewMeetings && (
        <TabPanel id="meetings" value={tab} idPrefix="student-profile">
          {tab === 'meetings' && <StudentMeetingsTab studentId={student.id} />}
        </TabPanel>
      )}
      {canViewTransport && (
        <TabPanel id="transport" value={tab} idPrefix="student-profile">
          <TransportTab studentId={student.id} />
        </TabPanel>
      )}
      {canViewLibrary && (
        <TabPanel id="library" value={tab} idPrefix="student-profile">
          <LibraryTab studentId={student.id} />
        </TabPanel>
      )}
      <TabPanel id="timeline" value={tab} idPrefix="student-profile">
        {tab === 'timeline' && <ActivityTimeline entityType="STUDENT" entityId={student.id} />}
      </TabPanel>
      </div>
      </div>

      {canWrite && (
        <EditStudentModal
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          student={student}
          onSaved={() => {
            setEditOpen(false);
            fetchStudent();
          }}
        />
      )}
      {canResetPassword && (
        <ResetPasswordModal isOpen={resetOpen} onClose={() => setResetOpen(false)} studentId={student.id} />
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Overview
// ─────────────────────────────────────────────────────────────────────────
const OverviewTab: React.FC<{ student: StudentDetail; canWrite: boolean; onSaved: () => void }> = ({
  student,
  canWrite,
  onSaved,
}) => {
  const t = useT();
  return (
  <div className="space-y-4">
    <Card className="p-5 sm:p-6">
      <DescriptionList
        columns={3}
        items={[
          { label: t('Full name'), value: `${student.firstName} ${student.lastName}` },
          { label: t('Student ID'), value: student.studentId },
          { label: t('Gender'), value: student.gender },
          { label: t('Date of birth'), value: student.dateOfBirth ? formatDate(student.dateOfBirth) : null },
          { label: t('Email'), value: student.email },
          { label: t('Phone'), value: student.phone },
          { label: t('Blood group'), value: student.bloodGroup },
          { label: t('Religion'), value: student.religion },
          { label: t('Nationality'), value: student.nationality },
          { label: t('Caste'), value: student.caste },
          { label: t('Height'), value: student.height },
          { label: t('Weight'), value: student.weight },
          { label: t('Hobbies'), value: student.hobbies },
          { label: t('Category'), value: student.category?.name },
          { label: t('Department'), value: student.department },
          { label: t('Class'), value: student.class?.name },
          { label: t('Section'), value: student.section?.name },
          { label: t('Roll number'), value: student.rollNumber },
          { label: t('Branch'), value: student.branch?.name },
          { label: t('Academic year'), value: student.academicYear?.label },
          { label: t('Admission date'), value: student.admissionDate ? formatDate(student.admissionDate) : null },
          { label: t('Address'), value: student.address },
          { label: t('Permanent address'), value: student.permanentAddress },
          { label: t('Status'), value: <StatusBadge status={student.status} /> },
        ]}
      />
    </Card>
    <StudentBdDetails student={student} />
    <ProfileExtras student={student} canWrite={canWrite} onSaved={onSaved} />
  </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Academics — GET /results/results-list?studentId=, GET /results (exam list),
// GET /results/:studentId/report-card?examId= (PDF, opened in a new tab).
// ─────────────────────────────────────────────────────────────────────────
interface ExamResultRow {
  id: string;
  subject: string;
  marksObtained: number;
  maxMarks: number;
  grade?: string | null;
  exam: { id: string; name: string };
}

const AcademicsTab: React.FC<{ studentId: string; canWrite: boolean }> = ({ studentId }) => {
  const t = useT();
  const [rows, setRows] = useState<ExamResultRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/results/results-list', { params: { studentId, pageSize: 200 } });
      setRows(res.data.data || []);
    } catch (err: any) {
      setError(err.response?.data?.message || t('Failed to load results'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  if (loading) return <SkeletonRows />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!rows || rows.length === 0) {
    return <EmptyState icon={<BookOpen />} title={t('No exam results yet')} description={t('Results submitted for this student will appear here.')} />;
  }

  // Group by exam so each exam can offer a report-card download.
  const byExam = rows.reduce<Record<string, { exam: { id: string; name: string }; rows: ExamResultRow[] }>>((acc, r) => {
    const key = r.exam.id;
    if (!acc[key]) acc[key] = { exam: r.exam, rows: [] };
    acc[key].rows.push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      {Object.values(byExam).map(({ exam, rows: examRows }) => (
        <Card key={exam.id} className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{exam.name}</h3>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={() => {
                const url = `${(apiClient.defaults.baseURL || '').replace(/\/$/, '')}/results/${studentId}/report-card?examId=${exam.id}`;
                window.open(url, '_blank');
              }}
            >
              {t('Report card (PDF)')}
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold whitespace-nowrap text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/8">
                  <th className="py-2 pr-4">{t('Subject')}</th>
                  <th className="py-2 pr-4">{t('Marks')}</th>
                  <th className="py-2 pr-4">{t('Grade')}</th>
                </tr>
              </thead>
              <tbody>
                {examRows.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 dark:border-white/5 last:border-0">
                    <td className="py-2 pr-4">{r.subject}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.marksObtained} / {r.maxMarks}</td>
                    <td className="py-2 pr-4">{r.grade || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Attendance — GET /attendance?studentId= (paginated real records), heatmap +
// monthly summary computed client-side.
// ─────────────────────────────────────────────────────────────────────────
const AttendanceTab: React.FC<{ studentId: string }> = ({ studentId }) => {
  const t = useT();
  const [records, setRecords] = useState<{ date: string; status: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/attendance', { params: { studentId, pageSize: 500 } });
      setRecords(res.data.data || []);
    } catch (err: any) {
      setError(err.response?.data?.message || t('Failed to load attendance'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  if (loading) return <SkeletonRows />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!records || records.length === 0) {
    return <EmptyState icon={<CalendarDays />} title={t('No attendance records')} description={t('Attendance marked for this student will appear here.')} />;
  }

  const days: HeatmapDay[] = records.map((r) => ({
    date: new Date(r.date).toISOString().slice(0, 10),
    rate: r.status === 'PRESENT' ? 100 : r.status === 'LATE' || r.status === 'HALF_DAY' ? 50 : 0,
    detail: r.status,
  }));

  const present = records.filter((r) => r.status === 'PRESENT').length;
  const absent = records.filter((r) => r.status === 'ABSENT').length;
  const late = records.filter((r) => r.status === 'LATE' || r.status === 'HALF_DAY').length;
  const rate = records.length > 0 ? Math.round((present / records.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label={t('Attendance rate')} value={`${rate}%`} tone="primary" />
        <StatCard label={t('Present')} value={present} tone="success" />
        <StatCard label={t('Absent')} value={absent} tone="danger" />
        <StatCard label={t('Late / half-day')} value={late} tone="warning" />
      </div>
      <Card className="p-5 sm:p-6">
        <AttendanceHeatmap days={days} title={t('Attendance history')} />
      </Card>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Fees — GET /invoices?studentId=
// ─────────────────────────────────────────────────────────────────────────
interface InvoiceRow {
  id: string;
  invoiceNo: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  dueDate: string;
  status: string;
}

const FeesTab: React.FC<{ studentId: string }> = ({ studentId }) => {
  const t = useT();
  const [invoices, setInvoices] = useState<InvoiceRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/fees/invoices', { params: { studentId, pageSize: 100 } });
      setInvoices(res.data.data || []);
    } catch (err: any) {
      setError(err.response?.data?.message || t('Failed to load invoices'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  if (loading) return <SkeletonRows />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!invoices || invoices.length === 0) {
    return <EmptyState icon={<Receipt />} title={t('No invoices')} description={t('Fee invoices raised for this student will appear here.')} />;
  }

  const totalDue = invoices.reduce((sum, i) => sum + Number(i.dueAmount || 0), 0);
  const totalPaid = invoices.reduce((sum, i) => sum + Number(i.paidAmount || 0), 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <StatCard label={t('Total paid')} value={formatCurrency(totalPaid)} tone="success" />
        <StatCard label={t('Total due')} value={formatCurrency(totalDue)} tone={totalDue > 0 ? 'danger' : 'success'} />
      </div>
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold whitespace-nowrap text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/8">
                <th className="py-2 px-4">{t('Invoice')}</th>
                <th className="py-2 px-4">{t('Due date')}</th>
                <th className="py-2 px-4">{t('Total')}</th>
                <th className="py-2 px-4">{t('Paid')}</th>
                <th className="py-2 px-4">{t('Due')}</th>
                <th className="py-2 px-4">{t('Status')}</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} className="border-b border-slate-100 dark:border-white/5 last:border-0">
                  <td className="py-2 px-4">
                    <Link to={`/fees`} className="text-primary-600 dark:text-primary-400 hover:underline">{inv.invoiceNo}</Link>
                  </td>
                  <td className="py-2 px-4 whitespace-nowrap">{formatDate(inv.dueDate)}</td>
                  <td className="py-2 px-4 tabular-nums">{formatCurrency(inv.totalAmount)}</td>
                  <td className="py-2 px-4 tabular-nums">{formatCurrency(inv.paidAmount)}</td>
                  <td className="py-2 px-4 tabular-nums">{formatCurrency(inv.dueAmount)}</td>
                  <td className="py-2 px-4"><StatusBadge status={inv.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Documents — GET/POST /students/:id/documents
// ─────────────────────────────────────────────────────────────────────────
interface DocumentRow {
  id: string;
  name: string;
  type: string;
  fileUrl: string;
  fileSize?: number | null;
  mimeType?: string | null;
  uploadedAt: string;
}

// T16: documents live in file storage (DocumentsPanel). Older link-only rows
// from /students/:id/documents stay visible, read-only, under "Earlier links".
const DocumentsTab: React.FC<{ studentId: string; canWrite: boolean }> = ({ studentId, canWrite }) => {
  const t = useT();
  const canEdit = useAllowed(['SUPER_ADMIN', 'ADMIN', 'TEACHER'], 'students', 'edit');
  const [legacy, setLegacy] = useState<DocumentRow[]>([]);

  useEffect(() => {
    let alive = true;
    apiClient
      .get(`/students/${studentId}/documents`)
      .then((res) => alive && setLegacy(res.data.data || []))
      .catch(() => alive && setLegacy([]));
    return () => { alive = false; };
  }, [studentId]);

  return (
    <div className="space-y-6">
      <DocumentsPanel
        entityType="student"
        entityId={studentId}
        purpose="student_document"
        categories={STUDENT_DOCUMENT_CATEGORIES}
        canUpload={canWrite && canEdit}
        canManage={canWrite && canEdit}
      />
      {legacy.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{t('Earlier links')}</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {legacy.map((d) => (
              <FileLink
                key={d.id}
                href={d.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="glass-card p-4 rounded-xl border border-slate-200/50 dark:border-white/5 flex items-start gap-3 hover:border-primary-300 dark:hover:border-primary-500/40 transition-colors"
              >
                <FileText className="w-5 h-5 text-primary-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{d.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{d.type} · {formatDate(d.uploadedAt)}</p>
                </div>
              </FileLink>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Guardian — already included on the GET /students/:id payload, no extra call.
// ─────────────────────────────────────────────────────────────────────────
const GuardianTab: React.FC<{ guardians: StudentDetail['guardians'] }> = ({ guardians }) => {
  const t = useT();
  if (!guardians || guardians.length === 0) {
    return <EmptyState icon={<Users />} title={t('No guardian linked')} description={t('Link a guardian from the admission or edit form.')} />;
  }
  return (
    <div className="grid sm:grid-cols-2 gap-4">
      {guardians.map((g, i) => (
        <Card key={i} className="p-5">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{g.guardian.firstName} {g.guardian.lastName}</h3>
            {g.isPrimary && <span className="badge-primary">{t('Primary')}</span>}
          </div>
          <DescriptionList
            columns={1}
            items={[
              { label: t('Relationship'), value: g.relationship || g.guardian.relationship },
              ...(g.guardian.nameBn ? [{ label: t('Name (Bangla)'), value: <span lang="bn">{g.guardian.nameBn}</span> }] : []),
              { label: t('Phone'), value: g.guardian.phone },
              { label: t('Email'), value: g.guardian.email },
            ]}
          />
        </Card>
      ))}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Transport — GET /transport/assignments?studentId=
// ─────────────────────────────────────────────────────────────────────────
const TransportTab: React.FC<{ studentId: string }> = ({ studentId }) => {
  const t = useT();
  const [assignment, setAssignment] = useState<any>(undefined); // undefined = loading, null = none
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    setAssignment(undefined);
    try {
      const res = await apiClient.get('/transport/assignments', { params: { studentId, pageSize: 1 } });
      setAssignment((res.data.data || [])[0] || null);
    } catch (err: any) {
      setError(err.response?.data?.message || t('Failed to load transport assignment'));
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  if (assignment === undefined && !error) return <SkeletonRows rows={2} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!assignment) return <EmptyState icon={<Bus />} title={t('No transport assignment')} description={t('This student is not assigned to a route yet.')} />;

  return (
    <Card className="p-5 sm:p-6">
      <DescriptionList
        columns={2}
        items={[
          { label: t('Route'), value: assignment.route?.name },
          { label: t('Vehicle'), value: assignment.vehicle?.registrationNumber },
          { label: t('Driver'), value: assignment.vehicle?.driverName },
          { label: t('Pickup point'), value: assignment.pickupPoint },
        ]}
      />
    </Card>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Library — GET /library/issues?studentId=
// ─────────────────────────────────────────────────────────────────────────
const LibraryTab: React.FC<{ studentId: string }> = ({ studentId }) => {
  const t = useT();
  const [issues, setIssues] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/library/issues', { params: { studentId, pageSize: 100 } });
      setIssues(res.data.data || []);
    } catch (err: any) {
      setError(err.response?.data?.message || t('Failed to load library issues'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  if (loading) return <SkeletonRows />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!issues || issues.length === 0) {
    return <EmptyState icon={<Library />} title={t('No book issues')} description={t('Books borrowed by this student will appear here.')} />;
  }

  return (
    <Card className="p-0 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold whitespace-nowrap text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/8">
              <th className="py-2 px-4">{t('Book')}</th>
              <th className="py-2 px-4">{t('Issue date')}</th>
              <th className="py-2 px-4">{t('Due date')}</th>
              <th className="py-2 px-4">{t('Status')}</th>
              <th className="py-2 px-4">{t('Fine')}</th>
            </tr>
          </thead>
          <tbody>
            {issues.map((iss) => (
              <tr key={iss.id} className="border-b border-slate-100 dark:border-white/5 last:border-0">
                <td className="py-2 px-4">{iss.book?.title}</td>
                <td className="py-2 px-4 whitespace-nowrap">{formatDate(iss.issueDate)}</td>
                <td className="py-2 px-4 whitespace-nowrap">{formatDate(iss.dueDate)}</td>
                <td className="py-2 px-4"><StatusBadge status={iss.status} /></td>
                <td className="py-2 px-4 tabular-nums">{formatCurrency(iss.fineAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Edit modal — same field set / validation as StudentList.tsx's edit modal,
// reused here as the "Edit" profile action per spec.
// ─────────────────────────────────────────────────────────────────────────
const EditStudentModal: React.FC<{ isOpen: boolean; onClose: () => void; student: StudentDetail; onSaved: () => void }> = ({
  isOpen,
  onClose,
  student,
  onSaved,
}) => {
  const t = useT();
  const [firstName, setFirstName] = useState(student.firstName);
  const [lastName, setLastName] = useState(student.lastName);
  const [email, setEmail] = useState(student.email || '');
  const [phone, setPhone] = useState(student.phone || '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFirstName(student.firstName);
      setLastName(student.lastName);
      setEmail(student.email || '');
      setPhone(student.phone || '');
      setErrors({});
    }
  }, [isOpen, student]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!firstName.trim()) nextErrors.firstName = t('First name is required');
    if (!lastName.trim()) nextErrors.lastName = t('Last name is required');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = t('Enter a valid email address');
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.put(`/students/${student.id}`, {
        firstName,
        lastName,
        email: email || undefined,
        phone: phone || undefined,
      });
      toast.success(t('Profile updated'));
      onSaved();
    } catch (err: any) {
      toast.error(err.response?.data?.message || t('Failed to update student'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('Edit student')} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label={t('First name')} required value={firstName} onChange={(e) => setFirstName(e.target.value)} error={errors.firstName} />
          <Input label={t('Last name')} required value={lastName} onChange={(e) => setLastName(e.target.value)} error={errors.lastName} />
        </div>
        <Input label={t('Email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Input label={t('Phone')} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Alert tone="info" className="text-xs">
          {t('For class/section/roll/status and other fields, use the full edit form from the Students list.')}
        </Alert>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" isLoading={submitting}>{t('Save')}</Button>
        </div>
      </form>
    </Modal>
  );
};

// ─────────────────────────────────────────────────────────────────────────
// Reset password — same endpoint/behaviour as ResetPassword.tsx.
// ─────────────────────────────────────────────────────────────────────────
const generateRandomPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  let pwd = '';
  for (let i = 0; i < 10; i++) pwd += chars.charAt(Math.floor(Math.random() * chars.length));
  return pwd;
};

const ResetPasswordModal: React.FC<{ isOpen: boolean; onClose: () => void; studentId: string }> = ({ isOpen, onClose, studentId }) => {
  const t = useT();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resultPassword, setResultPassword] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setShowPassword(false);
      setResultPassword(null);
    }
  }, [isOpen]);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post(`/students/${studentId}/reset-password`, { password: password.trim() || undefined });
      setResultPassword(res.data?.data?.password || password.trim() || null);
      toast.success(t('Password reset successfully'));
    } catch (err: any) {
      toast.error(err.response?.data?.message || t('Failed to reset password'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('Reset password')} size="sm">
      <form onSubmit={handleReset} className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="student-reset-password" className="text-sm font-medium text-slate-800 dark:text-slate-200">{t('New password')}</label>
            <button
              type="button"
              onClick={() => {
                setPassword(generateRandomPassword());
                setShowPassword(true);
              }}
              className="text-xs font-semibold text-primary-700 dark:text-primary-300 hover:underline flex items-center gap-1 min-h-8 pointer-coarse:min-h-11"
            >
              <Wand2 className="w-3.5 h-3.5" aria-hidden /> {t('Generate')}
            </button>
          </div>
          <Input
            id="student-reset-password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('Leave blank to auto-generate')}
            rightSlot={
              <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? t('Hide password') : t('Show password')} className="p-1 pointer-coarse:p-2.5 rounded text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />
        </div>

        {resultPassword && (
          <div className="rounded-xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-4 space-y-2">
            <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
              <p className="text-xs">{t('This password is shown only once. Share it with the student securely.')}</p>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-sm font-mono text-slate-900 dark:text-white break-all">
                {resultPassword}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(resultPassword);
                  toast.success(t('Copied'));
                }}
                aria-label={t('Copy password')}
                className="p-2 pointer-coarse:p-3 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-primary-700"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>{resultPassword ? t('Done') : t('Cancel')}</Button>
          {!resultPassword && <Button type="submit" isLoading={submitting}>{t('Reset password')}</Button>}
        </div>
      </form>
    </Modal>
  );
};

export default StudentProfile;
