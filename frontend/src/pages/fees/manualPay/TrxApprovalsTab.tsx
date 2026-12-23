import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, Settings2, XCircle } from 'lucide-react';
import { Alert, Badge, Button, Card, Checkbox, ErrorState, Input, Modal, Select, Skeleton, Textarea } from '../../../components/ui';
import { formatCurrency, formatDate, useT } from '../../../i18n';
import type { ManualPayStatus } from '../../../api/platformBilling.api';
import { manualApiError, manualStatusVariant } from '../../../components/billing/manualPay.logic';
import { FEES_INVOICES_KEY, FEES_INVOICE_KEY } from '../hooks';
import {
  FEE_MANUAL_LIST_KEY,
  FEE_MANUAL_PENDING_KEY,
  FEE_MANUAL_SETTINGS_KEY,
  PROVIDER_LABEL,
  feeManualPayApi,
  useFeeManualSettings,
  type FeeManualSettings,
  type FeeSubmission,
} from './feeManualPay.api';
import { ReceiptThumb } from './ReceiptThumb';
import { CheckTrxChip } from './CheckTrxChip';

const STATUS_TEXT = { PENDING: 'Waiting for verification', APPROVED: 'Approved', REJECTED: 'Rejected' } as const;

// Staff: parents' bKash / Nagad TrxIDs for this school. Approve → payment +
// receipt; reject → reason shown to the parent. Admins also set the numbers.
export const TrxApprovalsTab: React.FC<{ canReview: boolean; canConfigure: boolean }> = ({ canReview, canConfigure }) => {
  const t = useT();
  const qc = useQueryClient();
  const [status, setStatus] = useState<ManualPayStatus | 'ALL'>('PENDING');
  const [approving, setApproving] = useState<FeeSubmission | null>(null);
  const [rejecting, setRejecting] = useState<FeeSubmission | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { data: settings } = useFeeManualSettings();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [FEE_MANUAL_LIST_KEY, status],
    queryFn: () => feeManualPayApi.list({ status, pageSize: 100 }),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: [FEE_MANUAL_LIST_KEY] });
    qc.invalidateQueries({ queryKey: [FEE_MANUAL_PENDING_KEY] });
    qc.invalidateQueries({ queryKey: [FEES_INVOICES_KEY] });
    qc.invalidateQueries({ queryKey: [FEES_INVOICE_KEY] });
  };

  return (
    <div className="space-y-5">
      {settings && !settings.enabled && (
        <Alert
          tone="warning"
          title={t('Parents cannot send bKash / Nagad TrxIDs yet')}
          action={canConfigure ? <Button size="sm" variant="secondary" onClick={() => setSettingsOpen(true)}>{t('Set up')}</Button> : undefined}
        >
          {t("Add the school's bKash or Nagad number and switch it on. Parents then see the number on their fee page.")}
        </Alert>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="sm:w-64">
          <Select
            label={t('Status')}
            value={status}
            onChange={(e) => setStatus(e.target.value as ManualPayStatus | 'ALL')}
            options={[
              { value: 'PENDING', label: t('Waiting for verification') },
              { value: 'APPROVED', label: t('Approved') },
              { value: 'REJECTED', label: t('Rejected') },
              { value: 'ALL', label: t('All') },
            ]}
          />
        </div>
        {canConfigure && (
          <Button variant="secondary" className="sm:ml-auto" leftIcon={<Settings2 className="w-4 h-4" />} onClick={() => setSettingsOpen(true)}>
            {t('Receiving numbers')}
          </Button>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : isError || !data ? (
        <ErrorState onRetry={() => refetch()} message={t('Could not load the submissions.')} />
      ) : data.rows.length === 0 ? (
        <Card className="p-6 text-center text-slate-600 dark:text-slate-300">
          {status === 'PENDING' ? t('Nothing waiting for verification.') : t('No submissions found.')}
        </Card>
      ) : (
        <ul className="space-y-3" aria-label={t('Parent bKash / Nagad payments')}>
          {data.rows.map((r) => {
            const due = r.invoice.dueAmount;
            const mismatch = r.status === 'PENDING' && Math.abs(r.amount - due) > 0.001;
            const name = r.invoice.student ? `${r.invoice.student.firstName} ${r.invoice.student.lastName}`.trim() : '';
            return (
              <li key={r.id}>
                <Card className="p-4">
                  <div className="flex flex-col lg:flex-row lg:items-start gap-3">
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 dark:text-white">{name}</span>
                        {r.invoice.student && <span className="text-xs text-slate-500 dark:text-slate-400">{r.invoice.student.studentId}</span>}
                        <Badge variant={manualStatusVariant(r.status)}>{t(STATUS_TEXT[r.status])}</Badge>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300">{t('Invoice')} {r.invoice.invoiceNo}</p>
                      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 text-xs">
                        <div>
                          <dt className="text-slate-500 dark:text-slate-400">{t('Method')}</dt>
                          <dd className="font-semibold text-slate-800 dark:text-slate-200">{PROVIDER_LABEL[r.provider]}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 dark:text-slate-400">{t('Sender')}</dt>
                          <dd className="font-mono text-slate-800 dark:text-slate-200">{r.senderNumber}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 dark:text-slate-400">{t('TrxID')}</dt>
                          <dd className="font-mono font-semibold text-slate-900 dark:text-white break-all">{r.trxId}</dd>
                          {r.formatWarning && <CheckTrxChip provider={r.provider} className="mt-1" />}
                        </div>
                        <div>
                          <dt className="text-slate-500 dark:text-slate-400">{t('Paid at')}</dt>
                          <dd className="text-slate-800 dark:text-slate-200">{formatDate(r.paidAt, true)}</dd>
                        </div>
                      </dl>
                      {r.screenshot && (
                        <div className="pt-1">
                          <ReceiptThumb shot={r.screenshot} label={`${name} · ${t('Invoice')} ${r.invoice.invoiceNo} · ${r.trxId}`} />
                        </div>
                      )}
                      {r.note && <p className="text-xs text-slate-600 dark:text-slate-400">“{r.note}”</p>}
                      {mismatch && (
                        <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                          {r.amount < due
                            ? t('Less than the current due ({due}). Approving records a partial payment.', { due: formatCurrency(due) })
                            : t('More than the current due ({due}). Only the due is credited; the extra is flagged for refund.', { due: formatCurrency(due) })}
                        </p>
                      )}
                      {r.status === 'REJECTED' && r.rejectReason && (
                        <p className="text-xs text-rose-700 dark:text-rose-300">{t('Reason: {reason}', { reason: r.rejectReason })}</p>
                      )}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('Submitted {date}', { date: formatDate(r.createdAt, true) })}</p>
                    </div>
                    <div className="flex lg:flex-col items-center lg:items-end gap-2 lg:w-44">
                      <span className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white mr-auto lg:mr-0">{formatCurrency(r.amount)}</span>
                      {r.status === 'PENDING' && canReview && (
                        <>
                          <Button size="sm" leftIcon={<CheckCircle2 className="w-4 h-4" />} onClick={() => setApproving(r)}>
                            {t('Approve')}
                          </Button>
                          <Button size="sm" variant="danger-soft" leftIcon={<XCircle className="w-4 h-4" />} onClick={() => setRejecting(r)}>
                            {t('Reject')}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {approving && <ApproveModal row={approving} onClose={() => setApproving(null)} onDone={refresh} />}
      {rejecting && <RejectModal row={rejecting} onClose={() => setRejecting(null)} onDone={refresh} />}
      {settingsOpen && settings && <SettingsModal initial={settings} onClose={() => setSettingsOpen(false)} />}
    </div>
  );
};

const ApproveModal: React.FC<{ row: FeeSubmission; onClose: () => void; onDone: () => void }> = ({ row, onClose, onDone }) => {
  const t = useT();
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const r = await feeManualPayApi.approve(row.id);
      toast.success(t('Approved. Receipt {n}', { n: r.receiptNo ?? '' }));
      onClose();
    } catch (err) {
      toast.error(manualApiError(err, t('Could not approve')));
    } finally {
      setSaving(false);
      onDone();
    }
  };
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('Approve payment')}
      description={`${t('Invoice')} ${row.invoice.invoiceNo} · ${PROVIDER_LABEL[row.provider]} ${row.trxId}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button isLoading={saving} disabled={!checked} onClick={save}>{t('Approve and credit')}</Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-700 dark:text-slate-300">
          {t('Parent says they sent {amount} from {sender}.', { amount: formatCurrency(row.amount), sender: row.senderNumber })}
        </p>
        {row.formatWarning && (
          <Alert tone="warning">{t("This TrxID doesn't look like a usual {provider} TrxID. Check it carefully in the statement.", { provider: PROVIDER_LABEL[row.provider] })}</Alert>
        )}
        {row.screenshot && <ReceiptThumb shot={row.screenshot} label={`${t('Invoice')} ${row.invoice.invoiceNo} · ${row.trxId}`} />}
        {row.amount > row.invoice.dueAmount && (
          <Alert tone="warning">{t('More than the current due ({due}). Only the due is credited; the extra is flagged for refund.', { due: formatCurrency(row.invoice.dueAmount) })}</Alert>
        )}
        <Checkbox
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          label={t('I found this TrxID and amount in our {provider} statement', { provider: PROVIDER_LABEL[row.provider] })}
        />
      </div>
    </Modal>
  );
};

const RejectModal: React.FC<{ row: FeeSubmission; onClose: () => void; onDone: () => void }> = ({ row, onClose, onDone }) => {
  const t = useT();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await feeManualPayApi.reject(row.id, reason.trim());
      toast.success(t('Rejected. The parent has been notified with the reason'));
      onClose();
    } catch (err) {
      toast.error(manualApiError(err, t('Could not reject')));
    } finally {
      setSaving(false);
      onDone();
    }
  };
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('Reject payment')}
      description={`${t('Invoice')} ${row.invoice.invoiceNo} · ${PROVIDER_LABEL[row.provider]} ${row.trxId}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button variant="danger" isLoading={saving} disabled={reason.trim().length < 5} onClick={save}>{t('Reject')}</Button>
        </div>
      }
    >
      <Textarea
        id="fee-trx-reject-reason"
        label={t('Reason (shown to the parent)')}
        rows={3}
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={t('e.g. TrxID not found in our statement')}
        required
      />
    </Modal>
  );
};

const SettingsModal: React.FC<{ initial: FeeManualSettings; onClose: () => void }> = ({ initial, onClose }) => {
  const t = useT();
  const qc = useQueryClient();
  const [form, setForm] = useState<FeeManualSettings>(initial);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof FeeManualSettings>(k: K, v: FeeManualSettings[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      await feeManualPayApi.saveSettings({
        enabled: form.enabled,
        bkashNumber: form.bkashNumber?.trim() || null,
        nagadNumber: form.nagadNumber?.trim() || null,
        rocketNumber: form.rocketNumber?.trim() || null,
        instructions: form.instructions?.trim() || null,
      });
      toast.success(t('Settings saved'));
      qc.invalidateQueries({ queryKey: [FEE_MANUAL_SETTINGS_KEY] });
      onClose();
    } catch (err) {
      toast.error(manualApiError(err, t('Could not save')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={t('School bKash / Nagad numbers')}
      description={t('Parents send fees to these numbers and then submit the TrxID for you to check.')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button isLoading={saving} onClick={save}>{t('Save')}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Checkbox
          id="fee-manual-enabled"
          checked={form.enabled}
          onChange={(e) => set('enabled', e.target.checked)}
          label={t('Let parents pay by bKash / Nagad and submit the TrxID')}
        />
        <Input id="fee-manual-bkash" label={t('bKash number')} inputMode="tel" placeholder="01XXXXXXXXX" value={form.bkashNumber ?? ''} onChange={(e) => set('bkashNumber', e.target.value)} />
        <Input id="fee-manual-nagad" label={t('Nagad number')} inputMode="tel" placeholder="01XXXXXXXXX" value={form.nagadNumber ?? ''} onChange={(e) => set('nagadNumber', e.target.value)} />
        <Input id="fee-manual-rocket" label={t('Rocket number (optional)')} inputMode="tel" placeholder="01XXXXXXXXX" value={form.rocketNumber ?? ''} onChange={(e) => set('rocketNumber', e.target.value)} />
        <Textarea
          id="fee-manual-instructions"
          label={t('Instructions for parents (optional)')}
          rows={4}
          maxLength={1000}
          value={form.instructions ?? ''}
          onChange={(e) => set('instructions', e.target.value)}
          // B104: parents are always told to write the invoice number as the reference.
          helperText={`${t('One step per line, e.g. "Use Send Money, not Cash Out".')} ${t('Parents are already told to write the invoice number as the reference, so do not ask for a different reference here.')}`}
        />
      </div>
    </Modal>
  );
};
