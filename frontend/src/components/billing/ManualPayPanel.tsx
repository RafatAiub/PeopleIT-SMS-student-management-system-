import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Copy, Landmark, Smartphone } from 'lucide-react';
import { platformBillingApi, type ManualProvider } from '@/api/platformBilling.api';
import { Alert, Badge, Button, Input, Skeleton, Textarea } from '@/components/ui';
import { PLATFORM_STATUS_KEY } from '@/hooks/usePlatformBilling';
import { ENTITLEMENTS_KEY } from '@/components/saas/saas.api';
import { BD_MOBILE, dhakaNow, MANUAL_PAY_KEY, manualApiError as apiError, manualStatusVariant, normalizeTrx, providerLabel, trxLooksValid } from './manualPay.logic';
import { checkTrxId, isPlausibleTrxId, TRX_EXPECTED } from '../../pages/fees/manualPay/trxFormat';
import { formatCurrency, formatDate, useLocaleStore, useT } from '@/i18n';

// =============================================================================
// P1b — "Pay by bKash / Nagad (manual)" for the school ADMIN: PeopleNIT's
// number, the exact amount, the reference to write, step-by-step instructions
// (BN/EN), then the TrxID form. Used on the Billing page (invoice) and the SMS
// credits buy screen (pack). The server re-checks everything.
// =============================================================================

const TYPE_LABEL: Record<string, string> = { PERSONAL: 'Personal', MERCHANT: 'Merchant', AGENT: 'Agent' };

export interface ManualPayTarget {
  kind: 'INVOICE' | 'SMS_PACK';
  id: string;
  /** Invoice number / pack name — shown, and the reference to write. */
  reference: string;
  /** Exact amount to send (invoice due or pack price). */
  amount: number;
}

