import React from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, ClipboardCheck, Sparkles, UserPlus, Wallet } from 'lucide-react';
import { Skeleton } from '@/components/ui';
import { formatCurrency, formatNumber, useLocaleStore, useT } from '@/i18n';
import { useCan, useCanOpen } from '@/hooks/usePermissions';
import { useDefaulters, useDuesWidget } from '@/pages/fees/dues/dues.api';
import { useTaskSummary } from '@/pages/admissions/crm.api';
import { useDiscountRequests } from '@/pages/fees/studentFees/studentFees.api';
import { cn } from '@/lib/cn';
import { ActionLink, Metric, MetricSkeleton, TodayCard } from './TodayCard';
import {
  collectionPercent, dayKeyIn, levelFor, sumKnown, worstLevel, LEVEL_STYLE, THRESHOLDS, type Level,
} from './today.logic';
import {
  useAbsenceStreaks, useCollectedToday, usePendingLeave, usePendingRegistrations, usePendingUserAccounts,
  useStaffAbsentToday, useStudentAttendanceToday, useTopRisk, useUncontactedEnquiries,
} from './today.api';

// =============================================================================
// The five principal "Today" cards. Each owns its queries (independent loading /
// error), and the page only mounts a card the user is allowed to open.
// =============================================================================

const ADMIN = ['ADMIN'] as const;

/** Permission helper: may this user open `path`? (role + T6 grid, same rule as the sidebar). */
export function useReach() {
  const canOpen = useCanOpen();
  return (path: string) => canOpen(path, ADMIN);
}

/** Translate + format, and re-render when the language or numerals change. */
function useFmt() {
  const t = useT();
  useLocaleStore((s) => s.numerals);
  return { t, money: (v: number | null | undefined) => formatCurrency(v), num: (v: number | null | undefined) => formatNumber(v) };
}

const dash = '—';

// ── 1. Money ────────────────────────────────────────────────────────────────

export const MoneyCard: React.FC = () => {
  const { t, money, num } = useFmt();
  const timeZone = useLocaleStore((s) => s.timeZone);
  const day = dayKeyIn(timeZone);
  const today = useCollectedToday(day, true);
  const widget = useDuesWidget(true);
  const dues = useDefaulters({ pageSize: 1 });
  const all = [today, widget, dues];

  const owing = dues.data?.total ?? null;
  const level = levelFor(owing, THRESHOLDS.overdueStudents);
  const billed = widget.data?.billedThisMonth ?? 0;
  const pct = collectionPercent(widget.data?.collectedForThisMonth ?? 0, billed);

  return (
    <TodayCard
      icon={<Wallet />}
      title={t('Money')}
      level={level}
      loading={all.every((q) => q.isLoading)}
      error={all.every((q) => q.isError)}
      onRetry={() => all.forEach((q) => q.isError && q.refetch())}
      actions={
        <>
          <ActionLink to="/fees/dues" primary>{t('Open dues')}</ActionLink>
          {(owing ?? 0) > 0 && <ActionLink to="/fees/dues?tab=defaulters">{t('Send reminders')}</ActionLink>}
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        {today.isLoading ? <MetricSkeleton /> : (
          <Metric level="clear" value={today.isError ? dash : money(today.data?.amount)} sentence={t('collected today')} />
        )}
        {widget.isLoading ? <MetricSkeleton /> : (
          <Metric level="clear" value={widget.isError ? dash : money(widget.data?.collectedThisMonth)} sentence={t('collected this month')} />
        )}
      </div>
      {pct !== null && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('{pct}% of this month\'s fees collected', { pct: num(pct) })}
        </p>
      )}
      {dues.isLoading ? <MetricSkeleton /> : dues.isError ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('Overdue fees could not be loaded.')}</p>
      ) : (owing ?? 0) === 0 ? (
        <p className="text-sm text-emerald-800 dark:text-emerald-300">{t('No student has unpaid fees. Well done.')}</p>
      ) : (
        <Metric
          level={level}
          value={money(dues.data?.totalAmount)}
          sentence={t('{n} students have unpaid fees', { n: num(owing) })}
        />
      )}
    </TodayCard>
  );
};

// ── 3. Attendance ───────────────────────────────────────────────────────────

