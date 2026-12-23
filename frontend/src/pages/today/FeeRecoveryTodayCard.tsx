import React from 'react';
import { Sparkles } from 'lucide-react';
import { formatCurrency, formatNumber, useLocaleStore, useT } from '@/i18n';
import { useFeeRecoveryCard } from '@/pages/ai/feeRecovery.api';
import { ActionLink, Metric, TodayCard } from './TodayCard';
import { useSection } from './today.api';

// =============================================================================
// Today → "Chase overdue fees" (ai-fee-recovery). Families owing (from the one
// Today summary) plus reminders waiting for approval, linking to AI → Fee
// recovery. Mounted only for users who may open /ai/fee-recovery.
// =============================================================================

export const FeeRecoveryTodayCard: React.FC = () => {
  const t = useT();
  useLocaleStore((s) => s.numerals);
  const fam = useSection('familiesOverdue');
  const q = useFeeRecoveryCard(true);
  const families = fam.data?.families ?? 0;
  const pending = q.data?.pending ?? 0;
  const failed = q.data?.failed ?? 0;
  const level = failed > 0 ? 'warning' : pending > 0 || families > 0 ? 'info' : 'clear';
  // AI not in the plan (or no right): the card stays out of the way.
  if (q.isError) return null;

  return (
    <TodayCard
      icon={<Sparkles />}
      title={t('Chase overdue fees')}
      level={level}
      loading={fam.isLoading || q.isLoading}
      error={fam.isError}
      onRetry={() => q.refetch()}
      clear={!fam.isLoading && families === 0 && pending === 0 && failed === 0}
      clearText={t('No family owes overdue fees.')}
      actions={<ActionLink to="/ai/fee-recovery" primary>{pending ? t('Review reminders') : t('Prepare reminders')}</ActionLink>}
    >
      {families > 0 && (
        <Metric
          level="info"
          value={formatNumber(families)}
          sentence={t('families owe {amount} overdue', { amount: formatCurrency(fam.data?.amount ?? 0) })}
        />
      )}
      {(pending > 0 || failed > 0) && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {pending > 0 && t('{n} reminders are waiting for your approval.', { n: formatNumber(pending) })}
          {pending > 0 && failed > 0 && ' '}
          {failed > 0 && t('{n} could not be sent yet.', { n: formatNumber(failed) })}
        </p>
      )}
    </TodayCard>
  );
};
