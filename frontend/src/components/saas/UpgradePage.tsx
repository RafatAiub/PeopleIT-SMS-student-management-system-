import React, { useState } from 'react';
import { CheckCircle2, Lock, MessageCircle, Phone } from 'lucide-react';
import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { usePublicPricing, useRequestUpgrade } from '@/api/pricing.api';
import { priceForStudents, taka, whatsappDigits } from '@/lib/pricing';
import { useEntitlements } from './saas.api';
import { PlanActions } from './PlanActions';
import { usePlatformBillingStatus } from '@/hooks/usePlatformBilling';

/** One line on what each locked part gives the school. */
const WHAT_IT_DOES: Record<string, string> = {
  fees: 'Monthly fee invoices, bKash/Nagad payments, receipts, dues and reminders.',
  exams: 'Exams, marks entry, results, merit lists and report cards.',
  website: 'Your own school website, built from ready-made blocks.',
  sms: 'SMS to parents and staff from your school name.',
  campaigns: 'Message campaigns to classes, parents and staff.',
  ai: 'AI insights: students at risk, attendance patterns, fee follow-ups.',
  parent_portal: 'Student and parent sign-in to see fees, results and notices.',
};

interface Props {
  flag: string;
  label: string;
}

/**
 * Shown in place of a page the school's plan does not include. Pushes the
 * school to upgrade: its own monthly price, a "Request upgrade" button for the
 * admin, and PeopleNIT's phone and WhatsApp for help.
 */
export const UpgradePage: React.FC<Props> = ({ flag, label }) => {
  const t = useT();
  const role = useAuthStore((s) => s.user?.role);
  const { data: ent } = useEntitlements();
  const { data: pricing } = usePublicPricing();
  const request = useRequestUpgrade();
  const [sent, setSent] = useState(false);
  const { data: status } = usePlatformBillingStatus();
  const plan = status?.plan;
  // Self-serve covers Free schools only; any other plan still asks PeopleNIT.
  const selfServe = plan?.slug === 'free';

  const students = ent?.limits?.students?.used ?? 0;
  const price = pricing ? priceForStudents(pricing.slabs, Math.max(students, 1)) : null;
  const wa = whatsappDigits(pricing?.supportWhatsapp);
  const isAdmin = role === 'ADMIN';

  const onRequest = async () => {
    await request.mutateAsync(undefined);
    setSent(true);
  };

  return (
    <div className="mx-auto max-w-2xl py-6 sm:py-10">
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f3f3f3] dark:bg-white/10">
            <Lock className="h-5 w-5 text-slate-900 dark:text-slate-100" aria-hidden />
          </span>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('Not included in the free plan')}</p>
        </div>

        <h1 className="mt-5 text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-50">
          {t('Upgrade to use {feature}', { feature: t(label) })}
        </h1>
        {WHAT_IT_DOES[flag] && <p className="mt-2 text-slate-600 dark:text-slate-300">{t(WHAT_IT_DOES[flag])}</p>}
        <p className="mt-1 text-slate-600 dark:text-slate-300">{t('The paid plan unlocks every feature for your whole school.')}</p>

        {price && (
          <div className="mt-6 rounded-xl bg-[#f3f3f3] dark:bg-white/5 p-4 sm:p-5">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t('Your price for {count} students', { count: String(Math.max(students, 1)) })}
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {taka(price.total)}
              <span className="ml-1 text-base font-normal text-slate-500 dark:text-slate-400">{t('/ month')}</span>
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {plan?.trialUsed
                ? t('Pay by bKash, Nagad or bank. No card needed.')
                : t('30 days free. Then pay by bKash, Nagad or bank, no card needed.')}
            </p>
          </div>
        )}

        {/* 2026-12-20: Free vs Paid at a glance, so the school knows what it keeps. */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 text-sm">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4">
            <p className="font-semibold text-slate-900 dark:text-white">{t('Free plan')}</p>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{t('Up to 50 students. Student records, classes, attendance and notices.')}</p>
          </div>
          <div className="rounded-xl border border-slate-900 dark:border-white/40 p-4">
            <p className="font-semibold text-slate-900 dark:text-white">{t('Paid plan')}</p>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{t('Everything in Free, plus fees and receipts, exams and result cards, SMS, website, parent portal and AI.')}</p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {isAdmin && selfServe ? (
            <PlanActions />
          ) : isAdmin ? (
            sent ? (
              <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300" role="status">
                <CheckCircle2 className="h-5 w-5" aria-hidden />
                {t('Request sent. We will call you soon.')}
              </p>
            ) : (
              <Button variant="brand" onClick={onRequest} disabled={request.isPending}>
                {request.isPending ? t('Sending…') : t('Request upgrade')}
              </Button>
            )
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('Ask your school admin to upgrade.')}</p>
          )}
          {pricing?.supportPhone && (
            <a href={`tel:${pricing.supportPhone}`} className="btn-secondary">
              <Phone className="h-4 w-4" aria-hidden />
              {t('Call {phone}', { phone: pricing.supportPhone })}
            </a>
          )}
          {wa && (
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="btn-secondary">
              <MessageCircle className="h-4 w-4" aria-hidden />
              {t('WhatsApp us')}
            </a>
          )}
        </div>
        {request.isError && (
          <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">
            {t('Could not send the request. Please call or WhatsApp us.')}
          </p>
        )}
      </div>
    </div>
  );
};

export default UpgradePage;
