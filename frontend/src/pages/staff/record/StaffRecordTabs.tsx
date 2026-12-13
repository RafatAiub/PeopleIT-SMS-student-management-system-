import React from 'react';
import { CalendarDays, GraduationCap, Plane, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, DescriptionList, EmptyState, StatCard } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PropertyValuesView } from '@/components/properties/PropertyValuesView';
import { EMPLOYMENT_TYPES, MPO_STATUSES, type EducationRow } from '@/components/employee/employeeDetails.api';
import { formatCurrency, formatDate, useT } from '@/i18n';
import type { AttendanceSummary, LeaveBalance, LeaveRequestRow, PayrollRow, StaffRecord } from './staffRecord.api';

// Track E — the record page's tabs (kept apart so StaffRecord.tsx stays small).

type T = ReturnType<typeof useT>;

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Admin',
  TEACHER: 'Teacher',
  ACCOUNTANT: 'Accountant',
  LIBRARIAN: 'Librarian',
  TRANSPORT_OFFICER: 'Transport officer',
  MANAGEMENT: 'Management',
};

export function roleLabel(t: T, role: string): string {
  return ROLE_LABELS[role] ? t(ROLE_LABELS[role]) : role;
}

const dateOr = (v: string | null | undefined) => (v ? formatDate(v) : null);
const optionLabel = (t: T, list: readonly { value: string; label: string }[], v: unknown) => {
  const hit = list.find((o) => o.value === v);
  return hit ? t(hit.label) : (v as string) || null;
};
const genderLabel = (t: T, g: string | null) => (g === 'MALE' ? t('Male') : g === 'FEMALE' ? t('Female') : g);

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">{children}</h3>
);

const tableHead = 'text-left text-xs font-semibold whitespace-nowrap text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/8';
const rowCls = 'border-b border-slate-100 dark:border-white/5 last:border-0';

// ── Overview ────────────────────────────────────────────────────────────────

