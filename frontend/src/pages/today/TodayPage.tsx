import React from 'react';
import { useAuthStore } from '@/store/authStore';
import { useLocaleStore, useT } from '@/i18n';
import { AdmissionsCard, AiRiskCard, ApprovalsCard, AttendanceCard, MoneyCard, TrxCard, useCanReviewTrx, useReach } from './TodayCards';
import { hourIn, longDate, periodForHour } from './today.logic';
import { FeeRecoveryTodayCard } from './FeeRecoveryTodayCard';

// =============================================================================
// Principal "Today" screen — what needs doing today, with a one-tap action each.
// Route /today (ADMIN); also shown at the top of the ADMIN dashboard (`embedded`).
// =============================================================================

const GREETING = {
  morning: 'Good morning, {name}',
  afternoon: 'Good afternoon, {name}',
  evening: 'Good evening, {name}',
} as const;

const TodayPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const t = useT();
  const reach = useReach();
  const canReviewTrx = useCanReviewTrx();
  const firstName = useAuthStore((s) => s.user?.firstName ?? '');
  const lang = useLocaleStore((s) => s.lang);
  const numerals = useLocaleStore((s) => s.numerals);
  const timeZone = useLocaleStore((s) => s.timeZone);

  const now = new Date();
  const greeting = t(GREETING[periodForHour(hourIn(timeZone, now))], { name: firstName }).replace(/,\s*$/, '');
  const Heading = embedded ? 'h2' : 'h1';

  return (
    <section aria-labelledby="today-heading" className="space-y-4">
      <header>
        <Heading id="today-heading" className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{greeting}</Heading>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {longDate(lang, numerals, timeZone, now)} · {t('Here is what needs your attention today.')}
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
        {reach('/fees/dues') && <MoneyCard />}
        {reach('/ai/fee-recovery') && <FeeRecoveryTodayCard />}
        {canReviewTrx && <TrxCard />}
        {reach('/attendance/report') && <AttendanceCard />}
        {reach('/admissions/enquiries') && <AdmissionsCard />}
        <ApprovalsCard />
        {reach('/ai') && <AiRiskCard />}
      </div>
    </section>
  );
};

export default TodayPage;
