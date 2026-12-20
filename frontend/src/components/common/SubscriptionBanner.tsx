import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Clock } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useMySubscription } from '@/hooks/useBilling';
import { usePlatformBillingStatus } from '@/hooks/usePlatformBilling';
import { useT } from '@/i18n';

export const SubscriptionBanner: React.FC = () => {
  const t = useT();
  const { user } = useAuthStore();
  const { data: subscription } = useMySubscription();
  // P1: a school on monthly platform billing gets PlatformBillingBanner instead.
  const { data: platform } = usePlatformBillingStatus();

  if (user?.role !== 'ADMIN' || !subscription || subscription.bannerLevel === 'none' || platform?.hasProfile) return null;
  // P0: an expired (read-only) account is shown by SubscriptionInactiveNotice.
  if (subscription.accessLevel === 'RESTRICTED') return null;

  const isGrace = subscription.bannerLevel === 'grace';
  const days = subscription.daysRemaining;

  const n = String(days);
  const message = (() => {
    switch (subscription.bannerLevel) {
      case 'trial-ending':
        return t('Your free trial ends in {n} days. After that you stay on the Free plan; pay to keep fees, exams and SMS.', { n });
      case 'renewal-due':
        return t('Your subscription renews in {n} days. Renew now to avoid interruption.', { n });
      case 'grace':
        return t('Your subscription has expired. {n} days left before your account is suspended.', { n });
      default:
        return null;
    }
  })();

  if (!message) return null;

  return (
    <div
      role={isGrace ? 'alert' : 'status'}
      className={`px-4 py-2.5 flex items-center justify-between gap-3 z-40 text-xs sm:text-sm font-medium animate-fadeIn border-b ${
        isGrace
          ? 'bg-rose-600 text-white border-rose-700'
          : 'bg-amber-500 text-white border-amber-600'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {isGrace ? (
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
        ) : (
          <Clock className="w-4 h-4 flex-shrink-0" />
        )}
        <span className="line-clamp-2 sm:line-clamp-none">{message}</span>
      </div>

      <Link
        to="/billing"
        className="flex-shrink-0 inline-flex items-center bg-white text-slate-900 hover:bg-slate-100 px-3 py-1.5 rounded-lg font-semibold transition-colors text-xs min-h-[36px]"
      >
        {isGrace ? t('Renew now') : t('View billing')}
      </Link>
    </div>
  );
};

export default SubscriptionBanner;
