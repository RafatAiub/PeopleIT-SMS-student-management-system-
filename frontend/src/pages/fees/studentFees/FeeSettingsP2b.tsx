import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, X } from 'lucide-react';
import { Alert, Badge, Button, Checkbox, Input, Select, Skeleton, Tabs, Textarea } from '../../../components/ui';
import { formatCurrency, formatDate, useT } from '../../../i18n';
import { useAuthStore } from '../../../store/authStore';
import { countSmsSegments } from '../../communication/campaigns/smsSegments';
import {
  useDecideDiscountRequest,
  useDiscountRequests,
  useFeeSettings,
  useSaveFeeSettings,
  type DiscountRequest,
  type MonthlySettings,
} from './studentFees.api';
import {
  DEFAULT_GUARDIAN_TEMPLATES,
  INVOICE_PLACEHOLDERS,
  PAYMENT_PLACEHOLDERS,
  discountCap,
  renderGuardianTemplate,
  sampleVars,
  unknownGuardianPlaceholders,
  type DiscountLimitMode,
  type GuardianLang,
  type GuardianMessageKind,
} from './feeSettings.logic';
import { parseAmount } from './studentFees.logic';

// =============================================================================
// P2b Settings → Fees: "Counter & discounts" and "Guardian notifications".
// Each section saves only its own fields (PUT /fees/settings/monthly is partial).
// =============================================================================

const errMsg = (err: unknown, fallback: string) => (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const SectionTitle: React.FC<{ title: string; description: string }> = ({ title, description }) => (
  <div>
    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
    <p className="text-sm text-slate-500 dark:text-slate-400">{description}</p>
  </div>
);

// ── Counter & discounts ─────────────────────────────────────────────────────

export const CounterDiscountSection: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const t = useT();
  const { data: settings, isLoading } = useFeeSettings();
  const save = useSaveFeeSettings();
  const [f, setF] = useState({ mode: 'NONE' as DiscountLimitMode, value: '', requireApproval: false });
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (settings) setF({ mode: settings.discountLimitMode, value: settings.discountLimitValue?.toString() ?? '', requireApproval: settings.discountRequireApproval });
  }, [settings]);

  if (isLoading || !settings) return <Skeleton className="h-48" />;
  const value = f.value.trim() ? parseAmount(f.value) : NaN;
  const example = f.mode !== 'NONE' && Number.isFinite(value) ? discountCap(f.mode, value, 1000) : null;

  const submit = async () => {
    setErr(null);
    if (f.mode !== 'NONE') {
      if (!Number.isFinite(value) || value <= 0) return setErr(t('Enter the discount limit'));
      if (f.mode === 'PERCENT' && value > 100) return setErr(t('A percentage limit cannot be more than 100%'));
    }
    try {
      await save.mutateAsync({ discountLimitMode: f.mode, discountLimitValue: f.mode === 'NONE' ? null : value, discountRequireApproval: f.requireApproval });
      toast.success(t('Fee settings saved'));
    } catch (e) {
      toast.error(errMsg(e, t('Could not save')));
    }
  };

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <SectionTitle title={t('Counter discount limit')} description={t('How much a cashier (accountant) may discount at Fees → Collect. Admins are never limited.')} />
        {err && <p className="field-error" role="alert">{err}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label={t('Limit')}
            disabled={!canEdit}
            value={f.mode}
            onChange={(e) => setF({ ...f, mode: e.target.value as DiscountLimitMode })}
            options={[
              { value: 'NONE', label: t('No limit (default)') },
              { value: 'FIXED', label: t('Fixed amount per invoice (৳)') },
              { value: 'PERCENT', label: t('Percent of the invoice due (%)') },
            ]}
          />
          {f.mode !== 'NONE' && (
            <Input
              label={f.mode === 'PERCENT' ? t('Maximum percent') : t('Maximum amount (৳)')}
              inputMode="decimal"
              disabled={!canEdit}
              value={f.value}
              onChange={(e) => setF({ ...f, value: e.target.value })}
              helperText={example !== null ? t('e.g. at most {amount} on a ৳1,000 invoice', { amount: formatCurrency(example) }) : undefined}
            />
          )}
        </div>
        {f.mode !== 'NONE' && (
          <Checkbox
            checked={f.requireApproval}
            disabled={!canEdit}
            onChange={(e) => setF({ ...f, requireApproval: e.target.checked })}
            label={t('Above the limit, send it to an admin for approval')}
            description={t('Off: the cashier is refused and must ask an admin. On: the cashier can send the request, and an admin approves or rejects it below.')}
          />
        )}
        {canEdit && (
          <div className="flex justify-end">
            <Button onClick={submit} isLoading={save.isPending}>{t('Save')}</Button>
          </div>
        )}
      </section>
      <DiscountApprovals canDecide={canEdit} />
    </div>
  );
};