export const AttendanceCard: React.FC = () => {
  const { t, num } = useFmt();
  const reach = useReach();
  const timeZone = useLocaleStore((s) => s.timeZone);
  const day = dayKeyIn(timeZone);
  const canStaff = reach('/staff-attendance');
  const canStreaks = reach('/ai');

  const att = useStudentAttendanceToday(true);
  const streaks = useAbsenceStreaks(canStreaks);
  const staff = useStaffAbsentToday(day, canStaff);

  const a = att.data;
  const notMarked = !!a && a.totalMarked === 0;
  const absentLevel = notMarked ? 'info' : levelFor(a?.absent, THRESHOLDS.absent);
  const streakLevel = levelFor(streaks.data?.total, THRESHOLDS.streak);
  const staffLevel = levelFor(staff.data?.absent, THRESHOLDS.staffAbsent);
  const level = worstLevel([absentLevel, streakLevel, staffLevel]);

  const all = [att, ...(canStreaks ? [streaks] : []), ...(canStaff ? [staff] : [])];
  const nothing =
    !!a && !notMarked && a.absent === 0 && (!canStreaks || streaks.data?.total === 0) && (!canStaff || (staff.data?.absent === 0));

  return (
    <TodayCard
      icon={<ClipboardCheck />}
      title={t('Attendance today')}
      level={level}
      loading={all.every((q) => q.isLoading)}
      error={all.every((q) => q.isError)}
      onRetry={() => all.forEach((q) => q.isError && q.refetch())}
      clear={nothing}
      clearText={t('Everyone is present today.')}
      actions={
        <>
          <ActionLink to="/attendance/report" primary>{t('Attendance report')}</ActionLink>
          {canStaff && <ActionLink to="/staff-attendance">{t('Staff attendance')}</ActionLink>}
        </>
      }
    >
      {att.isLoading ? <MetricSkeleton /> : att.isError ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('Student attendance could not be loaded.')}</p>
      ) : notMarked ? (
        <Metric level="info" muted value={dash} sentence={t('Attendance has not been marked yet today.')} />
      ) : (
        <Metric
          level={absentLevel}
          value={num(a?.absent)}
          sentence={t('{n} of {total} students marked absent today', { n: num(a?.absent), total: num(a?.totalMarked) })}
        />
      )}

      {canStreaks && (streaks.isLoading ? <MetricSkeleton /> : !streaks.isError && (streaks.data?.total ?? 0) > 0 && (
        <div>
          <Metric level={streakLevel} value={num(streaks.data?.total)} sentence={t('students absent 3 or more days in a row')} />
          <ul className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
            {streaks.data?.students.map((s) => (
              <li key={s.studentId} className="truncate">
                {s.firstName} {s.lastName}{s.className ? ` · ${s.className}${s.sectionName ? ` ${s.sectionName}` : ''}` : ''}
                {s.run ? ` · ${t('{n} days', { n: num(s.run.length) })}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ))}

      {canStaff && (staff.isLoading ? <MetricSkeleton /> : !staff.isError && (
        (staff.data?.absent ?? 0) > 0 || (staff.data?.unmarked ?? 0) > 0 ? (
          <Metric
            level={(staff.data?.absent ?? 0) > 0 ? staffLevel : 'info'}
            value={num(staff.data?.absent)}
            sentence={
              (staff.data?.unmarked ?? 0) > 0
                ? t('staff absent today · {n} not marked yet', { n: num(staff.data?.unmarked) })
                : t('staff absent today')
            }
          />
        ) : null
      ))}
    </TodayCard>
  );
};

// ── 4. Admissions ───────────────────────────────────────────────────────────

export const AdmissionsCard: React.FC = () => {
  const { t, num } = useFmt();
  const enquiries = useUncontactedEnquiries(true);
  const tasks = useTaskSummary(true);

  const dueTasks = sumKnown([tasks.data?.today, tasks.data?.overdue]);
  const uLevel = levelFor(enquiries.data, THRESHOLDS.uncontacted);
  const tLevel = levelFor(dueTasks, THRESHOLDS.tasks);
  const all = [enquiries, tasks];

  return (
    <TodayCard
      icon={<UserPlus />}
      title={t('Admissions')}
      level={worstLevel([uLevel, tLevel])}
      loading={all.every((q) => q.isLoading)}
      error={all.every((q) => q.isError)}
      onRetry={() => all.forEach((q) => q.isError && q.refetch())}
      clear={enquiries.data === 0 && dueTasks === 0}
      clearText={t('No new enquiries waiting and no follow-ups due.')}
      actions={
        <>
          <ActionLink to="/admissions/enquiries" primary>{t('Open enquiries')}</ActionLink>
          <ActionLink to="/admissions/tasks">{t('My follow-ups')}</ActionLink>
        </>
      }
    >
      {enquiries.isLoading ? <MetricSkeleton /> : !enquiries.isError && (
        <Metric level={uLevel} value={num(enquiries.data)} sentence={t('new enquiries nobody has contacted yet')} />
      )}
      {tasks.isLoading ? <MetricSkeleton /> : !tasks.isError && (
        <Metric
          level={tLevel}
          value={num(dueTasks)}
          sentence={(tasks.data?.overdue ?? 0) > 0
            ? t('follow-ups due today or overdue ({n} overdue)', { n: num(tasks.data?.overdue) })
            : t('follow-ups due today')}
        />
      )}
    </TodayCard>
  );
};

// ── 5. Approvals ────────────────────────────────────────────────────────────

interface RowProps { label: string; count: number | null | undefined; loading: boolean; error: boolean; to: string }

const ApprovalRow: React.FC<RowProps> = ({ label, count, loading, error, to }) => {
  const { num } = useFmt();
  const level: Level = levelFor(count, THRESHOLDS.approvals);
  return (
    <Link to={to} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 -mx-2 min-h-11 hover:bg-slate-50 dark:hover:bg-white/5">
      <span className="text-sm text-slate-700 dark:text-slate-200 min-w-0">{label}</span>
      {loading ? <Skeleton className="h-6 w-8" /> : (
        <span className={cn('rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums shrink-0', error ? 'text-slate-400' : LEVEL_STYLE[level].chip)}>
          {error ? dash : num(count)}
        </span>
      )}
    </Link>
  );
};

export const ApprovalsCard: React.FC = () => {
  const { t } = useFmt();
  const reach = useReach();
  const canDiscount = useCan('feeAdjustments', 'view');
  const canLeave = reach('/leave/requests');
  const canRegs = reach('/students/online-registrations');
  const canUsers = reach('/users');

  const leave = usePendingLeave(canLeave);
  const discounts = useDiscountRequests('PENDING', canDiscount);
  const regs = usePendingRegistrations(canRegs);
  const accounts = usePendingUserAccounts(canUsers);

  const rows: Array<RowProps & { key: string }> = [
    ...(canLeave ? [{ key: 'leave', label: t('Leave requests'), count: leave.data, loading: leave.isLoading, error: leave.isError, to: '/leave/requests' }] : []),
    ...(canDiscount ? [{ key: 'discount', label: t('Fee discount requests'), count: discounts.data?.length, loading: discounts.isLoading, error: discounts.isError, to: '/settings?tab=fees&section=counter' }] : []),
    ...(canRegs ? [{ key: 'regs', label: t('Online admission applications'), count: regs.data, loading: regs.isLoading, error: regs.isError, to: '/students/online-registrations' }] : []),
    ...(canUsers ? [{ key: 'accounts', label: t('New account sign-ups'), count: accounts.data, loading: accounts.isLoading, error: accounts.isError, to: '/users' }] : []),
  ];
  if (rows.length === 0) return null;

  const total = sumKnown(rows.map((r) => r.count));
  const level = worstLevel(rows.map((r) => levelFor(r.count, THRESHOLDS.approvals)));

  return (
    <TodayCard
      icon={<BadgeCheck />}
      title={t('Waiting for your approval')}
      level={level}
      loading={rows.every((r) => r.loading)}
      error={rows.every((r) => r.error)}
      clear={rows.every((r) => !r.loading && !r.error) && total === 0}
      clearText={t('Nothing is waiting for your approval.')}
    >
      <div className="divide-y divide-slate-100 dark:divide-white/8">
        {rows.map(({ key, ...r }) => <ApprovalRow key={key} {...r} />)}
      </div>
    </TodayCard>
  );
};

// ── 6. AI suggestions ───────────────────────────────────────────────────────

/** Top at-risk students. Quietly absent when the AI endpoint is unavailable for this school or user. */
export const AiRiskCard: React.FC = () => {
  const { t, num } = useFmt();
  const q = useTopRisk(true);
  if (q.isError) return null;
  const high = q.data?.high ?? 0;
  const level = levelFor(high, THRESHOLDS.risk);
  return (
    <TodayCard
      icon={<Sparkles />}
      title={t('Students who may need help')}
      level={level}
      loading={q.isLoading}
      clear={!!q.data && high === 0}
      clearText={t('No student is flagged as high risk.')}
      actions={<ActionLink to="/ai" primary>{t('Open AI insights')}</ActionLink>}
    >
      <Metric level={level} value={num(high)} sentence={t('students flagged as high risk')} />
      <ul className="space-y-1.5">
        {q.data?.students.map((s) => (
          <li key={s.studentId} className="text-sm">
            <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
              {s.firstName} {s.lastName}
              {s.className && <span className="font-normal text-slate-500 dark:text-slate-400"> · {s.className}{s.sectionName ? ` ${s.sectionName}` : ''}</span>}
            </p>
            {s.reason && <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{s.reason}</p>}
          </li>
        ))}
      </ul>
    </TodayCard>
  );
};