export const ManualPayPanel: React.FC<{ target: ManualPayTarget; onDone?: () => void }> = ({ target, onDone }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const qc = useQueryClient();
  const { data: options, isLoading } = useQuery({ queryKey: ['platform-manual-options'], queryFn: platformBillingApi.manualOptions });
  const [provider, setProvider] = useState<ManualProvider | ''>('');
  const [sender, setSender] = useState('');
  const [trx, setTrx] = useState('');
  const [amount, setAmount] = useState(String(target.amount));
  const [paidAt, setPaidAt] = useState(dhakaNow());
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [showBoth, setShowBoth] = useState(false);

  useEffect(() => {
    if (!provider && options?.providers.length) setProvider(options.providers[0].provider);
  }, [options, provider]);
  useEffect(() => setAmount(String(target.amount)), [target.amount]);

  const chosen = useMemo(() => options?.providers.find((p) => p.provider === provider), [options, provider]);
  const amountNum = Number(amount);
  const partial = target.kind === 'INVOICE' && amountNum > 0 && amountNum < target.amount;
  const isBank = provider === 'BANK';

  if (isLoading) return <Skeleton className="h-40 rounded-xl" />;
  if (!options?.enabled) {
    return <p className="text-sm text-slate-600 dark:text-slate-300">{t('Manual bKash / Nagad payment is not available right now. Please contact PeopleNIT.')}</p>;
  }

  const steps = (lang === 'bn' ? options.instructionsBn : options.instructionsEn).split('\n').filter(Boolean);
  const otherSteps = (lang === 'bn' ? options.instructionsEn : options.instructionsBn).split('\n').filter(Boolean);

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).then(() => toast.success(t('Copied')), () => undefined);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!provider) e.provider = t('Choose bKash or Nagad');
    if (isBank) {
      if (sender.trim().length < 2 || sender.trim().length > 80) e.sender = t("Enter the sender's name or account");
    } else if (!BD_MOBILE.test(sender.replace(/[\s-]/g, ''))) e.sender = t('Enter the number you paid from (01XXXXXXXXX)');
    if (provider && isBank && !trxLooksValid(provider, trx)) e.trx = t('Enter the bank reference (4–30 letters or digits)');
    // trx-receipt: a wallet TrxID outside the usual shape is only a warning (shown under the field).
    if (provider && !isBank && !isPlausibleTrxId(trx)) e.trx = t('Enter the TrxID from the payment SMS (letters and numbers only)');
    if (!(amountNum > 0)) e.amount = t('Enter the amount you sent');
    else if (target.kind === 'SMS_PACK' && amountNum !== target.amount) e.amount = t('Send exactly {amount} for this pack', { amount: formatCurrency(target.amount) });
    else if (amountNum > target.amount) e.amount = t('Amount is more than the due of {amount}', { amount: formatCurrency(target.amount) });
    if (!paidAt) e.paidAt = t('Enter when you paid (date and time)');
    if (screenshotUrl && !/^https:\/\/\S+$/i.test(screenshotUrl)) e.screenshotUrl = t('Use a full https:// link');
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const walletTrxWarning =
    provider && provider !== 'BANK' && trx.trim() && isPlausibleTrxId(trx) && !checkTrxId(provider, trx).ok
      ? t("This doesn't look like a {provider} TrxID ({expected}). Check the SMS from {provider}.", {
          provider: providerLabel(provider),
          expected: t(TRX_EXPECTED[provider]),
        })
      : undefined;

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate() || !provider) return;
    setSaving(true);
    try {
      await platformBillingApi.submitManualPayment({
        kind: target.kind,
        ...(target.kind === 'INVOICE' ? { invoiceId: target.id } : { packId: target.id }),
        provider,
        senderNumber: sender.trim(),
        trxId: normalizeTrx(trx),
        amount: amountNum,
        paidAt,
        screenshotUrl: screenshotUrl.trim() || null,
        note: note.trim() || null,
      });
      toast.success(t('Submitted. PeopleNIT will verify your payment soon.'));
      qc.invalidateQueries({ queryKey: [MANUAL_PAY_KEY] });
      // 2026-12-20: paying a bill switches a dropped school back on at once.
      qc.invalidateQueries({ queryKey: [PLATFORM_STATUS_KEY] });
      qc.invalidateQueries({ queryKey: ENTITLEMENTS_KEY });
      setTrx('');
      setNote('');
      setScreenshotUrl('');
      onDone?.();
    } catch (err) {
      toast.error(apiError(err, t('Could not submit the payment. Please check and try again.')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label={t('Pay with')} className="flex flex-wrap gap-2">
        {options.providers.map((p) => (
          <button
            key={p.provider}
            type="button"
            role="radio"
            aria-checked={provider === p.provider}
            onClick={() => setProvider(p.provider)}
            className={`min-h-11 px-4 rounded-lg border text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 ${
              provider === p.provider
                ? 'border-primary-600 bg-primary-50 text-primary-800 dark:bg-primary-500/15 dark:text-primary-200'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      {errors.provider && <p className="field-error">{errors.provider}</p>}

      {chosen && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          <div className="p-3 flex items-center gap-3">
            {isBank ? (
              <Landmark className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
            ) : (
              <Smartphone className="w-5 h-5 text-primary-700 dark:text-primary-300 shrink-0" aria-hidden="true" />
            )}
            <div className="flex-1 min-w-0">
              {isBank ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('PeopleNIT bank account')}: {[chosen.bankName, chosen.branch].filter(Boolean).join(', ')}
                  {chosen.accountName ? ` · ${chosen.accountName}` : ''}
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('PeopleNIT {provider} number ({type})', { provider: chosen.label, type: t(TYPE_LABEL[chosen.type ?? 'PERSONAL'] ?? 'Personal') })}
                </p>
              )}
              <p className="font-mono text-lg font-bold text-slate-900 dark:text-white break-all">{chosen.number}</p>
            </div>
            <Button variant="ghost" size="sm" aria-label={t('Copy number')} onClick={() => copy(chosen.number ?? '')}>
              <Copy className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="p-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('Exact amount to send')}</p>
              <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{formatCurrency(target.amount)}</p>
            </div>
          </div>
          <div className="p-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('Reference to write')}</p>
              <p className="font-mono font-semibold text-slate-900 dark:text-white break-all">{target.reference}</p>
            </div>
            <Button variant="ghost" size="sm" aria-label={t('Copy reference')} onClick={() => copy(target.reference)}>
              <Copy className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      <div>
        <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">{t('How to pay')}</h4>
        <ol className="list-decimal pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-300">
          {steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
        <button type="button" className="mt-1 text-xs font-semibold text-primary-700 dark:text-primary-300 underline" onClick={() => setShowBoth((v) => !v)} aria-expanded={showBoth}>
          {lang === 'bn' ? 'Show in English' : 'বাংলায় দেখুন'}
        </button>
        {showBoth && (
          <ol className="list-decimal pl-5 space-y-1 text-sm text-slate-600 dark:text-slate-400 mt-1" lang={lang === 'bn' ? 'en' : 'bn'}>
            {otherSteps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        )}
      </div>

      <form onSubmit={submit} noValidate className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
        <h4 className="text-sm font-bold text-slate-900 dark:text-white">{t('After paying, tell us the TrxID')}</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {isBank ? (
            <Input label={t('Sender name or account')} value={sender} maxLength={80} onChange={(e) => setSender(e.target.value)} error={errors.sender} required />
          ) : (
            <Input label={t('Paid from (your number)')} inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={sender} onChange={(e) => setSender(e.target.value)} error={errors.sender} required />
          )}
          <Input
            label={isBank ? t('Bank reference') : t('TrxID')}
            autoCapitalize="characters"
            spellCheck={false}
            placeholder={chosen?.trxHint}
            value={trx}
            onChange={(e) => setTrx(e.target.value.toUpperCase())}
            error={errors.trx}
            helperText={walletTrxWarning ? <span className="text-amber-800 dark:text-amber-300">{walletTrxWarning}</span> : undefined}
            required
            className="font-mono"
          />
          <Input
            label={t('Amount sent (৳)')}
            type="number"
            inputMode="decimal"
            min={1}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={errors.amount}
            helperText={partial ? t('Less than the due. This will be recorded as a partial payment.') : undefined}
            required
          />
          <Input label={t('Paid at')} type="datetime-local" value={paidAt} max={dhakaNow()} onChange={(e) => setPaidAt(e.target.value)} error={errors.paidAt} required />
          <Input
            label={t('Screenshot link (optional)')}
            type="url"
            placeholder="https://"
            value={screenshotUrl}
            onChange={(e) => setScreenshotUrl(e.target.value)}
            error={errors.screenshotUrl}
            containerClassName="sm:col-span-2"
          />
          <Textarea label={t('Note (optional)')} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} containerClassName="sm:col-span-2" />
        </div>
        {partial && <Alert tone="warning">{t('You are paying less than the due. The rest stays unpaid.')}</Alert>}
        <Button type="submit" fullWidth isLoading={saving}>
          {t('Submit for verification')}
        </Button>
      </form>
    </div>
  );
};

/** The school's own submissions (status, reason). `kind` filters the list. */
export const ManualSubmissionsList: React.FC<{ kind?: 'INVOICE' | 'SMS_PACK'; title?: string }> = ({ kind, title }) => {
  const t = useT();
  const { data, isLoading } = useQuery({ queryKey: [MANUAL_PAY_KEY], queryFn: platformBillingApi.myManualPayments });
  const rows = (data ?? []).filter((r) => !kind || r.kind === kind);
  if (isLoading || rows.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">{title ?? t('bKash / Nagad payments you submitted')}</h3>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((r) => (
          <li key={r.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-sm">
            <div className="flex-1 min-w-0">
              <span className="font-semibold text-slate-900 dark:text-white">
                {t(providerLabel(r.provider))} · <span className="font-mono">{r.trxId}</span>
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                {r.kind === 'INVOICE' ? r.invoiceNumber : t('SMS pack ({n} SMS)', { n: r.packUnits ?? 0 })} · {formatDate(r.paidAt, true)}
              </span>
              {r.status === 'REJECTED' && r.rejectReason && (
                <span className="block text-xs text-rose-700 dark:text-rose-300">{t('Reason: {reason}', { reason: r.rejectReason })}</span>
              )}
            </div>
            <span className="tabular-nums font-semibold">{formatCurrency(r.amount)}</span>
            <Badge variant={manualStatusVariant(r.status)}>{t(r.status === 'PENDING' ? 'Waiting for verification' : r.status === 'APPROVED' ? 'Verified' : 'Rejected')}</Badge>
          </li>
        ))}
      </ul>
    </div>
  );
};
