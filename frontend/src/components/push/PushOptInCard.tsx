import React, { useState } from 'react';
import { BellRing, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { usePush } from '@/pwa/usePush';
import { shouldShowOptIn } from '@/pwa/push.logic';

const DISMISS_KEY = 'pnit.push-optin.dismissedAt';

function readDismissed(): number | null {
  const v = Number(localStorage.getItem(DISMISS_KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Small card under the header after sign-in: "Get alerts on this phone".
 * Never on page load as a browser prompt; permission is asked from the button.
 */
const PushOptInCard: React.FC = () => {
  const t = useT();
  const push = usePush();
  const [dismissedAt, setDismissedAt] = useState<number | null>(readDismissed);

  if (!push.available) return null;
  const permission = typeof Notification !== 'undefined' ? Notification.permission : 'denied';
  if (!shouldShowOptIn({ support: push.support, permission, subscribed: push.subscribed, dismissedAt, now: Date.now() })) return null;

  const dismiss = () => {
    const now = Date.now();
    localStorage.setItem(DISMISS_KEY, String(now));
    setDismissedAt(now);
  };

  const turnOn = async () => {
    try {
      await push.enable();
      if (Notification.permission === 'granted') toast.success(t('Notifications are on for this device.'));
      else dismiss();
    } catch {
      toast.error(t('Could not turn on notifications. Please try again.'));
    }
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 pt-3 sm:px-6 lg:px-8">
      <div
        role="region"
        aria-label={t('Push notifications')}
        className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 px-4 py-3"
      >
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <BellRing className="w-5 h-5 mt-0.5 shrink-0 text-slate-900 dark:text-white" aria-hidden />
          <p className="text-sm text-slate-700 dark:text-slate-300">
            {t('Get alerts on this phone: absence, fees, results and notices. Free, no SMS needed.')}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button size="sm" onClick={turnOn} disabled={push.busy}>
            {t('Turn on')}
          </Button>
          <Button size="sm" variant="ghost" onClick={dismiss}>
            {t('Not now')}
          </Button>
          <button
            type="button"
            onClick={dismiss}
            className="hidden sm:inline-flex p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
            aria-label={t('Close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default PushOptInCard;
