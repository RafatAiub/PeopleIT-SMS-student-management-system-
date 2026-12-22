/// <reference types="vite-plugin-pwa/client" />
// =============================================================================
// Service-worker registration. Import ONLY after vite-plugin-pwa is enabled in
// vite.config.mts — `virtual:pwa-register` does not exist without the plugin.
//
//   main.tsx (lead):   import { registerServiceWorker } from './pwa/registerServiceWorker';
//                      registerServiceWorker();
//
// registerType 'prompt': a new deploy shows a toast with "Reload" instead of
// silently swapping code under a teacher in the middle of a register.
// =============================================================================
import { registerSW } from 'virtual:pwa-register';
import toast from 'react-hot-toast';
import { translate } from '@/i18n';
import { isSiteHost } from '@/site/host';
import { useAuthStore } from '@/store/authStore';
import { shouldAutoApplyUpdate } from './updatePolicy.logic';

const UPDATE_CHECK_MS = 60 * 60 * 1000; // tabs left open all day still learn about a deploy

export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const updateSW = registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      setInterval(() => {
        if (navigator.onLine) void registration.update();
      }, UPDATE_CHECK_MS);
    },
    onNeedRefresh() {
      // 2026-12-21: a school-website page has no toast area, and signed-out
      // screens have no unsaved work — switch to the new version at once there
      // (a custom domain otherwise stayed on the old copy until every tab closed).
      const signedIn = useAuthStore.getState().isAuthenticated;
      if (shouldAutoApplyUpdate({ onSiteHost: isSiteHost(window.location.hostname), signedIn })) {
        void updateSW(true);
        return;
      }
      toast(
        (tst) => (
          <span className="flex items-center gap-3">
            {translate('A new version of PeopleNIT is available.')}
            <button
              type="button"
              className="font-semibold text-primary-600 hover:underline"
              onClick={() => {
                toast.dismiss(tst.id);
                void updateSW(true);
              }}
            >
              {translate('Reload')}
            </button>
          </span>
        ),
        { id: 'sw-update', duration: Infinity },
      );
    },
    onOfflineReady() {
      // Signed-out visitors (front page, sign-in, school websites) don't need it:
      // it covered the headline for every first visit on a phone.
      if (!useAuthStore.getState().isAuthenticated) return;
      toast.success(translate('PeopleNIT is ready to work offline'), { id: 'sw-offline-ready' });
    },
  });
}
