import React from 'react';
import { Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { useT } from '@/i18n';
import { usePush } from '@/pwa/usePush';

/** Settings → Notifications: push on/off for this device only. */
const PushDeviceToggle: React.FC = () => {
  const t = useT();
  const push = usePush();
  if (!push.available && push.support !== 'unsupported') return null;

  const blocked = push.support === 'denied';
  const unsupported = push.support === 'unsupported';

  const onChange = async () => {
    try {
      if (push.subscribed) {
        await push.disable();
        toast.success(t('Notifications are off for this device.'));
      } else {
        await push.enable();
        if (Notification.permission === 'granted') toast.success(t('Notifications are on for this device.'));
      }
    } catch {
      toast.error(t('Could not turn on notifications. Please try again.'));
    }
  };

  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 dark:border-white/10 px-4 py-3 mb-4">
      <div className="flex items-start gap-3 min-w-0">
        <Smartphone className="w-5 h-5 mt-0.5 shrink-0 text-slate-700 dark:text-slate-300" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-900 dark:text-white">{t('Push notifications on this device')}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {unsupported
              ? t('Not supported on this device')
              : blocked
                ? t('Blocked in this browser. Allow notifications for this site in the browser settings.')
                : t('Absence, fees, results, notices and messages arrive on this phone or computer for free.')}
          </p>
        </div>
      </div>
      {!unsupported && !blocked && push.available && (
        <label className="inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            className="sr-only peer"
            checked={push.subscribed}
            disabled={push.busy}
            onChange={onChange}
            aria-label={t('Push notifications on this device')}
          />
          <span className="relative w-10 h-6 rounded-full bg-slate-300 dark:bg-white/20 peer-checked:bg-[#0a0a0a] dark:peer-checked:bg-white transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white dark:peer-checked:after:bg-[#0a0a0a] after:transition-transform peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-slate-900" />
        </label>
      )}
    </div>
  );
};

export default PushDeviceToggle;
