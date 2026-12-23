import React from 'react';
import { CalendarClock, Printer, Wallet } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Input, PageHeader, SkeletonRows, Table, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency, formatNumber, useT } from '@/i18n';
import { PAYOUT_BADGE, PAYOUT_LABEL, PayoutStatement, SESSION_BADGE, SESSION_LABEL, hoursText } from './PayoutStatement';
import { thisMonth, useMine } from './tutorPayouts.api';

// =============================================================================
// Coaching → My payouts (/coaching/my-payouts). A tutor's own pay statements
// (approved and paid; drafts stay with the office) and the sessions they
// recorded this month. Print / save as PDF from the browser.
// =============================================================================

const MyPayoutsPage: React.FC = () => {
  const t = useT();
  const [month, setMonth] = React.useState(thisMonth);
  const mine = useMine(month);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const payouts = mine.data?.payouts ?? [];
  const open = payouts.find((p) => p.id === openId) ?? payouts[0] ?? null;
  const sessions = mine.data?.sessions ?? [];
  const approvedMinutes = sessions.filter((s) => s.status === 'APPROVED').reduce((n, s) => n + s.minutes, 0);

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader title={t('My payouts')} description={t('Your pay statements and the sessions you recorded. Print a statement or save it as PDF.')} />
      </div>
      {mine.isLoading ? (
        <SkeletonRows rows={4} />
      ) : mine.isError ? (
        <ErrorState onRetry={() => mine.refetch()} />
      ) : (
        <>
          {payouts.length === 0 ? (
            <div className="print:hidden">
              <EmptyState icon={<Wallet className="w-6 h-6" />} title={t('No pay statements yet')} description={t('A statement shows here once the office approves your monthly payout.')} />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4">
              <Card className="p-2 print:hidden">
                <ul className="divide-y divide-slate-100 dark:divide-white/6">
                  {payouts.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => setOpenId(p.id)}
                        aria-pressed={open?.id === p.id}
                        className={`w-full text-left px-3 py-2 rounded-md flex items-center justify-between gap-2 ${open?.id === p.id ? 'bg-slate-100 dark:bg-white/10' : 'hover:bg-slate-50 dark:hover:bg-white/5'}`}
                      >
                        <span>
                          <span className="block font-medium tabular-nums">{p.month}</span>
                          <span className="block text-sm tabular-nums">{formatCurrency(p.total)}</span>
                        </span>
                        <Badge variant={PAYOUT_BADGE[p.status]}>{t(PAYOUT_LABEL[p.status])}</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
              {open && (
                <Card className="p-5 space-y-4 print:shadow-none print:border-0">
                  <PayoutStatement payout={open} school={mine.data?.school} />
                  <div className="flex justify-end print:hidden">
                    <Button variant="secondary" leftIcon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>{t('Print')}</Button>
                  </div>
                </Card>
              )}
            </div>
          )}

          <section className="space-y-3 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('My sessions')}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">{t('Approved this month: {n} sessions, {h}', { n: formatNumber(sessions.filter((s) => s.status === 'APPROVED').length), h: hoursText(approvedMinutes) })}</p>
              </div>
              <Input label={t('Month')} type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} containerClassName="w-full sm:w-56" />
            </div>
            {sessions.length === 0 ? (
              <EmptyState icon={<CalendarClock className="w-6 h-6" />} title={t('No sessions this month')} description={t('Record your classes on the Tutor sessions page.')} />
            ) : (
              <Table>
                <TableHead>
                  <TableHeaderCell>{t('Date')}</TableHeaderCell>
                  <TableHeaderCell>{t('Batch')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('Time')}</TableHeaderCell>
                  <TableHeaderCell>{t('Status')}</TableHeaderCell>
                </TableHead>
                <tbody>
                  {sessions.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="tabular-nums whitespace-nowrap">{s.date}</TableCell>
                      <TableCell>
                        <span className="font-medium">{s.batchName}</span>
                        <span className="block text-xs text-slate-500">{s.topic || s.course}</span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">{s.startTime}–{s.endTime} · {hoursText(s.minutes)}</TableCell>
                      <TableCell><Badge variant={SESSION_BADGE[s.status]}>{t(SESSION_LABEL[s.status])}</Badge></TableCell>
                    </TableRow>
                  ))}
                </tbody>
              </Table>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default MyPayoutsPage;
