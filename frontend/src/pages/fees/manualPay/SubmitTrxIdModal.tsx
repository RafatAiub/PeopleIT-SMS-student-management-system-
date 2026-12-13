import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Copy } from 'lucide-react';
import { Alert, Button, Input, Modal, Select, Textarea } from '../../../components/ui';
import { formatCurrency, useT } from '../../../i18n';
import type { ManualProvider } from '../../../api/platformBilling.api';
import { BD_MOBILE, dhakaNow, manualApiError, normalizeTrx, trxLooksValid } from '../../../components/billing/manualPay.logic';
import type { InvoiceListItem } from '../types';
import {
  FEE_MANUAL_MINE_KEY,
  PROVIDER_LABEL,
  dhakaLocalToIso,
  feeManualPayApi,
  receivingNumbers,
  type FeeManualSettings,
} from './feeManualPay.api';

const TRX_HINT: Record<ManualProvider, string> = { BKASH: '10 letters/digits', NAGAD: '8–10 letters/digits', ROCKET: '8–12 digits' };

interface Props {
  invoice: InvoiceListItem | null;
  settings: FeeManualSettings | undefined;
  onClose: () => void;
}

// Parent: "I paid the school by bKash / Nagad — here is the TrxID".
export const SubmitTrxIdModal: React.FC<Props> = ({ invoice, settings, onClose }) => {
  if (!invoice || !settings) return null;
  return <Form invoice={invoice} settings={settings} onClose={onClose} />;
};

const Form: React.FC<{ invoice: InvoiceListItem; settings: FeeManualSettings; onClose: () => void }> = ({ invoice, settings, onClose }) => {
  const t = useT();
  const qc = useQueryClient();
  const numbers = receivingNumbers(settings);
  const due = Number(invoice.dueAmount);
  const [provider, setProvider] = useState<ManualProvider>(numbers[0]?.provider ?? 'BKASH');
  const [sender, setSender] = useState('');
  const [trx, setTrx] = useState('');
  const [amount, setAmount] = useState(String(due));
  const [paidAt, setPaidAt] = useState(dhakaNow());
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  const receiver = numbers.find((n) => n.provider === provider)?.number ?? '';
  const amountNum = Number(amount);
  const errors = {
    sender: !BD_MOBILE.test(sender.trim()) ? t('Enter the number you paid from (01XXXXXXXXX)') : undefined,
    trx: !trxLooksValid(provider, trx) ? t('This does not look like a TrxID ({hint})', { hint: t(TRX_HINT[provider]) }) : undefined,
    amount: !(amountNum > 0)
      ? t('Enter the amount you sent')
      : amountNum > due + 0.001
        ? t('Amount is more than the due of {amount}', { amount: formatCurrency(due) })
        : undefined,
    paidAt: !paidAt ? t('Enter when you paid (date and time)') : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t('Copied'));
    } catch {
      /* clipboard blocked: the number is still visible to copy by hand */
    }
  };

  const submit = async () => {
    setTouched(true);
    if (!valid) return;
    setSaving(true);
    try {
      await feeManualPayApi.submit({
        invoiceId: invoice.id,
        provider,
        senderNumber: sender.trim(),
        trxId: normalizeTrx(trx),
        amount: amountNum,
        paidAt: dhakaLocalToIso(paidAt),
        note: note.trim() || undefined,
      });
      toast.success(t('Submitted. The school will check your payment soon.'));
      qc.invalidateQueries({ queryKey: [FEE_MANUAL_MINE_KEY] });
      onClose();
    } catch (err) {
      toast.error(manualApiError(err, t('Could not submit the payment. Please check and try again.')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('Paid by bKash / Nagad')}
      description={`${t('Invoice')} ${invoice.invoiceNo} · ${t('Due')} ${formatCurrency(due)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button onClick={submit} isLoading={saving}>{t('Submit for verification')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select
          label={t('Pay with')}
          value={provider}
          onChange={(e) => setProvider(e.target.value as ManualProvider)}
          options={numbers.map((n) => ({ value: n.provider, label: PROVIDER_LABEL[n.provider] }))}
        />
        <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-1">
          <p className="text-xs text-slate-600 dark:text-slate-400">{t("School's {provider} number", { provider: PROVIDER_LABEL[provider] })}</p>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-lg font-bold text-slate-900 dark:text-white select-all">{receiver}</span>
            <Button size="sm" variant="ghost" leftIcon={<Copy className="w-3.5 h-3.5" />} onClick={() => copy(receiver)}>
              {t('Copy number')}
            </Button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">{t('Use Send Money. Write the invoice number {n} as the reference.', { n: invoice.invoiceNo })}</p>
        </div>
        {settings.instructions && (
          // B011: these are the school's own words (shown as typed); our line above is the rule.
          <Alert tone="info" title={t('Notes from the school')}>
            <span className="whitespace-pre-line">{settings.instructions}</span>
            {/* B104: one reference rule, even if the school's notes say otherwise. */}
            <span className="block mt-2 font-semibold">{t('For the reference, always write the invoice number {n}.', { n: invoice.invoiceNo })}</span>
          </Alert>
        )}
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('After paying, tell us the TrxID')}</p>
        <Input
          id="fee-trx-sender"
          label={t('Paid from (your number)')}
          inputMode="tel"
          placeholder="01XXXXXXXXX"
          value={sender}
          onChange={(e) => setSender(e.target.value)}
          error={touched ? errors.sender : undefined}
        />
        <Input
          id="fee-trx-id"
          label={t('TrxID')}
          autoCapitalize="characters"
          value={trx}
          onChange={(e) => setTrx(e.target.value)}
          error={touched ? errors.trx : undefined}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            id="fee-trx-amount"
            label={t('Amount sent (৳)')}
            type="number"
            min={1}
            max={due}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={touched ? errors.amount : undefined}
          />
          <Input
            id="fee-trx-paidat"
            label={t('Paid at')}
            type="datetime-local"
            max={dhakaNow()}
            value={paidAt}
            onChange={(e) => setPaidAt(e.target.value)}
            error={touched ? errors.paidAt : undefined}
          />
        </div>
        {amountNum > 0 && amountNum < due && <Alert tone="warning">{t('You are paying less than the due. The rest stays unpaid.')}</Alert>}
        <Textarea id="fee-trx-note" label={t('Note (optional)')} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
};