export const OverviewTab: React.FC<{ data: StaffRecord }> = ({ data }) => {
  const t = useT();
  const p = data.profile;
  const e = data.employment;
  const bd = data.bdDetails;
  const education = Array.isArray(bd.educationHistory) ? (bd.educationHistory as EducationRow[]) : [];
  const hidden = t('Hidden');

  return (
    <div className="space-y-4">
      <Card className="p-5 sm:p-6">
        <SectionTitle>{t('Contact')}</SectionTitle>
        <DescriptionList
          columns={3}
          items={[
            { label: t('Phone'), value: p.phone },
            { label: t('Email'), value: <span className="break-all">{p.email}</span> },
            { label: t('Branch'), value: p.branch?.name },
            { label: t('Current address'), value: e.address },
            { label: t('Permanent address'), value: e.permanentAddress },
            { label: t('Last login'), value: p.lastLoginAt ? formatDate(p.lastLoginAt, true) : t('Never') },
          ]}
        />
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionTitle>{t('Employment')}</SectionTitle>
        <DescriptionList
          columns={3}
          items={[
            { label: t('Employee ID'), value: e.employeeId },
            { label: t('Designation'), value: e.designation },
            { label: t('Department'), value: e.department },
            { label: t('Login role'), value: p.customRole?.name || roleLabel(t, p.role) },
            { label: t('Joining date'), value: dateOr(e.joiningDate) },
            { label: t('Staff status'), value: e.staffStatus ? <StatusBadge status={e.staffStatus} /> : null },
            { label: t('Gender'), value: genderLabel(t, e.gender) },
            { label: t('Date of birth'), value: dateOr(e.dateOfBirth) },
            { label: t('Qualification'), value: e.qualification },
            { label: t('Subject expertise'), value: e.subjectExpertise },
            ...(e.canManageStudents != null ? [{ label: t('Can manage students'), value: e.canManageStudents ? t('Yes') : t('No') }] : []),
            ...(e.baseSalary != null ? [{ label: t('Base salary'), value: formatCurrency(e.baseSalary) }] : []),
          ]}
        />
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionTitle>{t('Bangladesh details')}</SectionTitle>
        <DescriptionList
          columns={3}
          items={[
            { label: t('Name (Bangla)'), value: bd.nameBn ? <span lang="bn">{String(bd.nameBn)}</span> : null },
            { label: t("Father's name"), value: [bd.fatherNameEn, bd.fatherNameBn].filter(Boolean).join(' / ') || null },
            { label: t("Mother's name"), value: [bd.motherNameEn, bd.motherNameBn].filter(Boolean).join(' / ') || null },
            { label: t('NID number'), value: bd.nidHidden ? <span className="text-slate-400">{hidden}</span> : (bd.nidNumber as string) },
            { label: t('Employment type'), value: optionLabel(t, EMPLOYMENT_TYPES, bd.employmentType) },
            { label: t('First joining date'), value: dateOr(bd.firstJoiningDate as string | null) },
            { label: t('MPO status'), value: optionLabel(t, MPO_STATUSES, bd.mpoStatus) },
            { label: t('MPO index number'), value: bd.mpoIndexNumber as string },
            { label: t('Pay scale grade'), value: bd.payScaleGrade as string },
            ...(bd.bankHidden
              ? [{ label: t('Bank details'), value: <span className="text-slate-400">{hidden}</span> }]
              : [
                  { label: t('Bank name'), value: bd.bankName as string },
                  { label: t('Bank branch'), value: bd.bankBranchName as string },
                  { label: t('Account number'), value: bd.bankAccountNumber as string },
                ]),
          ]}
        />
        {education.length > 0 && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={tableHead}>
                  <th className="py-2 pr-4">{t('Degree')}</th>
                  <th className="py-2 pr-4">{t('Institution')}</th>
                  <th className="py-2 pr-4">{t('Passing year')}</th>
                  <th className="py-2 pr-4">{t('Result')}</th>
                </tr>
              </thead>
              <tbody>
                {education.map((r, i) => (
                  <tr key={i} className={rowCls}>
                    <td className="py-2 pr-4">{r.degree}</td>
                    <td className="py-2 pr-4">{r.institution || '—'}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.passingYear ?? '—'}</td>
                    <td className="py-2 pr-4">{r.result || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* T17 custom properties: TEACHER and/or STAFF object (admins + staff view). */}
      {data.canViewOthers && p.teacherId && <PropertyValuesView entity="TEACHER" recordId={p.teacherId} editable={data.canEdit} hideEmpty />}
      {data.canViewOthers && p.staffProfileId && <PropertyValuesView entity="STAFF" recordId={p.staffProfileId} editable={data.canEdit} hideEmpty />}
    </div>
  );
};

// ── Classes & subjects ──────────────────────────────────────────────────────

export const ClassesTab: React.FC<{ data: StaffRecord }> = ({ data }) => {
  const t = useT();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatCard label={t('Class teacher of')} value={data.classTeacherOf.length} tone="primary" />
        <StatCard label={t('Subjects taught')} value={data.subjects.length} tone="info" />
        <StatCard label={t('Periods per week')} value={data.periodsPerWeek} tone="neutral" />
      </div>
      <Card className="p-5 sm:p-6">
        <SectionTitle>{t('Class teacher of')}</SectionTitle>
        {data.classTeacherOf.length === 0 ? (
          <EmptyState compact icon={<GraduationCap />} title={t('Not a class teacher of any section.')} description="" />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {data.classTeacherOf.map((s) => (
              <li key={s.sectionId} className="py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium text-slate-900 dark:text-white">
                  {s.className} - {s.sectionName}
                  {s.branch?.name ? <span className="text-slate-500 dark:text-slate-400 font-normal"> · {s.branch.name}</span> : null}
                </span>
                <span className="text-slate-500 dark:text-slate-400">{t('{n} students', { n: s.studentCount })}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="p-5 sm:p-6">
        <SectionTitle>{t('Subjects (from the timetable)')}</SectionTitle>
        {data.subjects.length === 0 ? (
          <EmptyState compact icon={<CalendarDays />} title={t('No timetable periods are assigned yet.')} description="" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={tableHead}>
                  <th className="py-2 pr-4">{t('Subject')}</th>
                  <th className="py-2 pr-4">{t('Class')}</th>
                  <th className="py-2 pr-4">{t('Section')}</th>
                  <th className="py-2 pr-4">{t('Periods per week')}</th>
                </tr>
              </thead>
              <tbody>
                {data.subjects.map((s) => (
                  <tr key={`${s.subject}-${s.className}-${s.sectionName}`} className={rowCls}>
                    <td className="py-2 pr-4">{s.subject}</td>
                    <td className="py-2 pr-4">{s.className}</td>
                    <td className="py-2 pr-4">{s.sectionName}</td>
                    <td className="py-2 pr-4 tabular-nums">{s.periodsPerWeek}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

// ── Attendance ──────────────────────────────────────────────────────────────

export const AttendanceTab: React.FC<{ summary: AttendanceSummary }> = ({ summary }) => {
  const t = useT();
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">{t('This month ({month})', { month: summary.month })}</p>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <StatCard label={t('Attendance rate')} value={summary.percentage == null ? '—' : `${summary.percentage}%`} tone="primary" />
        <StatCard label={t('Present')} value={summary.present} tone="success" />
        <StatCard label={t('Absent')} value={summary.absent} tone="danger" />
        <StatCard label={t('Late / half-day')} value={summary.late + summary.halfDay} tone="warning" />
        <StatCard label={t('On leave')} value={summary.leave} tone="info" />
      </div>
      <Card className="p-0 overflow-hidden">
        {summary.days.length === 0 ? (
          <EmptyState compact icon={<CalendarDays />} title={t('No attendance marked this month')} description={t('Days marked on the staff attendance register appear here.')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={tableHead}>
                  <th className="py-2 px-4">{t('Date')}</th>
                  <th className="py-2 px-4">{t('Status')}</th>
                  <th className="py-2 px-4">{t('Check-in')}</th>
                  <th className="py-2 px-4">{t('Check-out')}</th>
                  <th className="py-2 px-4">{t('Note')}</th>
                </tr>
              </thead>
              <tbody>
                {summary.days.map((d) => (
                  <tr key={d.date} className={rowCls}>
                    <td className="py-2 px-4 whitespace-nowrap">{formatDate(d.date)}</td>
                    <td className="py-2 px-4"><StatusBadge status={d.status} /></td>
                    <td className="py-2 px-4 tabular-nums">{d.checkIn ? new Date(d.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                    <td className="py-2 px-4 tabular-nums">{d.checkOut ? new Date(d.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                    <td className="py-2 px-4">{d.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

// ── Leave ───────────────────────────────────────────────────────────────────

export const LeaveTab: React.FC<{ leave: { year: number; requests: LeaveRequestRow[]; balances: LeaveBalance[] } }> = ({ leave }) => {
  const t = useT();
  return (
    <div className="space-y-4">
      {leave.balances.length > 0 && (
        <Card className="p-5 sm:p-6">
          <SectionTitle>{t('Leave balance {year}', { year: leave.year })}</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {leave.balances.map((b) => (
              <div key={b.leaveTypeId} className="rounded-xl border border-slate-200 dark:border-white/10 p-4">
                <div className="font-medium text-slate-900 dark:text-white">{b.name}</div>
                <div className={`text-2xl font-semibold tabular-nums mt-1 ${b.remaining < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                  {t('{n} left', { n: b.remaining })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t('{used} of {total} days used', { used: b.used, total: b.entitlement })}
                  {b.pending > 0 ? ` · ${t('{n} pending', { n: b.pending })}` : ''}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card className="p-0 overflow-hidden">
        {leave.requests.length === 0 ? (
          <EmptyState compact icon={<Plane />} title={t('No leave requests')} description={t('Leave applied for by this person appears here.')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={tableHead}>
                  <th className="py-2 px-4">{t('Leave type')}</th>
                  <th className="py-2 px-4">{t('Dates')}</th>
                  <th className="py-2 px-4">{t('Days')}</th>
                  <th className="py-2 px-4">{t('Status')}</th>
                  <th className="py-2 px-4">{t('Reason')}</th>
                </tr>
              </thead>
              <tbody>
                {leave.requests.map((r) => (
                  <tr key={r.id} className={rowCls}>
                    <td className="py-2 px-4">{r.leaveType?.name || '—'}</td>
                    <td className="py-2 px-4 whitespace-nowrap">{formatDate(r.startDate)} – {formatDate(r.endDate)}</td>
                    <td className="py-2 px-4 tabular-nums">{r.totalDays}</td>
                    <td className="py-2 px-4"><StatusBadge status={r.status} /></td>
                    <td className="py-2 px-4 max-w-xs truncate" title={r.reason}>{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        <Link to="/leave/requests" className="underline hover:no-underline">{t('Open leave requests')}</Link>
      </p>
    </div>
  );
};

// ── Payroll (admins / staff approve only; the server sends null otherwise) ──

export const PayrollTab: React.FC<{ rows: PayrollRow[]; baseSalary: number | null }> = ({ rows, baseSalary }) => {
  const t = useT();
  const paid = rows.filter((r) => r.status === 'PAID').reduce((s, r) => s + r.netAmount, 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <StatCard label={t('Base salary')} value={baseSalary == null ? '—' : formatCurrency(baseSalary)} tone="primary" />
        <StatCard label={t('Paid (last 12 records)')} value={formatCurrency(paid)} tone="success" />
      </div>
      {rows.length === 0 ? (
        <Card className="p-0">
          <EmptyState compact icon={<Wallet />} title={t('No payroll records yet.')} description="" />
        </Card>
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={tableHead}>
                  <th className="py-2 px-4">{t('Month')}</th>
                  <th className="py-2 px-4">{t('Net pay')}</th>
                  <th className="py-2 px-4">{t('Status')}</th>
                  <th className="py-2 px-4">{t('Payment method')}</th>
                  <th className="py-2 px-4">{t('Paid on')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={rowCls}>
                    <td className="py-2 px-4 whitespace-nowrap">{r.payPeriod}</td>
                    <td className="py-2 px-4 tabular-nums">{formatCurrency(r.netAmount)}</td>
                    <td className="py-2 px-4"><StatusBadge status={r.status} /></td>
                    <td className="py-2 px-4">{r.paymentMethod || '—'}</td>
                    <td className="py-2 px-4 whitespace-nowrap">{r.paidAt ? formatDate(r.paidAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400">
        <Link to="/hr" className="underline hover:no-underline">{t('Open HR & payroll')}</Link>
      </p>
    </div>
  );
};
