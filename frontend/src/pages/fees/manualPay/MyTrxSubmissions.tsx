import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Paperclip } from 'lucide-react';
import { Badge, Card } from '../../../components/ui';
import { formatCurrency, formatDate, useT } from '../../../i18n';
import { manualStatusVariant } from '../../../components/billing/manualPay.logic';
import { FEE_MANUAL_MINE_KEY, PROVIDER_LABEL, feeManualPayApi } from './feeManualPay.api';

const STATUS_TEXT = { PENDING: 'Waiting for verification', APPROVED: 'Verified', REJECTED: 'Rejected' } as const;

// Parent: the bKash / Nagad TrxIDs they sent, with status and any reject reason.
export const MyTrxSubmissions: React.FC = () => {
  const t = useT();
  const { data = [] } = useQuery({ queryKey: [FEE_MANUAL_MINE_KEY], queryFn: feeManualPayApi.mine });
  if (data.length === 0) return null;

  return (
    <section className="space-y-2" aria-labelledby="my-trx-heading">
      <h2 id="my-trx-heading" className="text-sm font-bold text-slate-900 dark:text-white">
        {t('bKash / Nagad payments you submitted')}
      </h2>
      <ul className="space-y-2">
        {data.map((s) => (
          <li key={s.id}>
            <Card className="p-3 flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1 min-w-0 text-sm">
                <p className="text-slate-900 dark:text-white">
                  <span className="font-semibold">{s.invoice.invoiceNo}</span>
                  {' · '}
                  {PROVIDER_LABEL[s.provider]} <span className="font-mono">{s.trxId}</span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t('Submitted {date}', { date: formatDate(s.createdAt, true) })}
                  {s.screenshot && (
                    <span className="inline-flex items-center gap-1 ml-2">
                      <Paperclip className="w-3 h-3" aria-hidden="true" />
                      {t('Screenshot attached')}
                    </span>
                  )}
                </p>
                {s.status === 'REJECTED' && s.rejectReason && (
                  <p className="text-xs text-rose-700 dark:text-rose-300">{t('Reason: {reason}', { reason: s.rejectReason })}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold tabular-nums text-slate-900 dark:text-white">{formatCurrency(s.amount)}</span>
                <Badge variant={manualStatusVariant(s.status)}>{t(STATUS_TEXT[s.status])}</Badge>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
};
