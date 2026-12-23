import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, ExternalLink, Search, Settings2, Smartphone, XCircle } from 'lucide-react';
import {
  platformBillingApi,
  type ManualPaySettings,
  type ManualPayStatus,
  type ManualSubmission,
  type ReceiverType,
} from '@/api/platformBilling.api';
import { Alert, Badge, Button, Card, Checkbox, ErrorState, Input, Modal, Select, Skeleton, Textarea } from '@/components/ui';
import { CheckTrxChip } from '@/pages/fees/manualPay/CheckTrxChip';
import { formatCurrency, formatDate, useT } from '@/i18n';
import { manualApiError as apiError, manualStatusVariant } from '@/components/billing/manualPay.logic';
import { invalidatePlatformAdmin } from './PlatformBillingModals';
import { MANUAL_PENDING_KEY, useManualPendingCount } from '@/hooks/usePlatformBilling';

// =============================================================================
// P1b — super-admin "Pending verifications": schools' bKash / Nagad TrxID
// submissions (approve → existing manual crediting path or SMS pack credit;
// reject → reason, school notified) and the receiving-number settings.
// =============================================================================

const LIST_KEY = 'platform-manual-list';

const PROVIDER: Record<string, string> = { BKASH: 'bKash', NAGAD: 'Nagad', ROCKET: 'Rocket', BANK: 'Bank transfer' };
const TYPES: ReceiverType[] = ['PERSONAL', 'MERCHANT', 'AGENT'];
const TYPE_LABEL: Record<ReceiverType, string> = { PERSONAL: 'Personal', MERCHANT: 'Merchant', AGENT: 'Agent' };


/** Super-admin dashboard card: TrxIDs waiting for verification. */
export const PendingVerificationsCard: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const t = useT();
  const { data } = useManualPendingCount();
  const n = data?.count ?? 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full glass-card p-4 sm:p-5 flex items-center gap-3 text-left rounded-2xl hover:bg-slate-50 dark:hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
    >
      <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${n > 0 ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300'}`}>
        <Smartphone className="w-5 h-5" aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-bold text-slate-900 dark:text-white">{t('Pending verifications')}</span>
        <span className="block text-xs text-slate-600 dark:text-slate-400">
          {n > 0 ? t('{n} bKash / Nagad payments waiting for you to check', { n }) : t('No bKash / Nagad payments waiting')}
        </span>
      </span>
      <span className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">{n}</span>
    </button>
  );
};

