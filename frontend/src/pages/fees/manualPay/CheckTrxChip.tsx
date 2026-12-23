import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useT } from '../../../i18n';

const NAME: Record<string, string> = { BKASH: 'bKash', NAGAD: 'Nagad', ROCKET: 'Rocket' };

// trx-receipt: small flag for reviewers when the TrxID did not match the
// provider's usual shape. A hint, not a verdict: the statement decides.
export const CheckTrxChip: React.FC<{ provider: string; className?: string }> = ({ provider, className = '' }) => {
  const t = useT();
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 ${className}`}
      title={t("This TrxID doesn't look like a usual {provider} TrxID. Check it carefully in the statement.", { provider: NAME[provider] ?? provider })}
    >
      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
      {t('Check TrxID')}
    </span>
  );
};
