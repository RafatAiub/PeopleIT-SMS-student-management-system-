import React from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Check, Hammer, Plus, RefreshCw, Trash2, Undo2, Wallet } from 'lucide-react';
import { Alert, Badge, Button, Card, ErrorState, Input, Modal, PageHeader, Select, SkeletonRows, Table, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency, formatNumber, useT } from '@/i18n';
import { useCan } from '@/hooks/usePermissions';
import { METHOD_LABEL, PAYOUT_BADGE, PAYOUT_LABEL, PayoutStatement } from './PayoutStatement';
import {
  PAYOUT_METHODS,
  apiMessage,
  thisMonth,
  useAdjustPayout,
  useApprovePayout,
  useGeneratePayouts,
  usePayPayout,
  usePayouts,
  useRegeneratePayout,
  useUnapprovePayout,
  type Adjustment,
  type Payout,
  type PayoutMethod,
} from './tutorPayouts.api';

// =============================================================================
// Coaching → Tutor payouts (/coaching/payouts). Build each tutor's monthly
// payout from the batch pay rules and approved sessions, add adjustments,
// approve, then mark paid (writes one "Tutor pay" expense to the ledger when
// the school uses the ledger). Only drafts can be rebuilt or adjusted.
// =============================================================================

type AdjRow = { label: string; amount: string; reason: string };