const ManualVerificationsTab: React.FC = () => {
  const t = useT();
  const qc = useQueryClient();
  const [status, setStatus] = useState<ManualPayStatus | 'ALL'>('PENDING');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [approving, setApproving] = useState<ManualSubmission | null>(null);
  const [rejecting, setRejecting] = useState<ManualSubmission | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [LIST_KEY, status, query],
    queryFn: () => platformBillingApi.manualPayments({ status, q: query || undefined }),
  });
  const { data: settings } = useQuery({ queryKey: ['platform-manual-settings'], queryFn: platformBillingApi.manualSettings });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: [LIST_KEY] });
    qc.invalidateQueries({ queryKey: [MANUAL_PENDING_KEY] });
    invalidatePlatformAdmin(qc);
  };

  return (
    <div className="space-y-5">
      {settings && !settings.enabled && (
        <Alert tone="warning" title={t('Manual bKash / Nagad payment is off')} action={<Button size="sm" variant="secondary" onClick={() => setSettingsOpen(true)}>{t('Set up')}</Button>}>
          {t('Schools cannot submit TrxIDs until you add a receiving number and switch it on.')}
        </Alert>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label={t('Status')}
            value={status}
            onChange={(e) => setStatus(e.target.value as ManualPayStatus | 'ALL')}
            options={[
              { value: 'PENDING', label: t('Pending verification') },
              { value: 'APPROVED', label: t('Approved') },
              { value: 'REJECTED', label: t('Rejected') },
              { value: 'ALL', label: t('All') },
            ]}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(q.trim());
            }}
          >
            <Input label={t('Search')} placeholder={t('School, TrxID, sender, invoice')} value={q} onChange={(e) => setQ(e.target.value)} leftIcon={<Search className="w-4 h-4" />} />
          </form>
        </div>
        <Button variant="secondary" leftIcon={<Settings2 className="w-4 h-4" />} onClick={() => setSettingsOpen(true)}>
          {t('Receiving numbers')}
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : isError || !data ? (
        <ErrorState onRetry={() => refetch()} message={t('Could not load the submissions.')} />
      ) : data.rows.length === 0 ? (
        <Card className="p-6 text-center text-slate-600 dark:text-slate-300">{status === 'PENDING' ? t('Nothing waiting for verification.') : t('No submissions found.')}</Card>
      ) : (
        <ul className="space-y-3" aria-label={t('Manual payment submissions')}>
          {data.rows.map((r) => {
            const mismatch = r.status === 'PENDING' && r.kind === 'INVOICE' && r.currentDue !== null && r.currentDue !== undefined && r.amount !== r.currentDue;
            return (
              <li key={r.id}>
                <Card className="p-4">
                  <div className="flex flex-col lg:flex-row lg:items-start gap-3">
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 dark:text-white">{r.institutionName}</span>
                        <Badge variant={manualStatusVariant(r.status)}>{t(r.status === 'PENDING' ? 'Pending verification' : r.status === 'APPROVED' ? 'Approved' : 'Rejected')}</Badge>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300">
                        {r.kind === 'INVOICE' ? t('Bill {n}', { n: r.invoiceNumber ?? '' }) : t('SMS pack · {n} SMS', { n: r.packUnits ?? 0 })}
                      </p>
                      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 text-xs">
                        <div>
                          <dt className="text-slate-500 dark:text-slate-400">{t('Method')}</dt>
                          <dd className="font-semibold text-slate-800 dark:text-slate-200">
                            {PROVIDER[r.provider]} → {r.receiverNumber}
                          </dd>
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
                      {r.note && <p className="text-xs text-slate-600 dark:text-slate-400">“{r.note}”</p>}
                      {r.screenshotUrl && (
                        <a href={r.screenshotUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 dark:text-primary-300 underline">
                          {t('Screenshot')} <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                      {mismatch && (
                        <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                          {r.amount < (r.currentDue ?? 0)
                            ? t('Less than the current due ({due}). Approving records a partial payment.', { due: formatCurrency(r.currentDue ?? 0) })
                            : t('More than the current due ({due}). Credit at most the due.', { due: formatCurrency(r.currentDue ?? 0) })}
                        </p>
                      )}
                      {r.status === 'REJECTED' && r.rejectReason && <p className="text-xs text-rose-700 dark:text-rose-300">{t('Reason: {reason}', { reason: r.rejectReason })}</p>}
                      {r.status === 'APPROVED' && r.creditedAmount !== null && <p className="text-xs text-emerald-700 dark:text-emerald-300">{t('Credited {amount}', { amount: formatCurrency(r.creditedAmount) })}</p>}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('Submitted {date}', { date: formatDate(r.createdAt, true) })}</p>
                    </div>
                    <div className="flex lg:flex-col items-center lg:items-end gap-2 lg:w-44">
                      <span className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white mr-auto lg:mr-0">{formatCurrency(r.amount)}</span>
                      {r.status === 'PENDING' && (
                        <>
                          <Button size="sm" leftIcon={<CheckCircle2 className="w-4 h-4" />} onClick={() => setApproving(r)}>
                            {t('Mark received')}
                          </Button>
                          <Button size="sm" variant="danger-soft" leftIcon={<XCircle className="w-4 h-4" />} onClick={() => setRejecting(r)}>
                            {t('Not received')}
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

const ApproveModal: React.FC<{ row: ManualSubmission; onClose: () => void; onDone: () => void }> = ({ row, onClose, onDone }) => {
  const t = useT();
  const due = row.currentDue ?? row.expectedAmount;
  const cap = row.kind === 'INVOICE' ? Math.min(row.amount, due) : row.amount;
  const [credit, setCredit] = useState(String(cap));
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const creditNum = Number(credit);

  const save = async () => {
    setSaving(true);
    try {
      const r = await platformBillingApi.approveManual(row.id, { ...(row.kind === 'INVOICE' ? { creditAmount: creditNum } : {}), note: note.trim() || undefined });
      toast.success(r.alreadyProcessed ? t('Already approved') : t('Approved. Receipt {n}', { n: r.receiptNumber ?? '' }));
      onDone();
      onClose();
    } catch (err) {
      toast.error(apiError(err, t('Could not approve')));
      onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('Money received')}
      description={`${row.institutionName ?? ''} · ${PROVIDER[row.provider]} ${row.trxId}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button isLoading={saving} disabled={!checked || !(creditNum > 0) || (row.kind === 'INVOICE' && creditNum > cap)} onClick={save}>
            {t('Approve and credit')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-700 dark:text-slate-300">
          {t('School says it sent {amount} from {sender}.', { amount: formatCurrency(row.amount), sender: row.senderNumber })}
        </p>
        {row.kind === 'INVOICE' ? (
          <>
            <Input
              label={t('Amount to credit (৳)')}
              type="number"
              min={1}
              max={cap}
              step="0.01"
              value={credit}
              onChange={(e) => setCredit(e.target.value)}
              helperText={t('At most {cap} (the lower of what was sent and the current due of {due}).', { cap: formatCurrency(cap), due: formatCurrency(due) })}
              error={creditNum > cap ? t('Never credit more than the due or the amount sent') : undefined}
            />
            {creditNum > 0 && creditNum < due && <Alert tone="warning">{t('This is a partial payment. The bill stays partly unpaid.')}</Alert>}
            {row.amount > due && <Alert tone="warning">{t('The school sent more than is due. Refund or adjust the extra by hand.')}</Alert>}
          </>
        ) : (
          <p className="text-sm text-slate-700 dark:text-slate-300">{t('{n} SMS credits will be added to the school’s wallet.', { n: row.packUnits ?? 0 })}</p>
        )}
        <Textarea label={t('Note (optional)')} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <Checkbox checked={checked} onChange={(e) => setChecked(e.target.checked)} label={t('I found this TrxID and amount in our {provider} statement', { provider: PROVIDER[row.provider] })} />
      </div>
    </Modal>
  );
};

const RejectModal: React.FC<{ row: ManualSubmission; onClose: () => void; onDone: () => void }> = ({ row, onClose, onDone }) => {
  const t = useT();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const r = await platformBillingApi.rejectManual(row.id, reason.trim());
      toast.success(r.movedToFree ? t('Marked not received. The school is back on the Free plan') : t('Rejected. The school was told why'));
      onDone();
      onClose();
    } catch (err) {
      toast.error(apiError(err, t('Could not reject')));
      onDone();
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('Money not received')}
      description={`${row.institutionName ?? ''} · ${PROVIDER[row.provider]} ${row.trxId}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button variant="danger" isLoading={saving} disabled={reason.trim().length < 3} onClick={save}>
            {t('Not received')}
          </Button>
        </div>
      }
    >
      <Textarea
        label={t('Reason (sent to the school)')}
        rows={3}
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={t('e.g. TrxID not found in our statement')}
        required
      />
      {row.kind === 'INVOICE' && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('Not received drops an overdue school to the Free plan. Its data is kept.')}</p>
      )}
    </Modal>
  );
};

type SettingsForm = Omit<ManualPaySettings, 'defaultInstructionsEn' | 'defaultInstructionsBn' | 'updatedAt'>;

const SettingsModal: React.FC<{ initial: ManualPaySettings; onClose: () => void }> = ({ initial, onClose }) => {
  const t = useT();
  const qc = useQueryClient();
  const [form, setForm] = useState<SettingsForm>(initial);
  const [saving, setSaving] = useState(false);
  useEffect(() => setForm(initial), [initial]);
  const set = <K extends keyof SettingsForm>(k: K, v: SettingsForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const typeOptions = TYPES.map((x) => ({ value: x, label: t(TYPE_LABEL[x]) }));

  const save = async () => {
    setSaving(true);
    try {
      await platformBillingApi.saveManualSettings({
        ...form,
        bkashNumber: form.bkashNumber || null,
        nagadNumber: form.nagadNumber || null,
        rocketNumber: form.rocketNumber || null,
        bankName: form.bankName || null,
        bankAccountName: form.bankAccountName || null,
        bankAccountNumber: form.bankAccountNumber || null,
        bankBranch: form.bankBranch || null,
        instructionsEn: form.instructionsEn || null,
        instructionsBn: form.instructionsBn || null,
      });
      toast.success(t('Settings saved'));
      qc.invalidateQueries({ queryKey: ['platform-manual-settings'] });
      qc.invalidateQueries({ queryKey: ['platform-manual-options'] });
      onClose();
    } catch (err) {
      toast.error(apiError(err, t('Could not save')));
    } finally {
      setSaving(false);
    }
  };

  const numberRow = (label: string, numKey: 'bkashNumber' | 'nagadNumber' | 'rocketNumber', typeKey: 'bkashType' | 'nagadType' | 'rocketType') => (
    <div className="grid grid-cols-1 sm:grid-cols-[1fr_10rem] gap-3">
      <Input label={label} inputMode="tel" placeholder="01XXXXXXXXX" value={form[numKey] ?? ''} onChange={(e) => set(numKey, e.target.value)} />
      <Select label={t('Account type')} value={form[typeKey]} onChange={(e) => set(typeKey, e.target.value as ReceiverType)} options={typeOptions} />
    </div>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={t('Manual bKash / Nagad payments')}
      description={t('PeopleNIT’s own receiving numbers. Used for monthly bills and SMS credit packs.')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button isLoading={saving} onClick={save}>
            {t('Save')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Checkbox checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} label={t('Let schools pay by bKash / Nagad and submit the TrxID')} />
        {numberRow(t('bKash number'), 'bkashNumber', 'bkashType')}
        {numberRow(t('Nagad number'), 'nagadNumber', 'nagadType')}
        {numberRow(t('Rocket number (optional)'), 'rocketNumber', 'rocketType')}
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-slate-900 dark:text-white">{t('Bank transfer (optional)')}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label={t('Bank name')} value={form.bankName ?? ''} onChange={(e) => set('bankName', e.target.value)} />
            <Input label={t('Branch')} value={form.bankBranch ?? ''} onChange={(e) => set('bankBranch', e.target.value)} />
            <Input label={t('Account name')} value={form.bankAccountName ?? ''} onChange={(e) => set('bankAccountName', e.target.value)} />
            <Input label={t('Account number')} inputMode="numeric" value={form.bankAccountNumber ?? ''} onChange={(e) => set('bankAccountNumber', e.target.value)} />
          </div>
        </fieldset>
        <Textarea
          label={t('Instructions (English)')}
          rows={5}
          maxLength={3000}
          value={form.instructionsEn ?? ''}
          placeholder={initial.defaultInstructionsEn}
          onChange={(e) => set('instructionsEn', e.target.value)}
          helperText={t('One step per line. Leave empty to use the default steps.')}
        />
        <Textarea
          label={t('Instructions (Bangla)')}
          rows={5}
          maxLength={3000}
          lang="bn"
          value={form.instructionsBn ?? ''}
          placeholder={initial.defaultInstructionsBn}
          onChange={(e) => set('instructionsBn', e.target.value)}
        />
      </div>
    </Modal>
  );
};

export default ManualVerificationsTab;