const DiscountApprovals: React.FC<{ canDecide: boolean }> = ({ canDecide }) => {
  const t = useT();
  const [show, setShow] = useState<'PENDING' | 'ALL'>('PENDING');
  const { data, isLoading } = useDiscountRequests(show);
  const decide = useDecideDiscountRequest();
  const rows = data ?? [];

  const act = async (r: DiscountRequest, decision: 'approve' | 'reject') => {
    try {
      await decide.mutateAsync({ id: r.id, decision });
      toast.success(decision === 'approve' ? t('Discount approved') : t('Discount rejected'));
    } catch (e) {
      toast.error(errMsg(e, t('Could not save')));
    }
  };

  const statusBadge = (s: DiscountRequest['status']) =>
    s === 'PENDING' ? <Badge variant="warning">{t('Pending')}</Badge> : s === 'APPROVED' ? <Badge variant="success">{t('Approved')}</Badge> : <Badge variant="neutral">{t('Rejected')}</Badge>;

  return (
    <section className="space-y-3" aria-labelledby="p2b-approvals">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 id="p2b-approvals" className="text-base font-semibold text-slate-900 dark:text-white">{t('Pending discount approvals')}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('Approving applies the discount to the invoice at once. Every decision is recorded.')}</p>
        </div>
        <Tabs
          variant="pills"
          idPrefix="p2b-approvals"
          label={t('Show')}
          value={show}
          onChange={(v) => setShow(v as 'PENDING' | 'ALL')}
          tabs={[{ id: 'PENDING', label: t('Pending') }, { id: 'ALL', label: t('All') }]}
        />
      </div>
      {isLoading ? (
        <Skeleton className="h-16" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{show === 'PENDING' ? t('No discount is waiting for approval.') : t('No discount requests yet.')}</p>
      ) : (
        <ul className="rounded-lg border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
          {rows.map((r) => (
            <li key={r.id} className="px-3 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {r.studentName ?? '—'} <span className="text-slate-500 font-normal">· {r.invoiceNo ?? '—'}</span>
                </p>
                <p className="text-sm">
                  <span className="font-semibold tabular-nums">{formatCurrency(r.amount)}</span>
                  {r.invoiceDue !== null && <span className="text-slate-500"> {t('of {due} due', { due: formatCurrency(r.invoiceDue) })}</span>}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                  {r.reason} · {t('by {name}', { name: r.requestedBy ?? '—' })} · {formatDate(r.createdAt, true)}
                  {r.decidedBy ? ` · ${t('decided by {name}', { name: r.decidedBy })}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {statusBadge(r.status)}
                {canDecide && r.status === 'PENDING' && (
                  <>
                    <Button size="sm" leftIcon={<Check className="w-3.5 h-3.5" />} isLoading={decide.isPending && decide.variables?.id === r.id && decide.variables?.decision === 'approve'} onClick={() => act(r, 'approve')}>
                      {t('Approve')}
                    </Button>
                    <Button size="sm" variant="secondary" leftIcon={<X className="w-3.5 h-3.5" />} isLoading={decide.isPending && decide.variables?.id === r.id && decide.variables?.decision === 'reject'} onClick={() => act(r, 'reject')}>
                      {t('Reject')}
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

// ── Guardian notifications ─────────────────────────────────────────────────

type TemplateKey = 'guardianInvoiceTemplateEn' | 'guardianInvoiceTemplateBn' | 'guardianPaymentTemplateEn' | 'guardianPaymentTemplateBn';
const keyOf = (kind: GuardianMessageKind, lang: GuardianLang): TemplateKey =>
  `guardian${kind === 'INVOICE' ? 'Invoice' : 'Payment'}Template${lang === 'BN' ? 'Bn' : 'En'}` as TemplateKey;

interface NotifyForm {
  sms: boolean;
  email: boolean;
  payment: boolean;
  lang: GuardianLang;
  templates: Record<TemplateKey, string>;
}

const defaultsOf = (s: MonthlySettings) => s.defaultGuardianTemplates ?? DEFAULT_GUARDIAN_TEMPLATES;

const toNotifyForm = (s: MonthlySettings): NotifyForm => {
  const d = defaultsOf(s);
  const tpl = (kind: GuardianMessageKind, lang: GuardianLang) => s[keyOf(kind, lang)] || d[kind][lang];
  return {
    sms: s.notifyGuardianSmsOnInvoice,
    email: s.notifyGuardianEmailOnInvoice,
    payment: s.notifyGuardianOnPayment,
    lang: s.guardianNotifyLanguage,
    templates: {
      guardianInvoiceTemplateEn: tpl('INVOICE', 'EN'),
      guardianInvoiceTemplateBn: tpl('INVOICE', 'BN'),
      guardianPaymentTemplateEn: tpl('PAYMENT', 'EN'),
      guardianPaymentTemplateBn: tpl('PAYMENT', 'BN'),
    },
  };
};

export const GuardianNotifySection: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const t = useT();
  const school = useAuthStore((s) => s.user?.institutionName) || t('Your school');
  const { data: settings, isLoading } = useFeeSettings();
  const save = useSaveFeeSettings();
  const [f, setF] = useState<NotifyForm | null>(null);
  const [kind, setKind] = useState<GuardianMessageKind>('INVOICE');

  useEffect(() => {
    if (settings) setF(toNotifyForm(settings));
  }, [settings]);

  if (isLoading || !settings || !f) return <Skeleton className="h-64" />;
  const defaults = defaultsOf(settings);

  const submit = async () => {
    // A template equal to the built-in one is saved as "default" (null), so
    // future improvements to the default reach this school too.
    const tpl = (k: GuardianMessageKind, l: GuardianLang) => {
      const v = f.templates[keyOf(k, l)].trim();
      return !v || v === defaults[k][l] ? null : v;
    };
    try {
      await save.mutateAsync({
        notifyGuardianSmsOnInvoice: f.sms,
        notifyGuardianEmailOnInvoice: f.email,
        notifyGuardianOnPayment: f.payment,
        guardianNotifyLanguage: f.lang,
        guardianInvoiceTemplateEn: tpl('INVOICE', 'EN'),
        guardianInvoiceTemplateBn: tpl('INVOICE', 'BN'),
        guardianPaymentTemplateEn: tpl('PAYMENT', 'EN'),
        guardianPaymentTemplateBn: tpl('PAYMENT', 'BN'),
      });
      toast.success(t('Fee settings saved'));
    } catch (e) {
      toast.error(errMsg(e, t('Could not save')));
    }
  };

  const placeholders = kind === 'PAYMENT' ? PAYMENT_PLACEHOLDERS : INVOICE_PLACEHOLDERS;

  return (
    <section className="space-y-4">
      <SectionTitle title={t('Guardian notifications')} description={t('Message the primary guardian (or the next guardian with a number / email) when a fee invoice is created or a payment is taken.')} />
      <div className="space-y-3">
        <Checkbox checked={f.sms} disabled={!canEdit} onChange={(e) => setF({ ...f, sms: e.target.checked })} label={t('SMS the guardian when a new invoice is created')} description={t('Single, bulk and monthly invoices. One SMS per invoice, paid from your school SMS credits.')} />
        <Checkbox checked={f.email} disabled={!canEdit} onChange={(e) => setF({ ...f, email: e.target.checked })} label={t('Email the guardian when a new invoice is created')} description={t('Only guardians with an email address on file.')} />
        <Checkbox checked={f.payment} disabled={!canEdit} onChange={(e) => setF({ ...f, payment: e.target.checked })} label={t('Send the guardian a receipt SMS when a payment is taken')} description={t('Counter, cash/bank and online payments. An email copy goes too when the guardian has an email address.')} />
      </div>
      {(f.sms || f.payment) && <Alert tone="info">{t('Each SMS uses school SMS credits (Bangla messages use more parts). With no credits left, the SMS is recorded as skipped, not sent.')}</Alert>}

      <Select
        label={t('Message language')}
        disabled={!canEdit}
        value={f.lang}
        onChange={(e) => setF({ ...f, lang: e.target.value as GuardianLang })}
        options={[{ value: 'BN', label: 'বাংলা (Bangla)' }, { value: 'EN', label: 'English' }]}
      />

      <div className="space-y-3">
        <Tabs
          variant="pills"
          idPrefix="p2b-tpl"
          label={t('Message')}
          value={kind}
          onChange={(v) => setKind(v as GuardianMessageKind)}
          tabs={[{ id: 'INVOICE', label: t('New invoice') }, { id: 'PAYMENT', label: t('Payment receipt') }]}
        />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('Placeholders')}: <span className="font-mono break-words">{placeholders.join(' ')}</span>
        </p>
        {(['BN', 'EN'] as const).map((lang) => {
          const key = keyOf(kind, lang);
          const value = f.templates[key];
          const preview = renderGuardianTemplate(value || defaults[kind][lang], sampleVars(lang, school));
          const seg = countSmsSegments(preview);
          const unknown = unknownGuardianPlaceholders(value, kind);
          return (
            <div key={key} className={`rounded-lg border p-3 space-y-2 ${f.lang === lang ? 'border-primary-300 dark:border-primary-500/40' : 'border-slate-200 dark:border-white/10'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-900 dark:text-white">{lang === 'BN' ? 'বাংলা' : 'English'}</span>
                {f.lang === lang ? <Badge variant="primary">{t('In use')}</Badge> : <Badge variant="neutral">{t('Not in use')}</Badge>}
              </div>
              <Textarea
                aria-label={`${kind === 'INVOICE' ? t('New invoice') : t('Payment receipt')} · ${lang === 'BN' ? 'বাংলা' : 'English'}`}
                rows={3}
                maxLength={1000}
                disabled={!canEdit}
                value={value}
                onChange={(e) => setF({ ...f, templates: { ...f.templates, [key]: e.target.value } })}
                helperText={t('About {n} characters · {s} SMS per guardian', { n: seg.length, s: seg.segments })}
              />
              {unknown.length > 0 && <Alert tone="warning">{t('Unknown placeholders will be sent as typed: {list}', { list: unknown.join(', ') })}</Alert>}
              <div className="rounded-md bg-slate-50 dark:bg-white/5 p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">{t('Preview')}</p>
                <p className="text-sm text-slate-800 dark:text-slate-100 break-words">{preview}</p>
              </div>
              {canEdit && value.trim() !== defaults[kind][lang] && (
                <Button size="xs" variant="ghost" onClick={() => setF({ ...f, templates: { ...f.templates, [key]: defaults[kind][lang] } })}>
                  {t('Use the default text')}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {canEdit && (
        <div className="flex justify-end">
          <Button onClick={submit} isLoading={save.isPending}>{t('Save')}</Button>
        </div>
      )}
    </section>
  );
};