const PayoutDialog: React.FC<{ payout: Payout | null; onClose: () => void }> = ({ payout, onClose }) => {
  const t = useT();
  const canEdit = useCan('tutorPayouts', 'edit');
  const canApprove = useCan('tutorPayouts', 'approve');
  const adjust = useAdjustPayout();
  const regen = useRegeneratePayout();
  const approve = useApprovePayout();
  const unapprove = useUnapprovePayout();
  const pay = usePayPayout();
  const [rows, setRows] = React.useState<AdjRow[]>([]);
  const [payForm, setPayForm] = React.useState<{ method: PayoutMethod; paidAt: string; reference: string }>({ method: 'CASH', paidAt: new Date().toISOString().slice(0, 10), reference: '' });
  const [paying, setPaying] = React.useState(false);

  React.useEffect(() => {
    if (!payout) return;
    setRows(payout.adjustments.map((a) => ({ label: a.label, amount: String(a.amount), reason: a.reason })));
    setPaying(false);
    setPayForm({ method: 'CASH', paidAt: new Date().toISOString().slice(0, 10), reference: '' });
  }, [payout]);

  if (!payout) return null;
  const draft = payout.status === 'DRAFT';
  const parsed: Adjustment[] = rows.map((r) => ({ label: r.label.trim(), amount: Math.round(Number(r.amount) * 100) / 100, reason: r.reason.trim() }));
  const adjValid = parsed.every((a) => a.label && a.reason && Number.isFinite(a.amount) && a.amount !== 0);
  const preview = Math.round((payout.linesTotal + parsed.reduce((s, a) => s + (Number.isFinite(a.amount) ? a.amount : 0), 0)) * 100) / 100;
  const dirty = JSON.stringify(parsed) !== JSON.stringify(payout.adjustments);
  const err = (fallback: string) => (e: unknown) => toast.error(apiMessage(e, t(fallback)));

  const saveAdj = () =>
    adjust.mutate({ id: payout.id, adjustments: parsed }, { onSuccess: () => toast.success(t('Adjustments saved')), onError: err('Could not save the adjustments.') });
  const doApprove = () =>
    approve.mutate(payout.id, { onSuccess: () => { toast.success(t('Payout approved')); onClose(); }, onError: err('Could not approve.') });
  const doPay = () =>
    pay.mutate(
      { id: payout.id, ...payForm },
      {
        onSuccess: (p) => {
          toast.success(p?.ledgerEntryId ? t('Marked paid and added to the ledger') : t('Marked paid'));
          onClose();
        },
        onError: err('Could not mark it paid.'),
      },
    );

  return (
    <Modal
      isOpen={!!payout}
      onClose={onClose}
      size="lg"
      title={`${payout.tutorName} · ${payout.month}`}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('Close')}</Button>
          {draft && canEdit && (
            <Button variant="secondary" leftIcon={<RefreshCw className="w-4 h-4" />} isLoading={regen.isPending} onClick={() => regen.mutate(payout.id, { onSuccess: () => toast.success(t('Payout rebuilt')), onError: err('Could not rebuild.') })}>
              {t('Rebuild')}
            </Button>
          )}
          {draft && canEdit && dirty && <Button onClick={saveAdj} isLoading={adjust.isPending} disabled={!adjValid || preview < 0}>{t('Save adjustments')}</Button>}
          {draft && canApprove && !dirty && <Button leftIcon={<Check className="w-4 h-4" />} onClick={doApprove} isLoading={approve.isPending} disabled={payout.total < 0}>{t('Approve')}</Button>}
          {payout.status === 'APPROVED' && canApprove && !paying && (
            <>
              <Button variant="secondary" leftIcon={<Undo2 className="w-4 h-4" />} isLoading={unapprove.isPending} onClick={() => unapprove.mutate(payout.id, { onSuccess: () => { toast.success(t('Back to draft')); onClose(); }, onError: err('Could not change it.') })}>
                {t('Back to draft')}
              </Button>
              <Button leftIcon={<Wallet className="w-4 h-4" />} onClick={() => setPaying(true)}>{t('Mark paid')}</Button>
            </>
          )}
          {paying && <Button leftIcon={<Wallet className="w-4 h-4" />} onClick={doPay} isLoading={pay.isPending} disabled={!payForm.paidAt}>{t('Confirm payment of {amount}', { amount: formatCurrency(payout.total) })}</Button>}
        </div>
      }
    >
      <div className="space-y-5">
        <PayoutStatement payout={draft ? { ...payout, adjustments: [], total: payout.linesTotal } : payout} showHeader={false} />
        {draft && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('Adjustments')}</h3>
              {canEdit && (
                <Button size="sm" variant="ghost" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setRows([...rows, { label: '', amount: '', reason: '' }])} disabled={rows.length >= 20}>
                  {t('Add adjustment')}
                </Button>
              )}
            </div>
            {rows.length === 0 ? (
              <p className="text-sm text-slate-500">{t('Bonus, advance or deduction: add a line with a reason. Use a minus amount to deduct.')}</p>
            ) : (
              rows.map((r, i) => (
                <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_120px_1.4fr_auto] gap-2 items-end">
                  <Input label={i === 0 ? t('Name') : undefined} aria-label={t('Name')} value={r.label} maxLength={80} placeholder={t('e.g. Advance')} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} disabled={!canEdit} />
                  <Input label={i === 0 ? t('Amount') : undefined} aria-label={t('Amount')} type="number" step="0.01" value={r.amount} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, amount: e.target.value } : x)))} disabled={!canEdit} />
                  <Input label={i === 0 ? t('Reason') : undefined} aria-label={t('Reason')} value={r.reason} maxLength={300} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, reason: e.target.value } : x)))} disabled={!canEdit} />
                  {canEdit && <Button size="icon-sm" variant="ghost" aria-label={t('Remove')} onClick={() => setRows(rows.filter((_, k) => k !== i))}><Trash2 className="w-4 h-4 text-red-600" /></Button>}
                </div>
              ))
            )}
            <div className="flex justify-between border-t border-slate-200 dark:border-white/10 pt-2 font-semibold">
              <span>{t('Total to pay')}</span>
              <span className={`tabular-nums ${preview < 0 ? 'text-red-600' : ''}`}>{formatCurrency(preview)}</span>
            </div>
            {preview < 0 && <p className="text-sm text-red-600">{t('Deductions cannot take the total below zero.')}</p>}
          </section>
        )}
        {paying && (
          <section className="space-y-3 rounded-lg border border-slate-200 dark:border-white/10 p-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select label={t('Paid by')} value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PayoutMethod })} options={PAYOUT_METHODS.map((m) => ({ value: m, label: t(METHOD_LABEL[m]) }))} />
              <Input label={t('Payment date')} type="date" value={payForm.paidAt} onChange={(e) => setPayForm({ ...payForm, paidAt: e.target.value })} />
              <Input label={t('Reference')} value={payForm.reference} maxLength={120} placeholder={t('TrxID, cheque or voucher no.')} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
            </div>
            <p className="text-xs text-slate-500">{t('If the school uses the ledger, this adds one "Tutor pay" expense. It can only be paid once.')}</p>
          </section>
        )}
      </div>
    </Modal>
  );
};

