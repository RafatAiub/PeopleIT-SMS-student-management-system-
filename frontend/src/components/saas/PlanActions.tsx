import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Button } from '@/components/ui';
import { formatCurrency, useT } from '@/i18n';
import { PLATFORM_INVOICES_KEY, PLATFORM_STATUS_KEY, usePlatformBillingStatus } from '@/hooks/usePlatformBilling';
import { ENTITLEMENTS_KEY } from './saas.api';

/**
 * 2026-12-20 self-serve: the one main button that puts a school on the paid
 * plan without waiting for PeopleNIT.
 *   - never had a trial      → "Start 30-day free trial"
 *   - on Free, owes a bill   → "Pay ৳X" (paying by TrxID switches it back on)
 *   - on Free, nothing owed  → "Upgrade now"
 * Renders nothing unless the school is on the Free plan and the user is an admin
 * (other plans are managed by PeopleNIT; the server refuses them too).
 */
export const PlanActions: React.FC<{ onDone?: () => void }> = ({ onDone }) => {
  const t = useT();
  const qc = useQueryClient();
  const { data: status } = usePlatformBillingStatus();
  const plan = status?.plan;

  const go = useMutation({
    mutationFn: async (path: 'trial' | 'upgrade-now') => (await apiClient.post(`/billing/platform/${path}`, {})).data,
    onSuccess: (_d, path) => {
      toast.success(path === 'trial' ? t('Your 30-day free trial has started') : t('You are on the paid plan'));
      qc.invalidateQueries({ queryKey: ENTITLEMENTS_KEY });
      qc.invalidateQueries({ queryKey: [PLATFORM_STATUS_KEY] });
      qc.invalidateQueries({ queryKey: [PLATFORM_INVOICES_KEY] });
      onDone?.();
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ? t(msg) : t('Something went wrong. Please call or WhatsApp us.'));
    },
  });

  if (!status?.isAdmin || !plan || plan.slug !== 'free') return null;
  if (plan.unpaidInvoiceId) {
    return (
      <Link to={`/billing?invoice=${plan.unpaidInvoiceId}`} className="btn-brand">
        {t('Pay {amount} to switch everything back on', { amount: formatCurrency(plan.unpaidAmount ?? 0) })}
      </Link>
    );
  }
  const path = plan.trialUsed ? 'upgrade-now' : 'trial';
  return (
    <Button variant="brand" onClick={() => go.mutate(path)} disabled={go.isPending}>
      {go.isPending ? t('Please wait…') : plan.trialUsed ? t('Upgrade now') : t('Start 30-day free trial')}
    </Button>
  );
};

export default PlanActions;
