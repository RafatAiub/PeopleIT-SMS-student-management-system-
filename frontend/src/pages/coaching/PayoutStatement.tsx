import React from 'react';
import { Badge } from '@/components/ui';
import type { BadgeVariant } from '@/components/ui';
import { formatCurrency, formatNumber, useT } from '@/i18n';
import type { Payout, PayoutLine, PayoutMethod, PayoutStatus, SessionStatus } from './tutorPayouts.api';

export const SESSION_BADGE: Record<SessionStatus, BadgeVariant> = { SUBMITTED: 'warning', APPROVED: 'success', REJECTED: 'danger' };
export const SESSION_LABEL: Record<SessionStatus, string> = { SUBMITTED: 'Waiting for approval', APPROVED: 'Approved', REJECTED: 'Rejected' };

/** 90 → "1h 30m" */
export const hoursText = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};

// =============================================================================
// One tutor payout: pay lines, adjustments and total. Shared by the staff
// payouts page and the tutor's printable "My payouts" statement.
// =============================================================================

export const PAYOUT_BADGE: Record<PayoutStatus, BadgeVariant> = { DRAFT: 'neutral', APPROVED: 'info', PAID: 'success' };
export const PAYOUT_LABEL: Record<PayoutStatus, string> = { DRAFT: 'Draft', APPROVED: 'Approved', PAID: 'Paid' };
export const METHOD_LABEL: Record<PayoutMethod, string> = { CASH: 'Cash', BKASH: 'bKash', NAGAD: 'Nagad', BANK: 'Bank' };

export function useLineText() {
  const t = useT();
  return (l: PayoutLine) => {
    const rate = formatCurrency(l.rate);
    switch (l.payType) {
      case 'FIXED':
        return t('{amount} fixed', { amount: rate });
      case 'PER_STUDENT':
        return t('{n} students × {amount}', { n: formatNumber(l.qty), amount: rate });
      case 'PER_SESSION':
        return t('{n} sessions × {amount}', { n: formatNumber(l.qty), amount: rate });
      case 'PER_HOUR':
        return t('{n} hours × {amount}', { n: formatNumber(l.qty), amount: rate });
      default:
        return '';
    }
  };
}

export const PayoutStatement: React.FC<{ payout: Payout; school?: string; showHeader?: boolean }> = ({ payout, school, showHeader = true }) => {
  const t = useT();
  const lineText = useLineText();
  return (
    <div className="space-y-4">
      {showHeader && (
        <div className="flex items-start justify-between gap-3">
          <div>
            {school && <p className="text-xs text-slate-500">{school}</p>}
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('Pay statement')} · {payout.month}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">{payout.tutorName}</p>
          </div>
          <Badge variant={PAYOUT_BADGE[payout.status]}>{t(PAYOUT_LABEL[payout.status])}</Badge>
        </div>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-white/10">
            <th className="py-2 font-medium">{t('Batch')}</th>
            <th className="py-2 font-medium">{t('Pay rule')}</th>
            <th className="py-2 font-medium text-right">{t('Amount')}</th>
          </tr>
        </thead>
        <tbody>
          {payout.lines.map((l, i) => (
            <tr key={`${l.batchId}-${i}`} className="border-b border-slate-100 dark:border-white/5">
              <td className="py-2">{l.label}</td>
              <td className="py-2 text-slate-600 dark:text-slate-400">{lineText(l)}</td>
              <td className="py-2 text-right tabular-nums">{formatCurrency(l.amount)}</td>
            </tr>
          ))}
          {payout.adjustments.map((a, i) => (
            <tr key={`adj-${i}`} className="border-b border-slate-100 dark:border-white/5">
              <td className="py-2">{a.label}</td>
              <td className="py-2 text-slate-600 dark:text-slate-400">{a.reason}</td>
              <td className="py-2 text-right tabular-nums">{formatCurrency(a.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="pt-3 font-bold" colSpan={2}>{t('Total')}</td>
            <td className="pt-3 text-right font-bold tabular-nums">{formatCurrency(payout.total)}</td>
          </tr>
        </tfoot>
      </table>
      {payout.status === 'PAID' && (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t('Paid on {date} by {method}', { date: payout.paidAt ?? '', method: payout.method ? t(METHOD_LABEL[payout.method]) : '' })}
          {payout.reference ? ` · ${t('Ref')}: ${payout.reference}` : ''}
        </p>
      )}
    </div>
  );
};

export default PayoutStatement;