const PayoutsPage: React.FC = () => {
  const t = useT();
  const [month, setMonth] = React.useState(thisMonth);
  const list = usePayouts(month);
  const generate = useGeneratePayouts();
  const canEdit = useCan('tutorPayouts', 'edit');
  const [openId, setOpenId] = React.useState<string | null>(null);
  const open = list.data?.payouts.find((p) => p.id === openId) ?? null;

  const build = () =>
    generate.mutate(month, {
      onSuccess: (r) =>
        toast.success(
          t('Payouts built: {created} new, {refreshed} updated, {locked} already approved or paid', {
            created: formatNumber(r?.created ?? 0),
            refreshed: formatNumber(r?.refreshed ?? 0),
            locked: formatNumber(r?.locked ?? 0),
          }),
        ),
      onError: (e) => toast.error(apiMessage(e, t('Could not build the payouts.'))),
    });

  const d = list.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Tutor payouts')}
        description={t('Each tutor’s pay for the month from batch pay rules and approved sessions. Build, check, approve, then mark paid.')}
        actions={canEdit ? <Button variant="brand" leftIcon={<Hammer className="w-4 h-4" />} onClick={build} isLoading={generate.isPending}>{t('Build payouts')}</Button> : undefined}
      />
      <Input label={t('Month')} type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} containerClassName="w-full sm:w-56" />
      {d && d.pendingSessions > 0 && (
        <Alert tone="warning">
          {t('{n} sessions this month are waiting for approval and are not counted yet.', { n: formatNumber(d.pendingSessions) })}{' '}
          <Link to="/coaching/sessions" className="underline font-medium">{t('Review sessions')}</Link>
        </Alert>
      )}
      {list.isLoading ? (
        <SkeletonRows rows={4} />
      ) : list.isError ? (
        <ErrorState onRetry={() => list.refetch()} />
      ) : !d || d.payouts.length === 0 ? (
        <EmptyState icon={<Wallet className="w-6 h-6" />} title={t('No payouts for this month yet')} description={t('Press "Build payouts" to work out each tutor’s pay from the batch pay rules and approved sessions.')} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(['draft', 'approved', 'paid'] as const).map((k) => (
              <Card key={k} className="p-4">
                <p className="text-sm text-slate-600 dark:text-slate-400">{t(k === 'draft' ? 'Draft' : k === 'approved' ? 'Approved, not paid' : 'Paid')}</p>
                <p className="text-xl font-bold tabular-nums">{formatCurrency(d.totals[k])}</p>
              </Card>
            ))}
          </div>
          <Table>
            <TableHead>
              <TableHeaderCell>{t('Tutor')}</TableHeaderCell>
              <TableHeaderCell>{t('Status')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('Total')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('Actions')}</TableHeaderCell>
            </TableHead>
            <tbody>
              {d.payouts.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <span className="font-medium">{p.tutorName}</span>
                    <span className="block text-xs text-slate-500">{t('{n} pay lines', { n: formatNumber(p.lines.length) })}{p.adjustments.length ? ` · ${t('{n} adjustments', { n: formatNumber(p.adjustments.length) })}` : ''}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={PAYOUT_BADGE[p.status]}>{t(PAYOUT_LABEL[p.status])}</Badge>
                    {p.status === 'PAID' && p.method && <span className="block text-xs text-slate-500 mt-1">{p.paidAt} · {t(METHOD_LABEL[p.method])}</span>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{formatCurrency(p.total)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="secondary" onClick={() => setOpenId(p.id)}>{t('Open')}</Button>
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </>
      )}
      <PayoutDialog payout={open} onClose={() => setOpenId(null)} />
    </div>
  );
};

export default PayoutsPage;
